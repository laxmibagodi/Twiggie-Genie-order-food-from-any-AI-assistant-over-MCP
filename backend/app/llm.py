import asyncio
import logging
from typing import Any, Optional

import httpx

from .config import get_settings

logger = logging.getLogger(__name__)


class LLMError(Exception):
    pass


async def _call_provider(
    base_url: str,
    api_key: str,
    model: str,
    messages: list[dict[str, Any]],
    tools: Optional[list[dict[str, Any]]] = None,
    temperature: float = 0.2,
    timeout_s: float = 20.0,
) -> httpx.Response:
    url = f"{base_url.rstrip('/')}/chat/completions"
    payload: dict[str, Any] = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
    }
    if tools:
        payload["tools"] = tools
        payload["tool_choice"] = "auto"

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=timeout_s) as client:
        return await client.post(url, json=payload, headers=headers)


async def chat_completion(
    messages: list[dict[str, Any]],
    tools: Optional[list[dict[str, Any]]] = None,
    temperature: float = 0.2,
    use_fallback: bool = False,
) -> tuple[dict[str, Any], bool]:
    """
    Call primary Groq LLM with:
    - 20s timeout
    - On 400 tool_use_failed: retry once at temperature=0.2
    - On second failure, 429, 5xx, or 20s timeout: switch to FALLBACK_* provider
    Returns (response_json, used_fallback).
    """
    settings = get_settings()

    if use_fallback:
        if not settings.FALLBACK_API_KEY:
            raise LLMError("FALLBACK_API_KEY is not configured.")
        try:
            resp = await _call_provider(
                settings.FALLBACK_BASE_URL,
                settings.FALLBACK_API_KEY,
                settings.FALLBACK_MODEL,
                messages,
                tools=tools,
                temperature=temperature,
                timeout_s=20.0,
            )
            if resp.status_code >= 400:
                logger.error("Fallback LLM error %s: %s", resp.status_code, resp.text[:400])
                raise LLMError(f"Fallback LLM error {resp.status_code}")
            return resp.json(), True
        except httpx.TimeoutException as exc:
            logger.error("Fallback LLM timed out after 20s: %s", exc)
            raise LLMError("Fallback LLM timeout") from exc

    if not settings.LLM_API_KEY:
        raise LLMError("LLM_API_KEY is not configured.")

    retried_tool_fail = False
    for attempt in range(2):
        try:
            resp = await _call_provider(
                settings.LLM_BASE_URL,
                settings.LLM_API_KEY,
                settings.LLM_MODEL,
                messages,
                tools=tools,
                temperature=0.2 if retried_tool_fail else temperature,
                timeout_s=20.0,
            )
        except httpx.TimeoutException as exc:
            logger.warning("Primary LLM timed out (20s), switching to fallback: %s", exc)
            raise FallbackRequiredError("timeout") from exc

        if resp.status_code == 400 and "tool_use_failed" in resp.text and not retried_tool_fail:
            logger.warning("Groq 400 tool_use_failed, retrying once at temperature=0.2")
            retried_tool_fail = True
            await asyncio.sleep(0.3)
            continue

        if resp.status_code == 429 or resp.status_code >= 500 or (resp.status_code == 400 and "tool_use_failed" in resp.text):
            logger.warning("Primary LLM failed (%s), switching to fallback.", resp.status_code)
            raise FallbackRequiredError(f"http_{resp.status_code}")

        if resp.status_code >= 400:
            logger.error("Primary LLM error %s: %s", resp.status_code, resp.text[:400])
            raise LLMError(f"Primary LLM error {resp.status_code}")

        return resp.json(), False

    raise FallbackRequiredError("tool_use_failed_twice")


class FallbackRequiredError(Exception):
    pass
