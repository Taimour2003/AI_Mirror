"""
Test script for Hugging Face AI response generation
"""
import asyncio
import sys
import os

# Add the project to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Set Django settings
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'AiMirrorBackend.settings')

import django
django.setup()

from AiMirrorBackend.webrtc_consumer import generate_ai_response

async def test_ai_responses():
    """Test AI response generation with different emotions and prompts"""
    
    test_cases = [
        ("I am feeling very happy today!", "joy"),
        ("I am so sad and lonely", "sadness"),
        ("I am really frustrated with everything", "anger"),
        ("I am worried about my future", "fear"),
        ("Hello, how are you?", "neutral"),
    ]
    
    print("=" * 80)
    print("TESTING HUGGING FACE AI RESPONSE GENERATION")
    print("=" * 80)
    print()
    
    for i, (text, emotion) in enumerate(test_cases, 1):
        print(f"\n{'='*80}")
        print(f"TEST {i}/5")
        print(f"{'='*80}")
        print(f"📝 USER INPUT: {text}")
        print(f"😊 DETECTED EMOTION: {emotion}")
        print(f"⏳ Generating AI response...")
        print()
        
        try:
            response = await generate_ai_response(text, emotion)
            print(f"🤖 AI RESPONSE:")
            print(f"   {response}")
            print()
            print("✅ Test passed!")
        except Exception as e:
            print(f"❌ Test failed with error: {e}")
            import traceback
            traceback.print_exc()
        
        # Wait between requests to avoid rate limiting
        if i < len(test_cases):
            print("\n⏱️  Waiting 2 seconds before next test...")
            await asyncio.sleep(2)
    
    print(f"\n{'='*80}")
    print("ALL TESTS COMPLETED!")
    print(f"{'='*80}\n")

if __name__ == "__main__":
    asyncio.run(test_ai_responses())
