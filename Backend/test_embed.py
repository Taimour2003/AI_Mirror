import os
import sys
sys.path.append("d:\\Desktop_Work\\FYP\\Implementation\\Fyp\\Ai_Mirror\\Backend")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "BackendManager.settings")
import django
django.setup()

from django.conf import settings
from openai import OpenAI

def test_embedding():
    api_key = getattr(settings, "OPENROUTER_API_KEY", "")
    client = OpenAI(base_url="https://openrouter.ai/api/v1", api_key=api_key)
    try:
        response = client.embeddings.create(
            input=["Hello world"],
            model="nomic-ai/nomic-embed-text"
        )
        emb = response.data[0].embedding
        print(f"Success! Dimension: {len(emb)}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_embedding()
