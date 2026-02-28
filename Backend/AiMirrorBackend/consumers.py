import json
import asyncio
import os
import tempfile
import base64
from io import BytesIO
from channels.generic.websocket import AsyncWebsocketConsumer
from pydub import AudioSegment
from openai import OpenAI
from .audio_emotion_analyzer import get_audio_emotion_analyzer

# Voice Activity Detection Configuration
VAD_SILENCE_THRESHOLD = 0.8  # seconds of silence before processing


class EmotionConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        # No room_name needed — use a fixed group or per-user later
        self.room_group_name = "global_emotions"  # or "emotions"

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

        print(f"Emotion WebSocket connected: {self.channel_name}")

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
            msg_type = data.get("type")

            # Handle heartbeat/ping
            if msg_type == "ping":
                await self.send(text_data=json.dumps({"type": "pong"}))
                return

            emotion = data.get("emotion")
            confidence = data.get("confidence", 0)
            print(f"Detected emotion: {emotion} ({confidence}%)")
            # Optionally broadcast to group
            # await self.channel_layer.group_send(...)
        except Exception as e:
            print(f"Error in emotion receive: {e}")


class SignallingConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.room_group_name = "room1"
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()
        print(f"✅ Signalling WebSocket connected: {self.channel_name}")

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
        print(f"❌ Signalling WebSocket disconnected: {self.channel_name}")

    async def receive(self, text_data):
        msg = json.loads(text_data)
        msg_type = msg.get("type")

        # Handle heartbeat/ping
        if msg_type == "ping":
            await self.send(text_data=json.dumps({"type": "pong"}))
            return

        # Log signaling messages
        if msg_type == "offer":
            print(f"📥 Received OFFER from client")
            if "sdp" in msg.get("offer", {}):
                sdp = msg["offer"]["sdp"]
                # Check if audio is in the SDP
                if "m=audio" in sdp:
                    print("   ✅ Audio track detected in offer!")
                else:
                    print("   ⚠️ No audio track in offer")
        elif msg_type == "answer":
            print(f"📤 Received ANSWER from client")
        elif msg_type == "candidate":
            print(f"🧊 Received ICE candidate")

        # Relay signalling messages
        await self.channel_layer.group_send(
            self.room_group_name, {"type": "signal.message", "message": msg}
        )

    async def signal_message(self, event):
        await self.send(text_data=json.dumps(event["message"]))


class VoiceCallConsumer(AsyncWebsocketConsumer):

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        self.audio_data_buffer = []
        self.conversation_history = []
        self.video_frame_base64 = None
        self.last_audio_time = None
        self.vad_task = None

        # OpenAI client
        self.client = OpenAI()

    async def connect(self):
        self.room_name = self.scope["url_route"]["kwargs"].get("room_name", "default")
        self.room_group_name = "chat_%s" % self.room_name
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

        print(f"✅ WebSocket Connected: {self.channel_name}")
        await self.send_text_message("AI Status: Connected. Please speak to me!")

    async def receive(self, text_data=None, bytes_data=None):
        """Handle incoming WebSocket messages"""

        # Handle JSON messages (audio_data, video_frame, etc.)
        if text_data:
            try:
                data = json.loads(text_data)
                msg_type = data.get("type")

                if msg_type == "audio_data":
                    # Decode base64 audio and add to buffer
                    audio_base64 = data.get("audio")
                    timestamp = data.get("timestamp", "unknown")

                    if audio_base64:
                        audio_bytes = base64.b64decode(audio_base64)
                        self.audio_data_buffer.append(audio_bytes)
                        self.last_audio_time = asyncio.get_running_loop().time()

                        print(
                            f"📥 Received audio chunk: {len(audio_bytes)} bytes (Buffer size: {len(self.audio_data_buffer)}) at {timestamp}"
                        )

                        # Send acknowledgment back to frontend
                        await self.send(
                            text_data=json.dumps(
                                {
                                    "type": "audio_received",
                                    "status": "✓ Audio chunk received at backend",
                                    "chunk_size": len(audio_bytes),
                                    "buffer_size": len(self.audio_data_buffer),
                                    "timestamp": timestamp,
                                }
                            )
                        )

                        # ─────── REPLACE THIS ENTIRE SECTION IN receive() ───────
                    # Start/restart VAD monitoring safely
                    if self.vad_task:
                        if not self.vad_task.done():
                            self.vad_task.cancel()  # Cancel any old running task
                        # Let it be garbage collected

                    # Always start fresh
                    self.vad_task = asyncio.create_task(self.monitor_silence())
                    # ─────────────────────────────────────────────────────────────

                elif msg_type == "video_frame":
                    self.video_frame_base64 = data.get("frame")
                    print("📹 Received video frame")

                else:
                    print(f"❓ Unrecognized message type: {msg_type}")

            except json.JSONDecodeError as e:
                print(f"❌ Invalid JSON received: {e}")

        # Handle binary data (if you want to support direct binary in future)
        elif bytes_data:
            self.audio_data_buffer.append(bytes_data)
            self.last_audio_time = asyncio.get_running_loop().time()
            print(f"📥 Received binary audio: {len(bytes_data)} bytes")

            # if not self.vad_task or self.vad_task.done():
            #     self.vad_task = asyncio.create_task(self.monitor_silence())

            # # In receive(), when starting VAD task:
            # if self.vad_task and not self.vad_task.done():
            #     self.vad_task.cancel()
            # self.vad_task = asyncio.create_task(self.monitor_silence())

    async def monitor_silence(self):
        """Monitor for silence to detect end of turn"""
        print(
            f"👂 Starting silence monitoring (VAD threshold: {VAD_SILENCE_THRESHOLD}s)"
        )

        check_count = 0

        while True:
            await asyncio.sleep(0.2)  # Check every 200ms
            check_count += 1

            if not self.audio_data_buffer:
                if check_count % 25 == 0:  # Log every 5 seconds if no data
                    print(f"⏳ Waiting for audio input...")
                continue

            # Check if silence threshold exceeded
            current_time = asyncio.get_running_loop().time()
            time_since_last = (
                current_time - self.last_audio_time if self.last_audio_time else 0
            )

            if check_count % 5 == 0:  # Log every 1 second
                print(
                    f"⏳ Buffer={len(self.audio_data_buffer)} chunks, Silence={time_since_last:.2f}s"
                )

            if self.last_audio_time and time_since_last > VAD_SILENCE_THRESHOLD:
                # Silence detected - process accumulated audio
                print(f"\n✅ SILENCE DETECTED ({time_since_last:.2f}s)")
                print(f"📦 Processing {len(self.audio_data_buffer)} audio chunks")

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
        audio_chunks = list(self.audio_data_buffer)
        self.audio_data_buffer.clear()
        self.last_audio_time = None

        # Restart VAD monitoring immediately for next utterance
        if not self.vad_task or self.vad_task.done():
            self.vad_task = asyncio.create_task(self.monitor_silence())
            print("✅ VAD monitoring restarted for next utterance")

        try:
            # 1) Speech-to-Text (FAST - shows immediately)
            print("\n📍 STEP 1: Speech-to-Text (Whisper API)")
            print("-" * 40)
            transcript = await self._perform_stt(audio_chunks)

            if not transcript or transcript == "..." or transcript == "STT FAILED":
                print("⚠️ No valid speech detected, skipping turn")
                return

            # Send transcript to client IMMEDIATELY
            print(f"\n✅ TRANSCRIPT READY")
            print(f"   Text: '{transcript}'")
            print(f"   Sending to frontend...")
            # Send as structured data for better frontend handling
            await self.send(
                text_data=json.dumps(
                    {
                        "type": "transcript",
                        "text": transcript,
                        "timestamp": asyncio.get_running_loop().time(),
                    }
                )
            )
            print(f"   ✓ Sent to frontend")

            # 1.5) Voice Emotion Detection (NEW!)
            print("\n📍 STEP 1.5: Voice Emotion Analysis")
            print("-" * 40)
            voice_emotion = await self._analyze_voice_emotion(audio_chunks)
            if voice_emotion:
                print(f"\n✅ VOICE EMOTION DETECTED")
                print(
                    f"   Emotion: {voice_emotion['emotion']} (confidence: {voice_emotion['confidence']:.2%})"
                )
                print(
                    f"   Features: Pitch={voice_emotion['features']['pitch_mean']:.1f}Hz, "
                    f"Energy={voice_emotion['features']['energy_mean']:.3f}"
                )
                # Send voice emotion to frontend
                await self.send(
                    text_data=json.dumps(
                        {
                            "type": "voice_emotion",
                            "emotion": voice_emotion["emotion"],
                            "confidence": voice_emotion["confidence"],
                            "features": voice_emotion["features"],
                            "timestamp": asyncio.get_running_loop().time(),
                        }
                    )
                )
                print(f"   ✓ Voice emotion sent to frontend")

            # 2) LLM Response (runs in background, doesn't block next transcript)
            print("\n📍 STEP 2: Generate AI Response (GPT-4o API)")
            print("-" * 40)
            ai_response = await self._generate_llm_response(transcript)
            print(f"\n✅ AI RESPONSE READY")
            print(f"   Text: '{ai_response}'")

            # 3) Text-to-Speech (runs in background)
            print("\n📍 STEP 3: Text-to-Speech (OpenAI TTS API)")
            print("-" * 40)
            await self._perform_tts(ai_response)
            print(f"   ✓ Audio sent to frontend")

        except Exception as e:
            print(f"\n❌ ERROR in audio processing pipeline: {e}")
            import traceback

            traceback.print_exc()
            await self.send_text_message("AI Status: Error processing audio")

        finally:
            print("\n" + "=" * 60)
            print("🎙️ TURN COMPLETE")
            print("=" * 60 + "\n")

    async def _perform_stt(self, audio_chunks):
        """Convert speech to text using Whisper API"""
        if not audio_chunks:
            print("⚠️ No audio chunks to process")
            return "..."

        # Combine all audio chunks
        full_audio_blob = b"".join(audio_chunks)
        print(f"📊 Combined audio size: {len(full_audio_blob)} bytes")

        temp_file_path = None

        try:
            # Load WAV data using pydub
            audio = AudioSegment.from_file(BytesIO(full_audio_blob), format="wav")
            audio_duration_ms = len(audio)
            print(
                f"🎵 Audio duration: {audio_duration_ms}ms ({audio_duration_ms/1000:.2f}s)"
            )

            # Check if audio is too short
            if audio_duration_ms < 100:  # Less than 100ms
                print("⚠️ Audio too short, skipping")
                return "..."

            # ===== AUDIO PREPROCESSING FOR BETTER ACCURACY =====
            # 1. Normalize volume (boost quiet audio, reduce loud audio)
            target_dBFS = -20.0  # Target loudness level
            change_in_dBFS = target_dBFS - audio.dBFS
            print(f"📊 Original audio level: {audio.dBFS:.2f} dBFS")
            print(f"🔧 Applying gain adjustment: {change_in_dBFS:.2f} dB")
            audio = audio.apply_gain(change_in_dBFS)
            print(f"✅ Normalized audio level: {audio.dBFS:.2f} dBFS")

            # 2. Remove leading/trailing silence for better processing
            audio = audio.strip_silence(
                silence_len=100,  # Minimum silence length (ms)
                silence_thresh=-40,  # Silence threshold (dBFS)
                padding=100,  # Keep 100ms padding on edges
            )
            print(f"✂️ After silence trimming: {len(audio)}ms")

            # 3. Ensure mono channel for consistency
            if audio.channels > 1:
                audio = audio.set_channels(1)
                print("🎵 Converted to mono channel")

            # Export to temporary MP3 file for Whisper
            with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
                audio.export(tmp.name, format="mp3")
                temp_file_path = tmp.name
                print(f"💾 Exported to temp file: {temp_file_path}")

            # Transcribe using OpenAI Whisper (run in thread to avoid blocking)
            def transcribe_sync():
                with open(temp_file_path, "rb") as audio_file:
                    response = self.client.audio.transcriptions.create(
                        model="whisper-1",
                        file=audio_file,
                        response_format="verbose_json",  # Get confidence scores
                        temperature=0.0,  # More deterministic (better for accents)
                        # Removed language parameter to auto-detect (better for accents)
                        prompt="This is a conversation with an AI mental health assistant. The user may be expressing emotions like sadness, depression, anxiety, or stress.",  # Context for better accuracy
                    )
                    # Extract text and confidence
                    transcript_text = (
                        response.text if hasattr(response, "text") else str(response)
                    )
                    return transcript_text

            print("🔄 Calling OpenAI Whisper API...")
            transcript = await asyncio.to_thread(transcribe_sync)

            # Clean and validate transcript
            transcript = transcript.strip() if transcript else "..."
            print(f"📝 Whisper returned: '{transcript}'")

            return transcript

        except Exception as e:
            print(f"❌ STT Error: {e}")
            import traceback

            traceback.print_exc()
            return "STT FAILED"

        finally:
            # Clean up temp file
            if temp_file_path and os.path.exists(temp_file_path):
                try:
                    os.remove(temp_file_path)
                    print(f"🗑️ Cleaned up temp file")
                except Exception as e:
                    print(f"⚠️ Error removing temp file: {e}")

    async def _generate_llm_response(self, transcript):
        """Generate AI response using GPT"""
        # Add user message to history
        self.conversation_history.append({"role": "user", "content": transcript})

        # Keep conversation history manageable (last 20 messages)
        if len(self.conversation_history) > 20:
            self.conversation_history = self.conversation_history[-20:]

        system_prompt = {
            "role": "system",
            "content": (
                "You are Zoe, a warm, natural conversational AI assistant. "
                "Keep responses concise and human-like (2-3 sentences max). "
                "No markdown formatting. Be friendly and engaging."
            ),
        }

        messages = [system_prompt] + self.conversation_history

        def generate_sync():
            response = self.client.chat.completions.create(
                model="gpt-4o",
                messages=messages,
                temperature=0.7,
                max_tokens=150,  # Keep responses short
            )
            return response.choices[0].message.content

        try:
            print("🔄 Calling OpenAI GPT API...")
            ai_text = await asyncio.to_thread(generate_sync)
            self.conversation_history.append({"role": "assistant", "content": ai_text})
            return ai_text

        except Exception as e:
            print(f"❌ LLM Error: {e}")
            import traceback

            traceback.print_exc()
            return "I'm having trouble thinking right now. Could you repeat that?"

    async def _perform_tts(self, response_text):
        """Convert text to speech and send to client"""
        # Send text response first
        await self.send_text_message(f"AI: {response_text}")

        def tts_sync():
            response = self.client.audio.speech.create(
                model="tts-1", voice="alloy", input=response_text, response_format="mp3"
            )
            return response.read()

        try:
            print("🔄 Calling OpenAI TTS API...")
            audio_bytes = await asyncio.to_thread(tts_sync)

            # Validate audio data
            if not audio_bytes or len(audio_bytes) < 10:
                print(f"⚠️ Empty or invalid audio response from OpenAI")
                await self.send_text_message("AI Status: Empty audio received")
                return

            # Check for valid MP3 header
            header = audio_bytes[:3]
            is_valid_mp3 = header == b"ID3" or (
                audio_bytes[0] == 0xFF and (audio_bytes[1] & 0xE0) == 0xE0
            )

            if not is_valid_mp3:
                print(f"⚠️ Invalid MP3 header: {header.hex()}")
                print(f"First 20 bytes: {audio_bytes[:20].hex()}")
            else:
                print(f"✅ Valid MP3 generated: {len(audio_bytes)} bytes")

            # Send complete audio file as base64
            base64_audio = base64.b64encode(audio_bytes).decode("utf-8")

            await self.send(
                text_data=json.dumps(
                    {"type": "tts_audio", "audio": base64_audio, "complete": True}
                )
            )

            print(
                f"📤 TTS sent: {len(audio_bytes)} bytes → {len(base64_audio)} base64 chars"
            )

        except Exception as e:
            print(f"❌ TTS Error: {e}")
            import traceback

            traceback.print_exc()
            await self.send_text_message("AI Status: Error generating speech")

    async def _analyze_voice_emotion(self, audio_chunks):
        """
        Analyze voice emotion from audio chunks using acoustic features

        Args:
            audio_chunks: List of audio byte chunks

        Returns:
            Dictionary with emotion analysis results or None
        """
        if not audio_chunks:
            print("⚠️  No audio chunks for emotion analysis")
            return None

        try:
            # Combine audio chunks
            full_audio_blob = b"".join(audio_chunks)
            print(f"🎵 Analyzing {len(full_audio_blob)} bytes of audio for emotion...")

            # Get emotion analyzer
            analyzer = get_audio_emotion_analyzer()

            # Analyze audio in thread to avoid blocking
            result = await asyncio.to_thread(analyzer.analyze_audio, full_audio_blob)

            if result.get("error"):
                print(f"⚠️  Emotion analysis warning: {result['error']}")
                return None

            return result

        except Exception as e:
            print(f"❌ Voice emotion analysis error: {e}")
            import traceback

            traceback.print_exc()
            return None

    async def send_text_message(self, message):
        """Send text message to client"""
        await self.send(
            text_data=json.dumps({"type": "ai_response", "message": message})
        )

    async def disconnect(self, close_code):
        """Handle WebSocket disconnection"""
        print(f"❌ WebSocket Disconnected: {self.channel_name} (code: {close_code})")

        # Cancel VAD task if running
        if self.vad_task and not self.vad_task.done():
            self.vad_task.cancel()
            print("🛑 Cancelled VAD monitoring task")

        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
