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


def conversation_token() -> dict:
    """Short-lived token for a WebRTC session (preferred: best audio + echo handling)."""
    q = urllib.parse.urlencode({"agent_id": config.ELEVENLABS_AGENT_ID})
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


def agent_config(voice_id: str | None = None) -> dict:
    """The agent we create once. Per-session prompt/voice are sent as overrides."""
    tts = {"model_id": "eleven_v4_turbo"}
    if voice_id:
        tts["voice_id"] = voice_id
    return {
        "name": "Rapport – networking character",
        "conversation_config": {
            "agent": {
                "first_message": "Hi there.",
                "language": "en",
                "prompt": {
                    "prompt": "You are a professional at a networking event. (Replaced per session.)",
                    "llm": config.VOICE_LLM,
                },
            },
            "tts": tts,
            "turn": {"turn_timeout": 10, "turn_eagerness": "normal"},
        },
        "platform_settings": {
            "overrides": {
                "conversation_config_override": {
                    "agent": {"first_message": True, "language": True, "prompt": {"prompt": True}},
                    "tts": {"voice_id": True},
                }
            }
        },
    }


def create_agent(voice_id: str | None = None) -> str:
    return _request("POST", "/v1/convai/agents/create", agent_config(voice_id), timeout=60)["agent_id"]
