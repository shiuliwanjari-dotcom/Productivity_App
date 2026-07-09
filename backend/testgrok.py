from groq import Groq

API_KEY = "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"
client = Groq(api_key=API_KEY)

try:
    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[{"role": "user", "content": "Say hello"}],
        max_tokens=10
    )
    print("Key works! Response:", response.choices[0].message.content)
except Exception as e:
    print("Key error:", e)