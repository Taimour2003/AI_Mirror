from django.urls import path
from textProcessing.views import (
    EmotionAnalysisView,
    EndSessionView,
    SessionsListView,
    RecentSessionsView,
    SessionDetailView,
)

app_name = "textProcessing"

urlpatterns = [
    path("emotion-analysis/", EmotionAnalysisView.as_view(), name="emotion-analysis"),
    path("emotion-analysis/end-session/", EndSessionView.as_view(), name="end-session"),
    path("sessions/list/", SessionsListView.as_view(), name="sessions-list"),
    path("sessions/recent/", RecentSessionsView.as_view(), name="sessions-recent"),
    path("sessions/<uuid:session_id>/", SessionDetailView.as_view(), name="sessions-detail"),
]
