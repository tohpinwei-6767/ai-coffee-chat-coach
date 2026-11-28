"""Rapport local server.

Serves the game page and a small JSON API. Secret API keys are read from .env
and used only here — they are never sent to the browser.

Run:  .venv/bin/python server.py      then open http://localhost:8765
"""
from __future__ import annotations

import base64
import binascii
import json
import logging
import mimetypes
import re
import threading
import time
import traceback
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from engine import assessment, character, coach_voice, config, context_search, documents, el_analysis, llm, manager, navigation_voice, own_voice, profile, session, speech_metrics, voice

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
log = logging.getLogger("rapport.server")

STATIC = Path(__file__).resolve().parent / "static"
MAX_BODY = 1_000_000  # 1 MB
MAX_UPLOAD_BODY = 8_000_000  # 5 MB file, base64-encoded


class ApiError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def status_payload() -> dict:
    return {
        "mock_mode": config.MOCK_MODE,
        "voice_ready": config.VOICE_READY,
        "voice_only_mode": config.VOICE_ONLY_MODE,   # character live via ElevenLabs, manager + review offline
        "llm_provider": config.LLM_PROVIDER,
        "llm_label": config.LLM_LABEL,
        "claude_model": config.CLAUDE_MODEL,
        "voice_llm": config.VOICE_LLM,
        "own_voice_ready": own_voice.ready(),   # "Hear it in your voice": the presenter's own clone (tools/clone_voice.py)
        "personalities": {k: {"label": v["label"], "blurb": v["blurb"]} for k, v in character.PERSONALITIES.items()},
        "modes": {k: {"label": v["label"], "minutes": v["minutes"]} for k, v in character.MODES.items()},
    }


def _session(sid: str) -> session.Session:
    s = session.get(sid)
    if not s:
        raise ApiError(404, "Session not found (the server may have restarted).")
    return s


def route(method: str, path: str, body: dict) -> dict:
    if method == "POST" and path == "/api/navigation/speech":
        if not config.ELEVENLABS_API_KEY:
            raise ApiError(503, "Voice navigation needs ELEVENLABS_API_KEY with Speech to Text access. WASD still works.")
        try:
            audio = base64.b64decode(body.get("data") or "", validate=True)
        except (ValueError, TypeError, binascii.Error) as e:
            raise ApiError(400, "Invalid navigation audio.") from e
        if len(audio) < 100 or len(audio) > 4_000_000:
            raise ApiError(400, "Record a short instruction while holding M.")
        result = speech_metrics.transcribe(audio, str(body.get("mime") or "audio/webm")[:80])
        return {"text": result.get("text", "")}
    if method == "POST" and path == "/api/navigation/resolve":
        return navigation_voice.resolve(body.get("text"), body.get("targets"))
    if method == "POST" and path == "/api/navigation/token":
        if not config.ELEVENLABS_API_KEY:
            raise ApiError(503, "Voice navigation needs ELEVENLABS_API_KEY with Speech to Text access. WASD still works.")
        return navigation_voice.token()
    if method == "GET" and path == "/api/status":
        return status_payload()
    if method == "GET" and path == "/api/sample-profile":
        return profile.SAMPLE_PROFILE
    m = re.fullmatch(r"/api/sample-profile/(\w+)", path)
    if m and method == "GET":   # the sample person for a personality, so name and voice match (character.sample_for)
        return character.sample_for(m.group(1), profile.SAMPLE_PROFILE)
    if method == "POST" and path == "/api/profile/extract":
        return profile.extract(body.get("text", ""))
    if method == "GET" and path == "/api/voices":
        return {"voices": voice.list_voices(), "character_voices": voice.load_character_voices()}
    if method == "GET" and path == "/api/news":
        return json.loads((config.DATA_DIR / "news.json").read_text())
    if method == "GET" and path == "/api/characters":
        return json.loads((config.DATA_DIR / "characters.json").read_text())
    if method == "POST" and path == "/api/profile/read-pdf":   # personalised practice: a LinkedIn "Save to PDF" file, read instantly
        try:
            text = documents.scrub_contact(documents.text_from_upload(body.get("filename", ""), body.get("data", "")))
        except documents.DocumentError as e:
            raise ApiError(400, str(e)) from e
        if profile.is_linkedin_export(text):   # LinkedIn's own PDF layout: the built-in parser reads it in milliseconds, no AI call
            plain = re.sub(r"\s*\((?:she|he|they)\s*/\s*(?:her|him|them)(?:\s*/\s*\w+)?\)", "", text, flags=re.I)   # "Sarah Lim (She/Her)" -> name
            return {"text": text, "profile": profile._derive(profile.parse_linkedin(plain)), "how": "linkedin"}
        return {"text": text, "profile": profile.extract(text), "how": "ai"}   # any other CV or document: Claude reads it
    if method == "POST" and path == "/api/profile/from-url":   # personalised practice: the whole profile from a LinkedIn link (public web search)
        try:
            return context_search.profile_from_url(body.get("url", ""))
        except llm.LLMError as e:
            raise ApiError(502, str(e)) from e
    if method == "POST" and path == "/api/profile/context":   # personalised practice: recent public talking points, each with a source
        try:
            return context_search.find(body.get("name", ""), body.get("title", ""), body.get("company", ""), body.get("url", ""))
        except llm.LLMError as e:
            raise ApiError(502, str(e)) from e
    if method == "POST" and path == "/api/profile/upload":
        try:
            text = documents.text_from_upload(body.get("filename", ""), body.get("data", ""))
        except documents.DocumentError as e:
            raise ApiError(400, str(e)) from e
        return {"text": text, "profile": profile.extract(text)}
    if method == "GET" and path == "/api/sessions":
        return {"sessions": assessment.list_sessions()}
    if method == "GET" and path == "/api/rubric":
        return assessment.load_rubric()
    m = re.fullmatch(r"/api/report/([\w-]+)/elevenlabs", path)
    if m and method == "POST":   # ElevenLabs post-call analysis: a labelled second opinion, never part of the score
        try:
            return el_analysis.for_session(m.group(1))
        except FileNotFoundError as e:
            raise ApiError(404, "No saved session with that id.") from e
    m = re.fullmatch(r"/api/report/([\w-]+)/say", path)
    if m and method == "POST":   # a suggested line from the saved report, in the presenter's own cloned voice
        try:
            return own_voice.say(m.group(1), int(body.get("turn", 0)))
        except FileNotFoundError as e:
            raise ApiError(404, "No saved report with that id.") from e
        except voice.VoiceError as e:
            raise ApiError(502, str(e)) from e
        except (TypeError, ValueError) as e:
            raise ApiError(400, "turn must be a number.") from e
    m = re.fullmatch(r"/api/report/([\w-]+)/coach", path)
    if m and method == "POST":   # spoken report card (ElevenLabs TTS); audio only when speak=true
        try:
            return coach_voice.coach_card(m.group(1), speak=bool(body.get("speak")), short=bool(body.get("short")))
        except FileNotFoundError as e:
            raise ApiError(404, "No saved session with that id.") from e
    m = re.fullmatch(r"/api/report/([\w-]+)", path)
    if m and method == "POST":
        if m.group(1) == "sample":
            return assessment.sample_report()
        try:
            return assessment.report_for(m.group(1))
        except FileNotFoundError as e:
            raise ApiError(404, "No saved session with that id.") from e

    if method == "POST" and path == "/api/session/start":
        prof = body.get("profile") or {}
        if not (prof.get("full_name") or "").strip():
            raise ApiError(400, "The profile needs at least a name.")
        channel = "voice" if body.get("channel") == "voice" else "text"
        if channel == "voice" and not config.VOICE_READY:
            raise ApiError(400, "Voice isn't set up yet (missing ElevenLabs key or agent). Use text mode for now.")
        s = session.create(prof, body.get("personality", "friendly"), body.get("mode", "coffee"), channel)
        out = {
            "session_id": s.id, "mode": s.mode, "personality": s.personality, "gender": voice.profile_gender(prof),
            "minutes": character.MODES[s.mode]["minutes"], "first_message": s.first_message,
        }
        # voice + pace: the character's own voice (data/character_voices.json), else the one picked, else the agent
        # default (engine/voice.py call_voice). Text mode uses it too, to read replies aloud in that voice.
        cid = body.get("character_id") if isinstance(body.get("character_id"), str) else None
        cv = voice.call_voice(cid, s.personality, body.get("voice_id") if isinstance(body.get("voice_id"), str) else None, prof,
                              gender=str(body.get("gender") or "").lower() or None)
        s.tts_voice = cv
        s.clone_voice = channel == "voice" and body.get("clone_voice") is True   # consent tick box (off by default)
        out["voice_source"] = cv["source"]
        if channel == "voice":
            agent_id = config.agent_for(s.personality)
            out["voice"] = voice.conversation_token(agent_id)
            out["voice_agent"] = "personality" if config.ELEVENLABS_AGENT_IDS.get(s.personality) else "shared"
            s.el_agent_id = agent_id
            # The first line goes in as the {{opening_line}} dynamic variable (first_message overrides aren't
            # allowed on the ElevenLabs free plan). An empty line is meant to make the agent wait for the user
            # (lift/event modes). NOT LIVE-TESTED for the empty case.
            overrides = {"agent": {"prompt": {"prompt": s.system_prompt}, "language": "en"}}
            tts = {k: v for k, v in (("voiceId", cv["voice_id"]), ("speed", cv["speed"])) if v}
            if tts:
                overrides["tts"] = tts
            if cv["source"].startswith("agent default (gender"):
                out["voice_note"] = "voice: default (couldn't tell this person's gender; pick a voice to change it)"
            out["overrides"], dropped = voice.safe_overrides(agent_id, overrides)
            out["dynamic_variables"] = {voice.OPENING_VAR: s.first_message}
            if dropped:   # visible label instead of a call that dies after one second
                out["voice_warning"] = ("This ElevenLabs agent doesn't allow overriding: " + ", ".join(dropped)
                                        + ". The character may sound generic. Fix: .venv/bin/python setup_agents.py --fix-overrides")
                print(f"  WARNING session {s.id}: agent {agent_id} doesn't allow overriding {', '.join(dropped)}; dropped them.")
        elif s.first_message:
            s.add_line("ai", s.first_message)
        return out

    m = re.fullmatch(r"/api/session/([\w-]+)(?:/(\w+))?", path)
    if m:
        s, action = _session(m.group(1)), m.group(2)
        if method == "GET" and action is None:
            return s.summary()
        if method == "POST" and action == "event":
            s.add_event(body.get("type", ""), speaker=body.get("speaker", "system"), text=body.get("text", ""), t_ms=body.get("t_ms"))
            if body.get("type") == "user_interrupted_ai":   # the character loses interest if you keep cutting them off
                r = manager.on_interruption(s.state, s.personality, s.mode,
                                            body["t_ms"] if body.get("t_ms") is not None else int(s.elapsed() * 1000),
                                            character.first_name(s.profile), s.channel)
                if r.get("stage_direction"):
                    s.add_event("stage_direction_sent", text=r["stage_direction"])
                return {"ok": True, **r}
            return {"ok": True}
        if method == "POST" and action == "line":
            role = "user" if body.get("role") == "user" else "ai"
            text = (body.get("text") or "").strip()
            if not text:
                return {"ok": True}
            s.add_line(role, text, t_ms=body.get("t_ms"))
            if s.ended_at is not None:   # arrived after the call was saved (e.g. the lift's last line): keep it
                s.save()
                return {"ok": True}
            if role == "user":
                st = s.on_user_turn()
                return {"stage_direction": st.get("stage_direction", ""), "state": _public_state(st)}
            return {"ok": True}
        if method == "POST" and action == "meta":   # the browser reports the ElevenLabs conversation ID once connected
            cid = str(body.get("el_conversation_id") or "")
            if el_analysis.CONV_ID_RE.fullmatch(cid):
                s.el_conversation_id = cid
                s.save()
            return {"ok": bool(s.el_conversation_id)}
        if method == "POST" and action == "speech":   # user's mic recording -> Scribe metrics (voice only; audio discarded)
            if s.channel != "voice":
                raise ApiError(400, "Speech metrics are for voice conversations only.")
            try:
                audio = base64.b64decode(body.get("data") or "", validate=True)
            except (binascii.Error, ValueError) as e:
                raise ApiError(400, "Invalid audio data.") from e
            if len(audio) < 2000:
                s.speech_metrics = {**speech_metrics.EMPTY, "note": "Speech metrics not measured: the recording was empty."}
            else:
                s.speech_metrics = speech_metrics.analyse(audio, str(body.get("mime") or "audio/webm")[:40])
            out = {"metrics": s.speech_metrics}
            if getattr(s, "clone_voice", False) and len(audio) >= 2000:   # the user ticked "clone my voice from this call"
                res = own_voice.clone_from_call(s.id, audio, str(body.get("mime") or "audio/webm")[:40], s.speech_metrics.get("speaking_s"))
                out.update(own_voice=res, own_voice_ready=own_voice.ready())
            return out
        if method == "POST" and action == "correct":
            s.correct_last_ai_line(body.get("text", ""), keep_text=bool(body.get("keep_text")))
            s.add_event("ai_response_truncated", speaker="ai", text=body.get("text", ""))
            return {"ok": True}
        if method == "POST" and action == "time":
            note, closing, leave, key = manager._time_direction(s.mode, s.elapsed(), s.state)
            out = {"stage_direction": "", "closing": closing, "leave": leave, "coffee": s.state.get("coffee")}
            sent = s.state.setdefault("time_notes_sent", [])
            if note and key not in sent:   # each time cue is sent once
                sent.append(key)
                s.state["phase"] = "closing"
                s.add_event("stage_direction_sent", text=note)
                out["stage_direction"] = f"[Stage direction] {note}"
            return out
        if method == "POST" and action == "tts":   # text mode: the reply read aloud in the character's own voice
            return {"parts": voice.tts_parts(s, str(body.get("text") or ""))}
        if method == "POST" and action == "nudge":   # text mode: let the character say goodbye on their own
            return {"reply": s.nudge()}
        if method == "POST" and action == "text":
            reply = s.text_reply(body.get("text", ""))
            return {"reply": reply, "state": _public_state(s.state), "stage_direction": s.state.get("stage_direction", "")}
        if method == "POST" and action == "end":
            out = s.end(body.get("reason", "user_ended"))
            if s.channel == "voice" and s.el_conversation_id:   # fill in lines ElevenLabs heard but we never got
                if voice.backfill_transcript(s)["added"]:
                    out = s.summary()
                threading.Thread(target=_backfill_later, args=(s,), daemon=True).start()
            return out
    raise ApiError(404, f"No route for {method} {path}")


def _backfill_later(s, delays=(2, 4, 6, 8)):
    """ElevenLabs may still be finishing the call's transcript right after it ends: ask again a few times."""
    for d in delays:
        time.sleep(d)
        if voice.backfill_transcript(s)["done"]:
            return


def _public_state(st: dict) -> dict:
    keys = ("phase", "current_topic", "interest", "user_facts", "user_intent", "topics_covered", "closing_triggered", "coffee", "intro", "invite")
    return {k: st.get(k) for k in keys}


class Handler(BaseHTTPRequestHandler):
    server_version = "Rapport/0.1"

    def log_message(self, fmt, *args):  # quieter logs, no request bodies
        log.debug(fmt, *args)

    def _send(self, status: int, payload: bytes, ctype: str):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def _json(self, status: int, obj):
        self._send(status, json.dumps(obj, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def _handle(self, method: str):
        path = self.path.split("?", 1)[0]
        if method == "GET" and path == "/api/navigation/announcement":
            params = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
            try:
                stream = navigation_voice.announcement_stream(params.get("kind", [""])[0], params.get("target", [""])[0])
            except ValueError as e:
                return self._json(400, {"error": str(e)})
            except voice.VoiceError as e:
                return self._json(503, {"error": str(e)})
            # Stream audio as it arrives, rather than buffering a complete MP3.
            self.close_connection = True
            try:
                with stream:
                    self.send_response(200)
                    self.send_header("Content-Type", "audio/mpeg")
                    self.send_header("Cache-Control", "no-store")
                    self.send_header("Connection", "close")
                    self.end_headers()
                    while chunk := stream.read1(4096):
                        self.wfile.write(chunk)
                        self.wfile.flush()
            except (OSError, TimeoutError):
                pass  # The player can interrupt playback or leave while audio is streaming.
            return
        if not path.startswith("/api/"):
            return self._static(path)
        m = re.fullmatch(r"/api/tts/([0-9a-f]{20})\.mp3", path)   # cached text-mode read-aloud clips (engine/voice.py tts_parts)
        if method == "GET" and m:
            f = voice.TTS_CACHE / f"{m.group(1)}.mp3"
            return self._send(200, f.read_bytes(), "audio/mpeg") if f.is_file() else self._send(404, b"Not found", "text/plain")
        try:
            body = {}
            if method == "POST":
                length = int(self.headers.get("Content-Length") or 0)
                big = path == "/api/profile/upload" or path.endswith("/speech")
                if length > (MAX_UPLOAD_BODY if big else MAX_BODY):
                    raise ApiError(413, "Request too large.")
                raw = self.rfile.read(length) if length else b""
                body = json.loads(raw or b"{}")
                if not isinstance(body, dict):
                    raise ApiError(400, "Expected a JSON object.")
            self._json(200, route(method, path, body))
        except ApiError as e:
            self._json(e.status, {"error": str(e)})
        except (llm.LLMError, voice.VoiceError) as e:
            self._json(502, {"error": str(e)})
        except json.JSONDecodeError:
            self._json(400, {"error": "Invalid JSON."})
        except Exception:
            log.error("Unhandled error on %s %s\n%s", method, path, traceback.format_exc())
            self._json(500, {"error": "Unexpected server error — see the terminal window for details."})

    def _static(self, path: str):
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        target = (STATIC / rel).resolve()
        if STATIC not in target.parents or not target.is_file():
            return self._send(404, b"Not found", "text/plain")
        ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        self._send(200, target.read_bytes(), ctype)

    def do_GET(self):
        self._handle("GET")

    def do_POST(self):
        self._handle("POST")


def main():
    httpd = ThreadingHTTPServer((config.HOST, config.PORT), Handler)
    mode = config.mode_label()
    vmode = "voice ready" if config.VOICE_READY else "voice NOT set up (text mode only)"
    print(f"\n  Rapport is running →  http://{config.HOST}:{httpd.server_port}\n  {mode} · {vmode}\n  {own_voice.status_line()}\n  Press Ctrl+C to stop.\n")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
