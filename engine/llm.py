"""Thin wrapper around the Claude API used by the backend.

Every call goes through here so error handling, the model choice and
offline (mock) mode live in one place.
"""
from __future__ import annotations

import json
import logging

import anthropic

from . import config

log = logging.getLogger("rapport.llm")

_client: anthropic.Anthropic | None = None


class LLMError(RuntimeError):
    """A friendly error the UI can show."""


def client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        _client = anthropic.Anthropic(api_key=config.ANTHROPIC_API_KEY, max_retries=2, timeout=60)
    return _client


def _text_of(response) -> str:
    if response.stop_reason == "refusal":
        raise LLMError("The AI declined to answer this request.")
    for block in response.content:
        if block.type == "text":
            return block.text
    raise LLMError("The AI returned an empty answer.")


def _call(timeout: float = 60, **kwargs):
    try:
        return client().with_options(timeout=timeout).messages.create(model=config.CLAUDE_MODEL, **kwargs)
    except anthropic.AuthenticationError as e:
        raise LLMError("Claude API key was rejected. Check ANTHROPIC_API_KEY in .env.") from e
    except anthropic.PermissionDeniedError as e:
        raise LLMError("This Claude API key isn't allowed to use this model.") from e
    except anthropic.RateLimitError as e:
        raise LLMError("Claude is rate-limiting us. Wait a few seconds and try again.") from e
    except anthropic.BadRequestError as e:
        log.error("Claude bad request: %s", e.message)
        raise LLMError(f"Claude rejected the request: {e.message}") from e
    except anthropic.APIStatusError as e:
        raise LLMError(f"Claude server error ({e.status_code}). Try again.") from e
    except anthropic.APIConnectionError as e:
        raise LLMError("Could not reach Claude. Check your internet connection.") from e


def chat(system: str, messages: list[dict], *, effort: str = "low", max_tokens: int = 2000) -> str:
    """Plain text reply (used for the text-mode character)."""
    response = _call(
        max_tokens=max_tokens,
        system=system,
        messages=messages,
        thinking={"type": "adaptive"},
        output_config={"effort": effort},
    )
    return _text_of(response).strip()


def structured(system: str, prompt: str, schema: dict, *, effort: str = "low", max_tokens: int = 4000,
               timeout: float = 60) -> dict:
    """JSON reply that is guaranteed to match `schema`."""
    response = _call(
        timeout=timeout,
        max_tokens=max_tokens,
        system=system,
        messages=[{"role": "user", "content": prompt}],
        thinking={"type": "adaptive"},
        output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
    )
    return json.loads(_text_of(response))
