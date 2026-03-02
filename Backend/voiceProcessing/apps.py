from django.apps import AppConfig


class VoiceConfig(AppConfig):
    """
    Django app configuration for voice app.

    Handles voice call processing:
    - WebSocket consumer for voice calls
    - Speech-to-Text (Whisper)
    - LLM response generation (GPT-4o)
    - Text-to-Speech (TTS)
    - Voice emotion analysis
    """

    default_auto_field = "django.db.models.BigAutoField"
    name = "voiceProcessing"
    verbose_name = "Voice Processing"
