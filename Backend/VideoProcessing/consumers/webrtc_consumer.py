"""
WebRTC Consumer for Video Call with Sentiment Analysis
Handles video call WebSocket connections with real-time sentiment analysis and AI responses.
Uses RoBERTa model for emotion detection and DeepSeek for conversation.
"""

from typing import Optional, Dict
import json
import asyncio
import logging
import re

from aiortc import (
    RTCPeerConnection,
    RTCSessionDescription,
    RTCIceCandidate,
    MediaStreamTrack,
)
from aiortc.mediastreams import MediaStreamError
from aiortc.contrib.media import MediaRecorder, MediaPlayer
from channels.generic.websocket import AsyncWebsocketConsumer
import av
import numpy as np
import tempfile
import os
from openai import AsyncOpenAI
from django.conf import settings

from common.services.audio_emotion_analyzer import get_audio_emotion_analyzer
from common.utils.prompts import (
    FUSED_EMOTION_PROMPTS,
    VIDEO_CALL_DEFAULT_RESPONSE,
    VIDEO_CALL_TIMEOUT_RESPONSE,
    VIDEO_CALL_ERROR_RESPONSE,
)
from EmotionFusion.services.emotion_fusion_service import get_emotion_fusion_service
from EmotionFusion.services.text_emotion_service import analyze_text_emotion
from common.utils.constants import (
    WEBRTC_SILENCE_THRESHOLD_SECONDS,
    WEBRTC_SILENCE_CHECK_INTERVAL_MS,
    WEBRTC_MIN_FRAMES_BEFORE_PROCESSING,
    WEBRTC_MAX_BUFFER_FRAMES,
)
from common.utils.logging_config import webrtc_logger as logger

from common.services.memory_pipeline import (
    save_message_async,
    get_last_messages_async,
    should_trigger_rag_async,
    retrieve_memories_async,
    end_session_and_embed_async,
    get_rolling_summary_async,
    get_unsummarized_count_async,
    update_rolling_summary_async,
)
from TextProcessing.models import Session
from asgiref.sync import sync_to_async

@sync_to_async
def get_or_create_video_session(user_id):
    return Session.objects.create(user_id=user_id, session_type="video")


# NOTE: SentimentModelLoader, GOEMOTIONS_LABELS and analyze_sentiment have been
# moved to EmotionFusion/services/text_emotion_service.py.
# Use analyze_text_emotion() imported above.


async def generate_ai_response(session, user_id: int, user_text: str, emotion: str) -> str:
    """
    Generate AI response using OpenRouter API with DeepSeek model.

    Args:
        session: DB Session
        user_id: User ID
        user_text: User's input text
        emotion: Detected emotion

    Returns:
        AI-generated response text
    """
    try:
        # Save user message to database
        await save_message_async(
            session=session,
            user_id=user_id,
            role="user",
            content=user_text,
            emotion={"primary": emotion, "scores": {emotion: 1.0}},
            input_type="video"
        )

        history_msgs = await get_last_messages_async(str(session.id), limit=15)
        rolling_summary = await get_rolling_summary_async(str(session.id))
        
        rag_used = await should_trigger_rag_async(user_text, {"primary": emotion, "scores": {emotion: 1.0}}, history_msgs)
        
        memory_context = ""
        if rag_used:
            memories = await retrieve_memories_async(user_id=user_id, text=user_text, emotion={"primary": emotion}, k=3)
            if memories:
                memory_str = "\n".join([f"- {m['summary']}" for m in memories])
                memory_context = f"\n\nContext from past sessions:\n{memory_str}"

        # Trim history
        trimmed_history = [{"role": m.role, "content": m.content} for m in history_msgs]

        # Get fused-emotion-aware system prompt (uses 7 common emotions)
        system_prompt = FUSED_EMOTION_PROMPTS.get(
            emotion, FUSED_EMOTION_PROMPTS["neutral"]
        )
        if rolling_summary:
            system_prompt += f"\n\nPrevious Conversation Summary:\n{rolling_summary}"
        if memory_context:
            system_prompt += memory_context

        logger.info(f"Generating AI response for emotion: {emotion}")

        client = AsyncOpenAI(
            api_key=settings.OPENROUTER_API_KEY,
            base_url="https://openrouter.ai/api/v1",
        )

        messages = [{"role": "system", "content": system_prompt}] + trimmed_history

        response = await client.chat.completions.create(
            model="deepseek/deepseek-r1",
            messages=messages,
            max_tokens=150,
            temperature=0.7,
            extra_headers={
                "HTTP-Referer": "https://ai-mirror.app",
                "X-Title": "AI-Mirror-App",
            },
        )

        ai_text = response.choices[0].message.content
        # Strip DeepSeek R1 <think>...</think> reasoning tags
        ai_text = re.sub(r"<think>.*?</think>", "", ai_text, flags=re.DOTALL).strip()
        logger.info(f"AI RESPONSE: '{ai_text}'")
        print(f"🎉 AI RESPONSE: '{ai_text}'")
        
        # Save assistant message
        await save_message_async(
            session=session,
            user_id=user_id,
            role="assistant",
            content=ai_text,
            rag_used=rag_used,
            input_type="video"
        )
        
        unsum_count = await get_unsummarized_count_async(str(session.id))
        if unsum_count > 10:
            asyncio.create_task(update_rolling_summary_async(str(session.id), user_id))
        
        return ai_text

    except asyncio.TimeoutError:
        logger.error("OpenRouter API timeout")
        print("❌❌❌ OpenRouter API TIMED OUT")
        return VIDEO_CALL_TIMEOUT_RESPONSE
    except Exception as e:
        logger.error(f"AI response error: {type(e).__name__} - {e}", exc_info=True)
        print(f"❌❌❌ OpenRouter API EXCEPTION: {type(e).__name__} - {e}")
        return VIDEO_CALL_ERROR_RESPONSE


class AudioProcessor(MediaStreamTrack):
    """Custom audio track that processes audio and transcribes speech"""

    kind = "audio"

    def __init__(self, track, websocket_consumer):
        super().__init__()
        self.track = track
        self.consumer = websocket_consumer
        self.audio_buffer = []
        self.last_audio_time = None
        self.is_processing = False
        self.frame_count = 0
        self.silence_threshold = (
            0.8  # Process after 0.8 seconds of silence (faster response)
        )
        self.min_frames = 20  # Minimum frames (0.4 seconds) before processing
        self.max_frames = 200  # Maximum buffer size (4 seconds - handles longer speech)
        logger.info("🎤 AudioProcessor initialized with adaptive processing")

        # Start background task to check for silence
        asyncio.create_task(self._silence_checker())

    async def _silence_checker(self):
        """Background task to check for silence and trigger processing"""
        while True:
            await asyncio.sleep(0.3)  # Check every 300ms for faster response

            if (
                not self.is_processing
                and self.last_audio_time
                and len(self.audio_buffer) >= self.min_frames
            ):
                time_since_last_audio = (
                    asyncio.get_event_loop().time() - self.last_audio_time
                )

                # If enough silence has passed, process the buffer
                if time_since_last_audio >= self.silence_threshold:
                    logger.info(
                        f"🔇 Detected {time_since_last_audio:.2f}s silence, processing {len(self.audio_buffer)} frames"
                    )
                    asyncio.create_task(self.process_audio())

    async def recv(self):
        """Receive audio frames and buffer them"""
        frame = await self.track.recv()

        # Buffer audio frames
        self.audio_buffer.append(frame)
        self.frame_count += 1
        self.last_audio_time = asyncio.get_event_loop().time()

        # Log periodically
        if self.frame_count % 100 == 0:
            logger.info(
                f"📊 Buffered {self.frame_count} audio frames (Buffer: {len(self.audio_buffer)} frames)"
            )

        # Force process if buffer gets too large (prevent memory issues)
        if len(self.audio_buffer) >= self.max_frames and not self.is_processing:
            logger.info(
                f"⚡ Buffer full ({len(self.audio_buffer)} frames), forcing processing"
            )
            asyncio.create_task(self.process_audio())

        return frame

    async def process_audio(self):
        """Process buffered audio and transcribe speech"""
        if self.is_processing:
            return

        if len(self.audio_buffer) < self.min_frames:
            logger.warning(
                f"⚠️ Skipping processing: only {len(self.audio_buffer)} frames (need {self.min_frames})"
            )
            return

        self.is_processing = True
        frames_to_process = len(self.audio_buffer)
        logger.info(f"🎤 Processing {frames_to_process} audio frames")

        try:
            # Send processing start indicator to frontend
            await self.consumer.send(text_data=json.dumps({"type": "processing_start"}))

            # Convert frames to audio file
            audio_frames = self.audio_buffer.copy()
            self.audio_buffer.clear()

            loop = asyncio.get_event_loop()

            # --- Run all blocking I/O and ML inference in a thread ---
            def _blocking_audio_pipeline(frames):
                """Runs in a thread to avoid freezing the event loop."""
                import wave
                import speech_recognition as sr

                results = {
                    "voice_emotion": None,
                    "text": None,
                    "sentiment": None,
                    "tmp_path": None,
                }

                # Step 1: Save to temporary WAV file
                with tempfile.NamedTemporaryFile(
                    suffix=".wav", delete=False
                ) as tmp_file:
                    tmp_path = tmp_file.name
                    results["tmp_path"] = tmp_path

                output = av.open(tmp_path, mode="w")
                stream = output.add_stream("pcm_s16le", rate=16000, layout="mono")
                for frame in frames:
                    for packet in stream.encode(frame):
                        output.mux(packet)
                for packet in stream.encode():
                    output.mux(packet)
                output.close()

                with wave.open(tmp_path, "rb") as wf:
                    duration = wf.getnframes() / float(wf.getframerate())
                    logger.info(
                        f"✅ Audio captured: {duration:.2f}s, {len(frames)} frames"
                    )

                # Step 2: Voice emotion analysis
                try:
                    with open(tmp_path, "rb") as audio_file:
                        audio_bytes = audio_file.read()

                    if len(audio_bytes) >= 100:
                        emotion_analyzer = get_audio_emotion_analyzer()
                        results["voice_emotion"] = emotion_analyzer.analyze_audio(
                            audio_bytes
                        )
                        logger.info(f"🎤 VOICE EMOTION: {results['voice_emotion']}")
                except Exception as e:
                    import traceback

                    logger.error(
                        f"❌ Voice emotion analysis error: {e}\n{traceback.format_exc()}"
                    )

                # Step 3: Speech-to-text with Google (blocking network call)
                try:
                    recognizer = sr.Recognizer()
                    recognizer.energy_threshold = 300
                    recognizer.dynamic_energy_threshold = True
                    recognizer.pause_threshold = 0.8

                    with sr.AudioFile(tmp_path) as source:
                        recognizer.adjust_for_ambient_noise(source, duration=0.5)
                        audio_data = recognizer.record(source)
                        result = recognizer.recognize_google(
                            audio_data, language="en-US", show_all=True
                        )

                        if result and "alternative" in result:
                            text = result["alternative"][0]["transcript"]
                            confidence = result["alternative"][0].get("confidence", 0)
                            logger.info(
                                f"🗣️ TRANSCRIBED: '{text}' (confidence: {confidence:.2f})"
                            )
                        else:
                            text = recognizer.recognize_google(
                                audio_data, language="en-US", show_all=False
                            )
                        results["text"] = text
                        logger.info(f"🗣️ TRANSCRIBED TEXT: '{text}'")

                        # Step 4: RoBERTa text emotion analysis via shared EmotionFusion service
                        results["sentiment"] = analyze_text_emotion(text)
                        logger.info(f"😊 TEXT EMOTION: {results['sentiment']}")

                except sr.UnknownValueError:
                    logger.warning("⚠️ Speech recognition could not understand audio")
                except sr.RequestError as e:
                    logger.error(f"❌ Google Speech Recognition error: {e}")
                except ImportError:
                    logger.warning("⚠️ SpeechRecognition not installed")
                except Exception as e:
                    logger.warning(f"⚠️ Speech recognition error: {e}")

                return results

            # Run blocking pipeline in thread (keeps event loop free for ICE)
            results = await loop.run_in_executor(
                None, _blocking_audio_pipeline, audio_frames
            )

            tmp_path = results.get("tmp_path")

            # Send voice emotion to frontend (non-blocking, back on event loop)
            voice_emotion = results.get("voice_emotion")
            if voice_emotion and not voice_emotion.get("error"):
                await self.consumer.send(
                    text_data=json.dumps(
                        {
                            "type": "voice_emotion",
                            "emotion": voice_emotion.get("emotion", "neutral"),
                            "confidence": voice_emotion.get("confidence", 0.0),
                            "features": voice_emotion.get("features", {}),
                            "timestamp": asyncio.get_event_loop().time(),
                        }
                    )
                )

            # ─── Emotion Fusion ───────────────────────────────────────────────
            # Fuse face (from global_emotions WS) + voice + text into one emotion
            sentiment_result = results.get("sentiment")
            fusion_result = self.consumer.fusion_service.fuse(
                face_emotion=self.consumer.face_emotion,
                voice_emotion=voice_emotion,
                text_emotion=sentiment_result,
            )
            fused_emotion = fusion_result["emotion"]
            logger.info(
                f"🔀 Fused emotion: {fused_emotion} ({fusion_result['confidence']:.2%}) "
                f"from {fusion_result['modalities_used']}"
            )

            # Send fused emotion to frontend
            await self.consumer.send(
                text_data=json.dumps(
                    {
                        "type": "fused_emotion",
                        "emotion": fused_emotion,
                        "confidence": fusion_result["confidence"],
                        "scores": fusion_result["scores"],
                        "modalities_used": fusion_result["modalities_used"],
                        "modality_emotions": fusion_result["modality_emotions"],
                        "timestamp": asyncio.get_event_loop().time(),
                    }
                )
            )

            # Send transcript + AI response (using fused emotion for prompt)
            text = results.get("text")
            if text and sentiment_result:
                # generate_ai_response is already async (uses aiohttp)
                ai_response = await generate_ai_response(self.consumer.db_session, self.consumer.user_id, text, fused_emotion)
                logger.info(f"🤖 AI RESPONSE (fused={fused_emotion}): '{ai_response}'")

                await self.consumer.send(
                    text_data=json.dumps(
                        {
                            "type": "transcript",
                            "text": text,
                            "sentiment": sentiment_result,
                            "fused_emotion": fused_emotion,
                            "ai_response": ai_response,
                            "timestamp": asyncio.get_event_loop().time(),
                        }
                    )
                )
                logger.info(
                    "✅ Transcript, fused emotion, and AI response sent to frontend"
                )

            # Clean up temp file
            if tmp_path:
                try:
                    os.unlink(tmp_path)
                except Exception:
                    pass

        except Exception as e:
            logger.error(f"❌ Error processing audio: {e}")
        finally:
            self.is_processing = False


class WebRTCConsumer(AsyncWebsocketConsumer):
    """WebRTC consumer that handles peer connections with audio/video processing"""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.pc = None
        self.room_group_name = "webrtc_room"
        # Most recent face emotion received from frontend via EmotionConsumer → channel layer
        self.face_emotion = None
        # Shared fusion service instance
        self.fusion_service = get_emotion_fusion_service()

    async def connect(self):
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        # Subscribe to face emotion broadcasts from EmotionConsumer
        await self.channel_layer.group_add("global_emotions", self.channel_name)
        user = self.scope.get("user")
        if user and user.is_authenticated:
            self.user_id = user.id
        else:
            from django.contrib.auth import get_user_model
            from django.db import connection
            # Find the first valid user in the sync loop
            def get_fallback_user():
                User = get_user_model()
                first_user = User.objects.first()
                return first_user.id if first_user else 1
            
            import asgiref.sync
            self.user_id = await asgiref.sync.sync_to_async(get_fallback_user)()

        self.db_session = await get_or_create_video_session(self.user_id)

        await self.accept()
        logger.info(f"✅ WebRTC Consumer connected: {self.channel_name} - DB Session: {self.db_session.id}")

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
        await self.channel_layer.group_discard("global_emotions", self.channel_name)

        if hasattr(self, "db_session") and self.db_session:
            try:
                await end_session_and_embed_async(self.db_session, self.user_id)
                print(f"✅ Video session {self.db_session.id} summarized and embedded to FAISS.")
            except Exception as e:
                print(f"❌ Failed to summarize video session on disconnect: {e}")

        if self.pc:
            await self.pc.close()
            self.pc = None

        logger.info(f"❌ WebRTC Consumer disconnected: {self.channel_name}")

    async def emotion_update(self, event: dict) -> None:
        """
        Channel layer handler: receives face emotion broadcasts from EmotionConsumer.
        Updates self.face_emotion for the next fusion cycle.
        """
        self.face_emotion = {
            "emotion": event["emotion"],
            "confidence": event[
                "confidence"
            ],  # kept as 0-100; fusion service normalizes
        }
        logger.debug(f"👤 Face emotion updated: {self.face_emotion}")

    async def receive(self, text_data):
        """Handle WebRTC signaling messages"""
        try:
            message = json.loads(text_data)
            msg_type = message.get("type")

            # Handle heartbeat/ping
            if msg_type == "ping":
                await self.send(text_data=json.dumps({"type": "pong"}))
                return

            if msg_type == "offer":
                await self.handle_offer(message)
            elif msg_type == "answer":
                await self.handle_answer(message)
            elif msg_type == "candidate":
                await self.handle_candidate(message)
            else:
                logger.warning(f"⚠️ Unknown message type: {msg_type}")

        except Exception as e:
            logger.error(f"❌ Error in receive: {e}")

    async def handle_offer(self, message):
        """Handle incoming WebRTC offer"""
        logger.info("📥 Received WebRTC offer")

        # Close old connection if it exists (reconnection case)
        if self.pc:
            logger.info("🔄 Closing existing peer connection for reconnection")
            try:
                await self.pc.close()
            except Exception as e:
                logger.warning(f"⚠️ Error closing old peer connection: {e}")
            self.pc = None

        # Create new peer connection
        if True:
            # Use empty ICE servers for localhost connections (host candidates only)
            from aiortc import RTCConfiguration

            config = RTCConfiguration(iceServers=[])
            self.pc = RTCPeerConnection(configuration=config)

            # Handle incoming tracks
            @self.pc.on("track")
            async def on_track(track):
                logger.info(f"📥 Received {track.kind} track (ID: {track.id})")

                if track.kind == "audio":
                    logger.info(
                        "🎤 Setting up audio processor for incoming audio track"
                    )
                    # Wrap audio track with processor
                    audio_processor = AudioProcessor(track, self)
                    logger.info("✅ AudioProcessor created and ready to receive frames")

                    # Start consuming audio frames
                    asyncio.create_task(self._consume_audio_track(audio_processor))

                elif track.kind == "video":
                    logger.info("📹 Video track received (not processing)")

            # Handle ICE connection state
            @self.pc.on("connectionstatechange")
            async def on_connectionstatechange():
                logger.info(f"🔄 Connection state: {self.pc.connectionState}")

            @self.pc.on("iceconnectionstatechange")
            async def on_iceconnectionstatechange():
                logger.info(f"🧊 ICE connection state: {self.pc.iceConnectionState}")

        # Set remote description
        offer = RTCSessionDescription(
            sdp=message["offer"]["sdp"], type=message["offer"]["type"]
        )
        await self.pc.setRemoteDescription(offer)

        # Create answer
        answer = await self.pc.createAnswer()
        await self.pc.setLocalDescription(answer)

        # Send answer back
        await self.send(
            text_data=json.dumps(
                {
                    "type": "answer",
                    "answer": {
                        "sdp": self.pc.localDescription.sdp,
                        "type": self.pc.localDescription.type,
                    },
                }
            )
        )

        logger.info("📤 Sent WebRTC answer")

    async def _consume_audio_track(self, audio_processor):
        """Continuously consume audio frames from the processor"""
        logger.info("🎧 Starting to consume audio frames...")
        try:
            while True:
                frame = await audio_processor.recv()
                # Frame is already being buffered in AudioProcessor.recv()
        except MediaStreamError:
            logger.info("🎤 Audio track ended normally (MediaStreamError)")
        except Exception as e:
            logger.error(f"❌ Error consuming audio track: {e}")
        finally:
            logger.info("🎧 Audio consumption stopped, notifying client")
            try:
                await self.send(
                    text_data=json.dumps(
                        {"type": "track_ended", "message": "Audio track ended"}
                    )
                )
            except Exception:
                pass

    async def handle_answer(self, message):
        """Handle incoming WebRTC answer"""
        logger.info("📥 Received WebRTC answer")

        answer = RTCSessionDescription(
            sdp=message["answer"]["sdp"], type=message["answer"]["type"]
        )
        await self.pc.setRemoteDescription(answer)

    async def handle_candidate(self, message):
        """Handle incoming ICE candidate"""
        if not self.pc:
            logger.warning("⚠️ Received ICE candidate but no peer connection")
            return

        candidate_data = message.get("candidate")
        if candidate_data:
            try:
                # aiortc uses candidate_from_sdp internally
                # We need to manually parse the SDP candidate string
                sdp_line = candidate_data.get("candidate", "")
                if not sdp_line:
                    return

                # Parse candidate fields from the SDP line
                # Format: "candidate:foundation component protocol priority ip port typ type ..."
                parts = sdp_line.split()
                if len(parts) < 8:
                    logger.warning(f"⚠️ Invalid candidate format: {sdp_line}")
                    return

                # Extract candidate properties
                foundation = parts[0].split(":")[1]
                component = int(parts[1])
                protocol = parts[2].lower()
                priority = int(parts[3])
                ip = parts[4]
                port = int(parts[5])
                typ = parts[7]

                # Create RTCIceCandidate manually
                candidate = RTCIceCandidate(
                    component=component,
                    foundation=foundation,
                    ip=ip,
                    port=port,
                    priority=priority,
                    protocol=protocol,
                    type=typ,
                    sdpMid=candidate_data.get("sdpMid"),
                    sdpMLineIndex=candidate_data.get("sdpMLineIndex"),
                )

                await self.pc.addIceCandidate(candidate)
                logger.info(f"🧊 Added ICE candidate: {typ} {ip}:{port}")
            except Exception as e:
                logger.error(f"❌ Error adding ICE candidate: {e}")
                logger.debug(f"Candidate SDP: {candidate_data.get('candidate', 'N/A')}")

    async def webrtc_message(self, event):
        """Relay WebRTC messages to client"""
        await self.send(text_data=json.dumps(event["message"]))
