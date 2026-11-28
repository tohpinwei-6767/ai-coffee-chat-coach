#!/usr/bin/env python3
"""Make, check or delete the presenter's own Inworld voice clone, the second vendor behind "Hear it in your voice".

Only the presenter's own voice, recorded by them, with consent. Delete the clone after the event.

  .venv/bin/python tools/clone_voice_inworld.py add ~/Downloads/take1.m4a ~/Downloads/take2.m4a --name "Germaine (Rapport demo)"
  .venv/bin/python tools/clone_voice_inworld.py check
  .venv/bin/python tools/clone_voice_inworld.py delete

Inworld clones from up to 30 s per sample, so each recording is converted (afconvert, macOS) and cut to its first 30 s.
`add` saves the voice id as INWORLD_VOICE_ID in .env (git-ignored). Needs INWORLD_API_KEY in .env (the Base64 key from the Portal).
Switch the report to it with OWN_VOICE_PROVIDER=inworld.
"""
from __future__ import annotations

import argparse
import base64
import json
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from engine import config  # noqa: E402  (loads .env)

API = "https://api.inworld.ai"
ENV_FILE = ROOT / ".env"
ENV_KEY = "INWORLD_VOICE_ID"
MAX_S = 30


def _request(method: str, path: str, body: dict | None = None) -> dict:
    key = config._env("INWORLD_API_KEY")
    if not key:
        sys.exit("INWORLD_API_KEY is not set in .env.")
    req = urllib.request.Request(f"{API}{path}", data=json.dumps(body).encode() if body is not None else None, method=method,
                                 headers={"Authorization": f"Basic {key}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:400]
        if e.code in (401, 403):
            sys.exit("Inworld rejected the key (it needs write access for cloning).")
        sys.exit(f"Inworld error {e.code}: {detail}")


def _write_env(value: str) -> None:
    lines = ENV_FILE.read_text().splitlines() if ENV_FILE.exists() else []
    lines = [l for l in lines if not l.startswith(f"{ENV_KEY}=")]
    if value:
        lines.append(f"{ENV_KEY}={value}")
    ENV_FILE.write_text("\n".join(lines) + "\n")


def current_id() -> str:
    return config._env(ENV_KEY)


def _first_30s_wav(src: Path) -> bytes:
    """Convert any recording to 24 kHz mono 16-bit WAV with afconvert and keep the first MAX_S seconds."""
    with tempfile.TemporaryDirectory() as td:
        full = Path(td) / "full.wav"
        r = subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@24000", "-c", "1", str(src), str(full)], capture_output=True, text=True)
        if r.returncode != 0:
            sys.exit(f"afconvert failed on {src.name}: {r.stderr.strip()[:200]}")
        with wave.open(str(full), "rb") as w:
            params = w.getparams()
            frames = w.readframes(min(w.getnframes(), MAX_S * w.getframerate()))
        cut = Path(td) / "cut.wav"
        with wave.open(str(cut), "wb") as w:
            w.setparams(params); w.writeframes(frames)
        return cut.read_bytes()


def add(paths: list[str], name: str, lang: str) -> None:
    files = [Path(p).expanduser() for p in paths]
    for f in files:
        if not f.is_file():
            sys.exit(f"No such file: {f}")
    if current_id():
        print(f"A clone already exists ({ENV_KEY} is set). Run `delete` first if you want to replace it.")
        sys.exit(1)
    samples = [{"audioData": base64.b64encode(_first_30s_wav(f)).decode()} for f in files]
    print(f"Cloning from the first {MAX_S} s of {', '.join(f.name for f in files)} as \"{name}\" ({lang})…")
    res = _request("POST", "/voices/v1/voices:clone", {
        "displayName": name,
        "description": "Rapport demo. The presenter's own voice, recorded by them, with consent. Delete after the event.",
        "languageCode": lang,
        "voiceSamples": samples,
        "audioProcessingConfig": {"removeBackgroundNoise": False},
    })
    vid = (res.get("voice") or res).get("voiceId", "")
    if not vid:
        sys.exit(f"Inworld did not return a voice id: {json.dumps(res)[:300]}")
    _write_env(vid)
    print(f"Done. Voice id saved to .env as {ENV_KEY}. Set OWN_VOICE_PROVIDER=inworld and restart the app to use it.")
    print("After the event: .venv/bin/python tools/clone_voice_inworld.py delete")


def check() -> None:
    vid = current_id()
    if not vid:
        print(f"No clone: {ENV_KEY} is not set in .env.")
        return
    res = _request("GET", f"/voices/v1/voices/{urllib.request.quote(vid, safe='')}")
    print(f"Clone ok: \"{res.get('displayName')}\" ({res.get('langCode') or res.get('languageCode')}), id ends with …{vid[-6:]}")


def delete() -> None:
    vid = current_id()
    if not vid:
        print(f"Nothing to delete: {ENV_KEY} is not set in .env.")
        return
    _request("DELETE", f"/voices/v1/voices/{urllib.request.quote(vid, safe='')}")
    _write_env("")
    print("Clone deleted from Inworld and removed from .env.")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add", help="clone from one or more recordings (first 30 s of each)")
    a.add_argument("files", nargs="+")
    a.add_argument("--name", default="Rapport demo voice")
    a.add_argument("--lang", default="en-SG", help="BCP-47 locale; the accent follows it (default en-SG)")
    sub.add_parser("check")
    sub.add_parser("delete")
    args = ap.parse_args()
    {"add": lambda: add(args.files, args.name, args.lang), "check": check, "delete": delete}[args.cmd]()


if __name__ == "__main__":
    main()
