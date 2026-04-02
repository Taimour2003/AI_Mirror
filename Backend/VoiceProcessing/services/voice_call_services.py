# Services for voice call processing.
# Contains business logic for STT, LLM, TTS, and emotion analysis.


import asyncio
import base64
import re
from typing import List, Dict, Optional, Any
from openai import OpenAI, AsyncOpenAI
from django.conf import settings

from common.services.audio_emotion_analyzer import get_audio_emotion_analyzer
from common.utils.prompts import (
    VOICE_CALL_SYSTEM_PROMPT,
    STT_CONTEXT_PROMPT,
    FUSED_EMOTION_PROMPTS,
)
from common.utils.logging_config import consumer_logger as logger
from common.services.memory_pipeline import (
    save_message_async,
    get_last_messages_async,
    should_trigger_rag_async,
    retrieve_memories_async,
)
from voiceProcessing.utils.voice_call_utils import (
    AudioProcessor,
    TranscriptCleaner,
)
from voiceProcessing.validators.voice_call_validators import (
    AudioValidator,
    TranscriptValidator,
)
from EmotionFusion.services.text_emotion_service import analyze_text_emotion
from EmotionFusion.services.emotion_fusion_service import get_emotion_fusion_service


class SpeechToTextService:
    # """Service for Speech-to-Text conversion using OpenAI Whisper"""

    def __init__(self, client: OpenAI):
        # Initialize STT service
        # Args:
        # Client: OpenAI client instance

        self.client = client

    async def transcribe_audio(self, audio_chunks: List[bytes]) -> str:
        # Convert speech to text using Whisper API
        # Args:audio_chunks: List of audio byte chunks
        # Returns:Transcribed text or error placeholder
        # Validate audio chunks
        is_valid, error = AudioValidator.validate_audio_chunks(audio_chunks)
        if not is_valid:
            print(f"⚠️  {error}")
            return "..."

        # Combine audio chunks
        full_audio_blob = AudioProcessor.combine_audio_chunks(audio_chunks)
        print(f"📊 Combined audio size: {len(full_audio_blob)} bytes")

        # Get audio duration
        audio_duration_ms = AudioProcessor.get_audio_duration(full_audio_blob)
        print(
            f"🎵 Audio duration: {audio_duration_ms}ms ({audio_duration_ms/1000:.2f}s)"
        )

        # Validate duration
        is_valid, error = AudioValidator.validate_audio_duration(audio_duration_ms)
        if not is_valid:
            print(f"⚠️  {error}")
            return "..."

        temp_file_path = None

        try:
            # Preprocess audio
            audio, temp_file_path = AudioProcessor.preprocess_audio(full_audio_blob)

            # Transcribe using Groq Whisper (free, fast ~200ms)
            def transcribe_sync():
                from openai import OpenAI as GroqOpenAI
                from django.conf import settings as django_settings
                groq_client = GroqOpenAI(
                    api_key=django_settings.GROQ_API_KEY,
                    base_url="https://api.groq.com/openai/v1",
                )
                with open(temp_file_path, "rb") as audio_file:
                    response = groq_client.audio.transcriptions.create(
                        model="whisper-large-v3-turbo",
                        file=audio_file,
                        response_format="text",
                        temperature=0.0,
                        prompt=STT_CONTEXT_PROMPT,
                    )
                return response if isinstance(response, str) else getattr(response, "text", "")

            print("🔄 Calling Groq Whisper API...")
            transcript = await asyncio.to_thread(transcribe_sync)

            # Clean and validate transcript
            transcript = TranscriptCleaner.clean_transcript(transcript)
            print(f"📝 Groq Whisper returned: '{transcript}'")

            return transcript

        except Exception as e:
            print(f"❌ STT Error: {e}")
            import traceback

            traceback.print_exc()
            return "STT FAILED"

        finally:
            # Clean up temp file
            if temp_file_path:
                AudioProcessor.cleanup_temp_file(temp_file_path)


class LLMService:
    # """Service for LLM-based response generation using OpenRouter API (OpenAI SDK)"""

    def __init__(self):
        # Initialize async OpenAI client pointed at OpenRouter
        self.model = "deepseek/deepseek-r1"
        self.client = AsyncOpenAI(
            api_key=settings.OPENROUTER_API_KEY,
            base_url="https://openrouter.ai/api/v1",
        )

    async def generate_response(
        self,
        session,
        user_id: int,
        transcript: str,
        emotion: str = "neutral",
        emotion_scores: dict = None,
    ) -> Dict[str, Any]:
        # Validate transcript
        is_valid, error = TranscriptValidator.validate_transcript(transcript)
        if not is_valid:
            print(f"⚠️  Invalid transcript: {error}")
            return {
                "text": "I didn't catch that. Could you repeat?",
                "rag_used": False,
            }

        # Save user message to database
        if not emotion_scores:
            emotion_scores = {emotion: 1.0}
        
        await save_message_async(
            session=session,
            user_id=user_id,
            role="user",
            content=transcript,
            emotion={"primary": emotion, "scores": emotion_scores},
            input_type="voice"
        )

        # Get last 10 messages from DB
        history_msgs = await get_last_messages_async(str(session.id), limit=10)
        
        # Check if RAG should trigger
        rag_used = await should_trigger_rag_async(transcript, {"primary": emotion, "scores": emotion_scores}, history_msgs)
        
        memory_context = ""
        if rag_used:
            memories = await retrieve_memories_async(user_id=user_id, text=transcript, emotion={"primary": emotion}, k=3)
            if memories:
                memory_str = "\n".join([f"- {m['summary']}" for m in memories])
                memory_context = f"\n\nContext from past sessions:\n{memory_str}"

        # Trim history
        trimmed_history = [{"role": m.role, "content": m.content} for m in history_msgs]

        # Build emotion-aware system prompt
        system_content = FUSED_EMOTION_PROMPTS.get(
            emotion, FUSED_EMOTION_PROMPTS["neutral"]
        )
        if memory_context:
            system_content += memory_context
            
        messages = [{"role": "system", "content": system_content}] + trimmed_history

        try:
            print("🔄 Calling OpenRouter API via OpenAI SDK (DeepSeek R1)...")
            print(f"📨 Sending {len(messages)} messages to API")

            response = await self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=0.7,
                max_tokens=150,
                extra_headers={
                    "HTTP-Referer": "https://ai-mirror.app",
                    "X-Title": "AI-Mirror-Voice-Call",
                },
            )

            ai_text = response.choices[0].message.content

            # Strip DeepSeek R1 <think>...</think> reasoning tags
            ai_text = re.sub(
                r"<think>.*?</think>", "", ai_text, flags=re.DOTALL
            ).strip()

            print(f"🎉 FINAL AI RESPONSE: '{ai_text}'")
            logger.info(f"AI RESPONSE: '{ai_text}'")

            # Save assistant response to database
            await save_message_async(
                session=session,
                user_id=user_id,
                role="assistant",
                content=ai_text,
                rag_used=rag_used,
                input_type="voice"
            )

            return {"text": ai_text, "rag_used": rag_used}

        except asyncio.TimeoutError:
            logger.error("OpenRouter API timeout")
            return {
                "text": "I'm thinking too slowly. Could you repeat that?",
                "rag_used": False,
            }
        except Exception as e:
            logger.error(f"❌ LLM Error: {e}", exc_info=True)
            import traceback

            traceback.print_exc()
            return {
                "text": "I'm having trouble thinking right now. Could you repeat that?",
                "rag_used": False,
            }


class TextToSpeechService:
    """Service for Text-to-Speech conversion using OpenAI TTS"""

    def __init__(self, client: OpenAI):
        """
        Initialize TTS service

        Args:
            client: OpenAI client instance
        """
        self.client = client

    async def synthesize_speech(self, text: str) -> Optional[bytes]:
        """
        Convert text to speech using OpenAI TTS

        Args:
            text: Text to convert to speech

        Returns:
            Audio bytes or None if failed
        """
        if not text or not text.strip():
            print("⚠️  Empty text for TTS")
            return None

        def tts_sync():
            response = self.client.audio.speech.create(
                model="tts-1", voice="alloy", input=text, response_format="mp3"
            )
            return response.read()

        try:
            print("🔄 Calling OpenAI TTS API...")
            audio_bytes = await asyncio.to_thread(tts_sync)

            # Validate audio data
            if not audio_bytes or len(audio_bytes) < 10:
                print(f"⚠️  Empty or invalid audio response from OpenAI")
                return None

            # Validate MP3 header
            is_valid, error = AudioValidator.validate_mp3_header(audio_bytes)
            if not is_valid:
                print(f"⚠️  {error}")
                print(f"First 20 bytes: {audio_bytes[:20].hex()}")
            else:
                print(f"✅ Valid MP3 generated: {len(audio_bytes)} bytes")

            return audio_bytes

        except Exception as e:
            print(f"❌ TTS Error: {e}")
            import traceback

            traceback.print_exc()
            return None

    @staticmethod
    def encode_audio_to_base64(audio_bytes: bytes) -> str:
        """
        Encode audio bytes to base64 string

        Args:
            audio_bytes: Audio bytes

        Returns:
            Base64-encoded string
        """
        return base64.b64encode(audio_bytes).decode("utf-8")


class VoiceEmotionService:
    """Service for voice emotion analysis"""

    def __init__(self):
        """Initialize voice emotion service"""
        self.analyzer = get_audio_emotion_analyzer()

    async def analyze_emotion(
        self, audio_chunks: List[bytes]
    ) -> Optional[Dict[str, Any]]:
        """
        Analyze voice emotion from audio chunks

        Args:
            audio_chunks: List of audio byte chunks

        Returns:
            Dictionary with emotion analysis results or None
        """
        # Validate audio chunks
        is_valid, error = AudioValidator.validate_audio_chunks(audio_chunks)
        if not is_valid:
            print(f"⚠️  {error}")
            return None

        try:
            # Combine audio chunks
            full_audio_blob = AudioProcessor.combine_audio_chunks(audio_chunks)
            print(f"🎵 Analyzing {len(full_audio_blob)} bytes of audio for emotion...")

            # Analyze audio in thread to avoid blocking
            result = await asyncio.to_thread(
                self.analyzer.analyze_audio, full_audio_blob
            )

            if result.get("error"):
                print(f"⚠️  Emotion analysis warning: {result['error']}")
                return None

            return result

        except Exception as e:
            print(f"❌ Voice emotion analysis error: {e}")
            import traceback

            traceback.print_exc()
            return None


class VoiceCallPipelineService:
    """
    Orchestrates the complete voice call processing pipeline
    Combines STT, emotion analysis, LLM, and TTS services

    Uses:
    - OpenAI Whisper for Speech-to-Text
    - OpenRouter (DeepSeek R1) for LLM generation
    - OpenAI TTS for Text-to-Speech
    """

    def __init__(self):
        """Initialize pipeline service with all required services"""
        self.openai_client = OpenAI()  # For Whisper STT and TTS
        self.stt_service = SpeechToTextService(self.openai_client)
        self.llm_service = LLMService()  # Uses OpenRouter internally
        self.tts_service = TextToSpeechService(self.openai_client)
        self.emotion_service = VoiceEmotionService()
        self.fusion_service = get_emotion_fusion_service()

    async def process_audio_pipeline(
        self,
        audio_chunks: List[bytes],
        session,
        user_id: int,
        face_emotion: Optional[Dict] = None,
    ) -> Dict[str, Any]:
        """
        Process audio through complete pipeline

        Args:
            audio_chunks: List of audio byte chunks
            session: DB Session object
            user_id: User DB ID
            face_emotion: Latest face emotion from camera (optional).
                          Format: {"emotion": "sad", "confidence": 82.5}

        Returns:
            Dictionary containing results from each step, including
            'fusion_result' with the single fused emotion.
        """
        results = {
            "transcript": None,
            "voice_emotion": None,
            "text_emotion": None,
            "fusion_result": None,
            "ai_response": None,
            "rag_used": False,
            "tts_audio": None,
            "tts_audio_base64": None,
            "success": False,
        }

        try:
            # Step 1: Speech-to-Text
            print("\n📍 STEP 1: Speech-to-Text (Whisper API)")
            print("-" * 40)
            transcript = await self.stt_service.transcribe_audio(audio_chunks)
            results["transcript"] = transcript

            if not TranscriptCleaner.is_valid_transcript(transcript):
                print("⚠️  No valid speech detected, skipping turn")
                return results

            print(f"\n✅ TRANSCRIPT READY: '{transcript}'")

            # Step 1.5: Voice Emotion Analysis (acoustic features)
            print("\n📍 STEP 1.5: Voice Emotion Analysis")
            print("-" * 40)
            voice_emotion = await self.emotion_service.analyze_emotion(audio_chunks)
            results["voice_emotion"] = voice_emotion

            if voice_emotion:
                print(
                    f"\n✅ VOICE EMOTION: {voice_emotion['emotion']} "
                    f"(confidence: {voice_emotion['confidence']:.2%})"
                )

            # Step 1.75: Text Emotion Analysis (RoBERTa GoEmotions)
            print("\n📍 STEP 1.75: Text Emotion Analysis (RoBERTa)")
            print("-" * 40)
            try:
                text_emotion = await asyncio.to_thread(analyze_text_emotion, transcript)
                results["text_emotion"] = text_emotion
                print(
                    f"\n✅ TEXT EMOTION: {text_emotion.get('emotion', 'N/A')} "
                    f"(confidence: {text_emotion.get('confidence', 0):.2%})"
                )
            except Exception as e:
                print(f"⚠️  Text emotion analysis skipped: {e}")
                results["text_emotion"] = None

            # Step 2: Multi-Modal Emotion Fusion
            print("\n📍 STEP 2: Emotion Fusion (Face + Voice + Text)")
            print("-" * 40)
            fusion_result = self.fusion_service.fuse(
                face_emotion=face_emotion,
                voice_emotion=voice_emotion,
                text_emotion=results["text_emotion"],
            )
            results["fusion_result"] = fusion_result
            fused_emotion = fusion_result["emotion"]
            print(
                f"\n✅ FUSED EMOTION: {fused_emotion} ({fusion_result['confidence']:.2%}) "
                f"from modalities={fusion_result['modalities_used']}"
            )

            # Step 3: LLM Response (emotion-aware prompt using fused emotion)
            print("\n📍 STEP 3: Generate AI Response (OpenRouter - DeepSeek R1)")
            print("-" * 40)
            llm_result = await self.llm_service.generate_response(
                session=session, 
                user_id=user_id,
                transcript=transcript, 
                emotion=fused_emotion,
                emotion_scores=fusion_result.get("scores")
            )
            ai_response = llm_result.get("text", "")
            results["ai_response"] = ai_response
            results["rag_used"] = bool(llm_result.get("rag_used", False))
            print(f"\n✅ AI RESPONSE READY: '{ai_response}'")

            # Step 4: Text-to-Speech
            print("\n📍 STEP 4: Text-to-Speech (OpenAI TTS API)")
            print("-" * 40)
            tts_audio = await self.tts_service.synthesize_speech(ai_response)

            if tts_audio:
                results["tts_audio"] = tts_audio
                results["tts_audio_base64"] = self.tts_service.encode_audio_to_base64(
                    tts_audio
                )
                print(f"   ✓ Audio generated and encoded")
                results["success"] = True

        except Exception as e:
            print(f"\n❌ ERROR in audio processing pipeline: {e}")
            import traceback

            traceback.print_exc()

        return results
