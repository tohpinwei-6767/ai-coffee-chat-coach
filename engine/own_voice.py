"""'Hear it in your voice': the report's suggested lines, spoken in the presenter's own cloned voice.

Only speaks text that is already in a saved report (the headline fix or a replay line for a given turn), never free text
from the browser. The clone is the presenter's own voice, made with tools/clone_voice.py with their consent, and is deleted
after the event. Audio is cached on disk so a line costs credits once.
"""
from __future__ import annotations

import base64
import hashlib
import re

from . import assessment, coach_voice, config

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
    return _PLACEHOLDER.sub(" …", line).strip()


def say(session_id: str, turn: int) -> dict:
    if not ready():
        raise coach_voice.voice.VoiceError("No cloned voice yet. Run tools/clone_voice.py add <recording> first.")
    if not re.fullmatch(r"[\w-]+", session_id):
        raise FileNotFoundError(session_id)
    report = assessment.sample_report() if session_id == "sample" else assessment.report_for(session_id)
    line = line_for(report, int(turn))
    if not line:
        raise coach_voice.voice.VoiceError("That turn has no suggested line to speak.")
    text = spoken_text(line)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha1(text.encode()).hexdigest()[:10]   # a changed line gets fresh audio
    cached = AUDIO_DIR / f"{session_id}-{int(turn)}-{voice_id()[-6:]}-{digest}.mp3"
    if cached.exists():
        audio = cached.read_bytes()
    else:
        audio = coach_voice.synthesize(text, voice_id())
        cached.write_bytes(audio)
    return {"turn": int(turn), "text": line, "audio_b64": base64.b64encode(audio).decode(),
            "label": "Your own voice, cloned with your consent for this demo."}
