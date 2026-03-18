from django.conf import settings
from django.db import connection
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny
from textProcessing.models import Session
from textProcessing.serializers.chat_serializers import (
    EmotionAnalysisRequestSerializer,
    SessionEndRequestSerializer,
)
from textProcessing.services.chat_pipeline import process_message, end_session_and_embed


def _resolve_auth_uuid_from_email(email):
    if not email:
        return None

    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM auth_user WHERE email = %s LIMIT 1", [email])
        row = cursor.fetchone()
        if row and row[0]:
            return int(row[0])
    return None


def _resolve_request_user_id(request):
    if request.user and request.user.is_authenticated:
        return _resolve_auth_uuid_from_email(getattr(request.user, "email", None))

    service_key = request.headers.get("X-Internal-API-Key")
    service_email = request.headers.get("X-User-Email")

    if service_key and service_email and service_key == settings.INTERNAL_API_KEY:
        return _resolve_auth_uuid_from_email(service_email)

    return None


class EmotionAnalysisView(APIView):
    """Analyze text, persist messages, and generate an assistant response."""
    permission_classes = [AllowAny]
    
    def post(self, request):
        try:
            user_id = _resolve_request_user_id(request)
            if not user_id:
                return Response(
                    {"error": "Authentication required"},
                    status=status.HTTP_401_UNAUTHORIZED,
                )

            serializer = EmotionAnalysisRequestSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)

            payload = serializer.validated_data
            content = payload.get("content") or payload.get("text", "")
            input_type = payload.get("input_type", "text")
            session_id = payload.get("session_id")

            if session_id:
                session = Session.objects.filter(id=session_id).first()
                if not session:
                    return Response(
                        {"error": "Session not found"},
                        status=status.HTTP_404_NOT_FOUND,
                    )
                if session.user_id != user_id:
                    return Response(
                        {"error": "You are not allowed to access this session"},
                        status=status.HTTP_403_FORBIDDEN,
                    )
            else:
                session = Session.objects.create(user_id=user_id, session_type="text")

            result = process_message(
                session=session,
                user_id=user_id,
                content=content,
                input_type=input_type,
            )

            response_data = {
                "session_id": result["session_id"],
                "assistant_response": result["assistant_response"],
                "emotion_primary": result["emotion_primary"],
                "emotion_scores": result["emotion_scores"],
                "rag_used": result["rag_used"],
                "emotions": [
                    {
                        "label": result["emotion_primary"],
                        "score": int(max(result["emotion_scores"].values(), default=0) * 100),
                    }
                ],
                "top_emotion": str(result["emotion_primary"] or "neutral").capitalize(),
                "ai_response": result["assistant_response"],
            }
            return Response(response_data, status=status.HTTP_200_OK)

        except ValueError as error:
            return Response({"error": str(error)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class EndSessionView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            user_id = _resolve_request_user_id(request)
            if not user_id:
                return Response(
                    {"error": "Authentication required"},
                    status=status.HTTP_401_UNAUTHORIZED,
                )

            serializer = SessionEndRequestSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            session_id = serializer.validated_data["session_id"]

            session = Session.objects.filter(id=session_id).first()
            if not session:
                return Response({"error": "Session not found"}, status=status.HTTP_404_NOT_FOUND)
            if session.user_id != user_id:
                return Response(
                    {"error": "You are not allowed to access this session"},
                    status=status.HTTP_403_FORBIDDEN,
                )

            result = end_session_and_embed(session=session, user_id=user_id)
            return Response(result, status=status.HTTP_200_OK)
        except Exception as error:
            return Response(
                {"error": str(error)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

