# """
# WebRTC Consumer for Video Call with Sentiment Analysis
# Handles video call WebSocket connections with real-time sentiment analysis and AI responses.
# Uses RoBERTa model for emotion detection and DeepSeek for conversation.
# """

# from typing import Optional, Dict, Any
# import json
# import asyncio
# import logging
# import re
# import time
# from urllib import response

# from aiortc import (
#     RTCPeerConnection,
#     RTCSessionDescription,
#     RTCIceCandidate,
#     MediaStreamTrack,
# )
# from aiortc.mediastreams import MediaStreamError
# from aiortc.contrib.media import MediaRecorder, MediaPlayer
# from channels.generic.websocket import AsyncWebsocketConsumer
# import av
# import numpy as np
# import tempfile
# import os
# from openai import AsyncOpenAI
# from django.conf import settings

# from common.services.audio_emotion_analyzer import get_audio_emotion_analyzer
# from common.utils.prompts import (
#     FUSED_EMOTION_PROMPTS,
#     VIDEO_CALL_DEFAULT_RESPONSE,
#     VIDEO_CALL_TIMEOUT_RESPONSE,
#     VIDEO_CALL_ERROR_RESPONSE,
# )
# from EmotionFusion.services.emotion_fusion_service import get_emotion_fusion_service
# from EmotionFusion.services.text_emotion_service import analyze_text_emotion
# from common.utils.constants import (
#     WEBRTC_SILENCE_THRESHOLD_SECONDS,
#     WEBRTC_SILENCE_CHECK_INTERVAL_MS,
#     WEBRTC_MIN_FRAMES_BEFORE_PROCESSING,
#     WEBRTC_MAX_BUFFER_FRAMES,
# )
# from common.utils.logging_config import webrtc_logger as logger

# from common.services.memory_pipeline import (
#     save_message_async,
#     get_last_messages_async,
#     should_trigger_rag_async,
#     retrieve_memories_async,
#     end_session_and_embed_async,
# )
# from textProcessing.models import Session
# from asgiref.sync import sync_to_async


# @sync_to_async
# def get_or_create_video_session(user_id):
#     return Session.objects.create(user_id=user_id, session_type="video")


# # NOTE: SentimentModelLoader, GOEMOTIONS_LABELS and analyze_sentiment have been
# # moved to EmotionFusion/services/text_emotion_service.py.
# # Use analyze_text_emotion() imported above.


# async def generate_ai_response(
#     session, user_id: int, user_text: str, emotion: str
# ) -> Dict[str, Any]:
#     """
#     Generate AI response using OpenRouter API with DeepSeek model.

#     Args:
#         session: DB Session
#         user_id: User ID
#         user_text: User's input text
#         emotion: Detected emotion

#     Returns:
#         AI-generated response text
#     """
#     try:
#         # Save user message to database
#         await save_message_async(
#             session=session,
#             user_id=user_id,
#             role="user",
#             content=user_text,
#             emotion={"primary": emotion, "scores": {emotion: 1.0}},
#             input_type="video",
#         )

#         history_msgs = await get_last_messages_async(str(session.id), limit=10)
#         rag_used = await should_trigger_rag_async(
#             user_text, {"primary": emotion, "scores": {emotion: 1.0}}, history_msgs
#         )

#         memory_context = ""
#         if rag_used:
#             memories = await retrieve_memories_async(
#                 user_id=user_id, text=user_text, emotion={"primary": emotion}, k=3
#             )
#             if memories:
#                 memory_str = "\n".join([f"- {m['summary']}" for m in memories])
#                 memory_context = f"\n\nContext from past sessions:\n{memory_str}"

#         # Trim history
#         trimmed_history = [{"role": m.role, "content": m.content} for m in history_msgs]

#         # Get fused-emotion-aware system prompt (uses 7 common emotions)
#         system_prompt = FUSED_EMOTION_PROMPTS.get(
#             emotion, FUSED_EMOTION_PROMPTS["neutral"]
#         )
#         if memory_context:
#             system_prompt += memory_context

#         logger.info(f"Generating AI response for emotion: {emotion}")

#         client = AsyncOpenAI(
#             api_key=settings.OPENROUTER_API_KEY,
#             base_url="https://openrouter.ai/api/v1",
#         )

#         messages = [{"role": "system", "content": system_prompt}] + trimmed_history

#         response = await asyncio.wait_for(
#             client.chat.completions.create(
#                 model="deepseek/deepseek-chat",
#                 messages=messages,
#                 max_tokens=150,
#                 temperature=0.7,
#                 extra_headers={
#                     "HTTP-Referer": "https://ai-mirror.app",
#                     "X-Title": "AI-Mirror-App",
#                 },
#             ),
#             timeout=20,
#         )

#         ai_text = response.choices[0].message.content.strip()
#         logger.info(f"AI RESPONSE: '{ai_text}'")
#         print(f"🎉 AI RESPONSE: '{ai_text}'")

#         # Save assistant message
#         await save_message_async(
#             session=session,
#             user_id=user_id,
#             role="assistant",
#             content=ai_text,
#             rag_used=rag_used,
#             input_type="video",
#         )

#         return {"text": ai_text, "rag_used": rag_used}

#     except asyncio.TimeoutError:
#         logger.error("OpenRouter API timeout")
#         print("❌❌❌ OpenRouter API TIMED OUT")
#         return {"text": VIDEO_CALL_TIMEOUT_RESPONSE, "rag_used": False}
#     except Exception as e:
#         logger.error(f"AI response error: {type(e).__name__} - {e}", exc_info=True)
#         print(f"❌❌❌ OpenRouter API EXCEPTION: {type(e).__name__} - {e}")
#         return {"text": VIDEO_CALL_ERROR_RESPONSE, "rag_used": False}


# class AudioProcessor(MediaStreamTrack):
#     """Custom audio track that processes audio and transcribes speech"""

#     kind = "audio"

#     def __init__(self, track, websocket_consumer):
#         super().__init__()
#         self.track = track
#         self.consumer = websocket_consumer
#         self.audio_buffer = []
#         self.last_audio_time = None
#         self.is_processing = False
#         self.frame_count = 0
#         # Use centralized constants to keep voice turn detection consistent
#         # across consumers and avoid hardcoded short-turn splits.
#         self.silence_threshold = WEBRTC_SILENCE_THRESHOLD_SECONDS
#         self.min_frames = WEBRTC_MIN_FRAMES_BEFORE_PROCESSING
#         self.max_frames = WEBRTC_MAX_BUFFER_FRAMES
#         # Grace window prevents short natural pauses from splitting one sentence
#         # into two separate turns while keeping responses fast.
#         self.turn_grace_seconds = 0.35
#         self.pending_process_task = None
#         # Live voice emotion updates while user is speaking (without waiting for
#         # turn-end silence processing).
#         self.live_emit_interval_seconds = 1.2
#         self.live_window_frames = 80
#         self.live_emit_inflight = False
#         self.last_live_emit_at = 0.0
#         self._vad_warned = False
#         self._last_accepted_transcript = ""
#         self._last_accepted_transcript_at = 0.0
#         logger.info(
#             "🎤 AudioProcessor initialized: silence_threshold=%.2fs min_frames=%d max_frames=%d",
#             self.silence_threshold,
#             self.min_frames,
#             self.max_frames,
#         )

#         # def __init__(self, track, websocket_consumer):
#         #     super().__init__()
#         # self.track = track
#         # self.consumer = websocket_consumer
#         # self.audio_buffer = []
#         # self.last_audio_time = None
#         # self.is_processing = False
#         # self.frame_count = 0
#         # self.silence_threshold = (
#         #     1.5  # Increased to 1.5s to allow more natural speech pauses
#         # )
#         # self.min_frames = (
#         #     25  # Increased to 0.5 seconds minimum for better speech capture
#         # )
#         # self.max_frames = 150  # Maximum buffer size (3 seconds)
#         # self._vad_warned = False
#         # self._last_accepted_transcript = ""
#         # self._last_accepted_transcript_at = 0.0
#         # logger.info("🎤 AudioProcessor initialized with adaptive processing")

#         # # Start background task to check for silence
#         # # asyncio.create_task(self._silence_checker())
#         # # Start background task to check for silence
#         # # asyncio.create_task(self._silence_checker())

#     async def start_silence_checker(self):
#         asyncio.create_task(self._silence_checker())

#     async def _silence_checker(self):

#         logger.info("Silence checker started")
#         """Background task to check for silence and trigger processing"""
#         while True:
#             logger.debug(
#                 "Silence checker loop: buffer=%d, is_processing=%s, last_audio_time=%s",
#                 len(self.audio_buffer),
#                 self.is_processing,
#                 self.last_audio_time,
#             )
#             await asyncio.sleep(WEBRTC_SILENCE_CHECK_INTERVAL_MS / 1000.0)

#             # Diagnostic logging for condition checks
#             if self.is_processing:
#                 logger.debug("[DIAG] Not processing: is_processing is True")
#             if not self.last_audio_time:
#                 logger.debug("[DIAG] Not processing: last_audio_time is None")
#             if len(self.audio_buffer) < self.min_frames:
#                 logger.debug(
#                     f"[DIAG] Not processing: buffer too small ({len(self.audio_buffer)} < {self.min_frames})"
#                 )

#             if (
#                 not self.is_processing
#                 and self.last_audio_time
#                 and len(self.audio_buffer) >= self.min_frames
#             ):
#                 time_since_last_audio = (
#                     asyncio.get_event_loop().time() - self.last_audio_time
#                 )

#                 # If enough silence has passed, process the buffer
#                 if time_since_last_audio >= self.silence_threshold:
#                     logger.info(
#                         "Silence checker: time_since_last_audio=%.2f, buffer=%d",
#                         time_since_last_audio,
#                         len(self.audio_buffer),
#                     )
#                     logger.info(
#                         "🔇 Detected %.2fs silence; scheduling process in %.2fs (buffer=%d)",
#                         time_since_last_audio,
#                         self.turn_grace_seconds,
#                         len(self.audio_buffer),
#                     )
#                     if (
#                         not self.pending_process_task
#                         or self.pending_process_task.done()
#                     ):
#                         self.pending_process_task = asyncio.create_task(
#                             self._process_after_grace()
#                         )

#     async def _process_after_grace(self):
#         """Delay processing slightly so short pauses don't split a single utterance."""
#         try:
#             await asyncio.sleep(self.turn_grace_seconds)

#             if self.is_processing or not self.last_audio_time:
#                 return

#             time_since_last_audio = (
#                 asyncio.get_event_loop().time() - self.last_audio_time
#             )
#             if time_since_last_audio < self.turn_grace_seconds:
#                 # User resumed speaking during grace window.
#                 return

#             if len(self.audio_buffer) < self.min_frames:
#                 return

#             logger.info(
#                 "🚀 Grace window complete; processing %d frames after %.2fs idle",
#                 len(self.audio_buffer),
#                 time_since_last_audio,
#             )
#             asyncio.create_task(self.process_audio())
#         except asyncio.CancelledError:
#             logger.debug("Grace-window processing cancelled due to resumed speech")
#             return

#     async def recv(self):
#         logger.debug(
#             "recv: received audio frame, buffer now %d", len(self.audio_buffer)
#         )
#         """Receive audio frames and buffer them"""
#         frame = await self.track.recv()

#         # If user resumed speaking, cancel any pending end-of-turn processing.
#         if self.pending_process_task and not self.pending_process_task.done():
#             self.pending_process_task.cancel()
#             self.pending_process_task = None

#         # Buffer audio frames
#         self.audio_buffer.append(frame)
#         self.frame_count += 1
#         self.last_audio_time = asyncio.get_event_loop().time()

#         # Emit live voice emotion while speaking so UI updates before turn-end.
#         now = asyncio.get_event_loop().time()
#         if (
#             not self.live_emit_inflight
#             and len(self.audio_buffer) >= self.min_frames
#             and (now - self.last_live_emit_at) >= self.live_emit_interval_seconds
#         ):
#             self.last_live_emit_at = now
#             asyncio.create_task(self._emit_live_voice_emotion())

#         # Log periodically
#         if self.frame_count % 100 == 0:
#             logger.info(
#                 f"📊 Buffered {self.frame_count} audio frames (Buffer: {len(self.audio_buffer)} frames)"
#             )

#         # Force process if buffer gets too large (prevent memory issues)
#         if len(self.audio_buffer) >= self.max_frames and not self.is_processing:
#             logger.info(
#                 f"⚡ Buffer full ({len(self.audio_buffer)} frames), forcing processing"
#             )
#             asyncio.create_task(self.process_audio())

#         return frame

#     async def _emit_live_voice_emotion(self):
#         """Analyze a recent frame window and push live voice emotion updates."""
#         if self.live_emit_inflight:
#             return

#         self.live_emit_inflight = True
#         try:
#             recent_frames = self.audio_buffer[-self.live_window_frames :]
#             if len(recent_frames) < self.min_frames:
#                 return

#             loop = asyncio.get_event_loop()

#             def _analyze_recent(frames):
#                 try:
#                     import tempfile
#                     import av
#                     from common.services.audio_emotion_analyzer import (
#                         get_audio_emotion_analyzer,
#                     )

#                     with tempfile.NamedTemporaryFile(
#                         suffix=".wav", delete=False
#                     ) as tmp_file:
#                         tmp_path = tmp_file.name

#                     output = av.open(tmp_path, mode="w")
#                     stream = output.add_stream("pcm_s16le", rate=16000, layout="mono")
#                     for f in frames:
#                         for packet in stream.encode(f):
#                             output.mux(packet)
#                     for packet in stream.encode():
#                         output.mux(packet)
#                     output.close()

#                     with open(tmp_path, "rb") as fh:
#                         wav_bytes = fh.read()

#                     try:
#                         analyzer = get_audio_emotion_analyzer()
#                         return analyzer.analyze_audio(wav_bytes)
#                     finally:
#                         try:
#                             os.unlink(tmp_path)
#                         except Exception:
#                             pass
#                 except Exception as exc:
#                     logger.debug("Live voice analysis skipped: %s", exc)
#                     return None

#             voice_emotion = await loop.run_in_executor(
#                 None, _analyze_recent, recent_frames
#             )

#             if voice_emotion and not voice_emotion.get("error"):
#                 await self.consumer.send(
#                     text_data=json.dumps(
#                         {
#                             "type": "voice_emotion",
#                             "emotion": voice_emotion.get("emotion", "neutral"),
#                             "confidence": voice_emotion.get("confidence", 0.0),
#                             "features": voice_emotion.get("features", {}),
#                             "timestamp": asyncio.get_event_loop().time(),
#                         }
#                     )
#                 )
#         finally:
#             self.live_emit_inflight = False

#     def _validate_transcript_for_response(self, text: str) -> str:
#         """Return sanitized transcript text if it looks valid, otherwise empty string."""
#         if not text:
#             return ""

#         clean = re.sub(r"\s+", " ", str(text)).strip()
#         if not clean:
#             return ""

#         lowered = clean.lower()
#         blocked_phrases = [
#             "transcribe the following",
#             "this is a conversation with an ai mental health assistant",
#             "the user may be expressing emotions",
#         ]
#         if any(p in lowered for p in blocked_phrases):
#             logger.warning(
#                 "Dropping transcript due to blocked artifact phrase: '%s'", clean
#             )
#             return ""

#         # Keep responses aligned to user's expected language (English-only for now).
#         alpha_chars = [c for c in clean if c.isalpha()]
#         ascii_alpha = [c for c in alpha_chars if c.isascii()]
#         if alpha_chars and (len(ascii_alpha) / len(alpha_chars)) < 0.85:
#             logger.warning(
#                 "Dropping transcript due to low English character ratio: '%s'", clean
#             )
#             return ""

#         words = re.findall(r"[A-Za-z']+", clean)
#         if not words:
#             return ""

#         normalized = " ".join(w.lower() for w in words)

#         # Filter common hallucinated filler/noise snippets from streaming STT.
#         noise_tokens = {
#             "beep",
#             "uh",
#             "um",
#             "umm",
#             "ah",
#             "mm",
#             "mmm",
#             "hmm",
#             "huh",
#             "erm",
#             "hmmhmm",
#         }
#         if len(words) <= 3:
#             lowered_words = [w.lower() for w in words]
#             if all(w in noise_tokens for w in lowered_words):
#                 logger.warning("Dropping noise-like short transcript: '%s'", clean)
#                 return ""

#             # Example false-positive pattern: "beep beep" / repeated same token.
#             if len(set(lowered_words)) == 1:
#                 logger.warning(
#                     "Dropping repeated short transcript artifact: '%s'", clean
#                 )
#                 return ""

#         # Reject obviously unstable repetitive artifacts.
#         if len(words) >= 4 and len(set(w.lower() for w in words)) == 1:
#             logger.warning("Dropping repetitive transcript artifact: '%s'", clean)
#             return ""

#         # Very short single-token garbage should not trigger the LLM.
#         if len(words) == 1 and len(words[0]) < 3:
#             return ""

#         now = time.monotonic()
#         if (
#             normalized == self._last_accepted_transcript
#             and now - self._last_accepted_transcript_at < 12.0
#         ):
#             logger.warning("Dropping duplicate transcript within cooldown: '%s'", clean)
#             return ""

#         self._last_accepted_transcript = normalized
#         self._last_accepted_transcript_at = now

#         return clean

#     async def process_audio(self):
#         """Process buffered audio and transcribe speech"""
#         logger.info("process_audio called, buffer size: %d", len(self.audio_buffer))
#         if self.is_processing:
#             return

#         # This processing cycle is now active; clear pending marker.
#         self.pending_process_task = None

#         if len(self.audio_buffer) < self.min_frames:
#             logger.warning(
#                 f"⚠️ Skipping processing: only {len(self.audio_buffer)} frames (need {self.min_frames})"
#             )
#             return

#         self.is_processing = True
#         frames_to_process = len(self.audio_buffer)
#         logger.info(f"🎤 Processing {frames_to_process} audio frames")

#         try:
#             # Send processing start indicator to frontend
#             await self.consumer.send(text_data=json.dumps({"type": "processing_start"}))

#             # Convert frames to audio file
#             audio_frames = self.audio_buffer.copy()
#             self.audio_buffer.clear()

#             loop = asyncio.get_event_loop()

#             # 1. Save frames to temp file and extract audio bytes (File I/O block)
#             def _save_frames(frames):
#                 import tempfile
#                 import av

#                 with tempfile.NamedTemporaryFile(
#                     suffix=".wav", delete=False
#                 ) as tmp_file:
#                     tmp_path = tmp_file.name
#                 output = av.open(tmp_path, mode="w")
#                 stream = output.add_stream("pcm_s16le", rate=16000, layout="mono")
#                 for frame in frames:
#                     for packet in stream.encode(frame):
#                         output.mux(packet)
#                 for packet in stream.encode():
#                     output.mux(packet)
#                 output.close()
#                 with open(tmp_path, "rb") as f:
#                     return f.read(), tmp_path

#             audio_bytes, tmp_path = await loop.run_in_executor(
#                 None, _save_frames, audio_frames
#             )

#             logger.info(
#                 f"✅ Audio captured: {len(audio_bytes)} bytes, {len(audio_frames)} frames"
#             )

#             # 2. Concurrently run Voice Emotion Analysis and Ultra-Fast Whisper STT
#             def _analyze_voice(a_bytes):
#                 try:
#                     from common.services.audio_emotion_analyzer import (
#                         get_audio_emotion_analyzer,
#                     )

#                     if len(a_bytes) >= 100:
#                         emotion_analyzer = get_audio_emotion_analyzer()
#                         return emotion_analyzer.analyze_audio(a_bytes)
#                 except Exception as e:
#                     logger.error(f"❌ Voice emotion error: {e}")
#                 return None

#             voice_emotion_task = loop.run_in_executor(None, _analyze_voice, audio_bytes)

#             # Use Groq Whisper (free, fast ~200ms) with audio preprocessing for better accuracy
#             def _transcribe_audio(wav_bytes):
#                 from io import BytesIO
#                 from pydub import AudioSegment
#                 from common.utils.prompts import STT_CONTEXT_PROMPT as _STT_PROMPT

#                 preprocessed_path = None
#                 try:
#                     logger.info("Starting audio preprocessing")
#                     audio = AudioSegment.from_file(BytesIO(wav_bytes), format="wav")
#                     duration_sec = max(audio.duration_seconds, 0.0)

#                     # Drop very short or low-energy audio chunks to avoid random STT hallucinations.
#                     if duration_sec < 0.35:
#                         logger.info(
#                             "Skipping STT: audio too short (%.2fs)", duration_sec
#                         )
#                         return ""
#                     if audio.dBFS == float("-inf") or audio.dBFS < -42:
#                         logger.info(
#                             "Skipping STT: audio too quiet (dBFS=%.2f)", audio.dBFS
#                         )
#                         return ""

#                     # VAD gate: run speech detection before calling STT to avoid hallucinations.
#                     audio_for_vad = (
#                         audio.set_frame_rate(16000).set_channels(1).set_sample_width(2)
#                     )
#                     frame_ms = 30
#                     frame_bytes = int(16000 * 2 * (frame_ms / 1000.0))
#                     raw = audio_for_vad.raw_data
#                     total_frames = len(raw) // frame_bytes
#                     voiced_frames = 0

#                     try:
#                         import webrtcvad

#                         vad = webrtcvad.Vad(2)
#                         for i in range(total_frames):
#                             frame = raw[i * frame_bytes : (i + 1) * frame_bytes]
#                             if len(frame) == frame_bytes and vad.is_speech(
#                                 frame, 16000
#                             ):
#                                 voiced_frames += 1

#                         voiced_ratio = (
#                             (voiced_frames / total_frames) if total_frames else 0.0
#                         )
#                         logger.info(
#                             "VAD result: voiced_frames=%d total_frames=%d voiced_ratio=%.2f",
#                             voiced_frames,
#                             total_frames,
#                             voiced_ratio,
#                         )
#                         # Keep threshold conservative enough to remove noise but not miss soft speech.
#                         if voiced_frames < 2 or voiced_ratio < 0.12:
#                             logger.info("Skipping STT: insufficient detected speech")
#                             return ""
#                     except Exception as vad_error:
#                         if not self._vad_warned:
#                             logger.warning(
#                                 "webrtcvad unavailable or failed (%s). Falling back to energy-only gating.",
#                                 vad_error,
#                             )
#                             self._vad_warned = True

#                     audio = audio.normalize()
#                     # Comment out silence stripping for debugging
#                     # audio = audio.strip_silence(silence_len=300, silence_thresh=-40, padding=100)
#                     if audio.channels > 1:
#                         audio = audio.set_channels(1)

#                     tmp = tempfile.NamedTemporaryFile(suffix=".mp3", delete=False)
#                     audio.export(tmp.name, format="mp3")
#                     preprocessed_path = tmp.name
#                     tmp.close()
#                     logger.info(f"Audio preprocessed and saved to {preprocessed_path}")

#                     from openai import OpenAI as GroqOpenAI
#                     from django.conf import settings as django_settings

#                     groq_client = GroqOpenAI(
#                         api_key=django_settings.GROQ_API_KEY,
#                         base_url="https://api.groq.com/openai/v1",
#                     )
#                     logger.info("Calling Whisper API")
#                     with open(preprocessed_path, "rb") as f:
#                         request_kwargs = {
#                             "model": "whisper-large-v3-turbo",
#                             "file": f,
#                             "response_format": "text",
#                             "temperature": 0.0,
#                             "language": "en",
#                         }
#                         # Keep prompt optional; avoid long prompt leakage into transcript output.
#                         if _STT_PROMPT:
#                             request_kwargs["prompt"] = _STT_PROMPT

#                         response = groq_client.audio.transcriptions.create(
#                             **request_kwargs
#                         )
#                     logger.info(f"📝 Whisper raw response: {response}")
#                     result = (
#                         response
#                         if isinstance(response, str)
#                         else getattr(response, "text", "")
#                     )

#                     # Normalize and clean known prompt-leak artifacts.
#                     clean_text = re.sub(r"\s+", " ", str(result)).strip()
#                     prompt_artifacts = [
#                         "this is a conversation with an ai mental health assistant",
#                         "the user may be expressing emotions",
#                         "transcribe the following english speech",
#                         "transcribe the following",
#                     ]
#                     clean_lower = clean_text.lower()
#                     for artifact in prompt_artifacts:
#                         if artifact in clean_lower:
#                             clean_text = re.sub(
#                                 artifact, "", clean_text, flags=re.IGNORECASE
#                             ).strip(" .,:;-")
#                             clean_lower = clean_text.lower()

#                     # Reject highly improbable transcripts for the audio duration.
#                     words = re.findall(r"[a-zA-Z']+", clean_text)
#                     if duration_sec > 0 and (len(words) / duration_sec) > 6.0:
#                         logger.warning(
#                             "Dropping STT output due to improbable speech rate: words=%d duration=%.2fs text='%s'",
#                             len(words),
#                             duration_sec,
#                             clean_text,
#                         )
#                         return ""

#                     if not clean_text:
#                         return ""

#                     logger.info(f"📝 Whisper transcription result: '{result}'")
#                     logger.info(f"🧹 Whisper cleaned transcript: '{clean_text}'")
#                     return clean_text
#                 except Exception as e:
#                     logger.error(f"❌ STT Groq Whisper Error: {e}", exc_info=True)
#                     return ""
#                 finally:
#                     if preprocessed_path and os.path.exists(preprocessed_path):
#                         try:
#                             os.unlink(preprocessed_path)
#                         except Exception:
#                             pass

#             # stt_task = loop.run_in_executor(None, _transcribe_audio, tmp_path)
#             stt_task = loop.run_in_executor(None, _transcribe_audio, audio_bytes)

#             text = await stt_task
#             try:
#                 # Do not block response path too long on voice analyzer.
#                 voice_emotion = await asyncio.wait_for(voice_emotion_task, timeout=0.35)
#             except asyncio.TimeoutError:
#                 logger.warning(
#                     "Voice emotion timed out; using neutral fallback for this turn"
#                 )
#                 voice_emotion = {
#                     "emotion": "neutral",
#                     "confidence": 0.0,
#                     "features": {},
#                     "error": "timeout",
#                 }
#             except Exception as emotion_error:
#                 logger.warning(
#                     "Voice emotion failed (%s); using neutral fallback", emotion_error
#                 )
#                 voice_emotion = {
#                     "emotion": "neutral",
#                     "confidence": 0.0,
#                     "features": {},
#                     "error": str(emotion_error),
#                 }

#             text = self._validate_transcript_for_response(text)

#             logger.info(f"🎤 VOICE EMOTION: {voice_emotion}")
#             logger.info(f"🗣️ TRANSCRIBED TEXT: '{text}'")

#             # 3. Send voice emotion to frontend
#             if voice_emotion and not voice_emotion.get("error"):
#                 await self.consumer.send(
#                     text_data=json.dumps(
#                         {
#                             "type": "voice_emotion",
#                             "emotion": voice_emotion.get("emotion", "neutral"),
#                             "confidence": voice_emotion.get("confidence", 0.0),
#                             "features": voice_emotion.get("features", {}),
#                             "timestamp": asyncio.get_event_loop().time(),
#                         }
#                     )
#                 )

#             # 4. Emotion Fusion with face + voice (text emotion runs concurrently with LLM)
#             fusion_result = self.consumer.fusion_service.fuse(
#                 face_emotion=self.consumer.face_emotion,
#                 voice_emotion=voice_emotion,
#                 text_emotion=None,  # text joins concurrently below
#             )
#             fused_emotion = fusion_result["emotion"]
#             logger.info(
#                 f"🔀 Fused emotion: {fused_emotion} ({fusion_result['confidence']:.2%}) "
#                 f"from {fusion_result['modalities_used']}"
#             )

#             # Send fused emotion to frontend immediately
#             await self.consumer.send(
#                 text_data=json.dumps(
#                     {
#                         "type": "fused_emotion",
#                         "emotion": fused_emotion,
#                         "confidence": fusion_result["confidence"],
#                         "scores": fusion_result["scores"],
#                         "modalities_used": fusion_result["modalities_used"],
#                         "modality_emotions": fusion_result["modality_emotions"],
#                         "timestamp": asyncio.get_event_loop().time(),
#                     }
#                 )
#             )

#             # 5. Text emotion + AI response concurrently ⚡ (saves ~100-300ms per turn)
#             if text and len(text.strip()) > 1 and text not in ["...", "STT FAILED"]:
#                 from EmotionFusion.services.text_emotion_service import (
#                     analyze_text_emotion,
#                 )

#                 text_emotion_task = loop.run_in_executor(
#                     None, analyze_text_emotion, text
#                 )
#                 llm_task = generate_ai_response(
#                     self.consumer.db_session, self.consumer.user_id, text, fused_emotion
#                 )
#                 llm_result = await llm_task
#                 ai_response = llm_result.get("text", "")
#                 rag_used = bool(llm_result.get("rag_used", False))
#                 try:
#                     sentiment_result = await asyncio.wait_for(
#                         text_emotion_task, timeout=1.5
#                     )
#                 except asyncio.TimeoutError:
#                     logger.warning("Text emotion timed out; using neutral fallback")
#                     sentiment_result = {
#                         "emotion": "neutral",
#                         "confidence": 0.0,
#                         "error": "timeout",
#                     }
#                 except Exception as e:
#                     logger.warning(
#                         "Text emotion failed (%s); using neutral fallback", e
#                     )
#                     sentiment_result = {
#                         "emotion": "neutral",
#                         "confidence": 0.0,
#                         "error": str(e),
#                     }
#                 logger.info(f"😊 TEXT EMOTION: {sentiment_result}")
#                 logger.info(f"🤖 AI RESPONSE (fused={fused_emotion}): '{ai_response}'")

#                 await self.consumer.send(
#                     text_data=json.dumps(
#                         {
#                             "type": "transcript",
#                             "text": text,
#                             "sentiment": sentiment_result,
#                             "fused_emotion": fused_emotion,
#                             "ai_response": ai_response,
#                             "rag_used": rag_used,
#                             "timestamp": asyncio.get_event_loop().time(),
#                         }
#                     )
#                 )
#                 logger.info(
#                     "✅ Transcript, fused emotion, and AI response sent to frontend"
#                 )
#             else:
#                 # Silent/noise — reset frontend state without triggering TTS
#                 await self.consumer.send(
#                     text_data=json.dumps(
#                         {
#                             "type": "transcript",
#                             "text": "",
#                             "sentiment": {"emotion": "neutral", "confidence": 0.0},
#                             "fused_emotion": fused_emotion,
#                             "ai_response": "",  # ← empty: do NOT trigger TTS
#                             "rag_used": False,
#                             "timestamp": asyncio.get_event_loop().time(),
#                         }
#                     )
#                 )
#                 logger.info(
#                     "🔇 Silent/noise/filtered transcript — no response. text='%s'",
#                     text,
#                 )

#             # Clean up temp file
#             if tmp_path:
#                 try:
#                     os.unlink(tmp_path)
#                 except Exception:
#                     pass

#         except Exception as e:
#             logger.error(f"❌ Error processing audio: {e}")
#         finally:
#             self.is_processing = False


# class WebRTCConsumer(AsyncWebsocketConsumer):
#     """WebRTC consumer that handles peer connections with audio/video processing"""

#     def __init__(self, *args, **kwargs):
#         super().__init__(*args, **kwargs)
#         self.pc = None
#         self.room_group_name = "webrtc_room"
#         # Most recent face emotion received from frontend via EmotionConsumer → channel layer
#         self.face_emotion = None
#         # Shared fusion service instance
#         self.fusion_service = get_emotion_fusion_service()

#     async def connect(self):
#         await self.channel_layer.group_add(self.room_group_name, self.channel_name)
#         # Subscribe to face emotion broadcasts from EmotionConsumer
#         await self.channel_layer.group_add("global_emotions", self.channel_name)
#         user = self.scope.get("user")
#         if user and user.is_authenticated:
#             self.user_id = user.id
#         else:
#             from django.contrib.auth import get_user_model
#             from django.db import connection

#             # Find the first valid user in the sync loop
#             def get_fallback_user():
#                 User = get_user_model()
#                 first_user = User.objects.first()
#                 return first_user.id if first_user else 1

#             import asgiref.sync

#             self.user_id = await asgiref.sync.sync_to_async(get_fallback_user)()

#         self.db_session = await get_or_create_video_session(self.user_id)

#         await self.accept()
#         logger.info(
#             f"✅ WebRTC Consumer connected: {self.channel_name} - DB Session: {self.db_session.id}"
#         )

#     async def disconnect(self, close_code):
#         await self.channel_layer.group_discard(self.room_group_name, self.channel_name)
#         await self.channel_layer.group_discard("global_emotions", self.channel_name)

#         if hasattr(self, "db_session") and self.db_session:
#             try:
#                 await end_session_and_embed_async(self.db_session, self.user_id)
#                 print(
#                     f"✅ Video session {self.db_session.id} summarized and embedded to FAISS."
#                 )
#             except Exception as e:
#                 print(f"❌ Failed to summarize video session on disconnect: {e}")

#         if self.pc:
#             await self.pc.close()
#             self.pc = None

#         logger.info(f"❌ WebRTC Consumer disconnected: {self.channel_name}")

#     async def emotion_update(self, event: dict) -> None:
#         """
#         Channel layer handler: receives face emotion broadcasts from EmotionConsumer.
#         Updates self.face_emotion for the next fusion cycle.
#         """
#         self.face_emotion = {
#             "emotion": event["emotion"],
#             "confidence": event[
#                 "confidence"
#             ],  # kept as 0-100; fusion service normalizes
#         }
#         logger.debug(f"👤 Face emotion updated: {self.face_emotion}")

#     async def receive(self, text_data):
#         """Handle WebRTC signaling messages"""
#         try:
#             message = json.loads(text_data)
#             msg_type = message.get("type")

#             # Handle heartbeat/ping
#             if msg_type == "ping":
#                 await self.send(text_data=json.dumps({"type": "pong"}))
#                 return

#             if msg_type == "offer":
#                 await self.handle_offer(message)
#             elif msg_type == "answer":
#                 await self.handle_answer(message)
#             elif msg_type == "candidate":
#                 await self.handle_candidate(message)
#             else:
#                 logger.warning(f"⚠️ Unknown message type: {msg_type}")

#         except Exception as e:
#             logger.error(f"❌ Error in receive: {e}")

#     async def handle_offer(self, message):
#         """Handle incoming WebRTC offer"""
#         logger.info("📥 Received WebRTC offer")

#         # Close old connection if it exists (reconnection case)
#         if self.pc:
#             logger.info("🔄 Closing existing peer connection for reconnection")
#             try:
#                 await self.pc.close()
#             except Exception as e:
#                 logger.warning(f"⚠️ Error closing old peer connection: {e}")
#             self.pc = None

#         # Create new peer connection
#         if True:
#             # Use empty ICE servers for localhost connections (host candidates only)
#             from aiortc import RTCConfiguration

#             config = RTCConfiguration(iceServers=[])
#             self.pc = RTCPeerConnection(configuration=config)

#             # Handle incoming tracks
#             @self.pc.on("track")
#             async def on_track(track):
#                 logger.info(f"📥 Received {track.kind} track (ID: {track.id})")

#                 if track.kind == "audio":
#                     logger.info(
#                         "🎤 Setting up audio processor for incoming audio track"
#                     )
#                     # Prime UI immediately so status/analysis blocks are visible
#                     # before first processed transcript arrives.
#                     await self.send(
#                         text_data=json.dumps(
#                             {
#                                 "type": "voice_emotion",
#                                 "emotion": "neutral",
#                                 "confidence": 0.0,
#                                 "features": {},
#                                 "timestamp": asyncio.get_event_loop().time(),
#                             }
#                         )
#                     )
#                     await self.send(
#                         text_data=json.dumps(
#                             {
#                                 "type": "fused_emotion",
#                                 "emotion": "neutral",
#                                 "confidence": 0.0,
#                                 "scores": {"neutral": 1.0},
#                                 "modalities_used": ["voice"],
#                                 "modality_emotions": {"voice": "neutral"},
#                                 "timestamp": asyncio.get_event_loop().time(),
#                             }
#                         )
#                     )

#                     # Wrap audio track with processor
#                     audio_processor = AudioProcessor(track, self)
#                     logger.info("✅ AudioProcessor created and ready to receive frames")

#                     # Start silence checker with exception logging
#                     try:
#                         await audio_processor.start_silence_checker()
#                         logger.info("✅ Silence checker started successfully")
#                     except Exception as e:
#                         logger.error(
#                             f"❌ Failed to start silence checker: {e}", exc_info=True
#                         )

#                     # Start consuming audio frames
#                     asyncio.create_task(self._consume_audio_track(audio_processor))

#                 elif track.kind == "video":
#                     logger.info("📹 Video track received (not processing)")

#             # Handle ICE connection state
#             @self.pc.on("connectionstatechange")
#             async def on_connectionstatechange():
#                 logger.info(f"🔄 Connection state: {self.pc.connectionState}")

#             @self.pc.on("iceconnectionstatechange")
#             async def on_iceconnectionstatechange():
#                 logger.info(f"🧊 ICE connection state: {self.pc.iceConnectionState}")

#         # Set remote description
#         offer = RTCSessionDescription(
#             sdp=message["offer"]["sdp"], type=message["offer"]["type"]
#         )
#         await self.pc.setRemoteDescription(offer)

#         # Create answer
#         answer = await self.pc.createAnswer()
#         await self.pc.setLocalDescription(answer)

#         # Send answer back
#         await self.send(
#             text_data=json.dumps(
#                 {
#                     "type": "answer",
#                     "answer": {
#                         "sdp": self.pc.localDescription.sdp,
#                         "type": self.pc.localDescription.type,
#                     },
#                 }
#             )
#         )

#         logger.info("📤 Sent WebRTC answer")

#     async def _consume_audio_track(self, audio_processor):
#         """Continuously consume audio frames from the processor"""
#         logger.info("🎧 Starting to consume audio frames...")
#         try:
#             while True:
#                 frame = await audio_processor.recv()
#                 # Frame is already being buffered in AudioProcessor.recv()
#         except MediaStreamError:
#             logger.info("🎤 Audio track ended normally (MediaStreamError)")
#         except Exception as e:
#             logger.error(f"❌ Error consuming audio track: {e}")
#         finally:
#             logger.info("🎧 Audio consumption stopped, notifying client")
#             try:
#                 await self.send(
#                     text_data=json.dumps(
#                         {"type": "track_ended", "message": "Audio track ended"}
#                     )
#                 )
#             except Exception:
#                 pass

#     async def handle_answer(self, message):
#         """Handle incoming WebRTC answer"""
#         logger.info("📥 Received WebRTC answer")

#         answer = RTCSessionDescription(
#             sdp=message["answer"]["sdp"], type=message["answer"]["type"]
#         )
#         await self.pc.setRemoteDescription(answer)

#     async def handle_candidate(self, message):
#         """Handle incoming ICE candidate"""
#         if not self.pc:
#             logger.warning("⚠️ Received ICE candidate but no peer connection")
#             return

#         candidate_data = message.get("candidate")
#         if candidate_data:
#             try:
#                 # aiortc uses candidate_from_sdp internally
#                 # We need to manually parse the SDP candidate string
#                 sdp_line = candidate_data.get("candidate", "")
#                 if not sdp_line:
#                     return

#                 # Parse candidate fields from the SDP line
#                 # Format: "candidate:foundation component protocol priority ip port typ type ..."
#                 parts = sdp_line.split()
#                 if len(parts) < 8:
#                     logger.warning(f"⚠️ Invalid candidate format: {sdp_line}")
#                     return

#                 # Extract candidate properties
#                 foundation = parts[0].split(":")[1]
#                 component = int(parts[1])
#                 protocol = parts[2].lower()
#                 priority = int(parts[3])
#                 ip = parts[4]
#                 port = int(parts[5])
#                 typ = parts[7]

#                 # Create RTCIceCandidate manually
#                 candidate = RTCIceCandidate(
#                     component=component,
#                     foundation=foundation,
#                     ip=ip,
#                     port=port,
#                     priority=priority,
#                     protocol=protocol,
#                     type=typ,
#                     sdpMid=candidate_data.get("sdpMid"),
#                     sdpMLineIndex=candidate_data.get("sdpMLineIndex"),
#                 )

#                 await self.pc.addIceCandidate(candidate)
#                 logger.info(f"🧊 Added ICE candidate: {typ} {ip}:{port}")
#             except Exception as e:
#                 logger.error(f"❌ Error adding ICE candidate: {e}")
#                 logger.debug(f"Candidate SDP: {candidate_data.get('candidate', 'N/A')}")

#     async def webrtc_message(self, event):
#         """Relay WebRTC messages to client"""
#         await self.send(text_data=json.dumps(event["message"]))
