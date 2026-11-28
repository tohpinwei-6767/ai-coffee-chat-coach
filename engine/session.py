"""A practice session: transcript, structured events, Conversation Manager state.

Saved as one JSON file per session in data/sessions/ so the Assessment Engine
(AI 2) can later read the full transcript + timestamped events.
"""
from __future__ import annotations

import json
import random
import threading
import time
import uuid

from . import character, config, llm, manager

EVENT_TYPES = {
    "session_started", "ai_started_speaking", "ai_finished_speaking", "user_started_speaking",
    "user_finished_speaking", "user_interrupted_ai", "ai_response_truncated", "conversation_topic_changed",
    "interest_changed", "phase_changed", "stage_direction_sent", "mic_muted", "mic_unmuted",
    "connection_error", "conversation_ended", "user_checked_phone", "user_put_phone_away",
}

_sessions: dict[str, "Session"] = {}
_lock = threading.Lock()


class Session:
    def __init__(self, profile: dict, personality: str, mode: str, channel: str):
        self.id = time.strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6]
        self.profile = profile
        self.personality = personality if personality in character.PERSONALITIES else "friendly"
        self.mode = mode if mode in character.MODES else "coffee"
        self.channel = channel  # "voice" or "text"
        self.started_at = time.time()
        self.ended_at: float | None = None
        self.system_prompt = character.build_system_prompt(profile, self.personality, self.mode, channel)
        self.first_message = character.first_message(profile, self.personality, self.mode)
        self.transcript: list[dict] = []
        self.events: list[dict] = []
        self.el_agent_id: str | None = None          # which ElevenLabs agent served this call (voice only)
        self.el_conversation_id: str | None = None   # ElevenLabs conversation ID (for post-call analysis)
        self.speech_metrics: dict | None = None      # ElevenLabs Scribe numbers (voice only; audio is never stored)
        self.state = manager.initial_state(self.personality, self.mode, introduced=bool(profile.get("introduced_by")))
        self.lock = threading.Lock()
        self.add_event("session_started", speaker="system", text=f"{self.mode} / {self.personality} / {channel}")

    # ---------- recording ----------
    def elapsed(self) -> float:
        return (self.ended_at or time.time()) - self.started_at

    def add_event(self, type_: str, *, speaker: str = "system", text: str = "", t_ms: int | None = None, extra: dict | None = None):
        if type_ not in EVENT_TYPES:
            return
        with self.lock:
            ev = {
                "t_ms": int(t_ms if t_ms is not None else self.elapsed() * 1000),
                "type": type_,
                "speaker": speaker,
                "turn": len(self.transcript),
            }
            if text:
                ev["text"] = text
            if extra:
                ev.update(extra)
            self.events.append(ev)

    def add_line(self, role: str, text: str, t_ms: int | None = None) -> dict:
        with self.lock:
            line = {"turn": len(self.transcript) + 1, "role": role, "text": text.strip(),
                    "t_ms": int(t_ms if t_ms is not None else self.elapsed() * 1000)}
            self.transcript.append(line)
            return line

    def correct_last_ai_line(self, corrected: str, keep_text: bool = False):
        """After an interruption, ElevenLabs tells us what the AI actually got to say.
        keep_text: only mark the line as cut (group chat lines: the browser's cut text has lost the speaker tags)."""
        with self.lock:
            for line in reversed(self.transcript):
                if line["role"] == "ai":
                    line["text_full"] = line.get("text_full", line["text"])
                    if not keep_text:
                        line["text"] = corrected.strip()
                    line["interrupted"] = True
                    break

    # ---------- Conversation Manager ----------
    def on_user_turn(self) -> dict:
        before = dict(self.state)
        new = manager.update(self.state, self.transcript, profile=self.profile, personality=self.personality,
                             mode=self.mode, elapsed_s=self.elapsed(), channel=self.channel)
        self.state = new
        if new["current_topic"] != before["current_topic"]:
            self.add_event("conversation_topic_changed", text=new["current_topic"])
        if new["interest"] != before["interest"]:
            self.add_event("interest_changed", extra={"from": before["interest"], "to": new["interest"]})
        if new["phase"] != before["phase"]:
            self.add_event("phase_changed", text=new["phase"])
        if new.get("stage_direction"):
            self.add_event("stage_direction_sent", text=new["stage_direction"])
        return new

    # ---------- text mode (used to test the character before voice) ----------
    def text_reply(self, user_text: str) -> str:
        self.add_line("user", user_text)
        self.on_user_turn()
        if config.MOCK_MODE:
            reply = _mock_reply(self)
        else:
            msgs = [{"role": "assistant" if r["role"] == "ai" else "user", "content": r["text"]} for r in self.transcript]
            if msgs and msgs[0]["role"] == "assistant":  # Claude needs the conversation to start with a user turn
                msgs.insert(0, {"role": "user", "content": "(The conversation begins.)"})
            if self.state.get("stage_direction"):
                msgs.append({"role": "system", "content": self.state["stage_direction"]})
            reply = character.clean_spoken(llm.chat(self.system_prompt, msgs, effort="low", max_tokens=1500))   # words only
            last = next((l["text"] for l in reversed(self.transcript) if l["role"] == "ai"), "")
            reply = character.drop_repeat_opener(reply, last)   # never the same opener twice in a row
        self.add_line("ai", reply)
        return reply

    def nudge(self) -> str:
        """Text mode: the character speaks without a new user line (used when they need to leave)."""
        direction = "[Stage direction] You have to go now. Say a short, natural goodbye in one sentence."
        if config.MOCK_MODE:
            reply = "[offline demo] Anyway — I need to head off. Good to meet you!"
        else:
            msgs = [{"role": "assistant" if r["role"] == "ai" else "user", "content": r["text"]} for r in self.transcript]
            if not msgs or msgs[0]["role"] == "assistant":
                msgs.insert(0, {"role": "user", "content": "(The conversation begins.)"})
            msgs.append({"role": "user", "content": "(The other person pauses.)"})
            msgs.append({"role": "system", "content": direction})
            reply = character.clean_spoken(llm.chat(self.system_prompt, msgs, effort="low", max_tokens=800))
        self.add_event("stage_direction_sent", text=direction)
        self.add_line("ai", reply)
        return reply

    # ---------- end + save ----------
    def end(self, reason: str = "user_ended") -> dict:
        if self.ended_at is None:
            self.add_event("conversation_ended", text=reason)
            self.ended_at = time.time()
        self.save()
        return self.summary()

    def summary(self) -> dict:
        return {
            "id": self.id, "mode": self.mode, "personality": self.personality, "channel": self.channel,
            "character": self.profile.get("full_name"), "duration_s": round(self.elapsed(), 1),
            "coffee": self.state.get("coffee"),
            "transcript": self.transcript, "analytics": analytics(self), "final_state": self.state,
        }

    def save(self):
        data = {
            "id": self.id, "mode": self.mode, "personality": self.personality, "channel": self.channel,
            "profile": self.profile, "started_at": self.started_at, "ended_at": self.ended_at,
            "el_agent_id": self.el_agent_id, "el_conversation_id": self.el_conversation_id, "speech_metrics": self.speech_metrics,
            "transcript": self.transcript, "events": self.events, "state": self.state,
            "analytics": analytics(self),
        }
        (config.SESSIONS_DIR / f"{self.id}.json").write_text(json.dumps(data, indent=2, ensure_ascii=False))


def interruption_note(cuts: list, first: str, they_left: bool) -> str:
    n = len(cuts)
    at = ", ".join(f"{int(t // 60000)}:{int(t // 1000 % 60):02d}" for t in cuts if t is not None)
    line = f"You interrupted {first} {n} time{'s' if n != 1 else ''}" + (f" (at {at})" if at else "") + "."
    if they_left:
        return line + f" {first} made an excuse and left because of it. Tip: let them finish their sentence; if you have to jump in, a quick \"sorry, go on\" keeps them on side."
    if n >= 2:
        return line + " Tip: let them finish their sentence before you reply; if you have to jump in, a quick \"sorry, go on\" keeps them on side."
    return line + " Once is fine if it's a quick, relevant question."


def analytics(s: Session) -> dict:
    """Only metrics we actually captured. Anything we can't measure is None + a note."""
    ev = s.events
    users = [l for l in s.transcript if l["role"] == "user"]
    ais = [l for l in s.transcript if l["role"] == "ai"]
    user_words = sum(len(character.strip_tags(l["text"]).split()) for l in users)
    ai_words = sum(len(character.strip_tags(l["text"]).split()) for l in ais)

    def spans(start, end):
        total, open_t = 0, None
        for e in ev:
            if e["type"] == start and open_t is None:
                open_t = e["t_ms"]
            elif e["type"] == end and open_t is not None:
                total += e["t_ms"] - open_t
                open_t = None
        return total

    ai_ms = spans("ai_started_speaking", "ai_finished_speaking")
    user_ms = spans("user_started_speaking", "user_finished_speaking")
    # response latency: AI finishes -> user starts speaking
    latencies, last_ai_end = [], None
    for e in ev:
        if e["type"] == "ai_finished_speaking":
            last_ai_end = e["t_ms"]
        elif e["type"] == "user_started_speaking" and last_ai_end is not None:
            gap = e["t_ms"] - last_ai_end
            if 0 <= gap < 30000:
                latencies.append(gap)
            last_ai_end = None
    has_audio_timing = s.channel == "voice" and ai_ms > 0
    sm = s.speech_metrics or {}
    notes = [] if has_audio_timing else ["Speaking-time and response-latency need voice mode; not measured in text mode."]
    if sm.get("note"):
        notes.append(sm["note"])
    cuts = [x for x in (s.state.get("interruption_log") or [])]
    if cuts:   # the Conversation Manager's count (one barge-in = one interruption)
        notes.append(interruption_note(cuts, character.first_name(s.profile), s.state.get("left_because") == "interruptions"))
    return {
        "duration_s": round(s.elapsed(), 1),
        "user_turns": len(users),
        "ai_turns": len(ais),
        "user_words": user_words,
        "ai_words": ai_words,
        "user_word_share": round(user_words / (user_words + ai_words), 2) if (user_words + ai_words) else None,
        "user_questions": sum(l["text"].count("?") for l in users),
        "interruptions_by_user": len(cuts) if cuts else sum(1 for e in ev if e["type"] == "user_interrupted_ai"),
        "ai_speaking_s": round(ai_ms / 1000, 1) if has_audio_timing else None,
        "user_speaking_s": round(user_ms / 1000, 1) if has_audio_timing and user_ms else None,
        "avg_response_latency_s": round(sum(latencies) / len(latencies) / 1000, 2) if latencies else None,
        "interest_trajectory": s.state.get("interest_history", []),
        # ElevenLabs Scribe (None = not measured). Accent/pronunciation are never measured.
        "speaking_pace_wpm": sm.get("speaking_pace_wpm"),
        "filler_words": sm.get("filler_words"),
        "filler_per_100_words": sm.get("filler_per_100_words"),
        "hesitations": sm.get("hesitations"),
        "audio_events": sm.get("audio_events"),
        "notes": notes,
    }


# Offline lines for each interrupt-disengage stage: curt but still a conversation (long enough to be talked over).
_MOCK_CUT_LINES = {
    "irritated": [
        "Sure. I've been in the role a couple of years now, it keeps me busy.",
        "Right. It's a decent team, honestly, a lot of long days though.",
        "Mm, I suppose so. It depends a lot on the deal and the people involved.",
        "Yeah, I did that for a while before I moved across to where I am now.",
    ],
    "disengaged": ["Mm. Right.", "Mm-hm. Sure, yeah.", "Right. Okay, then.", "Hm. Yeah, maybe so."],
    "leave": ["Sorry, I should go say hi to someone. Good luck with everything."],
}


def _mock_reply(s: Session) -> str:
    n = len([l for l in s.transcript if l["role"] == "user"])
    lines = [
        "Nice to meet you. So what brings you here today?",
        "Oh nice. And what got you interested in that?",
        f"[laughs] Ha, fair enough. For me, I'm at {s.profile.get('current_company') or 'my firm'} now, and honestly the pace took some getting used to.",
        "That's actually something I haven't mentioned in my background, so I wouldn't want to give you the wrong information.",
        "[sighs] Hm, interesting. Have you had any experience in the industry so far?",
        "Well, it's been good chatting. Let's stay in touch.",
    ]
    # offline stand-in for the interrupt-disengage stage directions (engine/manager.py)
    level = manager.interruption_level(len(s.state.get("interruption_log") or []), s.personality)[0]
    if level:
        pool = _MOCK_CUT_LINES[level]
        last = next((l["text"] for l in reversed(s.transcript) if l["role"] == "ai"), "")
        i = s.state.get("mock_cut_i", -1) + 1
        line = pool[i % len(pool)]
        if f"[offline demo] {line}" == last:   # never the same line twice in a row
            i += 1; line = pool[i % len(pool)]
        s.state["mock_cut_i"] = i
        return f"[offline demo] {line}"
    if n >= len(lines) and s.state.get("phase") != "closing":   # the goodbye line only when it's actually closing time
        return f"[offline demo] {lines[1 + (n - len(lines)) % 4]}"
    return f"[offline demo] {lines[min(n - 1, len(lines) - 1)] if n else random.choice(lines)}"


# ---------- registry ----------
def create(profile: dict, personality: str, mode: str, channel: str) -> Session:
    s = Session(profile, personality, mode, channel)
    with _lock:
        _sessions[s.id] = s
    return s


def get(session_id: str) -> Session | None:
    return _sessions.get(session_id)
