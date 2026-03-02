"""
Centralized logging configuration for AiMirrorBackend
Replacing print statements with proper structured logging
"""

import logging
import sys


def setup_logger(name: str, level: int = logging.INFO) -> logging.Logger:
    """
    Create a configured logger instance

    Args:
        name: Logger name (typically __name__ of the module)
        level: Logging level (default: INFO)

    Returns:
        Configured logger instance
    """
    logger = logging.getLogger(name)
    logger.setLevel(level)

    # Avoid duplicate handlers
    if not logger.handlers:
        # Console handler with formatting
        handler = logging.StreamHandler(sys.stdout)
        handler.setLevel(level)

        # Format: [2024-01-15 10:30:45] INFO [module_name] Message
        formatter = logging.Formatter(
            "[%(asctime)s] %(levelname)s [%(name)s] %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)

    return logger


# Pre-configured loggers for common modules
audio_emotion_logger = setup_logger("audio_emotion_analyzer")
consumer_logger = setup_logger("consumers")
webrtc_logger = setup_logger("webrtc_consumer")
