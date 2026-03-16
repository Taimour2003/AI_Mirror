"""
Views for voice call processing.
Handles REST API endpoints for voice call service monitoring and validation.
"""

from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from django.utils import timezone

from voiceProcessing.permissions.voice_call_permissions import (
    VoiceCallSecurityValidator,
)
from voiceProcessing.validators.voice_call_validators import (
    MessageValidator,
)


class VoiceCallHealthCheckView(generics.GenericAPIView):
    """
    API endpoint for health check of voice call service.

    GET /api/voice-call/health/
    """

    permission_classes = [AllowAny]

    def get(self, request, *args, **kwargs):
        """
        Check health status of voice call service

        Returns:
        {
            "success": true,
            "status": "healthy",
            "service": "voice-call",
            "timestamp": "timestamp",
            "components": {...}
        }
        """
        try:
            return Response(
                {
                    "success": True,
                    "status": "healthy",
                    "service": "voice-call",
                    "timestamp": timezone.now().isoformat(),
                    "components": {
                        "websocket": "available",
                        "stt_service": "available",
                        "llm_service": "available",
                        "tts_service": "available",
                        "emotion_service": "available",
                    },
                },
                status=status.HTTP_200_OK,
            )

        except Exception as e:
            return Response(
                {
                    "success": False,
                    "status": "unhealthy",
                    "error": str(e),
                    "timestamp": timezone.now().isoformat(),
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class VoiceCallValidateMessageView(generics.GenericAPIView):
    """
    API endpoint to validate a message before sending via WebSocket.

    POST /api/voice-call/validate-message/
    """

    permission_classes = [AllowAny]

    def post(self, request, *args, **kwargs):
        """
        Validate a message structure before sending

        Request body:
        {
            "type": "message-type",
            "content": "message-content"  # optional
        }

        Returns:
        {
            "success": true,
            "is_valid": true,
            "message": "validation-result"
        }
        """
        try:
            msg_type = request.data.get("type")
            content = request.data.get("content")

            if not msg_type:
                return Response(
                    {
                        "success": False,
                        "is_valid": False,
                        "error": "Message type is required",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Validate message type
            allowed_types = ["audio_data", "video_frame", "text_message"]
            is_valid, error = MessageValidator.validate_message_type(
                msg_type, allowed_types
            )

            if not is_valid:
                return Response(
                    {
                        "success": False,
                        "is_valid": False,
                        "error": error,
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Validate content if provided
            if content:
                is_safe = VoiceCallSecurityValidator.check_malicious_content(content)
                if not is_safe:
                    return Response(
                        {
                            "success": False,
                            "is_valid": False,
                            "error": "Potentially malicious content detected",
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            return Response(
                {
                    "success": True,
                    "is_valid": True,
                    "message": "Message is valid",
                },
                status=status.HTTP_200_OK,
            )

        except Exception as e:
            return Response(
                {
                    "success": False,
                    "error": f"Validation failed: {str(e)}",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class VoiceCallStatsView(generics.GenericAPIView):
    """
    API endpoint to get statistics about voice call usage.

    GET /api/voice-call/stats/
    """

    permission_classes = [AllowAny]

    def get(self, request, *args, **kwargs):
        """
        Get voice call usage statistics

        Returns:
        {
            "success": true,
            "stats": {
                "total_calls": 0,
                "active_rooms": 0,
                "total_duration_minutes": 0,
                "average_call_duration": 0
            },
            "timestamp": "timestamp"
        }
        """
        try:
            # TODO: Implement actual statistics tracking
            # For now, returning placeholder data
            stats = {
                "total_calls": 0,
                "active_rooms": 0,
                "total_duration_minutes": 0,
                "average_call_duration": 0,
            }

            return Response(
                {
                    "success": True,
                    "stats": stats,
                    "timestamp": timezone.now().isoformat(),
                },
                status=status.HTTP_200_OK,
            )

        except Exception as e:
            return Response(
                {
                    "success": False,
                    "error": f"Failed to get stats: {str(e)}",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
