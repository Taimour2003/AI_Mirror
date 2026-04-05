from typing import List, Optional, Dict
import json
import asyncio
from urllib.parse import parse_qs

from channels.generic.websocket import AsyncWebsocketConsumer
from asgiref.sync import sync_to_async

from common.utils.constants import VAD_SILENCE_THRESHOLD_SECONDS
from common.utils.logging_config import consumer_logger as logger

# Import services
from voiceProcessing.services.voice_call_services import VoiceCallPipelineService
from EmotionFusion.services.emotion_fusion_service import get_emotion_fusion_service

# Import serializers
from voiceProcessing.serializers.voice_call_serializers import (
    AudioDataSerializer,
    VideoFrameSerializer,
    TranscriptSerializer,
    VoiceEmotionSerializer,
    FusedEmotionSerializer,
    AudioReceivedSerializer,
    TTSAudioSerializer,
    AIResponseSerializer,
)

# Import validators
from voiceProcessing.validators.voice_call_validators import MessageValidator

# Import utils
from voiceProcessing.utils.voice_call_utils import (
    BufferManager,
    TimingUtils,
)

# Import permissions
from voiceProcessing.permissions.voice_call_permissions import (
    VoiceCallPermission,
    VoiceCallSecurityValidator,
)

from django.contrib.auth import get_user_model
from textProcessing.models import Session
from textProcessing.views import _resolve_auth_uuid_from_email

import base64

# Helper function to create voice session
@sync_to_async
def get_or_create_voice_session(user_id):
    """Create a new voice call session."""
    from django.utils import timezone
    session = Session(
        user_id=user_id,
        session_type="voice",
        started_at=timezone.now()
    )
    session.save()
    return session


class VoiceCallConsumer(AsyncWebsocketConsumer):
    """
    Tasks for voice call consumer:
    WebSocket consumer for voice call processing.

    Handles audio streaming and processing pipeline:
    1. Receives audio chunks from client
    2. Detects voice activity (silence detection)
    3. Speech-to-Text transcription
    4. Voice emotion analysis
    5. LLM-based response generation
    6. Text-to-Speech synthesis
    """

    def __init__(self, *args, **kwargs) -> None:
        """Initialize voice call consumer with required state."""
        super().__init__(*args, **kwargs)

        self.audio_data_buffer: List[bytes] = []
        self.video_frame_base64: Optional[str] = None
        self.last_audio_time: Optional[float] = None
        self.vad_task: Optional[asyncio.Task] = None

        # Most recent face emotion from EmotionConsumer → channel layer
        self.face_emotion: Optional[Dict] = None

        # Initialize pipeline service
        self.pipeline_service = VoiceCallPipelineService()

        # Shared emotion fusion service
        self.fusion_service = get_emotion_fusion_service()

        logger.info("VoiceCallConsumer instance created")

    async def connect(self) -> None:
        """Handle WebSocket connection and initialize room."""
        # Check permissions
        has_permission = await VoiceCallPermission.check_connection_permission(
            self.scope
        )
        if not has_permission:
            await self.close()
            return

        # Get and validate room name
        self.room_name = self.scope["url_route"]["kwargs"].get("room_name", "default")

        # Sanitize room name
        self.room_name = VoiceCallSecurityValidator.sanitize_room_name(self.room_name)

        # Validate room name
        if not VoiceCallSecurityValidator.validate_room_name(self.room_name):
            await self.close()
            return

        self.room_group_name = f"chat_{self.room_name}"
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        # Subscribe to face emotion broadcasts from EmotionConsumer
        await self.channel_layer.group_add("global_emotions", self.channel_name)
        await self.accept()

        # Extract user email from query params
        query_string = self.scope.get("query_string", b"").decode("utf-8")
        query_params = parse_qs(query_string)
        user_email = query_params.get("user_email", [None])[0]

        # Resolve user ID from email (same as REST API)
        def resolve_user():
            user_id = _resolve_auth_uuid_from_email(user_email)
            if user_id:
                return user_id
            user = self.scope.get("user")
            if user and user.is_authenticated:
                return user.id
            return None

        self.user_id = await sync_to_async(resolve_user)()
        if not self.user_id:
            logger.error("❌ Unable to resolve user ID from WebSocket connection")
            await self.close(code=4001)
            return

        self.db_session = await get_or_create_voice_session(self.user_id)

        logger.info(
            f"Voice call WebSocket connected: {self.channel_name} (room: {self.room_name}) - DB Session: {self.db_session.id}"
        )

        # Send connection message using serializer
        await self.send_text_message("AI Status: Connected. Please speak to me!")

    async def receive(self, text_data=None, bytes_data=None):
        """Handle incoming WebSocket messages"""

        # Handle JSON messages (audio_data, video_frame, etc.)
        if text_data:
            try:
                data = json.loads(text_data)
                msg_type = data.get("type")

                # Validate message type
                allowed_types = ["audio_data", "video_frame", "end_call"]
                is_valid, error = MessageValidator.validate_message_type(
                    msg_type, allowed_types
                )

                if not is_valid:
                    print(f"❓ {error}")
                    return

                if msg_type == "end_call":
                    # End session immediately when user presses end call
                    print("📞 End call received - ending session...")
                    if hasattr(self, "db_session") and self.db_session:
                        from common.services.memory_pipeline import end_session_and_embed_async
                        try:
                            await end_session_and_embed_async(self.db_session, self.user_id)
                            print(f"✅ Session {self.db_session.id} summarized and embedded.")
                        except Exception as e:
                            print(f"❌ Failed to summarize session on end call: {e}")
                    await self.close()
                    return

                if msg_type == "audio_data":
                    # Validate and deserialize audio data
                    try:
                        validated_data = AudioDataSerializer.validate(data)
                        await self._handle_audio_data(validated_data)
                    except ValueError as e:
                        print(f"❌ Invalid audio data: {e}")

                elif msg_type == "video_frame":
                    # Validate and deserialize video frame
                    try:
                        validated_data = VideoFrameSerializer.validate(data)
                        self.video_frame_base64 = validated_data["frame"]
                        print("📹 Received video frame")
                    except ValueError as e:
                        print(f"❌ Invalid video frame: {e}")

            except json.JSONDecodeError as e:
                print(f"❌ Invalid JSON received: {e}")

        # Handle binary data (if you want to support direct binary in future)
        elif bytes_data:
            self.audio_data_buffer.append(bytes_data)
            self.last_audio_time = asyncio.get_running_loop().time()
            print(f"📥 Received binary audio: {len(bytes_data)} bytes")

    async def _handle_audio_data(self, validated_data: Dict) -> None:
        
        audio_base64 = validated_data["audio"]
        timestamp = validated_data["timestamp"]

        # Decode base64 audio and add to buffer
        audio_bytes = base64.b64decode(audio_base64)
        self.audio_data_buffer.append(audio_bytes)
        self.last_audio_time = asyncio.get_running_loop().time()

        print(
            f"📥 Received audio chunk: {len(audio_bytes)} bytes "
            f"(Buffer size: {BufferManager.get_buffer_size(self.audio_data_buffer)}) "
            f"at {timestamp}"
        )

        # Send acknowledgment using serializer
        response = AudioReceivedSerializer.serialize(
            chunk_size=len(audio_bytes),
            buffer_size=BufferManager.get_buffer_size(self.audio_data_buffer),
            timestamp=timestamp,
        )
        await self.send(text_data=json.dumps(response))

        # Start/restart VAD monitoring safely
        if self.vad_task:
            if not self.vad_task.done():
                self.vad_task.cancel()  # Cancel any old running task

        # Always start fresh
        self.vad_task = asyncio.create_task(self.monitor_silence())

    async def monitor_silence(self):
        """Monitor for silence to detect end of turn"""
        logger.info(
            f"Starting silence monitoring (VAD threshold: {VAD_SILENCE_THRESHOLD_SECONDS}s)"
        )

        check_count = 0

        while True:
            await asyncio.sleep(0.2)  # Check every 200ms
            check_count += 1

            if not self.audio_data_buffer:
                if check_count % 25 == 0:  # Log every 5 seconds if no data
                    print(f"⏳ Waiting for audio input...")
                continue

            # Check if silence threshold exceeded using TimingUtils
            current_time = asyncio.get_running_loop().time()
            time_since_last = TimingUtils.calculate_silence_duration(
                current_time, self.last_audio_time
            )

            if check_count % 5 == 0:  # Log every 1 second
                buffer_size = BufferManager.get_buffer_size(self.audio_data_buffer)
                print(f"⏳ Buffer={buffer_size} chunks, Silence={time_since_last:.2f}s")

            # Check if should process audio
            if TimingUtils.should_process_audio(
                self.last_audio_time, current_time, VAD_SILENCE_THRESHOLD_SECONDS
            ):
                # Silence detected - process accumulated audio
                print(f"\n✅ SILENCE DETECTED ({time_since_last:.2f}s)")
                print(
                    f"📦 Processing {BufferManager.get_buffer_size(self.audio_data_buffer)} audio chunks"
                )

                # Process in background without blocking new audio
                asyncio.create_task(self.process_audio_for_ai())
                return  # Exit monitoring after triggering processing

    async def process_audio_for_ai(self):
        """Process accumulated audio through STT -> LLM -> TTS pipeline"""

        print("\n🚀 Starting audio processing pipeline...")

        print("\n" + "=" * 60)
        print("🎙️ TURN START: Audio processing pipeline initiated")
        print("=" * 60)

        # Safely copy and clear buffer IMMEDIATELY to allow new audio
        audio_chunks = BufferManager.copy_and_clear_buffer(self.audio_data_buffer)
        self.last_audio_time = None

        # Restart VAD monitoring immediately for next utterance
        if not self.vad_task or self.vad_task.done():
            self.vad_task = asyncio.create_task(self.monitor_silence())
            print("✅ VAD monitoring restarted for next utterance")

        try:
            # Process through pipeline service (passes face_emotion for internal fusion)
            results = await self.pipeline_service.process_audio_pipeline(
                audio_chunks, self.db_session, self.user_id, face_emotion=self.face_emotion
            )

            # Send transcript to client if available
            if results["transcript"]:
                transcript_msg = TranscriptSerializer.serialize(
                    text=results["transcript"],
                    rag_used=bool(results.get("rag_used", False)),
                    timestamp=asyncio.get_running_loop().time(),
                )
                await self.send(text_data=json.dumps(transcript_msg))
                print(f"   ✓ Transcript sent to frontend")

            # Send voice emotion to client if available
            if results["voice_emotion"]:
                emotion_msg = VoiceEmotionSerializer.serialize(
                    emotion=results["voice_emotion"]["emotion"],
                    confidence=results["voice_emotion"]["confidence"],
                    features=results["voice_emotion"]["features"],
                    timestamp=asyncio.get_running_loop().time(),
                )
                await self.send(text_data=json.dumps(emotion_msg))
                print(f"   ✓ Voice emotion sent to frontend")

            # ── Fuse voice + text + face emotions ────────────────────────────
            # Pipeline returns fusion_result when face_emotion was passed in.
            # Fallback: compute fusion here if pipeline didn't return it.
            fusion_result = results.get("fusion_result") or self.fusion_service.fuse(
                face_emotion=self.face_emotion,
                voice_emotion=results.get("voice_emotion"),
                text_emotion=results.get("text_emotion"),
            )
            fused_emotion = fusion_result["emotion"]
            print(
                f"   🔀 Fused emotion: {fused_emotion} ({fusion_result['confidence']:.2%}) "
                f"from {fusion_result['modalities_used']}"
            )

            # Send fused emotion to frontend
            fused_msg = FusedEmotionSerializer.serialize(
                emotion=fused_emotion,
                confidence=fusion_result["confidence"],
                scores=fusion_result["scores"],
                modalities_used=fusion_result["modalities_used"],
                modality_emotions=fusion_result["modality_emotions"],
                timestamp=asyncio.get_running_loop().time(),
            )
            await self.send(text_data=json.dumps(fused_msg))
            print(f"   ✓ Fused emotion sent to frontend")

            # Send AI response text if available
            if results["ai_response"]:
                await self.send_text_message(f"AI: {results['ai_response']}")

            # Send TTS audio if available
            if results["tts_audio_base64"]:
                tts_msg = TTSAudioSerializer.serialize(
                    audio_base64=results["tts_audio_base64"], complete=True
                )
                await self.send(text_data=json.dumps(tts_msg))

                audio_size = len(results["tts_audio"])
                base64_size = len(results["tts_audio_base64"])
                print(f"📤 TTS sent: {audio_size} bytes → {base64_size} base64 chars")

        except Exception as e:
            print(f"\n❌ ERROR in audio processing pipeline: {e}")
            import traceback

            traceback.print_exc()
            await self.send_text_message("AI Status: Error processing audio")

        finally:
            print("\n" + "=" * 60)
            print("🎙️ TURN COMPLETE")
            print("=" * 60 + "\n")

    async def send_text_message(self, message):
        """Send text message to client"""
        response = AIResponseSerializer.serialize(message)
        await self.send(text_data=json.dumps(response))

    async def disconnect(self, close_code):
        """Handle WebSocket disconnection"""
        print(f"❌ WebSocket Disconnected: {self.channel_name} (code: {close_code})")

        # Cancel VAD task if running
        if self.vad_task and not self.vad_task.done():
            self.vad_task.cancel()
            print("🛑 Cancelled VAD monitoring task")

        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
        await self.channel_layer.group_discard("global_emotions", self.channel_name)

        if hasattr(self, "db_session") and self.db_session:
            from common.services.memory_pipeline import end_session_and_embed_async
            try:
                await end_session_and_embed_async(self.db_session, self.user_id)
                print(f"✅ Session {self.db_session.id} summarized and embedded to FAISS.")
            except Exception as e:
                print(f"❌ Failed to summarize session on disconnect: {e}")

    async def emotion_update(self, event: dict) -> None:
        """
        Channel layer handler: receives face emotion broadcasts from EmotionConsumer.
        Updates self.face_emotion so the next turn's fusion includes the latest face signal.
        """
        self.face_emotion = {
            "emotion": event["emotion"],
            "confidence": event["confidence"],  # 0-100 scale; fusion service normalizes
        }
        logger.debug(f"👤 Face emotion updated in voice call: {self.face_emotion}")
