"""Pre-record every scripted line in the app with a Singaporean ElevenLabs voice (no browser voices anywhere).

    .venv/bin/python tools/make_voice_lines.py --dry-run     # list every line, speaker, voice, model + credit estimate (free)
    .venv/bin/python tools/make_voice_lines.py               # generate the missing clips (costs credits), write the manifest
    .venv/bin/python tools/make_voice_lines.py --check       # offline: every scripted line in the JS has a clip (free)

Clips go to static/voice_lines/<speaker>/<hash>.mp3 and static/voice_lines/manifest.json maps speaker + exact text to a
file. The browser (static/voice_lines.js) plays the clip for (speaker, text); a line without a clip is shown as a
subtitle only, never spoken by a robotic voice. Re-running only generates what's missing (edit a line = one new clip).

Speakers: the six world characters use their own call voice, model and pace (data/character_voices.json + the
personality's TTS model in engine/voice.py), so a scripted line sounds like the same person as the call. Staff and the
scripted demo's student use the "staff" voices in data/character_voices.json.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, ROOT)
from engine import config, voice  # noqa: E402

OUT = os.path.join(ROOT, "static", "voice_lines")
MANIFEST = os.path.join(OUT, "manifest.json")
JS = {f: open(os.path.join(ROOT, "static", f), encoding="utf-8").read() for f in ("lift3d.js", "crowd3d.js", "demo.js")}
CREDITS_PER_CHAR = 0.23   # measured on our own A/B and pronunciation batches (v3 Conversational / v4 Turbo)

# Lines said by staff, word for word as in static/lift3d.js (checked below, so an edited line is reported).
STAFF_LINES = {
    "concierge": ["Good evening, welcome to Skyline Tower! Are you here to practise an elevator pitch, or for tonight's rooftop networking party?",
                  "Great choice. Follow me, I'll call the lift for you.", "Lovely, the party's up on the rooftop. Follow me.",
                  "In you go, and good luck! You've got until their floor.", "Enjoy the party!"],
    "receptionist": ["Welcome to Skyline Tower! Here's how it all works."],
    "bartender": ["Here you go — mulled wine!", "One festive spritz, coming up.", "Cheers! Enjoy the party."],
    "chef": ["Fresh off the bird — enjoy!", "There you go. Gravy's on the side.", "Merry Christmas — tuck in!"],
    "ham_chef": ["A slice of glazed ham — Merry Christmas!", "Honey glaze, cloves, the works. Enjoy!", "Ham's the crowd favourite tonight."],
    "waiter": ["Mulled wine? Here you go.", "Something festive for you!", "Please, help yourself."],
}
# Said by whichever world character is in the lift / leading you on the rooftop (static/lift3d.js).
CAST_LINES = ["You know what, come with me. There's a networking party up on the rooftop tonight.",
              "Right, this is me. I've got to run. Good luck!",
              "Come on, let's grab a seat by the fire.", "Here, take the seat next to me."]
INTRO = "{name}, have you two met? We've just been chatting and I think you two should talk."   # lift3d.js, per connection


def first(c: dict) -> str:
    return c["profile"].get("preferred_name") or c["profile"]["full_name"].split()[0]


def inventory() -> dict[str, list[str]]:
    """speaker -> lines (exact text)."""
    chars = {c["id"]: c for c in json.load(open(os.path.join(ROOT, "data", "characters.json")))["characters"]}
    crowd = JS["crowd3d.js"]
    generic = re.findall(r'\[\d, "([^"{][^"]*)"\]', crowd)
    generic += json.loads(re.search(r"const REPLIES = (\[.*?\]);", crowd).group(1))
    generic += re.findall(r'\|\| "([^"]+)";', crowd)   # the fallback ambient line
    grouped = set()   # people in rooftop groups chat with each other (any of them can say any generic line)
    m = re.search(r"const GROUPS\s*=\s*(\[.*?\]);", JS["lift3d.js"], re.S)
    if m:
        grouped = set(re.findall(r'"(\w+)"', m.group(1)))
    lines: dict[str, list[str]] = {k: list(v) for k, v in STAFF_LINES.items()}
    for cid, c in chars.items():
        L = CAST_LINES + list(c.get("ambient_lines") or [])
        L += [INTRO.format(name=first(chars[k["id"]])) for k in c.get("connections") or [] if k["id"] in chars]
        if not grouped or cid in grouped:
            L += generic
        lines[cid] = list(dict.fromkeys(L))
    demo = JS["demo.js"]
    lines["sarah"] += [t for t in re.findall(r'who: "ai", text: "([^"]+)"', demo) if t not in lines["sarah"]]
    lines["jun"] = re.findall(r'who: "user", text: "([^"]+)"', demo)
    return lines


def speaker_voice(speaker: str) -> dict:
    """voice_id + model + settings for a speaker. World characters: same as their call (voice, model, pace)."""
    cv = voice.load_character_voices()
    if speaker in (cv.get("voices") or {}):
        v = cv["voices"][speaker]
        pers = next(c["personality"] for c in json.load(open(os.path.join(ROOT, "data", "characters.json")))["characters"] if c["id"] == speaker)
        t = {**voice.TTS_SETTINGS, **voice.PERSONALITY_TTS.get(pers, {})}
        return {"voice_id": v["voice_id"], "label": v.get("source", "").replace(" (no live moderation)", ""), "model_id": t["model_id"],
                "settings": {"stability": t.get("stability", 0.35), "similarity_boost": t.get("similarity_boost", 0.75), "speed": v.get("speed", 1.0)}}
    s = (cv.get("staff") or {})[speaker]
    return {"voice_id": s["voice_id"], "label": s["voice"], "owner": s.get("owner"), "model_id": "eleven_v3_conversational",
            "settings": {"stability": 0.5, "similarity_boost": 0.75, "speed": 1.0}}


def clip_name(speaker: str, text: str) -> str:
    return f"{speaker}/{hashlib.sha1(text.encode()).hexdigest()[:12]}.mp3"


def load_manifest() -> dict:
    try:
        return json.load(open(MANIFEST))
    except (OSError, ValueError):
        return {"version": 1, "lines": {}}


def sync_problems() -> list[str]:
    """Lines listed here that no longer appear in the JS (renamed/edited by someone), and say() literals we don't cover."""
    probs = [f"{sp}: not found in lift3d.js: {t!r}" for sp, L in STAFF_LINES.items() for t in L if t not in JS["lift3d.js"]]
    probs += [f"cast: not found in lift3d.js: {t!r}" for t in CAST_LINES if t not in JS["lift3d.js"]]
    if INTRO.split("{name}")[1] not in JS["lift3d.js"]:
        probs.append("cast: the introduction line changed in lift3d.js")
    covered = {t for L in STAFF_LINES.values() for t in L} | set(CAST_LINES)
    for t in re.findall(r'\bsay\([^,]+,\s*["`]([^"`$]+)["`]', JS["lift3d.js"]):
        if t not in covered:
            probs.append(f"lift3d.js say() line with no clip planned: {t!r}")
    return probs


def ensure_in_account(v: dict):
    """Voice Library voices must be added to the account once before TTS can use them (free)."""
    try:
        voice._request("GET", f"/v1/voices/{v['voice_id']}")
    except voice.VoiceError:
        if not v.get("owner"):
            raise
        voice._request("POST", f"/v1/voices/add/{v['owner']}/{v['voice_id']}", {"new_name": f"Rapport staff – {v['label'].split(' (')[0]}"}, timeout=60)


def tts(v: dict, text: str) -> bytes:
    body = {"text": text, "model_id": v["model_id"], "voice_settings": v["settings"]}
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{v['voice_id']}?output_format=mp3_44100_64",
                                 json.dumps(body).encode(), {"xi-api-key": config.ELEVENLABS_API_KEY, "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="list lines + credit estimate, generate nothing")
    ap.add_argument("--check", action="store_true", help="offline: every line has a clip on disk")
    ap.add_argument("--list", action="store_true", help="with --dry-run: print every line")
    a = ap.parse_args()
    inv, man = inventory(), load_manifest()
    probs = sync_problems()
    have = lambda sp, t: man["lines"].get(sp, {}).get(t) and os.path.exists(os.path.join(OUT, man["lines"][sp][t]))
    todo = {sp: [t for t in L if not have(sp, t)] for sp, L in inv.items()}
    if a.check:
        missing = sum(len(v) for v in todo.values())
        for p in probs:
            print("SYNC  ", p)
        print(f"{sum(len(v) for v in inv.values())} lines, {missing} without a clip, {len(probs)} sync problem(s)")
        sys.exit(1 if missing or probs else 0)
    print(f"{'speaker':13} {'voice':34} {'model':26} {'lines':>5} {'new':>4} {'chars':>6}")
    total = 0
    for sp, L in inv.items():
        v = speaker_voice(sp)
        n = sum(len(t) for t in todo[sp]); total += n
        print(f"{sp:13} {v['label'][:34]:34} {v['model_id']:26} {len(L):5} {len(todo[sp]):4} {n:6}")
        if a.list:
            for t in L:
                print(f"{'':15}{'+' if t in todo[sp] else ' '} {t}")
    print(f"\nto generate: {sum(len(v) for v in todo.values())} clips, {total} characters ≈ {round(total * CREDITS_PER_CHAR):,} credits "
          f"(measured rate {CREDITS_PER_CHAR}/char; at most {total:,} at 1 credit/char)")
    for p in probs:
        print("SYNC  ", p)
    if a.dry_run:
        return
    if not config.ELEVENLABS_API_KEY:
        sys.exit("Needs ELEVENLABS_API_KEY in .env")
    for sp, L in todo.items():
        if not L:
            continue
        v = speaker_voice(sp)
        ensure_in_account(v)
        for t in L:
            name = clip_name(sp, t)
            os.makedirs(os.path.dirname(os.path.join(OUT, name)), exist_ok=True)
            try:
                data = tts(v, t)
            except urllib.error.HTTPError as e:
                print(f"FAILED {sp}: {t[:50]!r}: HTTP {e.code} {e.read()[:150]!r}")
                continue
            open(os.path.join(OUT, name), "wb").write(data)
            man["lines"].setdefault(sp, {})[t] = name
            json.dump(man, open(MANIFEST, "w"), indent=1, ensure_ascii=False, sort_keys=True)   # saved as we go
            print(f"  {sp:12} {len(data) // 1024:3} KB  {t[:70]}")
    print("done")


if __name__ == "__main__":
    main()
