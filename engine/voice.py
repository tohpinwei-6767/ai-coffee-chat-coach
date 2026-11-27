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


# ---- Agent settings shared by all five agents (Creator plan). Source of truth: the "friendly" agent Marcus tuned in
# the dashboard on 27 Nov 2026 (GET /v1/convai/agents/<id>, saved as notes/friendly_agent_config.json); field names are
# exactly as the API returns them. setup_agents.py --update writes these, so dashboard edits made later get overwritten:
# change them here instead.

# Hard cap set on every agent: 16 minutes (about 15,200 credits at ~950/min), just above the 15-min coffee chat.
# The app itself hangs up when the chosen mode's time is up (static/app.js), so short modes still stop on time.
MAX_DURATION_S = 960
SILENCE_END_CALL_S = 30            # nobody says anything for 30 s -> the call ends

# What the character says when MAX_DURATION_S is reached (in character, so it sounds like they had to go).
GOODBYES = {
    "friendly":  "Ah, sorry, I've got to run, someone's waving me over. Really great chatting with you!",
    "busy":      "Sorry, I really have to go now. Good luck with everything.",
    "curious":   "Oh no, I've completely lost track of time and I've got to dash. That was fun, though. Let's stay in touch!",
    "formal":    "I'm afraid I must excuse myself now, I have another commitment. Thank you for the conversation.",
    "difficult": "Right, I need to get going. Good luck.",
}
SHARED_GOODBYE = "Sorry, I have to head off now. It was good talking to you."

LLM_SETTINGS = {"temperature": 0.7, "max_tokens": 200}          # llm + reasoning_effort come from config (VOICE_LLM, VOICE_REASONING)
TTS_SETTINGS = {"model_id": "eleven_v4_turbo", "expressive_mode": True, "stability": 0.35}   # v4 Turbo, expressive: [laughs] etc. performed
ASR_SETTINGS = {"provider": "scribe_v3_live", "quality": "high", "keywords": ["LinkedIn", "NTU", "ElevenLabs"]}
VAD_SETTINGS = {"background_voice_detection": True}             # ignore other people talking in the background
# Backchannels that should NOT count as interrupting the character (exactly the dashboard's English list).
IGNORE_TERMS = ["mmhmm", "uhhuh", "uh huh", "uh", "mm", "hmm", "okay", "ok", "okey", "i see", "go on", "go ahead", "right", "gotcha"]
SHARED_TURN_SETTINGS = {
    "turn_model": "turn_v3",
    "speculative_turn": True,                  # starts preparing the reply before your turn has fully ended (faster)
    "interruption_ignore_terms": IGNORE_TERMS,
    "interruption_ignore_term_languages": ["en"],
    "merge_with_default_ignore_terms": False,
    "silence_end_call_timeout": float(SILENCE_END_CALL_S),
    "noisy_environment_detection": False,      # stays off: it would tell the judge to "move somewhere quieter"
}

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
    turn = {**SHARED_TURN_SETTINGS, "turn_timeout": float(prof["turn_timeout"]), "turn_eagerness": prof["turn_eagerness"]}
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
    out = {"llm": config.VOICE_LLM, **LLM_SETTINGS}
    if config.VOICE_REASONING:
        out["reasoning_effort"] = config.VOICE_REASONING
    return out


MAX_SUPPORTED_VOICES = 9   # ElevenLabs multi-voice: at most 10 voices per agent, including the default one


def character_voices(voices: list[dict], characters: list[dict] | None = None) -> list[dict]:
    """Multi-voice for 3D group chats (Pin Wei's group chat contract): one voice per world character, labelled with
    their first name, so a reply like "<Sarah>Hi.</Sarah><Priya>Hello.</Priya>" is spoken in two voices.
    Picks the SAME voice as static/app.js voiceFor() (same gender pool, nth character of that gender), so a
    person sounds the same alone and in a group. Untagged text uses the session's own voice (the lead).
    Keep this in step with voiceFor() if that changes."""
    if characters is None:
        try:
            characters = json.loads((config.DATA_DIR / "characters.json").read_text()).get("characters", [])
        except Exception:
            characters = []
    out, seen, same_gender = [], set(), {}
    for c in characters:
        hint, prof = c.get("voice_hint"), c.get("profile") or {}
        if not voices or not hint and not isinstance(hint, dict):   # same as app.js `!character?.voice_hint` ({} counts as set)
            continue
        hint = hint if isinstance(hint, dict) else {}
        g = (hint.get("gender") or "").lower()
        same_gender[g] = same_gender.get(g, -1) + 1   # nth character of this gender: spreads them over the voices
        pool = [v for v in voices if (v.get("gender") or "").lower() == g] or voices
        label = ((prof.get("preferred_name") or "").strip() or (prof.get("full_name") or "").strip().split(" ")[0])
        if not label or label in seen:
            continue
        seen.add(label)
        # ElevenLabs shows every label + description to the LLM, in solo calls too: keep it short and say it's group-only
        out.append({"label": label, "voice_id": pool[same_gender.get(g, 0) % len(pool)]["voice_id"],
                    "description": f"Only in a group conversation the prompt says {label} is part of: {label}'s lines. Never otherwise."})
    return out[:MAX_SUPPORTED_VOICES]


def managed_config(personality: str | None = None, voices: list[dict] | None = None) -> dict:
    """Every conversation_config setting this app manages for an agent (the prompt text itself is sent per session).
    The voice_id is NOT included, so a voice picked in the dashboard is kept. With `voices` (voice.list_voices()),
    it also sets tts.supported_voices for group chats; that can't be sent per session, only set on the agent."""
    tts = dict(TTS_SETTINGS)
    if voices is not None:
        tts["supported_voices"] = character_voices(voices)
    return {
        "agent": {
            **AGENT_OPENING,          # first line comes from the opening_line dynamic variable
            "language": "en",
            "max_conversation_duration_message": GOODBYES.get(personality or "", SHARED_GOODBYE),
            "prompt": _llm_settings(),
        },
        "tts": tts,
        "asr": dict(ASR_SETTINGS),
        "vad": dict(VAD_SETTINGS),
        "turn": _turn_config(personality),
        "conversation": {"max_duration_seconds": MAX_DURATION_S},
    }


def config_changes(current: dict, wanted: dict, path: str = "") -> list[tuple[str, object, object]]:
    """Leaf-by-leaf differences between an agent's current conversation_config and `wanted` (for the dry run)."""
    out = []
    for k, v in wanted.items():
        here, cur = f"{path}.{k}" if path else k, (current or {}).get(k)
        if isinstance(v, dict) and isinstance(cur, dict):
            out += config_changes(cur, v, here)
        elif isinstance(v, list) and isinstance(cur, list) and v and all(isinstance(x, dict) for x in v + cur):
            # lists of objects (supported_voices): the API adds its own fields and may reorder, so pair them by label
            # and compare only the fields we set
            by = {c.get("label"): c for c in cur}
            if len(v) != len(cur) or any({f: (by.get(w.get("label")) or {}).get(f) for f in w} != w for w in v):
                out.append((here, cur, v))
        elif cur != v:
            out.append((here, cur, v))
    return out


def update_agent(agent_id: str, personality: str | None = None, voices: list[dict] | None = None) -> None:
    """Agent update (free, no conversation): every managed setting from this file, without recreating the agent."""
    _request("PATCH", f"/v1/convai/agents/{urllib.parse.quote(agent_id)}",
             {"conversation_config": managed_config(personality, voices)}, timeout=60)


def agent_config(voice_id: str | None = None, personality: str | None = None, voices: list[dict] | None = None) -> dict:
    """An agent we create once. Per-session prompt/voice are sent as overrides; turn-taking is per agent."""
    cc = managed_config(personality, voices)
    cc["agent"]["prompt"]["prompt"] = "You are a professional at a networking event. (Replaced per session.)"
    if voice_id:
        cc["tts"]["voice_id"] = voice_id
    return {
        "name": "Rapport – networking character" + (f" ({personality})" if personality else ""),
        "conversation_config": cc,
        "platform_settings": {
            **_analysis_settings(),   # ElevenLabs post-call analysis criteria (data/elevenlabs_analysis.json)
            "overrides": OVERRIDE_PERMISSIONS,
        },
    }


def create_agent(voice_id: str | None = None, personality: str | None = None, voices: list[dict] | None = None) -> str:
    agent_id = _request("POST", "/v1/convai/agents/create", agent_config(voice_id, personality, voices), timeout=60)["agent_id"]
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
