"""ElevenLabs Agents integration (server side).

The browser never sees the ElevenLabs API key. It asks us for a short-lived
conversation token, and the ElevenLabs browser library uses that token to open
a real-time WebRTC voice session (speech-to-text, turn-taking, barge-in and
streaming text-to-speech are all handled by ElevenLabs).
"""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request

from . import config

API = "https://api.elevenlabs.io"


class VoiceError(RuntimeError):
    pass


def _request(method: str, path: str, body: dict | None = None, timeout: int = 20) -> dict:
    if not config.ELEVENLABS_API_KEY:
        raise VoiceError("ELEVENLABS_API_KEY is not set in .env")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method,
                                 headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:500]
        if e.code == 401:
            raise VoiceError("ElevenLabs rejected the API key (401). Check ELEVENLABS_API_KEY and its permissions.") from e
        raise VoiceError(f"ElevenLabs error {e.code}: {detail}") from e
    except urllib.error.URLError as e:
        raise VoiceError(f"Could not reach ElevenLabs: {e.reason}") from e


def conversation_token(agent_id: str | None = None) -> dict:
    """Short-lived token for a WebRTC session (preferred: best audio + echo handling)."""
    agent_id = agent_id or config.agent_for("friendly")
    if not agent_id:
        raise VoiceError("No ElevenLabs agent yet. Run setup_agent.py or setup_agents.py first.")
    q = urllib.parse.urlencode({"agent_id": agent_id})
    try:
        token = _request("GET", f"/v1/convai/conversation/token?{q}")["token"]
        return {"conversationToken": token, "connectionType": "webrtc"}
    except (VoiceError, KeyError):
        # Fallback: signed WebSocket URL
        url = _request("GET", f"/v1/convai/conversation/get-signed-url?{q}")["signed_url"]
        return {"signedUrl": url, "connectionType": "websocket"}


def list_voices() -> list[dict]:
    data = _request("GET", "/v1/voices")
    out = []
    for v in data.get("voices", []):
        labels = v.get("labels") or {}
        out.append({
            "voice_id": v["voice_id"], "name": v.get("name", ""),
            "gender": labels.get("gender", ""), "accent": labels.get("accent", ""),
            "description": labels.get("description", "") or labels.get("descriptive", ""),
        })
    return out


# Longest conversation we allow (a coffee chat is 15 min; ElevenLabs' default cap is 600 s, i.e. 10 min).
MAX_DURATION_S = 20 * 60

# Turn-taking per personality (docs: /docs/eleven-agents/customization/conversation-flow).
# These can't be changed per session (not in the overrides list), so setup_agents.py creates one agent per personality.
#   turn_eagerness: patient | normal | eager   (eager = jumps in quickly, i.e. cuts you off sooner)
#   turn_timeout:   seconds of silence before the agent takes its turn
#   soft_timeout:   a short filler said while the reply is still being generated (timeout_seconds -1 = off)
TURN_PROFILES: dict[str, dict] = {
    # friendly/formal were "patient"; test 3 showed patient + a noisy room kept the user's turn open for 20–36 s.
    "friendly":  {"turn_eagerness": "normal",  "turn_timeout": 12, "soft_timeout": (3.0, "Mm, yeah…")},
    "busy":      {"turn_eagerness": "eager",   "turn_timeout": 5,  "soft_timeout": (2.0, "Mm.")},
    "curious":   {"turn_eagerness": "normal",  "turn_timeout": 10, "soft_timeout": (2.5, "Ooh, hm…")},
    "formal":    {"turn_eagerness": "normal",  "turn_timeout": 10, "soft_timeout": None},
    "difficult": {"turn_eagerness": "eager",   "turn_timeout": 6,  "soft_timeout": (2.5, "Hm.")},
}
SHARED_TURN = {"turn_eagerness": "normal", "turn_timeout": 10, "soft_timeout": None}


def _turn_config(personality: str | None) -> dict:
    prof = TURN_PROFILES.get(personality or "", SHARED_TURN)
    turn = {"turn_timeout": prof["turn_timeout"], "turn_eagerness": prof["turn_eagerness"]}
    if prof["soft_timeout"]:
        secs, msg = prof["soft_timeout"]
        turn["soft_timeout_config"] = {"timeout_seconds": secs, "message": msg, "use_llm_generated_message": False}
    return turn


def _analysis_settings() -> dict:
    from . import el_analysis   # local import: el_analysis imports this module
    return el_analysis.platform_settings()


# Per-session overrides the app sends (server.py). ElevenLabs closes the call (1008 "Override for field ...
# is not allowed by config") if one isn't allowed. On the FREE plan the first_message override is not
# available at all (dashboard: "First message overrides are not available on the Free plan"), even though
# the API still reads it back as true. So we never override first_message: each agent's first message is
# the dynamic variable {{opening_line}}, and the app passes the line per session in dynamic_variables.
# This works on every plan. (On a paid plan a first_message override would also work.)
OVERRIDE_PERMISSIONS = {
    "conversation_config_override": {
        "agent": {"language": True, "prompt": {"prompt": True}},
        "tts": {"voice_id": True},
    }
}
OPENING_VAR = "opening_line"
DEFAULT_OPENING = "Hi there."   # placeholder used if a session doesn't send opening_line
AGENT_OPENING = {
    "first_message": "{{%s}}" % OPENING_VAR,
    "dynamic_variables": {"dynamic_variable_placeholders": {OPENING_VAR: DEFAULT_OPENING}},
}


def _llm_settings() -> dict:
    out = {"llm": config.VOICE_LLM}
    if config.VOICE_REASONING:
        out["reasoning_effort"] = config.VOICE_REASONING
    return out


def update_agent(agent_id: str, personality: str | None = None) -> None:
    """Agent update (free, no conversation): turn-taking + voice LLM settings from this file, without recreating the agent."""
    _request("PATCH", f"/v1/convai/agents/{urllib.parse.quote(agent_id)}",
             {"conversation_config": {"turn": _turn_config(personality), "agent": {"prompt": _llm_settings()}}}, timeout=60)


def agent_config(voice_id: str | None = None, personality: str | None = None) -> dict:
    """An agent we create once. Per-session prompt/voice are sent as overrides; turn-taking is per agent."""
    tts = {"model_id": "eleven_v4_turbo"}   # Eleven v4 Turbo = expressive mode on (audio tags like [laughs] are performed)
    if voice_id:
        tts["voice_id"] = voice_id
    return {
        "name": "Rapport – networking character" + (f" ({personality})" if personality else ""),
        "conversation_config": {
            "agent": {
                **AGENT_OPENING,          # first line comes from the opening_line dynamic variable
                "language": "en",
                "prompt": {
                    "prompt": "You are a professional at a networking event. (Replaced per session.)",
                    **_llm_settings(),
                },
            },
            "tts": tts,
            "turn": _turn_config(personality),
            "conversation": {"max_duration_seconds": MAX_DURATION_S},
        },
        "platform_settings": {
            **_analysis_settings(),   # ElevenLabs post-call analysis criteria (data/elevenlabs_analysis.json)
            "overrides": OVERRIDE_PERMISSIONS,
        },
    }


def create_agent(voice_id: str | None = None, personality: str | None = None) -> str:
    agent_id = _request("POST", "/v1/convai/agents/create", agent_config(voice_id, personality), timeout=60)["agent_id"]
    enable_overrides(agent_id)
    return agent_id


def enable_overrides(agent_id: str) -> dict:
    """Agent update (free, no conversation): allow the prompt/language/voice overrides and set the first
    message to the {{opening_line}} dynamic variable with a default placeholder."""
    _request("PATCH", f"/v1/convai/agents/{urllib.parse.quote(agent_id)}",
             {"conversation_config": {"agent": AGENT_OPENING},
              "platform_settings": {"overrides": OVERRIDE_PERMISSIONS}}, timeout=60)
    _ALLOWED.pop(agent_id, None)
    return allowed_overrides(agent_id)


_ALLOWED: dict[str, tuple[float, dict]] = {}


def allowed_overrides(agent_id: str) -> dict:
    """Which per-session overrides this agent allows: {"first_message", "language", "prompt", "voice_id"} -> bool.
    One read of the agent, cached for 5 minutes."""
    import time
    hit = _ALLOWED.get(agent_id)
    if hit and time.time() - hit[0] < 300:
        return hit[1]
    o = ((get_agent(agent_id).get("platform_settings") or {}).get("overrides") or {}).get("conversation_config_override") or {}
    a, t = o.get("agent") or {}, o.get("tts") or {}
    out = {"first_message": bool(a.get("first_message")), "language": bool(a.get("language")),
           "prompt": bool((a.get("prompt") or {}).get("prompt")), "voice_id": bool(t.get("voice_id"))}
    _ALLOWED[agent_id] = (time.time(), out)
    return out


def safe_overrides(agent_id: str, overrides: dict) -> tuple[dict, list[str]]:
    """Drop any override the agent doesn't allow (sending it would end the call at once).
    first_message is ALWAYS dropped (not available on the free plan; the API flag can't be trusted for it),
    so pass the opening line via dynamic_variables instead. Returns (overrides to send, names of dropped
    fields other than first_message). If the agent can't be read, the rest is sent unchanged."""
    agent, tts, dropped = dict(overrides.get("agent") or {}), dict(overrides.get("tts") or {}), []
    agent.pop("firstMessage", None)
    try:
        ok = allowed_overrides(agent_id)
    except VoiceError:
        ok = {"prompt": True, "language": True, "voice_id": True}
    for key, flag in (("prompt", "prompt"), ("language", "language")):
        if key in agent and not ok[flag]:
            agent.pop(key); dropped.append(flag)
    if "voiceId" in tts and not ok["voice_id"]:
        tts.pop("voiceId"); dropped.append("voice_id")
    out = {"agent": agent} if agent else {}
    if tts:
        out["tts"] = tts
    return out, dropped


def get_agent(agent_id: str) -> dict:
    return _request("GET", f"/v1/convai/agents/{urllib.parse.quote(agent_id)}")
