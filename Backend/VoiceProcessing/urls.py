"""
URL configuration for voice call processing module.
Maps REST API endpoints to views.
"""

from django.urls import path
from VoiceProcessing.views import (
    VoiceCallHealthCheckView,
    VoiceCallValidateMessageView,
    VoiceCallStatsView,
)

app_name = "VoiceProcessing"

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
