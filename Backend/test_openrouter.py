import os
import sys
import asyncio
import django

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "BackendManager.settings")

django.setup()

from django.conf import settings
from openai import AsyncOpenAI


async def run_test():
    try:
        client = AsyncOpenAI(
            api_key=settings.GROQ_API_KEY,
            base_url="https://api.groq.com/openai/v1",
        )
        print("Sending request to Groq...")
        response = await client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": "Hello, how are you?"}],
            max_tokens=150,
            temperature=0.7,
        )
        print("Success! Response from Groq:")
        print(response.choices[0].message.content)
    except Exception as e:
        print(f"Error! {type(e).__name__}: {e}")


if __name__ == "__main__":
    asyncio.run(run_test())
