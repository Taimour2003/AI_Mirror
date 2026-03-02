"""
Services for voice call processing.
Contains business logic for STT, LLM, TTS, and emotion analysis.
"""

import asyncio
import base64
import aiohttp
import re
from typing import List, Dict, Optional, Any
from openai import OpenAI
from django.conf import settings

from common.services.audio_emotion_analyzer import get_audio_emotion_analyzer
from common.utils.prompts import VOICE_CALL_SYSTEM_PROMPT, STT_CONTEXT_PROMPT
from common.utils.logging_config import consumer_logger as logger
from voiceProcessing.utils.voice_call_utils import (
    AudioProcessor,
    TranscriptCleaner,
    ConversationManager,
)
from voiceProcessing.validators.voice_call_validators import (
    AudioValidator,
    TranscriptValidator,
)


class SpeechToTextService:
    """Service for Speech-to-Text conversion using OpenAI Whisper"""

    def __init__(self, client: OpenAI):
        """
        Initialize STT service

        Args:
            client: OpenAI client instance
        """
        self.client = client

    async def transcribe_audio(self, audio_chunks: List[bytes]) -> str:
        """
        Convert speech to text using Whisper API

        Args:
            audio_chunks: List of audio byte chunks

        Returns:
            Transcribed text or error placeholder
        """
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

            # Transcribe using OpenAI Whisper
            def transcribe_sync():
                with open(temp_file_path, "rb") as audio_file:
                    response = self.client.audio.transcriptions.create(
                        model="whisper-1",
                        file=audio_file,
                        response_format="verbose_json",
                        temperature=0.0,
                        prompt=STT_CONTEXT_PROMPT,
                    )
                    transcript_text = (
                        response.text if hasattr(response, "text") else str(response)
                    )
                    return transcript_text

            print("🔄 Calling OpenAI Whisper API...")
            transcript = await asyncio.to_thread(transcribe_sync)

            # Clean and validate transcript
            transcript = TranscriptCleaner.clean_transcript(transcript)
            print(f"📝 Whisper returned: '{transcript}'")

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
    """Service for LLM-based response generation using OpenRouter API"""

    def __init__(self):
        """
        Initialize LLM service with OpenRouter configuration
        """
        self.api_key = settings.OPENROUTER_API_KEY
        self.model = "deepseek/deepseek-r1"  # Using DeepSeek R1 via OpenRouter

    async def generate_response(
        self, transcript: str, conversation_history: List[Dict[str, str]]
    ) -> str:
        """
        Generate AI response using OpenRouter API

        Args:
            transcript: User's transcript
            conversation_history: Conversation history

        Returns:
            AI response text
        """
        # Validate transcript
        is_valid, error = TranscriptValidator.validate_transcript(transcript)
        if not is_valid:
            print(f"⚠️  Invalid transcript: {error}")
            return "I didn't catch that. Could you repeat?"

        # Add user message to history
        ConversationManager.add_message(conversation_history, "user", transcript)

        # Trim history to keep it manageable
        trimmed_history = ConversationManager.trim_history(
            conversation_history, max_messages=10
        )

        # Prepare messages for LLM
        messages = ConversationManager.get_messages_for_llm(
            VOICE_CALL_SYSTEM_PROMPT, trimmed_history
        )

        try:
            print("🔄 Calling OpenRouter API (DeepSeek R1)...")
            print(f"📝 API Key: {self.api_key[:20]}..." if self.api_key else "⚠️  NO API KEY!")
            print(f"📨 Sending {len(messages)} messages to API")

            async with aiohttp.ClientSession() as session:
                payload = {
                    "model": self.model,
                    "messages": messages,
                    "temperature": 0.7,
                    "max_tokens": 150,
                }

                headers = {
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                    "X-Title": "AI-Mirror-Voice-Call",
                }

                async with session.post(
                    "https://openrouter.ai/api/v1/chat/completions",
                    headers=headers,
                    json=payload,
                    timeout=aiohttp.ClientTimeout(total=15),
                ) as response:
                    print(f"📡 OpenRouter Response Status: {response.status}")
                    
                    if response.status == 200:
                        data = await response.json()
                        print(f"✅ API Response received: {data}")
                        ai_text = data["choices"][0]["message"]["content"]

                        # Strip DeepSeek R1 <think>...</think> reasoning tags
                        ai_text = re.sub(
                            r"<think>.*?</think>", "", ai_text, flags=re.DOTALL
                        ).strip()

                        print(f"🎉 FINAL AI RESPONSE: '{ai_text}'")
                        logger.info(f"AI RESPONSE: '{ai_text}'")

                        # Add assistant response to history
                        ConversationManager.add_message(
                            conversation_history, "assistant", ai_text
                        )

                        return ai_text
                    else:
                        error_text = await response.text()
                        print(f"❌ OpenRouter API ERROR {response.status}: {error_text}")
                        logger.error(
                            f"OpenRouter API error {response.status}: {error_text}"
                        )
                        return "I'm having trouble thinking right now. Could you repeat that?"

        except asyncio.TimeoutError:
            logger.error("OpenRouter API timeout")
            return "I'm thinking too slowly. Could you repeat that?"
        except Exception as e:
            logger.error(f"❌ LLM Error: {e}", exc_info=True)
            import traceback

            traceback.print_exc()
            return "I'm having trouble thinking right now. Could you repeat that?"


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

    async def process_audio_pipeline(
        self, audio_chunks: List[bytes], conversation_history: List[Dict[str, str]]
    ) -> Dict[str, Any]:
        """
        Process audio through complete pipeline

        Args:
            audio_chunks: List of audio byte chunks
            conversation_history: Conversation history

        Returns:
            Dictionary containing results from each step
        """
        results = {
            "transcript": None,
            "voice_emotion": None,
            "ai_response": None,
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

            # Step 1.5: Voice Emotion Analysis
            print("\n📍 STEP 1.5: Voice Emotion Analysis")
            print("-" * 40)
            voice_emotion = await self.emotion_service.analyze_emotion(audio_chunks)
            results["voice_emotion"] = voice_emotion

            if voice_emotion:
                print(f"\n✅ VOICE EMOTION DETECTED")
                print(
                    f"   Emotion: {voice_emotion['emotion']} "
                    f"(confidence: {voice_emotion['confidence']:.2%})"
                )

            # Step 2: LLM Response
            print("\n📍 STEP 2: Generate AI Response (OpenRouter - DeepSeek R1)")
            print("-" * 40)
            ai_response = await self.llm_service.generate_response(
                transcript, conversation_history
            )
            results["ai_response"] = ai_response
            print(f"\n✅ AI RESPONSE READY: '{ai_response}'")

            # Step 3: Text-to-Speech
            print("\n📍 STEP 3: Text-to-Speech (OpenAI TTS API)")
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
