from django.urls import path, include

urlpatterns = [
    path("api/", include("api.urls")),  # ← Register, Token, Protected endpoints
    path("api/", include("common.urls")),  # ← general endpoints
    path("api/", include("TextProcessing.urls")),  # ← text processing endpoints
    path("api/voice-call/", include("VoiceProcessing.urls")),  # ← voice call endpoints
]
