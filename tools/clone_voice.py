#!/usr/bin/env python3
"""Make, check or delete the presenter's own Instant Voice Clone for "Hear it in your voice" in the report.

Only the presenter's own voice, recorded by them, with their consent. Delete the clone after the event.

  .venv/bin/python tools/clone_voice.py add ~/Desktop/germaine.m4a --name "Germaine (Rapport demo)"
  .venv/bin/python tools/clone_voice.py check
  .venv/bin/python tools/clone_voice.py delete

`add` saves the voice id as MY_VOICE_ID in .env (git-ignored). Needs an ElevenLabs plan with Instant Voice Cloning
(Starter or above) and a key with Voices read + write.
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import re
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from engine import config  # noqa: E402  (loads .env)

API = "https://api.elevenlabs.io"
ENV_FILE = ROOT / ".env"
ENV_KEY = "MY_VOICE_ID"


def _request(method: str, path: str, data: bytes | None = None, content_type: str | None = None) -> dict:
    headers = {"xi-api-key": config.ELEVENLABS_API_KEY}
    if content_type:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(f"{API}{path}", data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:400]
        if e.code == 401:
            sys.exit("ElevenLabs rejected the key. It needs the Voices permission (read and write).")
        if e.code == 402 or "upgrade" in detail.lower() or "subscription" in detail.lower():
            sys.exit(f"This ElevenLabs plan does not allow Instant Voice Cloning (Starter or above needed).\n  {detail}")
        sys.exit(f"ElevenLabs error {e.code}: {detail}")


def _multipart(fields: dict[str, str], file_path: Path) -> tuple[bytes, str]:
    boundary = f"----rapport{uuid.uuid4().hex}"
    out = bytearray()
    for k, v in fields.items():
        out += f"--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n".encode()
    ctype = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
    out += (f"--{boundary}\r\nContent-Disposition: form-data; name=\"files\"; filename=\"{file_path.name}\"\r\n"
            f"Content-Type: {ctype}\r\n\r\n").encode()
    out += file_path.read_bytes()
    out += f"\r\n--{boundary}--\r\n".encode()
    return bytes(out), f"multipart/form-data; boundary={boundary}"


def _write_env(value: str) -> None:
    lines = ENV_FILE.read_text().splitlines() if ENV_FILE.exists() else []
    lines = [l for l in lines if not l.startswith(f"{ENV_KEY}=")]
    if value:
        lines.append(f"{ENV_KEY}={value}")
    ENV_FILE.write_text("\n".join(lines) + "\n")


def current_id() -> str:
    return config._env(ENV_KEY)


def add(path: str, name: str) -> None:
    f = Path(path).expanduser()
    if not f.is_file():
        sys.exit(f"No such file: {f}")
    size_mb = f.stat().st_size / 1e6
    if size_mb > 10:
        sys.exit(f"{f.name} is {size_mb:.0f} MB; export a smaller file (1–3 minutes of audio is enough).")
    if current_id():
        print(f"A clone already exists ({ENV_KEY} is set). Run `delete` first if you want to replace it.")
        sys.exit(1)
    body, ctype = _multipart({
        "name": name,
        "description": "Rapport demo. The presenter's own voice, recorded by them, with consent. Delete after the event.",
        "remove_background_noise": "true",
        "labels": json.dumps({"use": "rapport-demo", "consent": "self"}),
    }, f)
    print(f"Uploading {f.name} ({size_mb:.1f} MB) as \"{name}\"…")
    res = _request("POST", "/v1/voices/add", body, ctype)
    vid = res.get("voice_id", "")
    if not vid:
        sys.exit(f"ElevenLabs did not return a voice id: {res}")
    _write_env(vid)
    print(f"Done. Voice id saved to .env as {ENV_KEY}. Restart the app, then open any report with a \"Try this instead\" line.")
    print("After the event: .venv/bin/python tools/clone_voice.py delete")


def check() -> None:
    vid = current_id()
    if not vid:
        print(f"No clone: {ENV_KEY} is not set in .env.")
        return
    res = _request("GET", f"/v1/voices/{vid}")
    print(f"Clone ok: \"{res.get('name')}\" ({res.get('category')}), id ends with …{vid[-6:]}")


def delete() -> None:
    vid = current_id()
    if not vid:
        print(f"Nothing to delete: {ENV_KEY} is not set in .env.")
        return
    _request("DELETE", f"/v1/voices/{vid}")
    _write_env("")
    print("Clone deleted from ElevenLabs and removed from .env.")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add", help="upload a recording and create the clone")
    a.add_argument("file", help="audio file (m4a, mp3, wav…), 1–3 minutes of the presenter talking")
    a.add_argument("--name", default="Rapport demo voice", help="voice name shown in ElevenLabs")
    sub.add_parser("check", help="confirm the clone still exists")
    sub.add_parser("delete", help="delete the clone and forget its id")
    args = ap.parse_args()
    if not config.ELEVENLABS_API_KEY:
        sys.exit("ELEVENLABS_API_KEY is not set in .env.")
    if not re.fullmatch(r"\w+", args.cmd):
        sys.exit("bad command")
    {"add": lambda: add(args.file, args.name), "check": check, "delete": delete}[args.cmd]()


if __name__ == "__main__":
    main()
