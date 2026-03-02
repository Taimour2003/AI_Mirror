from django.apps import AppConfig


class CommonConfig(AppConfig):
    """
    Django app configuration for common app.

    Provides shared functionality:
    - Audio emotion analyzer (used by voice and video apps)
    - Logging configuration
    - Application constants
    - Prompt templates
    - Common utilities and validators
    """

    default_auto_field = "django.db.models.BigAutoField"
    name = "common"
    verbose_name = "Common Utilities"
