"""Generates the app's sound effects ONCE with ElevenLabs Sound Effects and saves them to static/sfx/.

This USES ELEVENLABS CREDITS (about 40 credits per second of audio). Run it on purpose, once:

  .venv/bin/python tools/generate_sfx.py --dry-run        # show what it would make + estimated credits (free)
  .venv/bin/python tools/generate_sfx.py                  # make any sounds that don't exist yet
  .venv/bin/python tools/generate_sfx.py lift_ding        # only these
  .venv/bin/python tools/generate_sfx.py --force          # remake everything

The app plays whatever is in static/sfx/manifest.json and stays silent (or uses its built-in synth
sounds) for anything missing. Files go in static/sfx/ (NOT an "audio/" folder: .gitignore ignores those).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from engine import config, sfx, voice  # noqa: E402

OUT = config.ROOT / "static" / "sfx"
MANIFEST = OUT / "manifest.json"

args = [a for a in sys.argv[1:] if not a.startswith("--")]
dry, force = "--dry-run" in sys.argv, "--force" in sys.argv
bad = [a for a in args if a not in sfx.SOUNDS]
if bad:
    sys.exit(f"Unknown sound: {', '.join(bad)}. Choose from: {', '.join(sfx.SOUNDS)}")
wanted = args or list(sfx.SOUNDS)
todo = [i for i in wanted if force or not (OUT / f"{i}.mp3").exists()]

print(f"{len(todo)} sound(s) to make, about {sfx.estimate_credits(todo)} ElevenLabs credits ({sfx.SFX_MODEL}):")
for i in todo:
    prompt, secs, loop = sfx.SOUNDS[i]
    print(f"  {i:15} {secs:>4}s {'loop' if loop else '    '}  {prompt}")
if dry or not todo:
    sys.exit(0)
if not config.ELEVENLABS_API_KEY:
    sys.exit("ELEVENLABS_API_KEY is missing in .env.")

OUT.mkdir(parents=True, exist_ok=True)
manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"generated_by": "ElevenLabs Sound Effects", "sounds": {}}
failed = []
for i in todo:
    prompt, secs, loop = sfx.SOUNDS[i]
    try:
        audio = sfx.generate(prompt, secs, loop)
    except voice.VoiceError as e:
        print(f"  {i}: FAILED {e}")
        failed.append(i)
        continue
    (OUT / f"{i}.mp3").write_bytes(audio)
    manifest["sounds"][i] = {"file": f"{i}.mp3", "loop": loop, "seconds": secs, "prompt": prompt, "model": sfx.SFX_MODEL}
    MANIFEST.write_text(json.dumps(manifest, indent=2))
    print(f"  {i}: saved ({len(audio) // 1024} KB)")
print("Done." if not failed else f"Done with {len(failed)} failure(s): {', '.join(failed)}")
sys.exit(1 if failed else 0)
