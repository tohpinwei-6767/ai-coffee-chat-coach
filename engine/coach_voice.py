"""Spoken report card: a coach voice (ElevenLabs Text to Speech) reads the top takeaways and the "one fix".

The script is built IN CODE from the evidence-checked report (strengths, areas to improve, better
responses). No new LLM call and nothing new is invented, so the coach can only say what the
written report already says. No voice cloning.

Audio is generated only when the user presses Play, then cached in data/reports/ (git-ignored),
so replaying costs nothing. NOT LIVE-TESTED.
"""
from __future__ import annotations

import base64
import hashlib
import json
import re
import urllib.error
import urllib.parse
import urllib.request

from . import assessment, character, config, voice

TTS_MODEL = "eleven_v4_turbo"   # expressive, real-time-priced ($0.04 / 1k chars); "eleven_v4" is higher quality at 2x
MAX_CHARS = 900                 # about 45–60 s of speech


def _short(text: str, words: int = 28) -> str:
    w = character.strip_tags(text).split()
    return " ".join(w[:words]) + ("…" if len(w) > words else "")


def _sentence(s: str) -> str:
    s = (s or "").strip()
    return s if not s or s[-1] in ".!?…" else s + "."


def build_script(report: dict, short: bool = False) -> str:
    """Coach script from the report's verified fields only. short=True: just the one fix (cheap test line)."""
    name = (report.get("character") or {}).get("preferred_name") or ((report.get("character") or {}).get("name") or "them").split()[0]
    if report.get("status") != "ok":
        a = report.get("analytics") or {}
        bits = [f"No scored review this time: {_sentence(report.get('unavailable_reason') or 'the review was not available')}"]
        if a.get("user_turns") is not None:
            q = a.get("user_questions") or 0
            bits.append(f"For the record, you spoke {a['user_turns']} time{'s' if a['user_turns'] != 1 else ''} "
                        f"and asked {q} question{'s' if q != 1 else ''}.")
        bits.append("Add an LLM key for the full review, then I can coach you properly.")
        return " ".join(bits)[:MAX_CHARS]

    better = (report.get("better_responses") or [])[:1]
    if short:   # one sentence (~100–150 characters): enough to hear the voice without spending credits
        if better:
            return f"Your one fix: next time, try something like \"{_short(better[0]['suggested'], 16)}\""
        return f"Your one fix: {_sentence((report.get('recommendations') or ['keep practising out loud'])[0])}"
    parts = [f"[excited] Here's your quick debrief on your chat with {name}."]
    strengths = report.get("strengths") or []
    if strengths:
        parts.append(f"What worked: {_sentence(strengths[0]['point'])}")
    areas = [p["point"] for p in (report.get("areas_to_improve") or [])[:2]]
    if areas:
        parts.append("To work on: " + " And ".join(_sentence(a) for a in areas))
    if better:
        b = better[0]
        parts.append(f"Your one fix. You said: \"{_short(b['original'])}\" [slow] Next time, try: \"{_short(b['suggested'], 40)}\"")
    elif report.get("recommendations"):
        parts.append(f"Your one fix: {_sentence(report['recommendations'][0])}")
    parts.append("Good luck with the next one.")
    script = " ".join(parts)
    return script if len(script) <= MAX_CHARS else script[: MAX_CHARS - 1].rsplit(" ", 1)[0] + "…"


def _voice_id() -> str:
    if config.COACH_VOICE_ID:
        return config.COACH_VOICE_ID
    voices = voice.list_voices()
    if not voices:
        raise voice.VoiceError("No voices in this ElevenLabs account. Set COACH_VOICE_ID in .env.")
    return voices[0]["voice_id"]


def synthesize(text: str, voice_id: str) -> bytes:
    """ElevenLabs TTS -> MP3 bytes."""
    if not config.ELEVENLABS_API_KEY:
        raise voice.VoiceError("ELEVENLABS_API_KEY is not set in .env")
    q = urllib.parse.urlencode({"output_format": "mp3_44100_128"})
    req = urllib.request.Request(
        f"{voice.API}/v1/text-to-speech/{urllib.parse.quote(voice_id)}?{q}",
        data=json.dumps({"text": text, "model_id": TTS_MODEL}).encode(), method="POST",
        headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        if e.code == 401:
            raise voice.VoiceError("ElevenLabs rejected the key for Text to Speech (check its permissions).") from e
        if e.code in (402, 429) or "quota" in detail.lower():
            raise voice.VoiceError("ElevenLabs credits/quota used up for Text to Speech.") from e
        raise voice.VoiceError(f"ElevenLabs TTS error {e.code}: {detail}") from e
    except urllib.error.URLError as e:
        raise voice.VoiceError(f"Could not reach ElevenLabs: {e.reason}") from e


def coach_card(session_id: str, speak: bool = False, short: bool = False) -> dict:
    """The script, plus audio if speak=True and ElevenLabs is set up. Never raises for a missing key or failed call."""
    if session_id == "sample":
        report = assessment.sample_report()
    else:
        if not re.fullmatch(r"[\w-]+", session_id):
            raise FileNotFoundError(session_id)
        report = assessment.report_for(session_id)
    script = build_script(report, short=short)
    out = {"script": script, "chars": len(script), "is_sample": bool(report.get("is_sample")),
           "audio_b64": None, "live": False, "cached": False, "label": ""}
    if not config.ELEVENLABS_API_KEY:
        out["label"] = "SAMPLE – voice plays live (add ELEVENLABS_API_KEY to hear the coach)."
        return out
    digest = hashlib.sha1(script.encode()).hexdigest()[:10]
    cache = assessment.REPORTS_DIR / f"{session_id}.coach-{digest}.mp3"
    if cache.exists():
        out.update(audio_b64=base64.b64encode(cache.read_bytes()).decode(), live=True, cached=True,
                   label="Coach voice by ElevenLabs Text to Speech (cached, no credits used).")
        return out
    if not speak:
        out["label"] = f"Press play to generate the coach voice (about {len(script)} characters of ElevenLabs credits)."
        return out
    try:
        audio = synthesize(script, _voice_id())
    except voice.VoiceError as e:
        out["label"] = f"Couldn't generate the coach voice: {e}"
        return out
    cache.write_bytes(audio)
    out.update(audio_b64=base64.b64encode(audio).decode(), live=True,
               label=f"Coach voice by ElevenLabs Text to Speech ({TTS_MODEL}). Reads only the evidence-checked report.")
    return out
