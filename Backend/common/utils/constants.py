"""
Application-wide constants for AiMirrorBackend
Centralizing magic numbers and configuration for better maintainability
"""

# Voice Activity Detection (VAD) Constants
VAD_SILENCE_THRESHOLD_SECONDS = 0.8
VAD_CHECK_INTERVAL_MS = 200
VAD_LOG_INTERVAL_CHECKS = 25  # Log every 5 seconds (25 * 200ms)

# Audio Processing Constants
AUDIO_SAMPLE_RATE_HZ = 16000
AUDIO_TARGET_DBFS = -20.0
AUDIO_SILENCE_LENGTH_MS = 100
AUDIO_SILENCE_THRESHOLD_DBFS = -40
AUDIO_SILENCE_PADDING_MS = 100
AUDIO_MIN_DURATION_MS = 100

# WebRTC Constants
WEBRTC_SILENCE_THRESHOLD_SECONDS = 1.5
WEBRTC_SILENCE_CHECK_INTERVAL_MS = 300
WEBRTC_MIN_FRAMES_BEFORE_PROCESSING = 20  # 0.4 seconds
WEBRTC_MAX_BUFFER_FRAMES = 3000  # 60 seconds
WEBRTC_MERGE_WINDOW_SECONDS = 0.9  # merge short pauses before finalizing turn

# Conversation History
MAX_CONVERSATION_HISTORY_MESSAGES = 20

# LLM Configuration
LLM_MODEL_NAME = "gpt-4o"
LLM_TEMPERATURE = 0.7
LLM_MAX_TOKENS = 150

# TTS Configuration
TTS_MODEL_NAME = "tts-1"
TTS_VOICE_NAME = "alloy"
TTS_FORMAT = "mp3"
TTS_MIN_VALID_BYTES = 10

# STT Configuration
STT_MODEL_NAME = "whisper-1"
STT_TEMPERATURE = 0.0
STT_MAX_TOKEN_LENGTH = 512

# Emotion Detection Thresholds
EMOTION_THRESHOLDS = {
    "angry": {
        "pitch_mean": 210,
        "pitch_std": 55,
        "energy_mean": 0.16,
        "zcr_mean": 0.09,
    },
    "happy": {
        "pitch_mean": 190,
        "pitch_std": 40,
        "energy_mean": 0.12,
        "zcr_mean": 0.06,
    },
    "sad": {
        "pitch_mean": 130,
        "pitch_std": 20,
        "energy_mean": 0.06,
        "zcr_mean": 0.04,
    },
    "neutral": {
        "pitch_mean": 160,
        "pitch_std": 30,
        "energy_mean": 0.09,
        "zcr_mean": 0.05,
    },
    "fear": {
        "pitch_mean": 240,
        "pitch_std": 65,
        "energy_mean": 0.08,
        "zcr_mean": 0.10,
    },
    "surprise": {
        "pitch_mean": 205,
        "pitch_std": 50,
        "energy_mean": 0.14,
        "zcr_mean": 0.07,
    },
}

# Audio Feature Extraction
MFCC_COEFFICIENT_COUNT = 13
PITCH_MIN_FREQUENCY_HZ = 75
PITCH_MAX_FREQUENCY_HZ = 600

# WebSocket Heartbeat
HEARTBEAT_PING_MESSAGE = "ping"
HEARTBEAT_PONG_MESSAGE = "pong"


# """
# Application-wide constants for AiMirrorBackend
# Centralizing magic numbers and configuration for better maintainability
# """

# # Voice Activity Detection (VAD) Constants
# VAD_SILENCE_THRESHOLD_SECONDS = 2.0
# VAD_CHECK_INTERVAL_MS = 200
# VAD_LOG_INTERVAL_CHECKS = 25  # Log every 5 seconds (25 * 200ms)

# # Audio Processing Constants
# AUDIO_SAMPLE_RATE_HZ = 16000
# AUDIO_TARGET_DBFS = -20.0
# AUDIO_SILENCE_LENGTH_MS = 100
# AUDIO_SILENCE_THRESHOLD_DBFS = -45
# AUDIO_SILENCE_PADDING_MS = 100
# AUDIO_MIN_DURATION_MS = 150

# # WebRTC Constants
# # Keep this short for responsive turn-taking; webrtc_consumer adds an
# # extra grace window to avoid splitting on brief pauses.
# WEBRTC_SILENCE_THRESHOLD_SECONDS = 1.4
# WEBRTC_SILENCE_CHECK_INTERVAL_MS = 300
# WEBRTC_MIN_FRAMES_BEFORE_PROCESSING = 20  # 0.4 seconds
# WEBRTC_MAX_BUFFER_FRAMES = 3000  # 60 seconds maximum continuous capture

# # Conversation History
# MAX_CONVERSATION_HISTORY_MESSAGES = 20

# # LLM Configuration
# LLM_MODEL_NAME = "gpt-4o"
# LLM_TEMPERATURE = 0.7
# LLM_MAX_TOKENS = 150

# # TTS Configuration
# TTS_MODEL_NAME = "tts-1"
# TTS_VOICE_NAME = "alloy"
# TTS_FORMAT = "mp3"
# TTS_MIN_VALID_BYTES = 10

# # STT Configuration
# STT_MODEL_NAME = "whisper-1"
# STT_TEMPERATURE = 0.0
# STT_MAX_TOKEN_LENGTH = 512

# # Emotion Detection Thresholds
# EMOTION_THRESHOLDS = {
#     "angry": {
#         "pitch_mean": 210,
#         "pitch_std": 55,
#         "energy_mean": 0.16,
#         "zcr_mean": 0.09,
#     },
#     "happy": {
#         "pitch_mean": 190,
#         "pitch_std": 40,
#         "energy_mean": 0.12,
#         "zcr_mean": 0.06,
#     },
#     "sad": {
#         "pitch_mean": 130,
#         "pitch_std": 20,
#         "energy_mean": 0.06,
#         "zcr_mean": 0.04,
#     },
#     "neutral": {
#         "pitch_mean": 160,
#         "pitch_std": 30,
#         "energy_mean": 0.09,
#         "zcr_mean": 0.05,
#     },
#     "fear": {
#         "pitch_mean": 240,
#         "pitch_std": 65,
#         "energy_mean": 0.08,
#         "zcr_mean": 0.10,
#     },
#     "surprise": {
#         "pitch_mean": 205,
#         "pitch_std": 50,
#         "energy_mean": 0.14,
#         "zcr_mean": 0.07,
#     },
# }

# # Audio Feature Extraction
# MFCC_COEFFICIENT_COUNT = 13
# PITCH_MIN_FREQUENCY_HZ = 75
# PITCH_MAX_FREQUENCY_HZ = 600

# # WebSocket Heartbeat
# HEARTBEAT_PING_MESSAGE = "ping"
# HEARTBEAT_PONG_MESSAGE = "pong"
