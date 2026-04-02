"""
Serializers for voice call WebSocket messages.
Handles validation and serialization of incoming/outgoing data.
"""

from typing import Dict, Optional, Any


class AudioDataSerializer:
    """Serializer for incoming audio data messages"""

    @staticmethod
    def validate(data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Validate audio data message structure

        Args:
            data: Raw message data

        Returns:
            Validated data dictionary

        Raises:
            ValueError: If validation fails
        """
        if not isinstance(data, dict):
            raise ValueError("Audio data must be a dictionary")

        if "audio" not in data:
            raise ValueError("Missing 'audio' field")

        audio_base64 = data.get("audio")
        if not isinstance(audio_base64, str):
            raise ValueError("Audio must be a base64 string")

        timestamp = data.get("timestamp", "unknown")

        return {
            "audio": audio_base64,
            "timestamp": timestamp,
        }


class VideoFrameSerializer:
    """Serializer for incoming video frame messages"""

    @staticmethod
    def validate(data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Validate video frame message structure

        Args:
            data: Raw message data

        Returns:
            Validated data dictionary

        Raises:
            ValueError: If validation fails
        """
        if not isinstance(data, dict):
            raise ValueError("Video data must be a dictionary")

        if "frame" not in data:
            raise ValueError("Missing 'frame' field")

        frame_base64 = data.get("frame")
        if not isinstance(frame_base64, str):
            raise ValueError("Frame must be a base64 string")

        return {
            "frame": frame_base64,
        }


class TranscriptSerializer:
    """Serializer for outgoing transcript messages"""

    @staticmethod
    def serialize(text: str, timestamp: float, rag_used: bool = False) -> Dict[str, Any]:
        """
        Serialize transcript data for sending to client

        Args:
            text: Transcript text
            timestamp: Message timestamp

        Returns:
            Serialized message dictionary
        """
        return {
            "type": "transcript",
            "text": text,
            "rag_used": rag_used,
            "timestamp": timestamp,
        }


class VoiceEmotionSerializer:
    """Serializer for outgoing voice emotion messages"""

    @staticmethod
    def serialize(
        emotion: str, confidence: float, features: Dict[str, Any], timestamp: float
    ) -> Dict[str, Any]:
        """
        Serialize voice emotion data for sending to client

        Args:
            emotion: Detected emotion label
            confidence: Confidence score
            features: Extracted audio features
            timestamp: Message timestamp

        Returns:
            Serialized message dictionary
        """
        return {
            "type": "voice_emotion",
            "emotion": emotion,
            "confidence": confidence,
            "features": features,
            "timestamp": timestamp,
        }


class AudioReceivedSerializer:
    """Serializer for audio acknowledgment messages"""

    @staticmethod
    def serialize(chunk_size: int, buffer_size: int, timestamp: str) -> Dict[str, Any]:
        """
        Serialize audio received acknowledgment

        Args:
            chunk_size: Size of received audio chunk
            buffer_size: Current buffer size
            timestamp: Message timestamp

        Returns:
            Serialized message dictionary
        """
        return {
            "type": "audio_received",
            "status": "✓ Audio chunk received at backend",
            "chunk_size": chunk_size,
            "buffer_size": buffer_size,
            "timestamp": timestamp,
        }


class TTSAudioSerializer:
    """Serializer for outgoing TTS audio messages"""

    @staticmethod
    def serialize(audio_base64: str, complete: bool = True) -> Dict[str, Any]:
        """
        Serialize TTS audio data for sending to client

        Args:
            audio_base64: Base64-encoded audio data
            complete: Whether audio is complete

        Returns:
            Serialized message dictionary
        """
        return {
            "type": "tts_audio",
            "audio": audio_base64,
            "complete": complete,
        }


class FusedEmotionSerializer:
    """Serializer for outgoing fused emotion messages (multi-modal fusion result)"""

    @staticmethod
    def serialize(
        emotion: str,
        confidence: float,
        scores: Dict[str, float],
        modalities_used: list,
        modality_emotions: Dict[str, str],
        timestamp: float,
    ) -> Dict[str, Any]:
        """
        Serialize fused emotion data for sending to client.

        Args:
            emotion: Winning fused emotion label (one of 7 common emotions)
            confidence: Fused confidence score (0.0–1.0)
            scores: Score for each of the 7 common emotions
            modalities_used: Which modalities contributed (e.g. ["face", "voice"])
            modality_emotions: Per-modality mapped emotion (e.g. {"face": "sad"})
            timestamp: Message timestamp

        Returns:
            Serialized message dictionary
        """
        return {
            "type": "fused_emotion",
            "emotion": emotion,
            "confidence": confidence,
            "scores": scores,
            "modalities_used": modalities_used,
            "modality_emotions": modality_emotions,
            "timestamp": timestamp,
        }


class AIResponseSerializer:
    """Serializer for AI response text messages"""

    @staticmethod
    def serialize(message: str) -> Dict[str, Any]:
        """
        Serialize AI response message

        Args:
            message: Response text

        Returns:
            Serialized message dictionary
        """
        return {
            "type": "ai_response",
            "message": message,
        }
