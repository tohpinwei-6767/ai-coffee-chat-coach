"""ElevenLabs post-call analysis, shown as a labelled SECOND OPINION in the report.

After a voice call ElevenLabs runs its own LLM over the conversation: success-evaluation criteria
and data collection (both defined in data/elevenlabs_analysis.json and copied into the agent at
creation), plus a summary. We fetch it with GET /v1/convai/conversations/{conversation_id}.

It never feeds the score. The Assessment Engine (Claude/OpenAI + quote checks) stays the only scorer.
NOT LIVE-TESTED.
"""
from __future__ import annotations

import json
import re
import urllib.parse

from . import assessment, config, voice

ANALYSIS_FILE = config.DATA_DIR / "elevenlabs_analysis.json"
CONV_ID_RE = re.compile(r"[\w-]{6,80}")


def load_spec() -> dict:
    try:
        return json.loads(ANALYSIS_FILE.read_text())
    except (OSError, json.JSONDecodeError):
        return {"criteria": [], "data_collection": {}}


def platform_settings() -> dict:
    """The analysis part of the agent config (platform_settings.evaluation / data_collection)."""
    spec = load_spec()
    out: dict = {}
    if spec.get("criteria"):
        out["evaluation"] = {"criteria": [{"id": c["id"], "name": c["name"], "type": "prompt",
                                           "conversation_goal_prompt": c["conversation_goal_prompt"]} for c in spec["criteria"]]}
    if spec.get("data_collection"):
        out["data_collection"] = {k: {"type": v["type"], "description": v["description"]} for k, v in spec["data_collection"].items()}
    return out


def _unavailable(reason: str) -> dict:
    return {"status": "unavailable", "reason": reason}


def _find_sentiment(obj) -> object:
    """The sentiment field name isn't documented, so look for any key mentioning sentiment."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if "sentiment" in k.lower() and v not in (None, "", [], {}):
                return v
        for v in obj.values():
            found = _find_sentiment(v)
            if found is not None:
                return found
    return None


def parse(conv: dict) -> dict:
    """Turn the ElevenLabs conversation response into what the report shows."""
    status = conv.get("status")
    if status in ("initiated", "in-progress", "processing"):
        return {"status": "processing", "reason": "ElevenLabs is still analysing this call. Try again in a few seconds."}
    if status == "failed":
        reason = (conv.get("metadata") or {}).get("termination_reason") or "no reason given"
        return _unavailable(f"ElevenLabs reported the conversation as failed: {reason}")
    a = conv.get("analysis") or {}
    if not a:
        return _unavailable("ElevenLabs returned no analysis for this call.")
    names = {c["id"]: c["name"] for c in load_spec().get("criteria", [])}
    crit = [{"id": cid, "name": names.get(cid, cid), "result": r.get("result"), "rationale": r.get("rationale", ""),
             "score": r.get("score"), "max_score": r.get("max_score")}
            for cid, r in (a.get("evaluation_criteria_results") or {}).items()]
    data = [{"id": k, "value": v.get("value"), "rationale": v.get("rationale", "")}
            for k, v in (a.get("data_collection_results") or {}).items()]
    meta = conv.get("metadata") or {}
    return {
        "status": "ok",
        "call_successful": a.get("call_successful"),
        "summary": a.get("transcript_summary", ""),
        "title": a.get("call_summary_title", ""),
        "criteria": crit,
        "data": data,
        "sentiment": _find_sentiment(a),
        "duration_s": meta.get("call_duration_secs"),
    }


def for_session(session_id: str) -> dict:
    """Fetch (and cache once finished) the ElevenLabs analysis for one of our sessions. Never raises for API problems."""
    if session_id == "sample":
        return _unavailable("This is the scripted sample, not a live ElevenLabs call.")
    if not re.fullmatch(r"[\w-]+", session_id):
        raise FileNotFoundError(session_id)
    cache = assessment.REPORTS_DIR / f"{session_id}.elevenlabs.json"
    if cache.exists():
        return json.loads(cache.read_text())
    sess_file = config.SESSIONS_DIR / f"{session_id}.json"
    if not sess_file.exists():
        raise FileNotFoundError(session_id)
    sess = json.loads(sess_file.read_text())
    if sess.get("channel") != "voice":
        return _unavailable("Only voice conversations are analysed by ElevenLabs (this was text mode).")
    conv_id = sess.get("el_conversation_id")
    if not conv_id:
        return _unavailable("No ElevenLabs conversation ID was saved for this call.")
    if not config.ELEVENLABS_API_KEY:
        return _unavailable("Needs ELEVENLABS_API_KEY.")
    try:
        conv = voice._request("GET", f"/v1/convai/conversations/{urllib.parse.quote(conv_id)}")
    except voice.VoiceError as e:
        return _unavailable(f"Couldn't fetch it from ElevenLabs: {e}")
    out = parse(conv)
    out["conversation_id"] = conv_id
    if out["status"] == "ok":
        cache.write_text(json.dumps(out, indent=2, ensure_ascii=False))
    return out
