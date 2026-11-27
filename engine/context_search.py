"""Recent public talking points about the person you're about to meet (personalised practice).

We never open, log in to or scrape LinkedIn. The LinkedIn URL is only a hint that helps confirm we have the right
person. Claude's server-side web search looks for recent public, professional news (an award, a hackathon win, a new
role, a talk, a publication), and every fact must come with the web page it came from.

No fabrication, enforced in code: a fact is kept only if its source URL is one of the pages the search actually
returned in this call. Anything else is dropped. With no Claude key (offline demo), nothing is searched and the UI
says so.
"""
from __future__ import annotations

import json
import logging
import re

import anthropic

from . import config, llm

log = logging.getLogger("rapport.context")

MAX_FACTS = 5

# Web search with dynamic filtering needs a recent model; older ones use the basic tool.
_NEW_TOOL_MODELS = ("fable", "mythos", "opus-5", "opus-4-6", "opus-4-7", "opus-4-8", "sonnet-5", "sonnet-4-6")
# Models that take the server-side refusal fallback (see the Claude API notes); others are called without it.
_FALLBACK_MODELS = ("claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5")


def _tool_for(model: str) -> dict:
    kind = "web_search_20260209" if any(k in model for k in _NEW_TOOL_MODELS) else "web_search_20250305"
    return {"type": kind, "name": "web_search", "max_uses": 4}


def _prompt(name: str, title: str, company: str, url: str) -> str:
    who = ", ".join(x for x in (name, title, company) if x)
    hint = f"\nTheir LinkedIn URL (for identification only; do not try to open LinkedIn): {url}" if url else ""
    return (
        f"Find recent, public, professional talking points about this person: {who}.{hint}\n\n"
        "Search the web for things from roughly the last 12 months, such as awards, competition or hackathon wins, "
        "new roles or promotions, talks, panels, publications, launches or funding they were part of, or news about "
        "their team or company that mentions them.\n\n"
        "Rules:\n"
        "- Only include a fact if a search result you found states it. Never guess or fill gaps.\n"
        "- Skip anything where you are not confident it is the same person (the name and the company or role must match).\n"
        "- Professional facts only. Nothing about family, health, home address, religion or politics.\n"
        f"- At most {MAX_FACTS} facts, most recent first. One short sentence each, written as a talking point.\n"
        "- If you find nothing reliable, return an empty list. That is a good answer.\n\n"
        "Reply with ONLY a JSON array, no other text: "
        '[{"fact": "...", "source_url": "https://...", "date": "Month YYYY or empty"}]'
    )


def _create(model: str, messages: list[dict]):
    """One Messages API call with the web search tool (refusal fallback on models that support it)."""
    kwargs = dict(model=model, max_tokens=4000, tools=[_tool_for(model)], messages=messages)
    try:
        if model in _FALLBACK_MODELS:
            return llm.client().with_options(timeout=90).beta.messages.create(
                betas=["server-side-fallback-2026-07-01"], fallbacks="default", **kwargs)
        return llm.client().with_options(timeout=90).messages.create(**kwargs)
    except anthropic.AuthenticationError as e:
        raise llm.LLMError("Claude API key was rejected. Check ANTHROPIC_API_KEY in .env.") from e
    except anthropic.PermissionDeniedError as e:
        raise llm.LLMError("This Claude API key isn't allowed to use web search or this model.") from e
    except anthropic.RateLimitError as e:
        raise llm.LLMError("Claude is rate-limiting us. Wait a few seconds and try again.") from e
    except anthropic.BadRequestError as e:
        log.error("web search bad request: %s", e.message)
        raise llm.LLMError(f"Claude rejected the search request: {e.message}") from e
    except anthropic.APIStatusError as e:
        raise llm.LLMError(f"Claude server error ({e.status_code}). Try again.") from e
    except anthropic.APIConnectionError as e:
        raise llm.LLMError("Could not reach Claude. Check your internet connection.") from e


def find(name: str, title: str = "", company: str = "", url: str = "") -> dict:
    """Returns {"items": [{"fact", "source_url", "source_title", "date"}], "note": str}."""
    name = (name or "").strip()
    if not name:
        return {"items": [], "note": "Add their name first."}
    if not config.LLM_READY or config.LLM_PROVIDER != "anthropic":
        return {"items": [], "note": "Recent news search needs a Claude key (it uses Claude's web search). You can add talking points by hand."}

    model = config.LLM_FAST_MODEL
    messages = [{"role": "user", "content": _prompt(name, title.strip(), company.strip(), url.strip())}]
    seen: dict[str, str] = {}   # url -> page title, from the search results this call really returned
    response = None
    for _ in range(4):   # resume a paused server-tool turn a few times at most
        response = _create(model, messages)
        for block in response.content:
            if block.type == "web_search_tool_result" and isinstance(block.content, list):
                for r in block.content:
                    if getattr(r, "type", "") == "web_search_result":
                        seen[r.url] = getattr(r, "title", "") or ""
        if response.stop_reason != "pause_turn":
            break
        messages = [messages[0], {"role": "assistant", "content": response.content}]

    if response is None or response.stop_reason == "refusal":
        return {"items": [], "note": "The search was declined. You can add talking points by hand."}
    text = "".join(b.text for b in response.content if b.type == "text")
    m = re.search(r"\[[\s\S]*\]", text)
    try:
        raw = json.loads(m.group(0)) if m else []
    except json.JSONDecodeError:
        raw = []

    items = []
    for it in raw if isinstance(raw, list) else []:
        if not isinstance(it, dict):
            continue
        fact, src = str(it.get("fact", "")).strip(), str(it.get("source_url", "")).strip()
        if not fact or src not in seen:   # code-level safeguard: the source must be a page the search returned
            continue
        items.append({"fact": fact[:240], "source_url": src, "source_title": seen[src][:120], "date": str(it.get("date", "")).strip()[:30]})
        if len(items) >= MAX_FACTS:
            break
    note = "" if items else "No reliable recent news found. That's fine: their profile still gives plenty to talk about."
    return {"items": items, "note": note}
