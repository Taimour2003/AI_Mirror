from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth.models import User
from django.db import connection
from .serializers import RegisterSerializer
import json


class RegisterView(APIView):
    """
    Register a new user via email and password.
    
    Returns JWT tokens (refresh + access) on successful registration.
    Uses Django's User model with auto-generated username from email.
    """
    permission_classes = [AllowAny]
    
    def post(self, request):
        try:
            serializer = RegisterSerializer(data=request.data)
            
            if serializer.is_valid():
                user = serializer.save()
                
                # Generate JWT tokens
                refresh = RefreshToken.for_user(user)
                
                return Response(
                    {
                        "message": "User registered successfully",
                        "user": {
                            "id": user.id,
                            "email": user.email,
                            "username": user.username,
                        },
                        "tokens": {
                            "refresh": str(refresh),
                            "access": str(refresh.access_token),
                        }
                    },
                    status=status.HTTP_201_CREATED
                )
            else:
                return Response(
                    {"errors": serializer.errors},
                    status=status.HTTP_400_BAD_REQUEST
                )
        
        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class ProtectedView(APIView):
    """Example of authentication-required endpoint."""
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        return Response(
            {"message": f"Hello {request.user.username}!"},
            status=status.HTTP_200_OK
        )


class TextEmotionAnalysisView(APIView):
    """Emotion detection from text using RoBERTa model."""
    
    def post(self, request):
        try:
            text = request.data.get("text", "")
            
            if not text.strip():
                return Response(
                    {"error": "Text is required"},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # TODO: Integrate with TextProcessing.services for emotion analysis
            # For now, return placeholder
            return Response(
                {"text": text, "emotion": "neutral"},
                status=status.HTTP_200_OK
            )
        
        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class HelloView(APIView):
    """Health check endpoint."""
    
    def get(self, request):
        return Response(
            {"message": "Hello from Django!"},
            status=status.HTTP_200_OK
        )


class ResetPasswordView(APIView):
    """Reset password using Django's native hasher format."""
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            email = (request.data.get("email") or "").strip().lower()
            password = request.data.get("password")

            if not email or not password:
                return Response(
                    {"error": "Email and password are required"},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if len(password) < 6:
                return Response(
                    {"error": "Password must be at least 6 characters"},
                    status=status.HTTP_400_BAD_REQUEST
                )

            user = User.objects.filter(email=email).first()
            if not user:
                return Response(
                    {"error": "User not found"},
                    status=status.HTTP_404_NOT_FOUND
                )

            user.set_password(password)
            user.save(update_fields=["password"])

            return Response(
                {"success": True, "message": "Password reset successful"},
                status=status.HTTP_200_OK
            )
        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
