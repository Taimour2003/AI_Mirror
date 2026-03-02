"""
Voice Processing Service
Extracts voice call processing logic (STT, LLM, TTS) into a reusable service class.
Follows Single Responsibility Principle by separating business logic from WebSocket handling.
"""

from typing import List, Dict, Optional
import asyncio
import os
import tempfile
import base64
from io import BytesIO

from pydub import AudioSegment
from openai import OpenAI

from common.utils.constants import (
    AUDIO_TARGET_DBFS,
    AUDIO_SILENCE_LENGTH_MS,
    AUDIO_SILENCE_THRESHOLD_DBFS,
    AUDIO_SILENCE_PADDING_MS,
    AUDIO_MIN_DURATION_MS,
    MAX_CONVERSATION_HISTORY_MESSAGES,
    LLM_MODEL_NAME,
    LLM_TEMPERATURE,
    LLM_MAX_TOKENS,
    TTS_MODEL_NAME,
    TTS_VOICE_NAME,
    TTS_FORMAT,
    TTS_MIN_VALID_BYTES,
    STT_MODEL_NAME,
    STT_TEMPERATURE,
)
from common.utils.prompts import VOICE_CALL_SYSTEM_PROMPT, STT_CONTEXT_PROMPT
from common.utils.logging_config import consumer_logger as logger


class VoiceProcessingService:
    """
    Service class for voice call processing pipeline.

    Responsibilities:
    - Speech-to-Text transcription
    - LLM-based response generation
    - Text-to-Speech synthesis
    - Conversation history management
    """

    def __init__(self, openai_client: Optional[OpenAI] = None) -> None:
        """
        Initialize voice processing service.

        Args:
            openai_client: OpenAI client instance (creates new one if None)
        """
        self.client = openai_client or OpenAI()
        self.conversation_history: List[Dict[str, str]] = []
        logger.info("VoiceProcessingService initialized")

    async def transcribe_audio(self, audio_chunks: List[bytes]) -> str:
        """
        Convert speech to text using OpenAI Whisper API.

        Args:
            audio_chunks: List of audio byte chunks

        Returns:
            Transcribed text or error message
        """
        if not audio_chunks:
            logger.warning("No audio chunks provided for transcription")
            return "..."

        full_audio_blob = b"".join(audio_chunks)
        logger.info(f"Transcribing {len(full_audio_blob)} bytes of audio")

        temp_file_path = None

        try:
            # Load and preprocess audio
            audio = AudioSegment.from_file(BytesIO(full_audio_blob), format="wav")
            audio_duration_ms = len(audio)
            logger.debug(
                f"Audio duration: {audio_duration_ms}ms ({audio_duration_ms/1000:.2f}s)"
            )

            # Validate audio length
            if audio_duration_ms < AUDIO_MIN_DURATION_MS:
                logger.warning(f"Audio too short ({audio_duration_ms}ms), skipping")
                return "..."

            # Audio preprocessing for better accuracy
            audio = self._preprocess_audio(audio)

            # Export to temporary file for Whisper API
            with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
                audio.export(tmp.name, format="mp3")
                temp_file_path = tmp.name
                logger.debug(f"Exported audio to temp file: {temp_file_path}")

            # Transcribe using OpenAI Whisper
            transcript = await self._call_whisper_api(temp_file_path)

            # Clean and validate transcript
            transcript = transcript.strip() if transcript else "..."
            logger.info(f"Transcription result: '{transcript}'")

            return transcript

        except Exception as e:
            logger.error(f"STT error: {e}", exc_info=True)
            return "STT FAILED"

        finally:
            # Clean up temp file
            if temp_file_path and os.path.exists(temp_file_path):
                try:
                    os.remove(temp_file_path)
                    logger.debug("Cleaned up temp file")
                except Exception as e:
                    logger.warning(f"Error removing temp file: {e}")

    def _preprocess_audio(self, audio: AudioSegment) -> AudioSegment:
        """
        Preprocess audio for better transcription accuracy.

        Args:
            audio: Input audio segment

        Returns:
            Preprocessed audio segment
        """
        # 1. Normalize volume
        change_in_dBFS = AUDIO_TARGET_DBFS - audio.dBFS
        logger.debug(
            f"Original level: {audio.dBFS:.2f} dBFS, applying {change_in_dBFS:.2f} dB gain"
        )
        audio = audio.apply_gain(change_in_dBFS)

        # 2. Remove leading/trailing silence
        audio = audio.strip_silence(
            silence_len=AUDIO_SILENCE_LENGTH_MS,
            silence_thresh=AUDIO_SILENCE_THRESHOLD_DBFS,
            padding=AUDIO_SILENCE_PADDING_MS,
        )
        logger.debug(f"After silence trimming: {len(audio)}ms")

        # 3. Ensure mono channel
        if audio.channels > 1:
            audio = audio.set_channels(1)
            logger.debug("Converted to mono channel")

        return audio

    async def _call_whisper_api(self, audio_file_path: str) -> str:
        """
        Call OpenAI Whisper API for transcription.

        Args:
            audio_file_path: Path to audio file

        Returns:
            Transcribed text
        """

        def transcribe_sync() -> str:
            with open(audio_file_path, "rb") as audio_file:
                response = self.client.audio.transcriptions.create(
                    model=STT_MODEL_NAME,
                    file=audio_file,
                    response_format="verbose_json",
                    temperature=STT_TEMPERATURE,
                    prompt=STT_CONTEXT_PROMPT,
                )
                return response.text if hasattr(response, "text") else str(response)

        logger.debug("Calling OpenAI Whisper API...")
        transcript = await asyncio.to_thread(transcribe_sync)
        return transcript

    async def generate_response(self, user_message: str) -> str:
        """
        Generate AI response using OpenAI GPT.

        Args:
            user_message: User's transcribed message

        Returns:
            AI-generated response
        """
        # Add user message to history
        self.conversation_history.append({"role": "user", "content": user_message})

        # Trim conversation history to prevent context overflow
        if len(self.conversation_history) > MAX_CONVERSATION_HISTORY_MESSAGES:
            self.conversation_history = self.conversation_history[
                -MAX_CONVERSATION_HISTORY_MESSAGES:
            ]
            logger.debug(
                f"Trimmed conversation history to {MAX_CONVERSATION_HISTORY_MESSAGES} messages"
            )

        messages = [VOICE_CALL_SYSTEM_PROMPT] + self.conversation_history

        def generate_sync() -> str:
            response = self.client.chat.completions.create(
                model=LLM_MODEL_NAME,
                messages=messages,
                temperature=LLM_TEMPERATURE,
                max_tokens=LLM_MAX_TOKENS,
            )
            return response.choices[0].message.content

        try:
            logger.debug("Calling OpenAI GPT API...")
            ai_text = await asyncio.to_thread(generate_sync)

            # Add assistant response to history
            self.conversation_history.append({"role": "assistant", "content": ai_text})

            logger.info(f"Generated response: '{ai_text[:100]}...'")
            return ai_text

        except Exception as e:
            logger.error(f"LLM error: {e}", exc_info=True)
            return "I'm having trouble thinking right now. Could you repeat that?"

    async def synthesize_speech(self, text: str) -> Optional[bytes]:
        """
        Convert text to speech using OpenAI TTS.

        Args:
            text: Text to synthesize

        Returns:
            Audio bytes in MP3 format, or None on error
        """

        def tts_sync() -> bytes:
            response = self.client.audio.speech.create(
                model=TTS_MODEL_NAME,
                voice=TTS_VOICE_NAME,
                input=text,
                response_format=TTS_FORMAT,
            )
            return response.read()

        try:
            logger.debug("Calling OpenAI TTS API...")
            audio_bytes = await asyncio.to_thread(tts_sync)

            # Validate audio data
            if not audio_bytes or len(audio_bytes) < TTS_MIN_VALID_BYTES:
                logger.warning("Empty or invalid audio response from OpenAI")
                return None

            # Check for valid MP3 header
            is_valid = self._validate_mp3(audio_bytes)

            if is_valid:
                logger.info(f"Generated valid MP3 audio: {len(audio_bytes)} bytes")
            else:
                logger.warning(f"Invalid MP3 header detected")

            return audio_bytes

        except Exception as e:
            logger.error(f"TTS error: {e}", exc_info=True)
            return None

    def _validate_mp3(self, audio_bytes: bytes) -> bool:
        """
        Validate MP3 audio format.

        Args:
            audio_bytes: Audio bytes to validate

        Returns:
            True if valid MP3, False otherwise
        """
        if len(audio_bytes) < 3:
            return False

        header = audio_bytes[:3]
        return header == b"ID3" or (
            audio_bytes[0] == 0xFF and (audio_bytes[1] & 0xE0) == 0xE0
        )

    def clear_history(self) -> None:
        """Clear conversation history."""
        self.conversation_history.clear()
        logger.info("Conversation history cleared")
