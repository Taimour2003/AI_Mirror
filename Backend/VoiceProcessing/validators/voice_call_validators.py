"""
Validators for voice call processing.
Contains validation logic for audio data, messages, and inputs.
"""

import base64
from typing import List, Optional, Tuple


class AudioValidator:
    """Validator for audio data"""

    @staticmethod
    def validate_base64_audio(audio_base64: str) -> Tuple[bool, Optional[str]]:
        """
        Validate base64-encoded audio data

        Args:
            audio_base64: Base64-encoded audio string

        Returns:
            Tuple of (is_valid, error_message)
        """
        if not audio_base64:
            return False, "Audio data is empty"

        if not isinstance(audio_base64, str):
            return False, "Audio must be a string"

        try:
            # Try to decode base64
            decoded = base64.b64decode(audio_base64)
            if len(decoded) == 0:
                return False, "Decoded audio is empty"
            return True, None
        except Exception as e:
            return False, f"Invalid base64 encoding: {str(e)}"

    @staticmethod
    def validate_audio_chunks(audio_chunks: List[bytes]) -> Tuple[bool, Optional[str]]:
        """
        Validate list of audio chunks

        Args:
            audio_chunks: List of audio byte chunks

        Returns:
            Tuple of (is_valid, error_message)
        """
        if not audio_chunks:
            return False, "No audio chunks provided"

        if not isinstance(audio_chunks, list):
            return False, "Audio chunks must be a list"

        for i, chunk in enumerate(audio_chunks):
            if not isinstance(chunk, bytes):
                return False, f"Chunk {i} is not bytes type"
            if len(chunk) == 0:
                return False, f"Chunk {i} is empty"

        return True, None

    @staticmethod
    def validate_audio_duration(duration_ms: int) -> Tuple[bool, Optional[str]]:
        """
        Validate audio duration (should not be too short)

        Args:
            duration_ms: Audio duration in milliseconds

        Returns:
            Tuple of (is_valid, error_message)
        """
        MIN_DURATION_MS = 100  # Minimum 100ms
        MAX_DURATION_MS = 300000  # Maximum 5 minutes

        if duration_ms < MIN_DURATION_MS:
            return False, f"Audio too short ({duration_ms}ms < {MIN_DURATION_MS}ms)"

        if duration_ms > MAX_DURATION_MS:
            return False, f"Audio too long ({duration_ms}ms > {MAX_DURATION_MS}ms)"

        return True, None

    @staticmethod
    def validate_mp3_header(audio_bytes: bytes) -> Tuple[bool, Optional[str]]:
        """
        Validate MP3 audio header

        Args:
            audio_bytes: Raw audio bytes

        Returns:
            Tuple of (is_valid, error_message)
        """
        if len(audio_bytes) < 3:
            return False, "Audio data too short for header validation"

        header = audio_bytes[:3]
        # Check for ID3 tag or MP3 frame sync
        is_valid_mp3 = header == b"ID3" or (
            audio_bytes[0] == 0xFF and (audio_bytes[1] & 0xE0) == 0xE0
        )

        if not is_valid_mp3:
            return False, f"Invalid MP3 header: {header.hex()}"

        return True, None


class MessageValidator:
    """Validator for WebSocket messages"""

    @staticmethod
    def validate_message_type(
        msg_type: str, allowed_types: List[str]
    ) -> Tuple[bool, Optional[str]]:
        """
        Validate message type

        Args:
            msg_type: Message type string
            allowed_types: List of allowed message types

        Returns:
            Tuple of (is_valid, error_message)
        """
        if not msg_type:
            return False, "Message type is missing"

        if msg_type not in allowed_types:
            return False, f"Unknown message type: {msg_type}"

        return True, None

    @staticmethod
    def validate_text_content(
        text: str, max_length: int = 10000
    ) -> Tuple[bool, Optional[str]]:
        """
        Validate text content

        Args:
            text: Text content to validate
            max_length: Maximum allowed length

        Returns:
            Tuple of (is_valid, error_message)
        """
        if not text:
            return False, "Text content is empty"

        if not isinstance(text, str):
            return False, "Text must be a string"

        if len(text) > max_length:
            return False, f"Text too long ({len(text)} > {max_length})"

        return True, None


class TranscriptValidator:
    """Validator for transcript data"""

    @staticmethod
    def validate_transcript(transcript: str) -> Tuple[bool, Optional[str]]:
        """
        Validate transcript text

        Args:
            transcript: Transcript text

        Returns:
            Tuple of (is_valid, error_message)
        """
        if not transcript:
            return False, "Transcript is empty"

        # Check for invalid/placeholder transcripts
        invalid_transcripts = ["...", "STT FAILED", "", " "]
        if transcript.strip() in invalid_transcripts:
            return False, f"Invalid transcript: '{transcript}'"

        # Check minimum length
        if len(transcript.strip()) < 2:
            return False, "Transcript too short"

        return True, None


class ConversationValidator:
    """Validator for conversation history"""

    @staticmethod
    def validate_conversation_message(message: dict) -> Tuple[bool, Optional[str]]:
        """
        Validate conversation message structure

        Args:
            message: Conversation message dictionary

        Returns:
            Tuple of (is_valid, error_message)
        """
        if not isinstance(message, dict):
            return False, "Message must be a dictionary"

        if "role" not in message:
            return False, "Message missing 'role' field"

        if "content" not in message:
            return False, "Message missing 'content' field"

        allowed_roles = ["system", "user", "assistant"]
        if message["role"] not in allowed_roles:
            return False, f"Invalid role: {message['role']}"

        if not message["content"]:
            return False, "Message content is empty"

        return True, None

    @staticmethod
    def validate_conversation_history(
        history: List[dict], max_messages: int = 50
    ) -> Tuple[bool, Optional[str]]:
        """
        Validate entire conversation history

        Args:
            history: List of conversation messages
            max_messages: Maximum allowed messages

        Returns:
            Tuple of (is_valid, error_message)
        """
        if not isinstance(history, list):
            return False, "History must be a list"

        if len(history) > max_messages:
            return False, f"Too many messages ({len(history)} > {max_messages})"

        for i, message in enumerate(history):
            is_valid, error = ConversationValidator.validate_conversation_message(
                message
            )
            if not is_valid:
                return False, f"Message {i}: {error}"

        return True, None
