from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("api.urls")),  # <- adds /api/register/ /api/token/ etc
    path("api/voice-call/", include("VoiceProcessing.urls")),  # <- voice call endpoints
]
