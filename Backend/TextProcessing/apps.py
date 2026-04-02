from django.apps import AppConfig


class TextConfig(AppConfig):
    """
    Django app configuration for text app.

    Handles text-based communication:
    - Emotion consumer for text emotion relay
    - Text chat functionality
    - Emotion detection from text
    """

    default_auto_field = "django.db.models.BigAutoField"
    name = "textProcessing"
    label = "TextProcessing"
    verbose_name = "Text Processing"
