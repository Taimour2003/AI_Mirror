"""
Emotion Fusion Service — Confidence-Weighted Score Fusion
==========================================================

Fuses emotion detections from 3 modalities into a single emotion:

  ┌────────────┬─────────────────────────────┬────────┐
  │ Modality   │ Source                      │ Weight │
  ├────────────┼─────────────────────────────┼────────┤
  │ face       │ Camera / face-api.js        │ 0.45   │
  │ text       │ RoBERTa GoEmotions (28-cls) │ 0.35   │
  │ voice      │ Audio pitch/energy rules    │ 0.20   │
  └────────────┴─────────────────────────────┴────────┘

Algorithm (Soft Confidence-Weighted Score Fusion):
─────────────────────────────────────────────────
1. Map each modality's raw label to the common 7-emotion space.

2. Build a "soft distribution" for each modality:
   - Winning emotion  → confidence score
   - All other emotions → remaining probability / (n-1)
   Example: face says "sad" at 85% with 7 emotions
     sad      = 0.85
     others   = (1 - 0.85) / 6 = 0.025 each

   Why? So a modality doesn't fully "veto" non-winning emotions
   when it is wrong or uncertain.

3. Weighted sum across modalities:
   fused(e) = Σ  w_m × p_m(e)   for each available modality m
              ─────────────────
              Σ  w_m

4. Emotion with the highest fused score wins.

Missing Modality Handling:
──────────────────────────
If any modality is unavailable (None), its weight is excluded
from the denominator — other modalities absorb the slack
automatically without needing code changes.
"""

import logging
from typing import Dict, List, Optional

from EmotionFusion.utils.emotion_mapping import (
    COMMON_EMOTIONS,
    FACEAPI_TO_COMMON,
    GOEMOTIONS_TO_COMMON,
    VOICE_TO_COMMON,
)

logger = logging.getLogger(__name__)


class EmotionFusionService:
    """
    Fuses emotion predictions from voice, text, and face modalities
    using confidence-weighted score fusion.

    Usage:
        service = EmotionFusionService()
        result = service.fuse(
            face_emotion={"emotion": "sad",     "confidence": 0.85},
            voice_emotion={"emotion": "neutral", "confidence": 0.60},
            text_emotion={"emotion": "sadness",  "confidence": 0.78},
        )
        # result = {
        #   "emotion": "sad",
        #   "confidence": 0.66,
        #   "scores": {"sad": 0.66, "neutral": 0.15, ...},
        #   "modalities_used": ["face", "text", "voice"],
        #   "modality_emotions": {"face": "sad", "text": "sad", "voice": "neutral"},
        # }
    """

    # Modality reliability weights (must sum to 1.0 across all 3)
    MODALITY_WEIGHTS: Dict[str, float] = {
        "face": 0.45,  # Most direct — visual expression is hardest to fake
        "text": 0.35,  # High semantic content — words carry strong meaning
        "voice": 0.20,  # Rule-based acoustic features — lower accuracy
    }

    # Label-to-common-emotion maps per modality
    _MAPS = {
        "face": FACEAPI_TO_COMMON,
        "text": GOEMOTIONS_TO_COMMON,
        "voice": VOICE_TO_COMMON,
    }

    # ─── Public API ───────────────────────────────────────────────────────────

    def fuse(
        self,
        face_emotion: Optional[Dict] = None,
        voice_emotion: Optional[Dict] = None,
        text_emotion: Optional[Dict] = None,
    ) -> Dict:
        """
        Fuse all available modality emotions into one single emotion.

        Args:
            face_emotion:
                Dict with keys "emotion" (face-api.js label) and "confidence" (0–1 or 0–100).
                E.g.: {"emotion": "fearful", "confidence": 0.72}
                      {"emotion": "sad",     "confidence": 82.5}   ← 0-100 scale OK

            voice_emotion:
                Dict with keys "emotion" (audio analyzer label) and "confidence" (0–1 or 0–100).
                E.g.: {"emotion": "sad", "confidence": 0.60, "features": {...}}

            text_emotion:
                Dict with keys "emotion" (GoEmotions label) and "confidence" (0–1 or 0–100).
                E.g.: {"emotion": "sadness", "confidence": 0.78}

        Returns:
            {
                "emotion":           str,          # winning common emotion
                "confidence":        float,         # fused confidence (0.0–1.0)
                "scores":            Dict[str, float],  # score for each of 7 emotions
                "modalities_used":   List[str],     # which modalities contributed
                "modality_emotions": Dict[str, str] # per-modality mapped emotion
            }
        """
        raw_inputs = {
            "face": face_emotion,
            "text": text_emotion,
            "voice": voice_emotion,
        }

        # ── Step 1: Map each modality to common space ────────────────────────
        modality_data = {}
        for modality, data in raw_inputs.items():
            if not data or not data.get("emotion"):
                continue

            raw_label = data["emotion"].lower().strip()
            mapping = self._MAPS[modality]
            mapped = mapping.get(raw_label, "neutral")

            conf = float(data.get("confidence", 0.5))
            # Normalize confidence: some sources send 0–100, others 0.0–1.0
            if conf > 1.0:
                conf = conf / 100.0
            conf = min(max(conf, 0.0), 1.0)

            modality_data[modality] = {
                "mapped_emotion": mapped,
                "raw_label": raw_label,
                "confidence": conf,
            }

        # ── Step 2: Handle case where NO modality is available ───────────────
        if not modality_data:
            logger.warning(
                "EmotionFusion: no modality data available — returning neutral"
            )
            return {
                "emotion": "neutral",
                "confidence": 0.0,
                "scores": {e: 0.0 for e in COMMON_EMOTIONS},
                "modalities_used": [],
                "modality_emotions": {},
            }

        # ── Step 3: Weighted score fusion ────────────────────────────────────
        fused_scores: Dict[str, float] = {e: 0.0 for e in COMMON_EMOTIONS}
        total_weight: float = 0.0
        modalities_used: List[str] = []
        modality_emotions: Dict[str, str] = {}

        for modality, info in modality_data.items():
            weight = self.MODALITY_WEIGHTS[modality]
            soft_dist = self._soft_distribution(
                info["mapped_emotion"], info["confidence"]
            )

            for emotion in COMMON_EMOTIONS:
                fused_scores[emotion] += weight * soft_dist[emotion]

            total_weight += weight
            modalities_used.append(modality)
            modality_emotions[modality] = info["mapped_emotion"]

        # ── Step 4: Normalize by total weight of available modalities ─────────
        if total_weight > 0:
            for emotion in COMMON_EMOTIONS:
                fused_scores[emotion] = round(fused_scores[emotion] / total_weight, 4)

        # ── Step 5: Pick the winner ───────────────────────────────────────────
        winner = max(fused_scores, key=fused_scores.get)
        confidence = fused_scores[winner]

        logger.info(
            f"🔀 Fusion → {winner} ({confidence:.2%}) | "
            f"modalities={modalities_used} | "
            f"individual={modality_emotions} | "
            f"top_scores={self._top3(fused_scores)}"
        )

        return {
            "emotion": winner,
            "confidence": confidence,
            "scores": fused_scores,
            "modalities_used": modalities_used,
            "modality_emotions": modality_emotions,
        }

    # ─── Private Helpers ──────────────────────────────────────────────────────

    def _soft_distribution(self, emotion: str, confidence: float) -> Dict[str, float]:
        """
        Build a soft probability distribution over all 7 common emotions.

        The predicted emotion gets `confidence` weight.
        The remaining (1 - confidence) is split uniformly across the other 6 emotions.

        Example: emotion="sad", confidence=0.85
          sad     → 0.85
          others  → (1 - 0.85) / 6 = 0.025 each

        This prevents a modality from fully zeroing out non-winner emotions,
        which would give it an unfair veto power when it is uncertain.
        """
        n = len(COMMON_EMOTIONS)
        if emotion not in COMMON_EMOTIONS:
            # Unknown emotion → uniform distribution
            return {e: 1.0 / n for e in COMMON_EMOTIONS}

        residual = (1.0 - confidence) / (n - 1) if n > 1 else 0.0
        distribution = {e: residual for e in COMMON_EMOTIONS}
        distribution[emotion] = confidence
        return distribution

    @staticmethod
    def _top3(scores: Dict[str, float]) -> str:
        """Return top-3 emotions as a readable string for logging."""
        top = sorted(scores.items(), key=lambda x: x[1], reverse=True)[:3]
        return ", ".join(f"{k}={v:.2f}" for k, v in top)


# ─── Module-Level Singleton ───────────────────────────────────────────────────

_fusion_service_instance: Optional[EmotionFusionService] = None


def get_emotion_fusion_service() -> EmotionFusionService:
    """Return or create the shared EmotionFusionService singleton."""
    global _fusion_service_instance
    if _fusion_service_instance is None:
        _fusion_service_instance = EmotionFusionService()
        logger.info("Created EmotionFusionService singleton")
    return _fusion_service_instance
