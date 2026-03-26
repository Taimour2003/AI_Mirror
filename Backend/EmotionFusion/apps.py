from django.apps import AppConfig
from django.conf import settings


class EmotionFusionConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "EmotionFusion"
    verbose_name = "Emotion Fusion"

    def ready(self):
        # Optional preload to reduce first-turn latency and avoid lazy-load during active calls.
        if getattr(settings, "PRELOAD_TEXT_EMOTION_MODEL", True):
            try:
                from EmotionFusion.services.text_emotion_service import (
                    preload_text_emotion_model,
                )

                preload_text_emotion_model()
            except Exception:
                # Keep startup resilient; service can still lazy-load later.
                pass
