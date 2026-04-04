import asyncio
from openai import AsyncOpenAI


async def run():
    client = AsyncOpenAI(
        api_key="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",
        base_url="https://openrouter.ai/api/v1",
    )
    try:
        response = await client.chat.completions.create(
            model="meta-llama/llama-3.3-70b-instruct:free",
            messages=[{"role": "user", "content": "test"}],
        )
        print("Success:", response.choices[0].message.content)
    except Exception as e:
        print("Error:", type(e), "-", str(e))


asyncio.run(run())
