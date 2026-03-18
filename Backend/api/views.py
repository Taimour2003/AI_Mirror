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
