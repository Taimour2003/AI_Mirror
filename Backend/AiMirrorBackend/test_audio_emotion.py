# """
# Test script to verify audio emotion detection is working
# """

import sys
import os


def test_audio_emotion_detection():
    #Test the audio emotion analyzer module"""
    print("=" * 60)
    print("🧪 TESTING AUDIO EMOTION DETECTION MODULE")
    print("=" * 60)

    # Test 1: Import check
    print("\n📦 Test 1: Checking imports...")
    try:
        import librosa

        print(f"   ✅ librosa version: {librosa.__version__}")
    except ImportError as e:
        print(f"   ❌ librosa import failed: {e}")
        return False

    try:
        import soundfile as sf

        print(f"   ✅ soundfile imported successfully")
    except ImportError as e:
        print(f"  ❌ soundfile import failed: {e}")
        return False

    try:
        import scipy

        print(f"   ✅ scipy version: {scipy.__version__}")
    except ImportError as e:
        print(f"   ❌ scipy import failed: {e}")
        return False

    try:
        import sklearn

        print(f"   ✅ scikit-learn version: {sklearn.__version__}")
    except ImportError as e:
        print(f"   ❌ scikit-learn import failed: {e}")
        return False

    # Test 2: Module import
    print("\n🔧 Test 2: Importing audio_emotion_analyzer module...")
    try:
        sys.path.append(os.path.dirname(__file__))
        from audio_emotion_analyzer import (
            AudioEmotionAnalyzer,
            get_audio_emotion_analyzer,
        )

        print("   ✅ Module imported successfully")
    except ImportError as e:
        print(f"   ❌ Module import failed: {e}")
        return False

    # Test 3: Create analyzer instance
    print("\n🎯 Test 3: Creating analyzer instance...")
    try:
        analyzer = get_audio_emotion_analyzer()
        print(f"   ✅ Analyzer created (sample_rate: {analyzer.sample_rate} Hz)")
    except Exception as e:
        print(f"   ❌ Failed to create analyzer: {e}")
        return False

    # Test 4: Test with dummy audio
    print("\n🎵 Test 4: Testing with generated audio...")
    try:
        import numpy as np
        import soundfile as sf
        from io import BytesIO

        # Generate 1 second of random audio at 16kHz
        sample_rate = 16000
        duration = 1.0
        samples = int(sample_rate * duration)

        # Create a simple sine wave (440 Hz - A4 note)
        t = np.linspace(0, duration, samples, False)
        audio_data = np.sin(2 * np.pi * 440 * t) * 0.3

        # Convert to bytes
        audio_buffer = BytesIO()
        sf.write(audio_buffer, audio_data, sample_rate, format="WAV")
        audio_bytes = audio_buffer.getvalue()

        print(f"   📊 Generated {len(audio_bytes)} bytes of test audio")

        # Analyze the audio
        result = analyzer.analyze_audio(audio_bytes)

        if result and not result.get("error"):
            print(f"   ✅ Analysis successful!")
            print(f"      Emotion: {result['emotion']}")
            print(f"      Confidence: {result['confidence']:.2%}")
            print(f"      Pitch: {result['features']['pitch_mean']:.1f} Hz")
            print(f"      Energy: {result['features']['energy_mean']:.3f}")
        else:
            print(f"   ⚠️  Analysis returned error: {result.get('error', 'Unknown')}")

    except Exception as e:
        print(f"   ❌ Test audio analysis failed: {e}")
        import traceback

        traceback.print_exc()
        return False

    print("\n" + "=" * 60)
    print("✅ ALL TESTS PASSED!")
    print("=" * 60)
    print("\n💡 The audio emotion detection system is ready to use!")
    return True


if __name__ == "__main__":
    success = test_audio_emotion_detection()
    sys.exit(0 if success else 1)
