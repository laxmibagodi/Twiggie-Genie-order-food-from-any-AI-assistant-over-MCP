import asyncio
from typing import Any, Optional

import httpx

from .config import get_settings


class LLMError(Exception):
    pass


async def chat_completion(
    messages: list[dict[str, Any]],
    tools: Optional[list[dict[str, Any]]] = None,
    temperature: float = 0.2,
    max_retries: int = 4,
) -> dict[str, Any]:
    """Single Groq OpenAI-compatible LLM adapter with Retry-After + exponential backoff on 429."""
    settings = get_settings()
    if not settings.LLM_API_KEY:
        raise LLMError("LLM_API_KEY is not configured in backend/.env.")

    base_url = settings.LLM_BASE_URL.rstrip("/")
    url = f"{base_url}/chat/completions"

    payload: dict[str, Any] = {
        "model": settings.LLM_MODEL,
        "messages": messages,
        "temperature": temperature,
    }
    if tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"

    headers = {
        "Authorization": f"Bearer {settings.LLM_API_KEY}",
        "Content-Type": "application/json",
    }

    delay = 1.5
    async with httpx.AsyncClient(timeout=45.0) as client:
        for attempt in range(max_retries + 1):
            resp = await client.post(url, json=payload, headers=headers)
            if resp.status_code == 429 and attempt < max_retries:
                retry_after = resp.headers.get("retry-after") or resp.headers.get("Retry-After")
                wait_s = delay
                if retry_after:
                    try:
                        wait_s = max(float(retry_after), 0.5)
                    except ValueError:
                        wait_s = delay
                await asyncio.sleep(min(wait_s, 30.0))
                delay *= 2
                continue
            if resp.status_code == 400 and "tool_use_failed" in resp.text and attempt < max_retries:
                await asyncio.sleep(0.5)
                continue
            if resp.status_code >= 400:
                raise LLMError(f"Groq API error {resp.status_code}: {resp.text[:400]}")
            return resp.json()

    raise LLMError("Groq API exhausted retries after 429 rate limiting.")
