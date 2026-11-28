"""Speech metrics from ElevenLabs Scribe (speech-to-text with word timestamps), voice mode only.

The browser records ONLY the user's microphone during a voice call and uploads it once at the end.
We send it to POST /v1/speech-to-text, keep only the numbers below, and discard the audio (never saved).

Measured: speaking pace (words per minute while speaking), filler words (um/uh/er...), hesitations
(1–2.5 s gaps between your words) and non-speech audio events (e.g. laughter).
Never measured or judged: accent, pronunciation, pitch. Anything we couldn't measure stays None
("Not measured" in the report). NOT LIVE-TESTED.
"""
from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
import uuid

from . import config, voice

FILLERS = re.compile(r"^(um+|uh+|uhm+|erm*|er+|ah+|hmm+|mm+)$", re.I)
FILLER_PHRASES = ("you know", "i mean")
UTTERANCE_GAP_S = 1.0       # a longer gap starts a new stretch of speech
HESITATION_MAX_S = 2.5      # gaps between 1.0 and 2.5 s count as hesitations; longer ones are turn-taking/listening

EMPTY = {"speaking_pace_wpm": None, "filler_words": None, "filler_per_100_words": None, "hesitations": None,
         "audio_events": None, "scribe_words": None}


def _multipart(fields: dict, file_bytes: bytes, filename: str, mime: str) -> tuple[bytes, str]:
    boundary = "rapport" + uuid.uuid4().hex
    out = []
    for k, v in fields.items():
        out.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode())
    out.append(f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
               f"Content-Type: {mime}\r\n\r\n".encode() + file_bytes + b"\r\n")
    out.append(f"--{boundary}--\r\n".encode())
    return b"".join(out), boundary


def transcribe(audio: bytes, mime: str = "audio/webm") -> dict:
    if not config.ELEVENLABS_API_KEY:
        raise voice.VoiceError("ELEVENLABS_API_KEY is not set in .env")
    fields = {"model_id": config.SCRIBE_MODEL, "timestamps_granularity": "word", "tag_audio_events": "true",
              "diarize": "false", "language_code": "en"}
    body, boundary = _multipart(fields, audio, "mic.webm", mime)
    req = urllib.request.Request(f"{voice.API}/v1/speech-to-text", data=body, method="POST",
                                 headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Content-Type": f"multipart/form-data; boundary={boundary}"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        raise voice.VoiceError(f"ElevenLabs Scribe error {e.code}: {e.read().decode(errors='replace')[:300]}") from e
    except urllib.error.URLError as e:
        raise voice.VoiceError(f"Could not reach ElevenLabs: {e.reason}") from e


def metrics_from_words(words: list[dict]) -> dict:
    spoken = [w for w in words if w.get("type") == "word" and w.get("start") is not None and w.get("end") is not None]
    events = [w.get("text", "").strip("()[] ") for w in words if w.get("type") == "audio_event"]
    if len(spoken) < 5:
        return {**EMPTY, "audio_events": events or None, "scribe_words": len(spoken)}
    speaking_s, hesitations, start = 0.0, 0, spoken[0]["start"]
    for prev, cur in zip(spoken, spoken[1:]):
        gap = cur["start"] - prev["end"]
        if gap > UTTERANCE_GAP_S:
            speaking_s += prev["end"] - start
            start = cur["start"]
            if gap <= HESITATION_MAX_S:
                hesitations += 1
    speaking_s += spoken[-1]["end"] - start
    tokens = [re.sub(r"[^\w']", "", w["text"]).lower() for w in spoken]
    text = " ".join(tokens)
    fillers = sum(1 for t in tokens if FILLERS.match(t)) + sum(text.count(p) for p in FILLER_PHRASES)
    n = len(tokens)
    return {
        "speaking_pace_wpm": round(n / (speaking_s / 60)) if speaking_s > 5 else None,
        "filler_words": fillers,
        "filler_per_100_words": round(100 * fillers / n, 1),
        "hesitations": hesitations,
        "audio_events": events,
        "scribe_words": n,
        "speaking_s": round(speaking_s, 1),   # how much of you there is to clone from (engine/own_voice.py)
    }


def analyse(audio: bytes, mime: str) -> dict:
    """Never raises: returns EMPTY + a note when Scribe isn't available."""
    try:
        res = transcribe(audio, mime)
    except voice.VoiceError as e:
        return {**EMPTY, "note": f"Speech metrics not measured: {e}"}
    return {**metrics_from_words(res.get("words") or []), "note": f"Measured from your microphone with ElevenLabs Scribe ({config.SCRIBE_MODEL}); the audio was not stored."}
