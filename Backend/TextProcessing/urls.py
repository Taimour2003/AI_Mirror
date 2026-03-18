from django.urls import path
from TextProcessing.views import EmotionAnalysisView

app_name = "TextProcessing"

urlpatterns = [
    path("emotion-analysis/", EmotionAnalysisView.as_view(), name="emotion-analysis"),
]
