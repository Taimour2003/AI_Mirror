import asyncio
from openai import AsyncOpenAI


async def run():
    try:
        client = AsyncOpenAI(
            api_key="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",
            base_url="https://openrouter.ai/api/v1",
        )
        print("calling...")
        response = await client.chat.completions.create(
            model="google/gemma-3-27b-it:free",
            messages=[{"role": "user", "content": "hello"}],
        )
        print("Success:", response.choices[0].message.content)
    except Exception as e:
        print("Exception:", type(e), e)


asyncio.run(run())
