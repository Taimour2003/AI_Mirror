import logging
import os
import sys
import threading

from django.apps import AppConfig


logger = logging.getLogger(__name__)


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

    _warmup_started = False

    def ready(self):
        # Avoid expensive warmup during management commands that don't need runtime models.
        management_commands_to_skip = {
            "makemigrations",
            "migrate",
            "collectstatic",
            "createsuperuser",
            "shell",
            "test",
        }
        if any(cmd in sys.argv for cmd in management_commands_to_skip):
            return

        # Prevent duplicate startup warmup in autoreload scenarios.
        if self.__class__._warmup_started:
            return
        if os.environ.get("RUN_MAIN") == "false":
            return

        self.__class__._warmup_started = True

        def _warmup_services() -> None:
            try:
                from common.services.audio_emotion_analyzer import (
                    preload_audio_emotion_analyzer,
                )
                from EmotionFusion.services.text_emotion_service import (
                    preload_text_emotion_model,
                )
                from EmotionFusion.services.emotion_fusion_service import (
                    get_emotion_fusion_service,
                )

                preload_audio_emotion_analyzer()
                preload_text_emotion_model()
                get_emotion_fusion_service()
                logger.info(
                    "✅ Video runtime warmup completed (audio analyzer, text model, fusion service)"
                )
            except Exception as exc:
                logger.warning("Video runtime warmup failed: %s", exc)

        threading.Thread(target=_warmup_services, daemon=True).start()
