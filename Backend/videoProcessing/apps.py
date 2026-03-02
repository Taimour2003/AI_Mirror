from django.apps import AppConfig


class VideoConfig(AppConfig):
    """
    Django app configuration for video app.

    Handles video call processing:
    - WebRTC consumer for video calls
    - Signalling consumer for WebRTC connections
    - Visual sentiment analysis (RoBERTa)
    - Real-time emotion detection from video
    """

    default_auto_field = "django.db.models.BigAutoField"
    name = "videoProcessing"
    verbose_name = "Video Processing"
