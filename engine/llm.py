"""Thin wrapper around the backend LLM (Claude or OpenAI, picked by LLM_PROVIDER in .env).

Every call goes through here so error handling, the model choice and
offline (mock) mode live in one place. Callers say what the call is for
(`purpose`): "assess" uses the main model; everything else ("manager",
"character", "profile") uses the fast model, which defaults to the main one.

Anthropic: official `anthropic` SDK.
OpenAI: Chat Completions over plain HTTPS (stdlib only, no extra dependency). NOT LIVE-TESTED.
"""
from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request

import anthropic

from . import config

log = logging.getLogger("rapport.llm")

_client: anthropic.Anthropic | None = None


class LLMError(RuntimeError):
    """A friendly error the UI can show."""


def model_for(purpose: str) -> str:
    return config.LLM_MODEL if purpose == "assess" else config.LLM_FAST_MODEL


def _require_ready():
    if not config.LLM_READY:
        if config.LLM_PROVIDER == "openai":
            raise LLMError("OpenAI isn't set up: add OPENAI_API_KEY and OPENAI_MODEL to .env.")
        raise LLMError("Claude isn't set up: add ANTHROPIC_API_KEY to .env.")


# ---------------- Anthropic ----------------
def client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        _client = anthropic.Anthropic(api_key=config.ANTHROPIC_API_KEY, max_retries=2, timeout=60)
    return _client


def _text_of(response, allow_cut: bool = False) -> str:
    if response.stop_reason == "refusal":
        raise LLMError("The AI declined to answer this request.")
    if response.stop_reason == "max_tokens" and not allow_cut:
        raise LLMError("The AI's answer was cut off (too long). Try again.")
    for block in response.content:
        if block.type == "text":
            return block.text
    raise LLMError("The AI returned an empty answer.")


def _anthropic_call(model: str, timeout: float = 60, **kwargs):
    try:
        return client().with_options(timeout=timeout).messages.create(model=model, **kwargs)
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


# ---------------- OpenAI (NOT LIVE-TESTED) ----------------
def _openai_call(model: str, messages: list[dict], *, effort: str, max_tokens: int, timeout: float,
                 response_format: dict | None = None) -> str:
    body: dict = {"model": model, "messages": messages, "max_completion_tokens": max_tokens}
    if config.OPENAI_REASONING:
        body["reasoning_effort"] = "high" if effort == "high" else "low"
    if response_format:
        body["response_format"] = response_format
    req = urllib.request.Request(f"{config.OPENAI_BASE_URL}/chat/completions", data=json.dumps(body).encode(), method="POST",
                                 headers={"Authorization": f"Bearer {config.OPENAI_API_KEY}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        if e.code == 401:
            raise LLMError("OpenAI rejected the API key. Check OPENAI_API_KEY in .env.") from e
        if e.code == 429:
            raise LLMError("OpenAI is rate-limiting us (or the account has no credit). Try again shortly.") from e
        if e.code in (400, 404):
            log.error("OpenAI bad request: %s", detail)
            raise LLMError(f"OpenAI rejected the request (check OPENAI_MODEL): {detail}") from e
        raise LLMError(f"OpenAI server error ({e.code}). Try again.") from e
    except (urllib.error.URLError, TimeoutError) as e:
        raise LLMError("Could not reach OpenAI. Check your internet connection.") from e
    try:
        choice = data["choices"][0]
        msg = choice["message"]
    except (KeyError, IndexError, TypeError) as e:
        raise LLMError("OpenAI returned an unexpected answer.") from e
    if msg.get("refusal"):
        raise LLMError("The AI declined to answer this request.")
    if choice.get("finish_reason") == "length":
        raise LLMError("The AI's answer was cut off (too long). Try again.")
    if not msg.get("content"):
        raise LLMError("The AI returned an empty answer.")
    return msg["content"]


def _strict_ok(schema) -> bool:
    """OpenAI strict JSON-schema mode needs every object closed and every property required."""
    if isinstance(schema, dict):
        if schema.get("type") == "object" and "properties" in schema:
            if schema.get("additionalProperties") is not False or set(schema.get("required", [])) != set(schema["properties"]):
                return False
        return all(_strict_ok(v) for v in schema.values())
    if isinstance(schema, list):
        return all(_strict_ok(v) for v in schema)
    return True


# ---------------- public API ----------------
def chat(system: str, messages: list[dict], *, effort: str = "low", max_tokens: int = 2000, purpose: str = "character") -> str:
    """Plain text reply (used for the text-mode character). `messages` may contain mid-conversation system notes."""
    _require_ready()
    model = model_for(purpose)
    if config.LLM_PROVIDER == "openai":
        return _openai_call(model, [{"role": "system", "content": system}, *messages],
                            effort=effort, max_tokens=max_tokens, timeout=60).strip()
    response = _anthropic_call(
        model,
        max_tokens=max_tokens,
        system=system,
        messages=messages,
        thinking={"type": "adaptive"},
        output_config={"effort": effort},
    )
    return _text_of(response, allow_cut=True).strip()


def structured(system: str, prompt: str, schema: dict, *, effort: str = "low", max_tokens: int = 4000,
               timeout: float = 60, purpose: str = "manager") -> dict:
    """JSON reply that matches `schema` (guaranteed by the provider's structured-output mode where available)."""
    _require_ready()
    model = model_for(purpose)
    if config.LLM_PROVIDER == "openai":
        fmt = {"type": "json_schema", "json_schema": {"name": "result", "schema": schema, "strict": _strict_ok(schema)}}
        text = _openai_call(model, [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
                            effort=effort, max_tokens=max_tokens, timeout=timeout, response_format=fmt)
    else:
        response = _anthropic_call(
            model,
            timeout=timeout,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": prompt}],
            thinking={"type": "adaptive"},
            output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
        )
        text = _text_of(response)
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        raise LLMError("The AI returned malformed JSON. Try again.") from e
