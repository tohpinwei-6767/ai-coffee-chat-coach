"""Save an ElevenLabs call record to a file you can send to a teammate (free, read-only).

Conversation records live in the account that made the call, so a teammate's key can't read yours.
This writes the useful parts (status, cost, termination reason, transcript with timings and
latency metrics, interruptions) to ~/Desktop/rapport-<conversation_id>.json. It never includes your API key.

Run:  .venv/bin/python tools/export_conversation.py              (the newest voice session)
      .venv/bin/python tools/export_conversation.py conv_...     (a specific conversation)
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from engine import config, voice  # noqa: E402

if len(sys.argv) > 1:
    conv_id = sys.argv[1]
else:
    sessions = sorted(config.SESSIONS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    conv_id = next((json.loads(p.read_text()).get("el_conversation_id") for p in sessions
                    if json.loads(p.read_text()).get("el_conversation_id")), None)
    if not conv_id:
        sys.exit("No voice session with an ElevenLabs conversation ID found in data/sessions/.")

try:
    c = voice._request("GET", f"/v1/convai/conversations/{conv_id}")
except voice.VoiceError as e:
    sys.exit(f"Couldn't read {conv_id}: {e}")

m = c.get("metadata") or {}
ci = c.get("conversation_initiation_client_data") or {}
out = {
    "conversation_id": conv_id,
    "agent_id": c.get("agent_id"),
    "status": c.get("status"),
    "duration_s": m.get("call_duration_secs"),
    "termination_reason": m.get("termination_reason"),
    "error": m.get("error"),
    "cost_credits": m.get("cost"),
    "charging": {k: (m.get("charging") or {}).get(k) for k in ("tier", "call_charge", "llm_charge")},
    "opening_line": (ci.get("dynamic_variables") or {}).get("opening_line"),
    "character_name": ((((ci.get("conversation_config_override") or {}).get("agent") or {}).get("prompt") or {})
                       .get("prompt") or "").split("role-playing ", 1)[-1].split(" in a", 1)[0][:60],
    "transcript": [{"t": t.get("time_in_call_secs"), "role": t.get("role"), "text": t.get("message"),
                    "interrupted": t.get("interrupted"), "original": t.get("original_message"),
                    "metrics": {k: v.get("elapsed_time") for k, v in
                                ((t.get("conversation_turn_metrics") or {}).get("metrics") or {}).items() if isinstance(v, dict)}}
                   for t in c.get("transcript") or [] if t.get("message") or t.get("role") == "user"],
}
dest = pathlib.Path.home() / "Desktop" / f"rapport-{conv_id}.json"
dest.write_text(json.dumps(out, indent=2, ensure_ascii=False))
print(f"Saved {dest}  ({out['status']}, {out['duration_s']} s, {out['cost_credits']} credits). Send this file to Marcus.")
