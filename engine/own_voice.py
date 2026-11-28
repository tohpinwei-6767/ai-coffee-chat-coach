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


# ---- clone from the call itself (opt-in tick box): the user's own mic audio from that voice call ----
# One clone only ("Rapport – your voice"), replaced by each new opted-in call; the mic audio is never stored.
CALL_CLONE_FILE = assessment.REPORTS_DIR / "own_voice_from_call.json"   # data/reports/ is git-ignored
MIN_SPEECH_S = 30          # less than this and an instant clone sounds unlike you


def _call_clone() -> dict:
    try:
        return json.loads(CALL_CLONE_FILE.read_text())
    except (OSError, ValueError):
        return {}


def voice_id() -> str:
    """The newest clone made from a call, else the one made by hand (tools/clone_voice.py -> MY_VOICE_ID)."""
    return _call_clone().get("voice_id") or config._env("MY_VOICE_ID")


def clone_from_call(session_id: str, audio: bytes, mime: str, speaking_s: float | None) -> dict:
    """Instant Voice Clone from the user's mic recording of this call (they ticked the consent box). Replaces the
    previous call clone. Returns {"ok", "note"}; never raises (the report works without it)."""
    if not config.ELEVENLABS_API_KEY:
        return {"ok": False, "note": "Voice clone not made: no ElevenLabs key."}
    if not speaking_s or speaking_s < MIN_SPEECH_S:
        return {"ok": False, "note": f"Voice clone not made: only about {round(speaking_s or 0)} s of your speech. "
                                     f"Talk for at least {MIN_SPEECH_S} s in a call to hear the better lines in your voice."}
    boundary = "----rapport" + hashlib.sha1(audio[:64]).hexdigest()[:16]
    ext = "webm" if "webm" in mime else "ogg" if "ogg" in mime else "m4a" if "mp4" in mime else "audio"
    fields = {"name": "Rapport – your voice", "remove_background_noise": "true",
              "description": "Rapport: the user's own voice, from their practice call, with their consent. Replaced by the next call; delete after the event.",
              "labels": json.dumps({"use": "rapport-demo", "consent": "self", "source": "call"})}
    body = b"".join(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode() for k, v in fields.items())
    body += (f"--{boundary}\r\nContent-Disposition: form-data; name=\"files\"; filename=\"call.{ext}\"\r\n"
             f"Content-Type: {mime}\r\n\r\n").encode() + audio + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(f"{voice.API}/v1/voices/add", data=body, method="POST",
                                 headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Content-Type": f"multipart/form-data; boundary={boundary}"})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            vid = json.loads(r.read() or b"{}").get("voice_id", "")
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:200]
        return {"ok": False, "note": f"Voice clone not made (ElevenLabs {e.code}): {detail}"}
    except urllib.error.URLError as e:
        return {"ok": False, "note": f"Voice clone not made: could not reach ElevenLabs ({e.reason})."}
    if not vid:
        return {"ok": False, "note": "Voice clone not made: ElevenLabs returned no voice id."}
    old = _call_clone().get("voice_id")
    CALL_CLONE_FILE.write_text(json.dumps({"voice_id": vid, "session_id": session_id, "speech_s": round(speaking_s)}))
    if old and old != vid and old != config._env("MY_VOICE_ID"):   # only ever deletes the previous CALL clone
        try:
            voice._request("DELETE", f"/v1/voices/{old}")
        except voice.VoiceError:
            pass
    return {"ok": True, "note": f"Your voice was cloned from this call ({round(speaking_s)} s of speech). The audio itself was not stored."}


def delete_call_clone() -> bool:
    vid = _call_clone().get("voice_id")
    if vid:
        try:
            voice._request("DELETE", f"/v1/voices/{vid}")
        except voice.VoiceError:
            pass
    CALL_CLONE_FILE.unlink(missing_ok=True)
    return bool(vid)


def ready() -> bool:
    return inworld_ready() or bool(config.ELEVENLABS_API_KEY and voice_id())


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


# Second vendor: Inworld TTS with an Inworld clone (tools/clone_voice_inworld.py). OWN_VOICE_PROVIDER=inworld switches to it.
PROVIDER = config._env("OWN_VOICE_PROVIDER", "elevenlabs").lower()
INWORLD_MODEL = config._env("INWORLD_TTS_MODEL", "inworld-tts-2")


def inworld_ready() -> bool:
    """Inworld speaks the lines when the provider says so and no clone was just made from the call: a call clone is the
    voice of whoever actually spoke, opted in, and must win over a preset presenter voice."""
    if _call_clone().get("voice_id") and config.ELEVENLABS_API_KEY:
        return False
    return PROVIDER == "inworld" and bool(config._env("INWORLD_API_KEY") and config._env("INWORLD_VOICE_ID"))


def status_line() -> str:
    """One line for the server banner: which voice "Hear it in your voice" will play."""
    if _call_clone().get("voice_id") and config.ELEVENLABS_API_KEY:
        return "your voice: ElevenLabs clone from the last call"
    if inworld_ready():
        return "your voice: Inworld clone ready"
    if config.ELEVENLABS_API_KEY and config._env("MY_VOICE_ID"):
        return "your voice: ElevenLabs clone ready"
    return "your voice: no clone, so Hear it in your voice stays hidden (tools/clone_voice.py or clone_voice_inworld.py)"


def synthesize_inworld(text: str) -> bytes:
    """Inworld TTS -> MP3 bytes. Accent comes from the clone's locale, so no accent tag is sent."""
    body = {"text": text, "voiceId": config._env("INWORLD_VOICE_ID"), "modelId": INWORLD_MODEL,
            "audioConfig": {"audioEncoding": "MP3", "sampleRateHertz": 44100}}
    req = urllib.request.Request("https://api.inworld.ai/tts/v1/voice", data=json.dumps(body).encode(), method="POST",
                                 headers={"Authorization": f"Basic {config._env('INWORLD_API_KEY')}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return base64.b64decode(json.load(r)["audioContent"])
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        if e.code in (401, 403):
            raise voice.VoiceError("Inworld rejected the key for Text to Speech.") from e
        if e.code == 404:
            raise voice.VoiceError("Inworld does not know this voice id: check INWORLD_VOICE_ID in .env.") from e
        raise voice.VoiceError(f"Inworld TTS error {e.code}: {detail}") from e
    except (urllib.error.URLError, KeyError, ValueError) as e:
        raise voice.VoiceError(f"Could not get audio from Inworld: {e}") from e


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
        if e.code == 404:
            raise voice.VoiceError("ElevenLabs does not know this voice id: check MY_VOICE_ID in .env, or the clone was deleted.") from e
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
    text = _PLACEHOLDER.sub(" …", line).strip() if inworld_ready() else spoken_text(line)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    vendor = "inworld" if inworld_ready() else voice_id()[-6:]
    digest = hashlib.sha1((text + vendor + json.dumps(TTS, sort_keys=True)).encode()).hexdigest()[:10]   # new text, vendor or settings, new audio
    cached = AUDIO_DIR / f"{session_id}-{int(turn)}-{vendor}-{digest}.mp3"
    if cached.exists():
        audio = cached.read_bytes()
    else:
        audio = synthesize_inworld(text) if inworld_ready() else synthesize(text, voice_id())
        cached.write_bytes(audio)
    return {"turn": int(turn), "text": line, "audio_b64": base64.b64encode(audio).decode(),
            "label": "Your own voice, cloned with your consent for this demo.", "vendor": "Inworld" if inworld_ready() else "ElevenLabs"}
