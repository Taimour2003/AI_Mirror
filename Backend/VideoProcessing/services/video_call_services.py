import os
import av
import json
import asyncio
import logging
import tempfile
import traceback
from typing import Dict, Any, List
from openai import AsyncOpenAI
from django.conf import settings

from common.services.audio_emotion_analyzer import get_audio_emotion_analyzer
from EmotionFusion.services.text_emotion_service import analyze_text_emotion
from common.utils.prompts import (
    get_fused_emotion_prompts,
    VIDEO_CALL_TIMEOUT_RESPONSE,
    VIDEO_CALL_ERROR_RESPONSE,
)

from common.services.memory_pipeline import (
    save_message_async,
    get_last_messages_async,
    should_trigger_rag_async,
    retrieve_memories_async,
    get_rolling_summary_async,
    get_unsummarized_count_async,
    update_rolling_summary_async,
)
from voiceProcessing.services.voice_call_services import SpeechToTextService
from openai import OpenAI

logger = logging.getLogger(__name__)


class VideoLLMService:
    @staticmethod
    async def generate_response(
        session, user_id: int, user_text: str, emotion_result: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Generate AI response using OpenRouter API with DeepSeek model.
        """
        try:
            emotion = emotion_result.get("primary", "neutral")

            # Save user message
            await save_message_async(
                session=session,
                user_id=user_id,
                role="user",
                content=user_text,
                emotion=emotion_result,
                input_type="video",
            )

            # Fetch history and rolling summary concurrently to reduce latency
            history_msgs, rolling_summary = await asyncio.gather(
                get_last_messages_async(str(session.id), limit=15),
                get_rolling_summary_async(str(session.id)),
            )

            rag_used = await should_trigger_rag_async(
                user_text, emotion_result, history_msgs
            )

            memory_context = ""
            if rag_used:
                memories = await retrieve_memories_async(
                    user_id=user_id, text=user_text, emotion=emotion_result, k=3
                )
                if memories:
                    memory_str = "\n".join([f"- {m['summary']}" for m in memories])
                    memory_context = f"\n\nContext from past sessions:\n{memory_str}"

            trimmed_history = [
                {"role": m.role, "content": m.content} for m in history_msgs
            ]

            fused_prompts = get_fused_emotion_prompts()
            system_prompt = fused_prompts.get(emotion, fused_prompts["neutral"])
            if rolling_summary:
                system_prompt += (
                    f"\n\nPrevious Conversation Summary:\n{rolling_summary}"
                )
            if memory_context:
                system_prompt += memory_context

            logger.info(
                f"Generating AI response for emotion: {emotion} using RAG: {rag_used}"
            )

            client = AsyncOpenAI(
                api_key=settings.GROQ_API_KEY,
                base_url="https://api.groq.com/openai/v1",
            )

            messages = [{"role": "system", "content": system_prompt}] + trimmed_history

            response = await client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=messages,
                max_tokens=150,
                temperature=0.7,
            )

            ai_text = response.choices[0].message.content.strip()

            # Save assistant message
            await save_message_async(
                session=session,
                user_id=user_id,
                role="assistant",
                content=ai_text,
                rag_used=rag_used,
                input_type="video",
            )

            unsum_count = await get_unsummarized_count_async(str(session.id))
            if unsum_count > 10:
                asyncio.create_task(
                    update_rolling_summary_async(str(session.id), user_id)
                )

            return {"text": ai_text, "rag_used": rag_used}

        except asyncio.TimeoutError:
            logger.error("OpenRouter API timeout")
            return {"text": VIDEO_CALL_TIMEOUT_RESPONSE, "rag_used": False}
        except Exception as e:
            logger.error(f"AI response error: {e}", exc_info=True)
            return {"text": VIDEO_CALL_ERROR_RESPONSE, "rag_used": False}


class VideoCallPipelineService:
    def __init__(self):
        # We reuse the optimized Whisper STT from Voice Processing module
        self.openai_client = OpenAI()
        self.stt_service = SpeechToTextService(self.openai_client)

    async def process_video_audio_pipeline(self, frames: List[Any], consumer: Any):
        """
        Executes the heavy ML inference pipeline completely non-blocking to the WebSocket.
        """
        loop = asyncio.get_event_loop()

        # 1. Save frames to Temporary WAV file
        def _save_frames_to_wav(audio_frames):
            with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_file:
                tmp_path = tmp_file.name

            output = av.open(tmp_path, mode="w")
            stream = output.add_stream("pcm_s16le", rate=16000, layout="mono")
            for frame in audio_frames:
                for packet in stream.encode(frame):
                    output.mux(packet)
            for packet in stream.encode():
                output.mux(packet)
            output.close()
            return tmp_path

        tmp_path = await loop.run_in_executor(None, _save_frames_to_wav, frames)

        try:
            # Read audio bytes once
            with open(tmp_path, "rb") as f:
                audio_bytes = f.read()

            # 2. Voice Emotion Analysis (Accepts bytes directly)
            def _analyze_voice(audio_data):
                try:
                    if len(audio_data) >= 100:
                        analyzer = get_audio_emotion_analyzer()
                        return analyzer.analyze_audio(audio_data)
                except Exception as e:
                    logger.error(f"Voice emotion analysis error: {e}")
                return None

            # Launch Voice Emotion and Speech-to-Text concurrently
            voice_emotion_task = loop.run_in_executor(None, _analyze_voice, audio_bytes)

            # transcribe_audio is async and expects a List of bytes
            stt_task = self.stt_service.transcribe_audio([audio_bytes])

            logger.info("⚡ Running Voice Emotion and STT concurrently")
            voice_emotion, transcript = await asyncio.gather(
                voice_emotion_task, stt_task, return_exceptions=True
            )

            # Send voice emotion to frontend immediately
            if (
                voice_emotion
                and not isinstance(voice_emotion, Exception)
                and not voice_emotion.get("error")
            ):
                await consumer.send(
                    text_data=json.dumps(
                        {
                            "type": "voice_emotion",
                            "emotion": voice_emotion.get("emotion", "neutral"),
                            "confidence": voice_emotion.get("confidence", 0.0),
                            "features": voice_emotion.get("features", {}),
                            "timestamp": loop.time(),
                        }
                    )
                )

            # Check STT validity
            if (
                not transcript
                or isinstance(transcript, Exception)
                or len(transcript.strip()) < 2
            ):
                logger.info("Skipping - no valid speech detected.")
                return
            assert isinstance(
                transcript, str
            )  # Narrows type for type-checker after Exception guard

            logger.info(f"🗣️ TRANSCRIBED TEXT via Whisper: '{transcript}'")

            # 4. Emotion Fusion with face + voice (text emotion runs concurrently with LLM below)
            fusion_result = consumer.fusion_service.fuse(
                face_emotion=consumer.face_emotion,
                voice_emotion=voice_emotion,
                text_emotion=None,  # text emotion joins later — not needed for LLM prompt
            )
            fused_emotion = fusion_result["emotion"]

            # Send fused emotion to frontend immediately (no longer waiting for text emotion)
            await consumer.send(
                text_data=json.dumps(
                    {
                        "type": "fused_emotion",
                        "emotion": fused_emotion,
                        "confidence": fusion_result["confidence"],
                        "scores": fusion_result["scores"],
                        "modalities_used": fusion_result["modalities_used"],
                        "modality_emotions": fusion_result["modality_emotions"],
                        "timestamp": loop.time(),
                    }
                )
            )

            # 5. Run Text Emotion + LLM concurrently ⚡
            # Text emotion is only used for the frontend `sentiment` display field.
            # The LLM uses `fused_emotion` (face+voice) — no need to wait for text first.
            emotion_payload = {
                "primary": fused_emotion,
                "scores": fusion_result["scores"],
            }
            text_emotion_task = loop.run_in_executor(
                None, analyze_text_emotion, transcript
            )
            llm_task = VideoLLMService.generate_response(
                session=consumer.db_session,
                user_id=consumer.user_id,
                user_text=transcript,
                emotion_result=emotion_payload,
            )
            text_emotion_result, llm_result = await asyncio.gather(
                text_emotion_task, llm_task
            )
            logger.info(f"😊 TEXT EMOTION: {text_emotion_result}")
            ai_response = llm_result.get("text", "")
            rag_used = bool(llm_result.get("rag_used", False))

            # 6. Final Response — both text emotion and LLM response are ready
            await consumer.send(
                text_data=json.dumps(
                    {
                        "type": "transcript",
                        "text": transcript,
                        "sentiment": text_emotion_result,
                        "fused_emotion": fused_emotion,
                        "ai_response": ai_response,
                        "rag_used": rag_used,
                        "timestamp": loop.time(),
                    }
                )
            )

        finally:
            # Clean up temp file
            try:
                os.unlink(tmp_path)
            except Exception:
                pass
