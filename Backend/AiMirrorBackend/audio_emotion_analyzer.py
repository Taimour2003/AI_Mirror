"""
Audio Emotion Detection Module
Analyzes voice tone to detect emotions using audio features like:
- Pitch (fundamental frequency)
- Energy (volume/loudness)
- MFCCs (Mel-frequency cepstral coefficients)
- Spectral features
"""

import numpy as np
import librosa
import soundfile as sf
from scipy.stats import kurtosis, skew
from io import BytesIO
import tempfile
import os


class AudioEmotionAnalyzer:
    """
    Analyzes audio to detect emotions based on acoustic features
    """

    # Emotion mapping based on acoustic features
    # Adjusted thresholds for more accurate emotion detection
    EMOTION_THRESHOLDS = {
        "angry": {
            "pitch_mean": 210,  # Higher pitch when angry
            "pitch_std": 55,  # More variation
            "energy_mean": 0.16,  # Louder
            "zcr_mean": 0.09,  # More harsh/noisy
        },
        "happy": {
            "pitch_mean": 190,  # Moderately high pitch
            "pitch_std": 40,  # Moderate variation
            "energy_mean": 0.12,  # Moderate energy
            "zcr_mean": 0.06,  # Smooth voice
        },
        "sad": {
            "pitch_mean": 130,  # Low pitch
            "pitch_std": 20,  # Low variation (monotone)
            "energy_mean": 0.06,  # Quiet
            "zcr_mean": 0.04,  # Smooth
        },
        "neutral": {
            "pitch_mean": 160,  # Baseline pitch
            "pitch_std": 30,  # Moderate variation
            "energy_mean": 0.09,  # Normal volume
            "zcr_mean": 0.05,  # Normal
        },
        "fear": {
            "pitch_mean": 240,  # Very high pitch (increased from 220)
            "pitch_std": 65,  # High variation (tense/shaky)
            "energy_mean": 0.08,  # Lower energy (tense voice)
            "zcr_mean": 0.10,  # More breathiness
        },
        "surprise": {
            "pitch_mean": 205,  # High pitch but controlled
            "pitch_std": 50,  # High variation
            "energy_mean": 0.14,  # High energy
            "zcr_mean": 0.07,  # Moderate
        },
    }

    def __init__(self, sample_rate=16000):
        """
        Initialize the audio emotion analyzer

        Args:
            sample_rate: Target sample rate for audio processing (default: 16000 Hz)
        """
        self.sample_rate = sample_rate

    def extract_features(self, audio_data: bytes) -> dict:
        """
        Extract acoustic features from audio data

        Args:
            audio_data: Raw audio bytes

        Returns:
            Dictionary containing extracted features
        """
        try:
            # Convert bytes to audio array
            y, sr = self._load_audio_from_bytes(audio_data)

            if len(y) == 0:
                print("⚠️  Empty audio data")
                return None

            # Resample if needed
            if sr != self.sample_rate:
                y = librosa.resample(y, orig_sr=sr, target_sr=self.sample_rate)
                sr = self.sample_rate

            # Extract features
            features = {}

            # 1. Pitch (Fundamental Frequency) - Key indicator of emotion
            f0 = self._extract_pitch(y, sr)
            features["pitch_mean"] = np.mean(f0[f0 > 0]) if len(f0[f0 > 0]) > 0 else 0
            features["pitch_std"] = np.std(f0[f0 > 0]) if len(f0[f0 > 0]) > 0 else 0
            features["pitch_max"] = np.max(f0) if len(f0) > 0 else 0
            features["pitch_min"] = np.min(f0[f0 > 0]) if len(f0[f0 > 0]) > 0 else 0

            # 2. Energy (RMS) - Indicates loudness/intensity
            rms = librosa.feature.rms(y=y)[0]
            features["energy_mean"] = np.mean(rms)
            features["energy_std"] = np.std(rms)
            features["energy_max"] = np.max(rms)

            # 3. Zero Crossing Rate - Indicates noisiness/breathiness
            zcr = librosa.feature.zero_crossing_rate(y)[0]
            features["zcr_mean"] = np.mean(zcr)
            features["zcr_std"] = np.std(zcr)

            # 4. MFCCs - Timbre/voice quality
            mfccs = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
            for i in range(13):
                features[f"mfcc_{i}_mean"] = np.mean(mfccs[i])
                features[f"mfcc_{i}_std"] = np.std(mfccs[i])

            # 5. Spectral features
            spectral_centroid = librosa.feature.spectral_centroid(y=y, sr=sr)[0]
            features["spectral_centroid_mean"] = np.mean(spectral_centroid)
            features["spectral_centroid_std"] = np.std(spectral_centroid)

            spectral_rolloff = librosa.feature.spectral_rolloff(y=y, sr=sr)[0]
            features["spectral_rolloff_mean"] = np.mean(spectral_rolloff)

            # 6. Tempo (speaking rate)
            tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
            # librosa 0.11+ returns ndarray; extract scalar
            features["tempo"] = (
                float(tempo[0]) if hasattr(tempo, "__len__") else float(tempo)
            )

            print(
                f"✅ Extracted features: Pitch={features['pitch_mean']:.1f}Hz, "
                f"Energy={features['energy_mean']:.3f}, ZCR={features['zcr_mean']:.3f}"
            )

            return features

        except Exception as e:
            print(f"❌ Feature extraction error: {e}")
            return None

    def _extract_pitch(self, y, sr):
        """Extract pitch (F0) using librosa's pyin algorithm"""
        try:
            f0, voiced_flag, voiced_probs = librosa.pyin(
                y,
                fmin=librosa.note_to_hz("C2"),  # ~65 Hz (low male voice)
                fmax=librosa.note_to_hz("C7"),  # ~2093 Hz (high female voice)
                sr=sr,
            )
            # Replace NaN with 0
            f0 = np.nan_to_num(f0, nan=0.0)
            return f0
        except Exception as e:
            print(f"⚠️  Pitch extraction failed: {e}")
            return np.array([])

    def _load_audio_from_bytes(self, audio_bytes: bytes):
        """Convert audio bytes to numpy array"""
        try:
            # Try loading directly from bytes
            audio_io = BytesIO(audio_bytes)
            y, sr = sf.read(audio_io)

            # Convert stereo to mono if needed
            if len(y.shape) > 1:
                y = np.mean(y, axis=1)

            return y, sr

        except Exception as e:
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

            except Exception as e2:
                print(f"❌ Failed to load audio: {e2}")
                return np.array([]), 16000

    def predict_emotion(self, features: dict) -> tuple:
        """
        Predict emotion based on extracted features using rule-based approach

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

            # Rule-based emotion detection
            scores = {}

            # Calculate distance from each emotion's typical values
            for emotion, thresholds in self.EMOTION_THRESHOLDS.items():
                pitch_diff = abs(pitch_mean - thresholds["pitch_mean"])
                pitch_std_diff = abs(pitch_std - thresholds["pitch_std"])
                energy_diff = abs(energy_mean - thresholds["energy_mean"])
                zcr_diff = abs(zcr_mean - thresholds["zcr_mean"])

                # Weighted score (lower is better)
                score = (
                    pitch_diff * 0.4
                    + pitch_std_diff * 0.2
                    + energy_diff * 100 * 0.2  # Scale energy to similar range
                    + zcr_diff * 100 * 0.2  # Scale ZCR to similar range
                )
                scores[emotion] = score

            # Get emotion with lowest score (best match)
            best_emotion = min(scores, key=scores.get)
            min_score = scores[best_emotion]
            max_score = max(scores.values())

            # Calculate confidence (inverse of normalized score)
            if max_score > 0:
                confidence = 1 - (min_score / max_score)
            else:
                confidence = 0.5

            # Apply additional rules for high-confidence detection
            # These rules help distinguish similar emotions

            # Happy: moderate-high pitch + good energy + moderate variation
            if (
                180 <= pitch_mean <= 220
                and energy_mean > 0.10
                and 35 <= pitch_std <= 50
            ):
                best_emotion = "happy"
                confidence = max(confidence, 0.75)

            # Angry: high pitch + high energy + high variation
            elif pitch_mean > 205 and energy_mean > 0.14 and pitch_std > 50:
                best_emotion = "angry"
                confidence = max(confidence, 0.75)

            # Sad: low pitch + low energy
            elif pitch_mean < 140 and energy_mean < 0.08:
                best_emotion = "sad"
                confidence = max(confidence, 0.70)

            # Fear: very high pitch + low-moderate energy + high variation (tense)
            elif pitch_mean > 230 and energy_mean < 0.11 and pitch_std > 55:
                best_emotion = "fear"
                confidence = max(confidence, 0.70)

            # Surprise: high pitch + high energy (but less variation than angry)
            elif pitch_mean > 200 and energy_mean > 0.13 and pitch_std < 52:
                best_emotion = "surprise"
                confidence = max(confidence, 0.70)

            # Cap confidence at reasonable level
            confidence = min(confidence, 0.95)

            print(
                f"🎯 Predicted emotion: {best_emotion} (confidence: {confidence:.2%})"
            )
            print(
                f"   Audio features: Pitch={pitch_mean:.1f}Hz (±{pitch_std:.1f}), "
                f"Energy={energy_mean:.3f}, ZCR={zcr_mean:.3f}"
            )
            print(
                f"   Top 3 matches: {', '.join([f'{k}={v:.1f}' for k, v in sorted(scores.items(), key=lambda x: x[1])[:3]])}"
            )

            return best_emotion, float(confidence)

        except Exception as e:
            print(f"❌ Emotion prediction error: {e}")
            return "neutral", 0.0

    def analyze_audio(self, audio_bytes: bytes) -> dict:
        """
        Complete audio emotion analysis pipeline

        Args:
            audio_bytes: Raw audio data

        Returns:
            Dictionary with emotion, confidence, and features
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


# Singleton instance
_analyzer_instance = None


def get_audio_emotion_analyzer():
    """Get or create the audio emotion analyzer singleton"""
    global _analyzer_instance
    if _analyzer_instance is None:
        _analyzer_instance = AudioEmotionAnalyzer()
    return _analyzer_instance
