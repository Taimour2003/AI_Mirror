"""
URL configuration for voice call processing module.
Maps REST API endpoints to views.
"""

from django.urls import path
from voiceProcessing.views import (
    VoiceCallHealthCheckView,
    VoiceCallValidateMessageView,
    VoiceCallStatsView,
)

app_name = "voiceProcessing"

urlpatterns = [
    # Service health and validation
    path("health/", VoiceCallHealthCheckView.as_view(), name="health-check"),
    path(
        "validate-message/",
        VoiceCallValidateMessageView.as_view(),
        name="validate-message",
    ),
    # Statistics
    path("stats/", VoiceCallStatsView.as_view(), name="stats"),
]
