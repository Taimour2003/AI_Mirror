from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path("admin/", admin.site.urls),
    # path("api/", include("api.urls")),  # <- adds /api/register/ /api/token/ etc (api module not found in this branch)
    path("api/", include("common.urls")),  # <- general endpoints
    path("api/", include("textProcessing.urls")),  # <- text processing endpoints
    path("api/voice-call/", include("voiceProcessing.urls")),  # <- voice call endpoints
]
