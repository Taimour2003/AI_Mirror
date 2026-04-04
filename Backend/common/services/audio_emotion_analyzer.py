"""
Audio Emotion Detection Module
Analyzes voice tone to detect emotions using audio features like:
- Pitch (fundamental frequency)
- Energy (volume/loudness)
- MFCCs (Mel-frequency cepstral coefficients)
- Spectral features
"""

from typing import Dict, Tuple, Optional
import numpy as np
import librosa
import soundfile as sf
from io import BytesIO
import tempfile
import os

from common.utils.constants import (
    AUDIO_SAMPLE_RATE_HZ,
    EMOTION_THRESHOLDS,
    MFCC_COEFFICIENT_COUNT,
    PITCH_MIN_FREQUENCY_HZ,
    PITCH_MAX_FREQUENCY_HZ,
)
from common.utils.logging_config import audio_emotion_logger as logger


class AudioEmotionAnalyzer:
    """
    Analyzes audio to detect emotions based on acoustic features.

    Uses rule-based classification with acoustic features:
    - Pitch (F0): fundamental frequency indicating emotional arousal
    - Energy (RMS): volume/loudness indicating intensity
    - Zero-Crossing Rate: voice quality and articulation
    - MFCCs: timbre and voice characteristics
    - Spectral features: frequency distribution
    """

    def __init__(self, sample_rate: int = AUDIO_SAMPLE_RATE_HZ) -> None:
        """
        Initialize the audio emotion analyzer.

        Args:
            sample_rate: Target sample rate for audio processing (default: 16000 Hz)
        """
        self.sample_rate = sample_rate
        self.emotion_thresholds = EMOTION_THRESHOLDS
        logger.info(
            f"AudioEmotionAnalyzer initialized with sample_rate={sample_rate}Hz"
        )

    def extract_features(self, audio_data: bytes) -> Optional[Dict[str, float]]:
        """
        Extract acoustic features from audio data.

        Args:
            audio_data: Raw audio bytes

        Returns:
            Dictionary containing extracted features, or None if extraction fails
        """
        try:
            # Convert bytes to audio array
            y, sr = self._load_audio_from_bytes(audio_data)

            if len(y) == 0:
                logger.warning("Empty audio data received")
                return None

            # Resample if needed
            if sr != self.sample_rate:
                y = librosa.resample(y, orig_sr=sr, target_sr=self.sample_rate)
                sr = self.sample_rate

            # Extract features
            features: Dict[str, float] = {}

            # 1. Pitch (Fundamental Frequency) - Key indicator of emotion
            f0 = self._extract_pitch(y, sr)
            voiced_f0 = f0[f0 > 0]
            features["pitch_mean"] = (
                float(np.mean(voiced_f0)) if len(voiced_f0) > 0 else 0.0
            )
            features["pitch_std"] = (
                float(np.std(voiced_f0)) if len(voiced_f0) > 0 else 0.0
            )
            features["pitch_max"] = float(np.max(f0)) if len(f0) > 0 else 0.0
            features["pitch_min"] = (
                float(np.min(voiced_f0)) if len(voiced_f0) > 0 else 0.0
            )

            # 2. Energy (RMS) - Indicates loudness/intensity
            rms = librosa.feature.rms(y=y)[0]
            features["energy_mean"] = float(np.mean(rms))
            features["energy_std"] = float(np.std(rms))
            features["energy_max"] = float(np.max(rms))

            # 3. Zero Crossing Rate - Indicates noisiness/breathiness
            zcr = librosa.feature.zero_crossing_rate(y)[0]
            features["zcr_mean"] = float(np.mean(zcr))
            features["zcr_std"] = float(np.std(zcr))

            # 4. MFCCs - Timbre/voice quality
            mfccs = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=MFCC_COEFFICIENT_COUNT)
            for i in range(MFCC_COEFFICIENT_COUNT):
                features[f"mfcc_{i}_mean"] = float(np.mean(mfccs[i]))
                features[f"mfcc_{i}_std"] = float(np.std(mfccs[i]))

            # 5. Spectral features
            spectral_centroid = librosa.feature.spectral_centroid(y=y, sr=sr)[0]
            features["spectral_centroid_mean"] = float(np.mean(spectral_centroid))
            features["spectral_centroid_std"] = float(np.std(spectral_centroid))

            spectral_rolloff = librosa.feature.spectral_rolloff(y=y, sr=sr)[0]
            features["spectral_rolloff_mean"] = float(np.mean(spectral_rolloff))

            # 6. Tempo (speaking rate)
            tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
            # librosa 0.11+ returns ndarray; extract scalar
            features["tempo"] = (
                float(tempo[0]) if hasattr(tempo, "__len__") else float(tempo)
            )

            logger.info(
                f"Extracted features - Pitch: {features['pitch_mean']:.1f}Hz, "
                f"Energy: {features['energy_mean']:.3f}, ZCR: {features['zcr_mean']:.3f}"
            )

            return features

        except Exception as e:
            logger.error(f"Feature extraction error: {e}", exc_info=True)
            return None

    def _extract_pitch(self, y: np.ndarray, sr: int) -> np.ndarray:
        """
        Extract pitch (F0) using librosa's pyin algorithm.

        Args:
            y: Audio time series
            sr: Sample rate

        Returns:
            Array of pitch values (0 for unvoiced frames)
        """
        try:
            f0, voiced_flag, voiced_probs = librosa.pyin(
                y,
                fmin=PITCH_MIN_FREQUENCY_HZ,
                fmax=PITCH_MAX_FREQUENCY_HZ,
                sr=sr,
            )
            # Replace NaN with 0
            f0 = np.nan_to_num(f0, nan=0.0)
            return f0
        except Exception as e:
            logger.warning(f"Pitch extraction failed: {e}")
            return np.array([])

    def _load_audio_from_bytes(self, audio_bytes: bytes) -> Tuple[np.ndarray, int]:
        """
        Convert audio bytes to numpy array.

        Args:
            audio_bytes: Raw audio data

        Returns:
            Tuple of (audio_array, sample_rate)
        """
        try:
            # Try loading directly from bytes
            audio_io = BytesIO(audio_bytes)
            y, sr = sf.read(audio_io)

            # Convert stereo to mono if needed
            if len(y.shape) > 1:
                y = np.mean(y, axis=1)

            return y, sr

        except Exception:
            # Fallback: save to temp file
            try:
                with tempfile.NamedTemporaryFile(
                    delete=False, suffix=".wav"
                ) as tmp_file:
                    tmp_file.write(audio_bytes)
                    tmp_path = tmp_file.name

                y, sr = librosa.load(tmp_path, sr=None, mono=True)
                os.unlink(tmp_path)
                return y, sr

            except Exception as e:
                logger.error(f"Failed to load audio: {e}")
                return np.array([]), 16000

    def _calculate_emotion_scores(
        self, pitch_mean: float, pitch_std: float, energy_mean: float, zcr_mean: float
    ) -> Dict[str, float]:
        """
        Calculate distance scores for each emotion.

        Args:
            pitch_mean: Average pitch
            pitch_std: Pitch standard deviation
            energy_mean: Average energy
            zcr_mean: Average zero-crossing rate

        Returns:
            Dictionary of emotion scores (lower is better match)
        """
        scores = {}

        # Scaling factors to normalize different feature ranges
        ENERGY_SCALE = 100
        ZCR_SCALE = 100

        # Feature weights for scoring
        PITCH_MEAN_WEIGHT = 0.4
        PITCH_STD_WEIGHT = 0.2
        ENERGY_WEIGHT = 0.2
        ZCR_WEIGHT = 0.2

        for emotion, thresholds in self.emotion_thresholds.items():
            pitch_diff = abs(pitch_mean - thresholds["pitch_mean"])
            pitch_std_diff = abs(pitch_std - thresholds["pitch_std"])
            energy_diff = abs(energy_mean - thresholds["energy_mean"])
            zcr_diff = abs(zcr_mean - thresholds["zcr_mean"])

            # Weighted score (lower is better)
            score = (
                pitch_diff * PITCH_MEAN_WEIGHT
                + pitch_std_diff * PITCH_STD_WEIGHT
                + energy_diff * ENERGY_SCALE * ENERGY_WEIGHT
                + zcr_diff * ZCR_SCALE * ZCR_WEIGHT
            )
            scores[emotion] = score

        return scores

    def _apply_emotion_rules(
        self,
        pitch_mean: float,
        pitch_std: float,
        energy_mean: float,
        initial_emotion: str,
        initial_confidence: float,
    ) -> Tuple[str, float]:
        """
        Apply rule-based overrides for high-confidence emotion detection.

        These rules help distinguish similar emotions based on specific feature combinations.

        Args:
            pitch_mean: Average pitch
            pitch_std: Pitch standard deviation
            energy_mean: Average energy
            initial_emotion: Initial predicted emotion
            initial_confidence: Initial confidence score

        Returns:
            Tuple of (refined_emotion, refined_confidence)
        """
        emotion = initial_emotion
        confidence = initial_confidence

        # Rule 1: Happy detection
        # Moderate-high pitch + good energy + moderate variation
        if 180 <= pitch_mean <= 220 and energy_mean > 0.10 and 35 <= pitch_std <= 50:
            emotion = "happy"
            confidence = max(confidence, 0.75)

        # Rule 2: Angry detection
        # High pitch + high energy + high variation
        elif pitch_mean > 205 and energy_mean > 0.14 and pitch_std > 50:
            emotion = "angry"
            confidence = max(confidence, 0.75)

        # Rule 3: Sad detection
        # Low pitch + low energy
        elif pitch_mean < 140 and energy_mean < 0.08:
            emotion = "sad"
            confidence = max(confidence, 0.70)

        # Rule 4: Fear detection
        # Very high pitch + low-moderate energy + high variation (tense)
        elif pitch_mean > 230 and energy_mean < 0.11 and pitch_std > 55:
            emotion = "fear"
            confidence = max(confidence, 0.70)

        # Rule 5: Surprise detection
        # High pitch + high energy (but less variation than angry)
        elif pitch_mean > 200 and energy_mean > 0.13 and pitch_std < 52:
            emotion = "surprise"
            confidence = max(confidence, 0.70)

        # Cap confidence at reasonable level
        confidence = min(confidence, 0.95)

        return emotion, confidence

    def predict_emotion(
        self, features: Optional[Dict[str, float]]
    ) -> Tuple[str, float]:
        """
        Predict emotion based on extracted features using rule-based approach.

        Args:
            features: Dictionary of extracted audio features

        Returns:
            Tuple of (emotion, confidence)
        """
        if not features:
            return "neutral", 0.0

        try:
            pitch_mean = features.get("pitch_mean", 0)
            pitch_std = features.get("pitch_std", 0)
            energy_mean = features.get("energy_mean", 0)
            zcr_mean = features.get("zcr_mean", 0)

            # Calculate distance scores for each emotion
            scores = self._calculate_emotion_scores(
                pitch_mean, pitch_std, energy_mean, zcr_mean
            )

            # Get emotion with lowest score (best match)
            best_emotion = min(scores, key=scores.get)
            min_score = scores[best_emotion]
            max_score = max(scores.values())

            # Calculate confidence (inverse of normalized score)
            if max_score > 0:
                confidence = 1 - (min_score / max_score)
            else:
                confidence = 0.5

            # Apply additional rule-based refinements
            final_emotion, final_confidence = self._apply_emotion_rules(
                pitch_mean, pitch_std, energy_mean, best_emotion, confidence
            )

            # Log prediction details
            top_3_matches = sorted(scores.items(), key=lambda x: x[1])[:3]
            logger.info(
                f"Predicted emotion: {final_emotion} (confidence: {final_confidence:.2%})"
            )
            logger.debug(
                f"Audio features - Pitch: {pitch_mean:.1f}Hz (±{pitch_std:.1f}), "
                f"Energy: {energy_mean:.3f}, ZCR: {zcr_mean:.3f}"
            )
            logger.debug(
                f"Top 3 matches: {', '.join([f'{k}={v:.1f}' for k, v in top_3_matches])}"
            )

            return final_emotion, float(final_confidence)

        except Exception as e:
            logger.error(f"Emotion prediction error: {e}", exc_info=True)
            return "neutral", 0.0

    def analyze_audio(self, audio_bytes: bytes) -> Dict[str, any]:
        """
        Complete audio emotion analysis pipeline.

        Args:
            audio_bytes: Raw audio data

        Returns:
            Dictionary with emotion, confidence, and features on success,
            or error information on failure
        """
        # Extract features
        features = self.extract_features(audio_bytes)

        if not features:
            return {
                "emotion": "neutral",
                "confidence": 0.0,
                "features": {},
                "error": "Failed to extract features",
            }

        # Predict emotion
        emotion, confidence = self.predict_emotion(features)

        return {
            "emotion": str(emotion),
            "confidence": float(confidence),
            "features": {
                "pitch_mean": float(features["pitch_mean"]),
                "pitch_std": float(features["pitch_std"]),
                "energy_mean": float(features["energy_mean"]),
                "zcr_mean": float(features["zcr_mean"]),
            },
        }


_analyzer_instance: Optional[AudioEmotionAnalyzer] = None


def get_audio_emotion_analyzer() -> AudioEmotionAnalyzer:
    """
    Get or create the audio emotion analyzer singleton.

    Returns:
        AudioEmotionAnalyzer instance
    """
    global _analyzer_instance
    if _analyzer_instance is None:
        _analyzer_instance = AudioEmotionAnalyzer()
        logger.info("Created new AudioEmotionAnalyzer singleton instance")
    return _analyzer_instance


def preload_audio_emotion_analyzer() -> None:
    """Best-effort preload to reduce first-turn latency in voice/video calls."""
    try:
        get_audio_emotion_analyzer()
    except Exception as exc:
        logger.warning("Audio emotion analyzer preload failed: %s", exc)
