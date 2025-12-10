"""
Test script for text emotion analysis with AI response
"""
import requests
import json

API_URL = 'http://127.0.0.1:8000/api/emotion-analysis/'

def test_text_emotion_with_ai(text, test_name):
    print(f"\n{'='*60}")
    print(f"TEST: {test_name}")
    print(f"{'='*60}")
    print(f"INPUT: \"{text}\"")
    
    try:
        response = requests.post(
            API_URL,
            json={'text': text},
            timeout=20
        )
        
        if response.status_code == 200:
            data = response.json()
            print(f"\nTOP EMOTION: {data['top_emotion']}")
            print(f"\nEMOTIONS DETECTED:")
            for emotion in data['emotions'][:3]:
                print(f"  - {emotion['label']}: {emotion['score']}%")
            
            print(f"\nAI RESPONSE: \"{data['ai_response']}\"")
            print(f"\n✅ Test passed!")
            return True
        else:
            print(f"\n❌ API Error: {response.status_code}")
            print(response.text)
            return False
            
    except Exception as e:
        print(f"\n❌ Error: {str(e)}")
        return False

# Run tests
if __name__ == "__main__":
    print("\n🧪 Testing Text Emotion Analysis with AI Response")
    print("="*60)
    
    tests = [
        ("I am feeling very happy today!", "Joy Test"),
        ("I am so sad and lonely", "Sadness Test"),
        ("I am really frustrated with everything", "Anger Test"),
        ("I am worried about my future", "Fear Test"),
        ("Hello, how are you?", "Neutral Test"),
    ]
    
    passed = 0
    failed = 0
    
    for text, name in tests:
        if test_text_emotion_with_ai(text, name):
            passed += 1
        else:
            failed += 1
    
    print(f"\n{'='*60}")
    print(f"RESULTS: {passed} passed, {failed} failed")
    print(f"{'='*60}\n")
