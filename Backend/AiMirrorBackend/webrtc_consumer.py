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
from aiortc.contrib.media import MediaRecorder, MediaPlayer
from channels.generic.websocket import AsyncWebsocketConsumer
import av
import numpy as np
import tempfile
import os
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import torch
import aiohttp
from django.conf import settings
from .audio_emotion_analyzer import get_audio_emotion_analyzer

logger = logging.getLogger(__name__)

# Load RoBERTa sentiment analysis model
try:
    tokenizer = AutoTokenizer.from_pretrained("chrafay/my-roberta-model")
    sentiment_model = AutoModelForSequenceClassification.from_pretrained(
        "chrafay/my-roberta-model"
    )
    sentiment_model.eval()  # Set to evaluation mode
    logger.info("✅ RoBERTa sentiment model loaded successfully")
except Exception as e:
    tokenizer = None
    sentiment_model = None
    logger.error(f"❌ Failed to load RoBERTa model: {e}")


def analyze_sentiment(text):
    """Analyze sentiment of text using RoBERTa model"""
    if not tokenizer or not sentiment_model:
        return {"error": "Model not loaded"}

    try:
        # Tokenize input
        inputs = tokenizer(
            text, return_tensors="pt", truncation=True, max_length=512, padding=True
        )

        # Get prediction
        with torch.no_grad():
            outputs = sentiment_model(**inputs)
            logits = outputs.logits
            probabilities = torch.nn.functional.softmax(logits, dim=-1)
            predicted_class = torch.argmax(probabilities, dim=-1).item()
            confidence = probabilities[0][predicted_class].item()

        # GoEmotions label mapping (28 emotions)
        GOEMOTIONS_LABELS = {
            0: "admiration",
            1: "amusement",
            2: "anger",
            3: "annoyance",
            4: "approval",
            5: "caring",
            6: "confusion",
            7: "curiosity",
            8: "desire",
            9: "disappointment",
            10: "disapproval",
            11: "disgust",
            12: "embarrassment",
            13: "excitement",
            14: "fear",
            15: "gratitude",
            16: "grief",
            17: "joy",
            18: "love",
            19: "nervousness",
            20: "optimism",
            21: "pride",
            22: "realization",
            23: "relief",
            24: "remorse",
            25: "sadness",
            26: "surprise",
            27: "neutral",
        }

        emotion_label = GOEMOTIONS_LABELS.get(
            predicted_class, f"unknown_{predicted_class}"
        )

        return {
            "emotion": emotion_label,
            "confidence": round(confidence * 100, 2),
            "class_id": predicted_class,
        }
    except Exception as e:
        logger.error(f"❌ Sentiment analysis error: {e}")
        return {"error": str(e)}


async def generate_ai_response(user_text, emotion):
    """Generate AI response using OpenRouter API with DeepSeek model"""
    try:
        API_KEY = settings.OPENROUTER_API_KEY

        # Create emotion-aware system prompt
        emotion_prompts = {
            "joy": "You are an empathetic AI therapist. The user is feeling joyful. Respond warmly and encourage them to share more about what's making them happy. Keep it brief (2-3 sentences).",
            "sadness": "You are an empathetic AI therapist. The user is feeling sad. Respond with compassion and validation. Let them know they're not alone. Keep it brief (2-3 sentences).",
            "anger": "You are an empathetic AI therapist. The user is feeling angry or frustrated. Validate their feelings and help them process the anger constructively. Keep it brief (2-3 sentences).",
            "fear": "You are an empathetic AI therapist. The user is feeling anxious or fearful. Provide reassurance and support. Help them feel safe. Keep it brief (2-3 sentences).",
            "love": "You are an empathetic AI therapist. The user is expressing love or affection. Respond warmly and encourage them to embrace these positive feelings. Keep it brief (2-3 sentences).",
            "surprise": "You are an empathetic AI therapist. The user is surprised. Help them process this unexpected moment. Keep it brief (2-3 sentences).",
            "neutral": "You are an empathetic AI therapist. Respond supportively and ask how you can help. Keep it brief (2-3 sentences).",
        }

        system_prompt = emotion_prompts.get(emotion, emotion_prompts["neutral"])

        logger.info(f"🤖 Generating AI response for emotion: {emotion}")

        async with aiohttp.ClientSession() as session:
            payload = {
                "model": "deepseek/deepseek-r1",
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_text},
                ],
            }

            headers = {
                "Authorization": f"Bearer {API_KEY}",
                "Content-Type": "application/json",
                "X-Title": "AI-Mirror-App",
            }

            async with session.post(
                "https://openrouter.ai/api/v1/chat/completions",
                headers=headers,
                json=payload,
                timeout=aiohttp.ClientTimeout(total=10),
            ) as response:
                if response.status == 200:
                    data = await response.json()
                    ai_text = data["choices"][0]["message"]["content"]
                    # Strip DeepSeek R1 <think>...</think> reasoning tags
                    ai_text = re.sub(
                        r"<think>.*?</think>", "", ai_text, flags=re.DOTALL
                    ).strip()
                    logger.info(f"✅ AI RESPONSE: '{ai_text}'")
                    return ai_text
                else:
                    error_text = await response.text()
                    logger.error(
                        f"❌ OpenRouter API error {response.status}: {error_text}"
                    )
                    return "I'm here to support you. Tell me more about how you're feeling."

    except asyncio.TimeoutError:
        logger.error("⏱️ OpenRouter API timeout")
        return "I understand. Take your time and share what's on your mind."
    except Exception as e:
        logger.error(f"❌ AI response error: {type(e).__name__} - {e}")
        return "I'm here to listen. Could you tell me more about how you're feeling?"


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

            # Save to temporary WAV file
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_file:
                tmp_path = tmp_file.name
                output = av.open(tmp_path, mode="w")
                # Use 16kHz sample rate for better speech recognition (Google's preferred format)
                stream = output.add_stream("pcm_s16le", rate=16000, layout="mono")

                for frame in audio_frames:
                    for packet in stream.encode(frame):
                        output.mux(packet)

                for packet in stream.encode():
                    output.mux(packet)

                output.close()

                # Log audio file info
                import wave

                with wave.open(tmp_path, "rb") as wf:
                    duration = wf.getnframes() / float(wf.getframerate())
                    logger.info(
                        f"✅ Audio captured: {duration:.2f}s, {len(audio_frames)} frames"
                    )

                # VOICE EMOTION DETECTION - Analyze audio features
                try:
                    # Read audio file for emotion analysis
                    with open(tmp_path, "rb") as audio_file:
                        audio_bytes = audio_file.read()

                    if len(audio_bytes) < 100:
                        logger.warning("⚠️ Audio file too small for emotion analysis")
                    else:
                        # Get emotion analyzer and analyze audio
                        emotion_analyzer = get_audio_emotion_analyzer()
                        voice_emotion_result = emotion_analyzer.analyze_audio(
                            audio_bytes
                        )
                        logger.info(f"🎤 VOICE EMOTION: {voice_emotion_result}")

                        # Send voice emotion to frontend immediately
                        if voice_emotion_result and not voice_emotion_result.get(
                            "error"
                        ):
                            await self.consumer.send(
                                text_data=json.dumps(
                                    {
                                        "type": "voice_emotion",
                                        "emotion": voice_emotion_result.get(
                                            "emotion", "neutral"
                                        ),
                                        "confidence": voice_emotion_result.get(
                                            "confidence", 0.0
                                        ),
                                        "features": voice_emotion_result.get(
                                            "features", {}
                                        ),
                                        "timestamp": asyncio.get_event_loop().time(),
                                    }
                                )
                            )
                        else:
                            logger.warning(
                                f"⚠️ Voice emotion returned error: {voice_emotion_result}"
                            )
                except Exception as e:
                    import traceback

                    logger.error(
                        f"❌ Voice emotion analysis error: {e}\n{traceback.format_exc()}"
                    )

                # Use Google Speech Recognition (free, no API key needed)
                try:
                    import speech_recognition as sr

                    recognizer = sr.Recognizer()
                    # Optimized settings for better accuracy
                    recognizer.energy_threshold = (
                        300  # Higher threshold for clearer speech detection
                    )
                    recognizer.dynamic_energy_threshold = (
                        True  # Enable auto-adjustment for varying speech
                    )
                    recognizer.pause_threshold = (
                        0.8  # Allow pauses within long sentences
                    )

                    with sr.AudioFile(tmp_path) as source:
                        # Better ambient noise adjustment for cleaner audio
                        recognizer.adjust_for_ambient_noise(source, duration=0.5)
                        audio_data = recognizer.record(source)
                        # Use language hint and prefer alternatives for better accuracy
                        result = recognizer.recognize_google(
                            audio_data, language="en-US", show_all=True
                        )

                        # Get the best transcript from alternatives
                        if result and "alternative" in result:
                            text = result["alternative"][0]["transcript"]
                            confidence = result["alternative"][0].get("confidence", 0)
                            logger.info(
                                f"🗣️ TRANSCRIBED TEXT: '{text}' (confidence: {confidence:.2f})"
                            )
                        else:
                            text = recognizer.recognize_google(
                                audio_data, language="en-US", show_all=False
                            )
                        logger.info(f"🗣️ TRANSCRIBED TEXT: '{text}'")

                        # Analyze sentiment using RoBERTa model
                        sentiment_result = analyze_sentiment(text)
                        logger.info(f"😊 SENTIMENT: {sentiment_result}")

                        # Generate AI response
                        emotion = sentiment_result.get("emotion", "neutral")
                        ai_response = await generate_ai_response(text, emotion)
                        logger.info(f"🤖 AI RESPONSE GENERATED: '{ai_response}'")

                        # Send transcript, sentiment, and AI response back to frontend
                        await self.consumer.send(
                            text_data=json.dumps(
                                {
                                    "type": "transcript",
                                    "text": text,
                                    "sentiment": sentiment_result,
                                    "ai_response": ai_response,
                                    "timestamp": asyncio.get_event_loop().time(),
                                }
                            )
                        )
                        logger.info(
                            "✅ Transcript, sentiment, and AI response sent to frontend"
                        )

                except sr.UnknownValueError:
                    logger.warning(
                        "⚠️ Speech recognition could not understand audio (possibly silence or too quiet)"
                    )
                except sr.RequestError as e:
                    logger.error(
                        f"❌ Could not request results from Google Speech Recognition service; {e}"
                    )
                except ImportError:
                    logger.warning(
                        "⚠️ SpeechRecognition not installed. Run: pip install SpeechRecognition"
                    )
                except Exception as e:
                    logger.warning(f"⚠️ Speech recognition error: {e}")

                # Clean up temp file
                try:
                    os.unlink(tmp_path)
                except:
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

    async def connect(self):
        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()
        logger.info(f"✅ WebRTC Consumer connected: {self.channel_name}")

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.room_group_name, self.channel_name)

        if self.pc:
            await self.pc.close()
            self.pc = None

        logger.info(f"❌ WebRTC Consumer disconnected: {self.channel_name}")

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

        # Create peer connection if not exists
        if not self.pc:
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
        except Exception as e:
            logger.error(f"❌ Error consuming audio track: {e}")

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
