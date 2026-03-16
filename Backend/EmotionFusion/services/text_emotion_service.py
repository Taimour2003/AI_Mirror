"""
Text Emotion Service
=====================
Detects emotion from text using the RoBERTa GoEmotions model.

Shared service used by:
  - EmotionFusion (fused emotion pipeline)
  - videoProcessing (webrtc_consumer)
  - voiceProcessing (voice_call_services)

Model: chrafay/my-roberta-model (28-class GoEmotions)
Outputs: {"emotion": "sadness", "confidence": 0.78, "class_id": 25}
"""

import logging
from typing import Dict, Optional

logger = logging.getLogger(__name__)

# ─── GoEmotions 28-Class Label Map ───────────────────────────────────────────

GOEMOTIONS_LABELS: Dict[int, str] = {
    0: "admiration",
    1: "amusement",
    2: "anger",
    3: "annoyance",
    4: "approval",
    5: "caring",
    6: "confusion",
    7: "curiosity",
    8: "desire",
    9: "disappointment",
    10: "disapproval",
    11: "disgust",
    12: "embarrassment",
    13: "excitement",
    14: "fear",
    15: "gratitude",
    16: "grief",
    17: "joy",
    18: "love",
    19: "nervousness",
    20: "optimism",
    21: "pride",
    22: "realization",
    23: "relief",
    24: "remorse",
    25: "sadness",
    26: "surprise",
    27: "neutral",
}


# ─── Lazy-Loaded Model Singleton ─────────────────────────────────────────────


class TextEmotionModelLoader:
    """
    Lazy-loaded singleton for the RoBERTa GoEmotions model.
    Model is loaded once on first use and reused across all calls.
    """

    _tokenizer = None
    _model = None
    _load_attempted: bool = False

    @classmethod
    def get_tokenizer(cls):
        cls._ensure_loaded()
        return cls._tokenizer

    @classmethod
    def get_model(cls):
        cls._ensure_loaded()
        return cls._model

    @classmethod
    def _ensure_loaded(cls) -> None:
        if cls._load_attempted:
            return

        cls._load_attempted = True
        try:
            from transformers import AutoTokenizer, AutoModelForSequenceClassification

            cls._tokenizer = AutoTokenizer.from_pretrained("chrafay/my-roberta-model")
            cls._model = AutoModelForSequenceClassification.from_pretrained(
                "chrafay/my-roberta-model"
            )
            cls._model.eval()
            logger.info("✅ RoBERTa text emotion model loaded successfully")
        except Exception as e:
            logger.error(f"❌ Failed to load RoBERTa model: {e}", exc_info=True)


# ─── Public API ───────────────────────────────────────────────────────────────


def analyze_text_emotion(text: str) -> Dict:
    """
    Analyze emotion from text using the RoBERTa GoEmotions model.

    This function is safe to call from a thread (blocking — no async).

    Args:
        text: Input text to analyze (e.g. "I feel terrible today")

    Returns:
        On success: {"emotion": "sadness", "confidence": 0.78, "class_id": 25}
        On failure: {"emotion": "neutral", "confidence": 0.0, "error": "..."}
    """
    if not text or not text.strip():
        return {"emotion": "neutral", "confidence": 0.0, "error": "Empty text"}

    tokenizer = TextEmotionModelLoader.get_tokenizer()
    model = TextEmotionModelLoader.get_model()

    if not tokenizer or not model:
        return {
            "emotion": "neutral",
            "confidence": 0.0,
            "error": "Model not loaded",
        }

    try:
        import torch

        inputs = tokenizer(
            text,
            return_tensors="pt",
            truncation=True,
            max_length=512,
            padding=True,
        )

        with torch.no_grad():
            outputs = model(**inputs)
            logits = outputs.logits
            probabilities = torch.nn.functional.softmax(logits, dim=-1)
            predicted_class = torch.argmax(probabilities, dim=-1).item()
            confidence = probabilities[0][predicted_class].item()

        emotion_label = GOEMOTIONS_LABELS.get(predicted_class, "neutral")

        logger.info(
            f"📝 Text emotion: {emotion_label} "
            f"(confidence: {confidence:.2%}, class_id: {predicted_class})"
        )

        return {
            "emotion": emotion_label,
            "confidence": round(confidence, 4),
            "class_id": predicted_class,
        }

    except Exception as e:
        logger.error(f"❌ Text emotion analysis error: {e}", exc_info=True)
        return {
            "emotion": "neutral",
            "confidence": 0.0,
            "error": str(e),
        }
