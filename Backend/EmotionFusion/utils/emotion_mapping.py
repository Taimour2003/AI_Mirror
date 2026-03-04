"""
Emotion Label Mapping Tables
=============================
Maps modality-specific emotion labels to a shared 7-emotion space.

Three modalities produce emotions in different label spaces:
  - Face   (face-api.js)  → happy, sad, angry, fearful, disgusted, surprised, neutral
  - Voice  (audio rules)  → angry, happy, sad, neutral, fear, surprise
  - Text   (RoBERTa GoEmotions 28-class) → admiration, amusement, anger, ...

All three are mapped to:
  COMMON_EMOTIONS = [angry, happy, sad, fear, surprise, disgust, neutral]
"""

from typing import List, Dict

# ─── Common 7-Emotion Space ──────────────────────────────────────────────────

COMMON_EMOTIONS: List[str] = [
    "angry",
    "happy",
    "sad",
    "fear",
    "surprise",
    "disgust",
    "neutral",
]

# ─── GoEmotions 28 Labels → 7 Common ─────────────────────────────────────────
# Model: chrafay/my-roberta-model (GoEmotions)
GOEMOTIONS_TO_COMMON: Dict[str, str] = {
    # ── angry
    "anger": "angry",
    "annoyance": "angry",
    "disapproval": "angry",
    # ── happy
    "admiration": "happy",
    "amusement": "happy",
    "approval": "happy",
    "caring": "happy",
    "desire": "happy",
    "excitement": "happy",
    "gratitude": "happy",
    "joy": "happy",
    "love": "happy",
    "optimism": "happy",
    "pride": "happy",
    "relief": "happy",
    # ── sad
    "disappointment": "sad",
    "grief": "sad",
    "remorse": "sad",
    "sadness": "sad",
    # ── fear
    "fear": "fear",
    "nervousness": "fear",
    # ── surprise
    "realization": "surprise",
    "surprise": "surprise",
    # ── disgust
    "disgust": "disgust",
    "embarrassment": "disgust",
    # ── neutral
    "confusion": "neutral",
    "curiosity": "neutral",
    "neutral": "neutral",
}

# ─── Face-api.js Labels → 7 Common ───────────────────────────────────────────
# face-api.js outputs: happy, sad, angry, fearful, disgusted, surprised, neutral
FACEAPI_TO_COMMON: Dict[str, str] = {
    "happy": "happy",
    "sad": "sad",
    "angry": "angry",
    "fearful": "fear",
    "disgusted": "disgust",
    "surprised": "surprise",
    "neutral": "neutral",
    # Aliases (some frontends send these directly)
    "fear": "fear",
    "disgust": "disgust",
    "surprise": "surprise",
}

# ─── Audio Emotion Analyzer Labels → 7 Common ────────────────────────────────
# common/services/audio_emotion_analyzer.py outputs these 6 labels
VOICE_TO_COMMON: Dict[str, str] = {
    "angry": "angry",
    "happy": "happy",
    "sad": "sad",
    "neutral": "neutral",
    "fear": "fear",
    "surprise": "surprise",
    # disgust not detected by voice analyzer — falls back to neutral
}
