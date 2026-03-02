"""
Utility functions for voice call processing.
Contains audio preprocessing, buffer management, and helper functions.
"""

import tempfile
import os
from typing import List, Optional, Tuple
from io import BytesIO
from pydub import AudioSegment

from common.utils.constants import (
    AUDIO_TARGET_DBFS,
    AUDIO_SILENCE_LENGTH_MS,
    AUDIO_SILENCE_THRESHOLD_DBFS,
    AUDIO_SILENCE_PADDING_MS,
)


class AudioProcessor:
    """Audio processing utilities"""

    @staticmethod
    def combine_audio_chunks(audio_chunks: List[bytes]) -> bytes:
        """
        Combine multiple audio chunks into a single blob
        
        Args:
            audio_chunks: List of audio byte chunks
            
        Returns:
            Combined audio bytes
        """
        return b"".join(audio_chunks)

    @staticmethod
    def preprocess_audio(audio_blob: bytes) -> Tuple[AudioSegment, str]:
        """
        Preprocess audio for better STT accuracy
        
        Args:
            audio_blob: Raw audio bytes
            
        Returns:
            Tuple of (processed AudioSegment, temporary file path)
            
        Raises:
            Exception: If audio processing fails
        """
        # Load WAV data using pydub
        audio = AudioSegment.from_file(BytesIO(audio_blob), format="wav")
        
        # Audio preprocessing for better accuracy
        audio = audio.normalize(headroom=AUDIO_TARGET_DBFS)
        audio = audio.strip_silence(
            silence_len=AUDIO_SILENCE_LENGTH_MS,
            silence_thresh=AUDIO_SILENCE_THRESHOLD_DBFS,
            padding=AUDIO_SILENCE_PADDING_MS,
        )
        
        # Ensure mono channel
        if audio.channels > 1:
            audio = audio.set_channels(1)
            print("🎵 Converted to mono channel")
        
        # Export to temporary MP3 file
        tmp = tempfile.NamedTemporaryFile(suffix=".mp3", delete=False)
        audio.export(tmp.name, format="mp3")
        temp_file_path = tmp.name
        tmp.close()
        
        print(f"💾 Exported to temp file: {temp_file_path}")
        return audio, temp_file_path

    @staticmethod
    def get_audio_duration(audio_blob: bytes) -> int:
        """
        Get audio duration in milliseconds
        
        Args:
            audio_blob: Raw audio bytes
            
        Returns:
            Duration in milliseconds
        """
        try:
            audio = AudioSegment.from_file(BytesIO(audio_blob), format="wav")
            return len(audio)
        except Exception as e:
            print(f"⚠️  Error getting audio duration: {e}")
            return 0

    @staticmethod
    def cleanup_temp_file(file_path: str) -> None:
        """
        Clean up temporary file
        
        Args:
            file_path: Path to temporary file
        """
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
                print(f"🗑️  Cleaned up temp file")
            except Exception as e:
                print(f"⚠️  Error removing temp file: {e}")


class BufferManager:
    """Audio buffer management utilities"""

    @staticmethod
    def clear_buffer(buffer: List) -> None:
        """
        Clear buffer by removing all elements
        
        Args:
            buffer: Buffer list to clear
        """
        buffer.clear()

    @staticmethod
    def copy_and_clear_buffer(buffer: List) -> List:
        """
        Copy buffer contents and clear original
        
        Args:
            buffer: Buffer list to copy and clear
            
        Returns:
            Copy of buffer contents
        """
        buffer_copy = list(buffer)
        buffer.clear()
        return buffer_copy

    @staticmethod
    def get_buffer_size(buffer: List) -> int:
        """
        Get buffer size (number of elements)
        
        Args:
            buffer: Buffer list
            
        Returns:
            Number of elements in buffer
        """
        return len(buffer)

    @staticmethod
    def get_buffer_total_bytes(buffer: List[bytes]) -> int:
        """
        Get total bytes in buffer
        
        Args:
            buffer: Buffer list containing bytes
            
        Returns:
            Total size in bytes
        """
        return sum(len(chunk) for chunk in buffer)


class ConversationManager:
    """Conversation history management utilities"""

    @staticmethod
    def add_message(
        history: List[dict],
        role: str,
        content: str
    ) -> None:
        """
        Add message to conversation history
        
        Args:
            history: Conversation history list
            role: Message role (user/assistant/system)
            content: Message content
        """
        history.append({"role": role, "content": content})

    @staticmethod
    def trim_history(
        history: List[dict],
        max_messages: int = 20
    ) -> List[dict]:
        """
        Trim conversation history to keep only recent messages
        
        Args:
            history: Conversation history list
            max_messages: Maximum number of messages to keep
            
        Returns:
            Trimmed history
        """
        if len(history) > max_messages:
            return history[-max_messages:]
        return history

    @staticmethod
    def get_messages_for_llm(
        system_prompt: dict,
        history: List[dict]
    ) -> List[dict]:
        """
        Prepare messages for LLM API call
        
        Args:
            system_prompt: System prompt message
            history: Conversation history
            
        Returns:
            Complete message list for LLM
        """
        return [system_prompt] + history


class TranscriptCleaner:
    """Transcript text cleaning utilities"""

    @staticmethod
    def clean_transcript(transcript: str) -> str:
        """
        Clean and normalize transcript text
        
        Args:
            transcript: Raw transcript text
            
        Returns:
            Cleaned transcript
        """
        if not transcript:
            return "..."
        
        # Strip whitespace
        cleaned = transcript.strip()
        
        # Return default if empty
        if not cleaned:
            return "..."
        
        return cleaned

    @staticmethod
    def is_valid_transcript(transcript: str) -> bool:
        """
        Check if transcript is valid (not empty or placeholder)
        
        Args:
            transcript: Transcript text
            
        Returns:
            True if valid, False otherwise
        """
        if not transcript:
            return False
        
        invalid_transcripts = ["...", "STT FAILED", "", " "]
        return transcript.strip() not in invalid_transcripts


class TimingUtils:
    """Timing and silence detection utilities"""

    @staticmethod
    def calculate_silence_duration(
        current_time: float,
        last_audio_time: Optional[float]
    ) -> float:
        """
        Calculate duration of silence
        
        Args:
            current_time: Current timestamp
            last_audio_time: Last audio received timestamp
            
        Returns:
            Silence duration in seconds
        """
        if last_audio_time is None:
            return 0.0
        return current_time - last_audio_time

    @staticmethod
    def should_process_audio(
        last_audio_time: Optional[float],
        current_time: float,
        threshold_seconds: float
    ) -> bool:
        """
        Check if silence threshold exceeded and audio should be processed
        
        Args:
            last_audio_time: Last audio received timestamp
            current_time: Current timestamp
            threshold_seconds: Silence threshold in seconds
            
        Returns:
            True if should process, False otherwise
        """
        if last_audio_time is None:
            return False
        
        silence_duration = current_time - last_audio_time
        return silence_duration > threshold_seconds
