"""'Hear it in your voice': the report's suggested lines, spoken in the presenter's own cloned voice.

Only speaks text that is already in a saved report (the headline fix or a replay line for a given turn), never free text
from the browser. The clone is the presenter's own voice, made with tools/clone_voice.py with their consent, and is deleted
after the event. Audio is cached on disk so a line costs credits once.
"""
from __future__ import annotations

import base64
import hashlib
import json
import re
import urllib.error
import urllib.parse
import urllib.request

from . import assessment, config, voice

# A short instant clone drifts least with high similarity and a steady delivery; the expressive settings the coach
# voice uses make it wander. Override the model with OWN_VOICE_MODEL in .env if a newer one sounds closer.
TTS = {"model_id": config._env("OWN_VOICE_MODEL", "eleven_v4_turbo"),
       "voice_settings": {"stability": 0.7, "similarity_boost": 0.95, "style": 0.0, "use_speaker_boost": True}}
# The newer models pull a short clone towards a generic Western accent; this audio tag in front of the text keeps the
# presenter's own accent (tested: the clone sounded "ang moh" without it). Change with OWN_VOICE_TAG in .env.
ACCENT_TAG = config._env("OWN_VOICE_TAG", "[Singaporean accent]")

AUDIO_DIR = assessment.REPORTS_DIR / "audio"
_PLACEHOLDER = re.compile(r"\s*\[[^\]]*\]")   # "[what the model valued]" is the student's to fill; spoken as a pause


def voice_id() -> str:
    return config._env("MY_VOICE_ID")


def ready() -> bool:
    return bool(config.ELEVENLABS_API_KEY and voice_id())


def line_for(report: dict, turn: int) -> str:
    """The suggested line the report holds for this student turn, or ''."""
    hf = report.get("headline_fix") or {}
    if hf.get("turn") == turn and hf.get("try_instead"):
        return hf["try_instead"]
    for b in report.get("better_responses") or []:
        if b.get("turn") == turn and b.get("suggested"):
            return b["suggested"]
    return ""


def spoken_text(line: str) -> str:
    text = _PLACEHOLDER.sub(" …", line).strip()
    return f"{ACCENT_TAG} {text}".strip()


def synthesize(text: str, vid: str) -> bytes:
    """ElevenLabs TTS with the clone-friendly settings -> MP3 bytes."""
    q = urllib.parse.urlencode({"output_format": "mp3_44100_128"})
    req = urllib.request.Request(f"{voice.API}/v1/text-to-speech/{urllib.parse.quote(vid)}?{q}",
                                 data=json.dumps({"text": text, **TTS}).encode(), method="POST",
                                 headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        if e.code == 401:
            raise voice.VoiceError("ElevenLabs rejected the key for Text to Speech (check its permissions).") from e
        if e.code in (402, 429) or "quota" in detail.lower():
            raise voice.VoiceError("ElevenLabs credits used up for Text to Speech.") from e
        raise voice.VoiceError(f"ElevenLabs TTS error {e.code}: {detail}") from e
    except urllib.error.URLError as e:
        raise voice.VoiceError(f"Could not reach ElevenLabs: {e.reason}") from e


def say(session_id: str, turn: int) -> dict:
    if not ready():
        raise voice.VoiceError("No cloned voice yet. Run tools/clone_voice.py add <recording> first.")
    if not re.fullmatch(r"[\w-]+", session_id):
        raise FileNotFoundError(session_id)
    report = assessment.sample_report() if session_id == "sample" else assessment.report_for(session_id)
    line = line_for(report, int(turn))
    if not line:
        raise voice.VoiceError("That turn has no suggested line to speak.")
    text = spoken_text(line)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha1((text + json.dumps(TTS, sort_keys=True)).encode()).hexdigest()[:10]   # new text or settings, new audio
    cached = AUDIO_DIR / f"{session_id}-{int(turn)}-{voice_id()[-6:]}-{digest}.mp3"
    if cached.exists():
        audio = cached.read_bytes()
    else:
        audio = synthesize(text, voice_id())
        cached.write_bytes(audio)
    return {"turn": int(turn), "text": line, "audio_b64": base64.b64encode(audio).decode(),
            "label": "Your own voice, cloned with your consent for this demo."}
