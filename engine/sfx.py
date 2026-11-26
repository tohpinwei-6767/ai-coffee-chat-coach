"""ElevenLabs Sound Effects (POST /v1/sound-generation), used only by tools/generate_sfx.py.

Sounds are generated ONCE into static/sfx/ and played by the app as static files, so a live demo
never waits on (or pays for) the API. NOT LIVE-TESTED.
"""
from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request

from . import config, voice

SFX_MODEL = "eleven_text_to_sound_v3"   # v2 is the API default but deprecated (removal Mar 2027), so set it explicitly
CREDITS_PER_SECOND = 40                 # ElevenLabs docs: 40 credits per second when duration is specified

# id -> (prompt, seconds, loop). Edit here, then run tools/generate_sfx.py.
SOUNDS: dict[str, tuple[str, float, bool]] = {
    "lift_ding":      ("A single soft, pleasant two-tone elevator arrival chime in a quiet office lobby", 1.5, False),
    "lift_doors":     ("Modern elevator doors sliding open smoothly, gentle mechanical whoosh", 2.0, False),
    "glass_break":    ("A wine glass dropped and shattering on a stone floor", 1.5, False),
    "lobby_ambience": ("Quiet corporate office lobby in the evening: soft footsteps, distant murmur, air conditioning hum, no music", 20.0, True),
    "rooftop_crowd":  ("Rooftop evening party: relaxed crowd chatter, occasional laughter and glasses clinking, light city traffic far below, no music", 20.0, True),
    "cafe_ambience":  ("Cosy cafe corner at night: espresso machine, cups on saucers, low conversation, no music", 20.0, True),
}


def estimate_credits(ids: list[str]) -> int:
    return int(sum(SOUNDS[i][1] for i in ids) * CREDITS_PER_SECOND)


def generate(prompt: str, seconds: float, loop: bool) -> bytes:
    if not config.ELEVENLABS_API_KEY:
        raise voice.VoiceError("ELEVENLABS_API_KEY is not set in .env")
    q = urllib.parse.urlencode({"output_format": "mp3_44100_128"})
    body = {"text": prompt, "duration_seconds": seconds, "loop": loop, "prompt_influence": 0.4, "model_id": SFX_MODEL}
    req = urllib.request.Request(f"{voice.API}/v1/sound-generation?{q}", data=json.dumps(body).encode(), method="POST",
                                 headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:300]
        raise voice.VoiceError(f"ElevenLabs sound-generation error {e.code}: {detail}") from e
    except urllib.error.URLError as e:
        raise voice.VoiceError(f"Could not reach ElevenLabs: {e.reason}") from e
