from django.urls import path
from TextProcessing.views import EmotionAnalysisView, EndSessionView

app_name = "TextProcessing"

urlpatterns = [
    path("emotion-analysis/", EmotionAnalysisView.as_view(), name="emotion-analysis"),
    path("emotion-analysis/end-session/", EndSessionView.as_view(), name="end-session"),
]
