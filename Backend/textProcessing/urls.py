from django.urls import path
from textProcessing.views import EmotionAnalysisView

app_name = "textProcessing"

urlpatterns = [
    path("emotion-analysis/", EmotionAnalysisView.as_view(), name="emotion-analysis"),
]
