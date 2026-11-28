"""The Conversation Manager — our modern take on Façade's Drama Manager.

After every user turn it reads the recent conversation and updates a small
state object (phase, topic, interest, memory). From that it writes one short
private "stage direction" which is fed to the character before its next reply.

It does NOT write the character's lines and does NOT score the user.
Rules that must always hold (gradual interest changes, time-based closing)
are enforced in plain code, not left to the model.
"""
from __future__ import annotations

import logging
import re

from . import config, llm
from .character import MODES, PERSONALITIES

log = logging.getLogger("rapport.manager")

# Networking event: how long each personality is willing to talk (seconds) before they need to go.
# Hidden from the user; it moves with the character's interest. A coffee chat replaces it with ~15 minutes.
EVENT_BUDGET_S = {"busy": 170, "difficult": 200, "formal": 300, "friendly": 360, "curious": 360}
# Minimum interest (1–10) before each personality agrees to go somewhere with you right now (fire, bar, food, quiet corner).
INVITE_MIN_INTEREST = {"friendly": 5, "curious": 5, "formal": 6, "busy": 7, "difficult": 7}
INVITE_PLACES = {"fire": "sit by the fire pit", "bar": "get a drink at the bar", "food": "grab some food at the carvery", "quiet": "sit down in the quiet corner"}
INVITE_AT = {"fire": "the fire pit", "bar": "the bar", "food": "the carvery", "quiet": "the quiet corner"}
# Minimum interest (1–10) before each personality will walk you over and introduce you to someone they know.
INTRO_MIN_INTEREST = {"friendly": 6, "curious": 6, "formal": 7, "busy": 7, "difficult": 8}
# Minimum interest (1–10) before each personality says yes to a coffee chat.
COFFEE_MIN_INTEREST = {"friendly": 5, "curious": 5, "formal": 7, "busy": 7, "difficult": 8}
COFFEE_S = 900

PHASES = ["opening", "small_talk", "introductions", "career_discussion", "deep_dive", "closing"]

STATE_SCHEMA = {
    "type": "object",
    "properties": {
        "phase": {"type": "string", "enum": PHASES},
        "current_topic": {"type": "string"},
        "topic_exhausted": {"type": "boolean"},
        "interest_delta": {"type": "integer", "description": "-2, -1, 0, 1 or 2"},
        "interest_reason": {"type": "string"},
        "new_user_facts": {"type": "array", "items": {"type": "string"}},
        "user_intent": {
            "type": "string",
            "enum": ["introducing_self", "asking_question", "answering", "small_talk", "sharing_opinion",
                     "changing_topic", "off_topic", "requesting_help", "closing", "unclear"],
        },
        "repetition_detected": {"type": "boolean"},
        "user_asked_coffee_chat": {"type": "boolean"},
        "user_invited_to": {"type": "string", "enum": ["", "fire", "bar", "food", "quiet"], "description": "Where the human invited the character to go together right now, or empty"},
        "user_asked_intro_to": {"type": "string", "description": "Full name of the person the human asked to be introduced to, or empty"},
        "user_dominating": {"type": "boolean"},
        "rapport_opportunity": {"type": "string"},
        "stage_direction": {"type": "string"},
    },
    "required": ["phase", "current_topic", "topic_exhausted", "interest_delta", "interest_reason", "new_user_facts",
                 "user_intent", "repetition_detected", "user_asked_coffee_chat", "user_invited_to", "user_asked_intro_to", "user_dominating", "rapport_opportunity", "stage_direction"],
    "additionalProperties": False,
}

DIRECTOR_SYSTEM = """You are the hidden Conversation Manager (like the Drama Manager in the interactive drama Façade) for a realistic networking role-play. A human is practising networking by talking to an AI character who plays a real professional.

Your job each turn: read the conversation so far and the current state, then decide how the CHARACTER should steer their NEXT reply so the conversation feels like a real human interaction. You do not write the character's lines and you do not grade the human.

Guidance:
- Track the phase: opening → small_talk → introductions → career_discussion → deep_dive → closing. Phases can move back and forth naturally; don't force them.
- interest_delta: how the character's engagement should move after the human's latest turn, given the character's personality. +1/+2 for thoughtful, specific questions, genuine shared interests, good listening (referring back to something). -1/-2 for generic or repetitive questions, long self-centred monologues, ignoring what the character said, rudeness. 0 if neutral. Interruptions (lines marked "[the human cut the character off here]") are handled separately in code: don't lower interest_delta just because the human cut the character off. Reserved/difficult personalities move up more slowly.
- user_asked_coffee_chat: true only if the human's LATEST turn asks the character to meet up for a coffee / coffee chat / one-to-one chat on another day (a follow-up meeting), in any wording. Otherwise false.
- user_invited_to: if the human's LATEST turn invites the character to go somewhere at the party together right now: "fire" (sit by the fire pit / the lounge with the fire), "bar" (get a drink at the bar), "food" (get some food / the carvery / turkey / ham), "quiet" (sit down somewhere quieter / the armchairs / a seat in general). Otherwise "".
- user_asked_intro_to: if the human's LATEST turn asks the character to introduce them to (or connect them with, or take them over to meet) another person at the party, that person's full name from the PEOPLE THE CHARACTER KNOWS list. Just asking ABOUT someone is not a request. Otherwise "".
- new_user_facts: concrete facts the human revealed about themselves this turn (name, school, course, interests, goals, experience). Empty if none. Never invent.
- stage_direction: ONE or TWO short sentences, written to the character in second person, about what they feel, think or want (inner state and intent), NEVER physical actions or gestures (no "glance at your phone", "look away"), because the character would say them out loud, e.g. "They asked a sharp question about deal sourcing — open up a bit and give a concrete example from your background, then ask what drew them to M&A." It must be consistent with the personality and must not tell the character to invent facts. Vary it — don't always end with 'ask a question'. Sometimes the right direction is to share, react, or change topic. If the topic is exhausted, suggest a natural transition. If the human is dominating, have the character redirect or show less interest. If they went off-topic, respond briefly then steer back. If it's closing time, start wrapping up naturally."""


def initial_state(personality: str, mode: str, introduced: bool = False) -> dict:
    base = PERSONALITIES.get(personality, PERSONALITIES["friendly"])["baseline_interest"]
    if introduced:   # a warm introduction from someone they know opens the door a little wider
        base = min(10, base + 2)
    return {
        "phase": "opening",
        "current_topic": "greetings",
        "topics_covered": [],
        "interest": base,
        "interest_history": [{"turn": 0, "value": base, "reason": "starting level for this personality" + (" (+2: introduced by someone they know)" if introduced else "")}],
        "user_facts": [],
        "user_intent": "unclear",
        "repetition_detected": False,
        "user_dominating": False,
        "stage_direction": "",
        "closing_triggered": False,
        "turn": 0,
        "time_budget_s": EVENT_BUDGET_S.get(personality, 300) + (60 if introduced else 0),
        "intro": None,               # {"status": accepted|declined, "to": id, "name": ...} once they've been asked
        "coffee": "none",            # none | accepted | declined   (a follow-up coffee another day)
        "invite": None,              # {"status": accepted|declined, "place": fire|bar|food|quiet, "turn": n}
        "coffee_turn": None,
        "time_notes_sent": [],
    }


def _format_transcript(transcript: list[dict], limit: int = 24) -> str:
    rows = transcript[-limit:]
    return "\n".join(f"{'HUMAN' if r['role'] == 'user' else 'CHARACTER'}: {r['text']}"
                     + (" [the human cut the character off here]" if r.get("interrupted") else "") for r in rows)


# ---------------- interruptions: the character loses interest if you keep cutting them off ----------------
# Counted from the ElevenLabs "interruption" client event (backchannels like "mm", "yeah" are ignored by the agent,
# see voice.IGNORE_TERMS) and, in text mode, from sending a message while they're still reading their reply aloud.
# Interest drop per interruption (fractions add up: friendly loses 1 point every 2 interruptions).
INTERRUPT_DROP = {"busy": 1.0, "difficult": 1.0, "formal": 0.75, "friendly": 0.5, "curious": 0.5}
INTERRUPT_DEBOUNCE_MS = 1200     # one barge-in can fire more than once
# Interruptions before each step, per personality: (irritated, disengaged, leaves).
INTERRUPT_THRESHOLDS = {"busy": (2, 3, 4), "difficult": (2, 3, 4), "formal": (2, 4, 5), "friendly": (3, 6, 8), "curious": (3, 6, 8)}
DEFAULT_THRESHOLDS = (2, 4, 6)
# level -> (stage direction, cue shown to the user). Always in character; never mentions being an AI.
INTERRUPT_TEXT = {
    "irritated": ("They keep cutting you off and you're a little irritated. Keep your replies noticeably shorter and a bit cooler. "
                  "Don't lecture them about it.", "{first} seems a little irritated."),
    "disengaged": ("They keep cutting you off and you've checked out: you're distracted and want to leave. Answer in one or two "
                   "words (\"Mm. Right.\") and don't ask them anything back.", "{first} is glancing away…"),
    "leave": ("That's enough. They keep cutting you off, so end the conversation politely right now, in one short sentence "
              "(e.g. \"Sorry, I should go say hi to someone.\"), and say nothing more.", "{first} is making an excuse to leave."),
}


def _keep_interruptions(state: dict, live: dict, lost0: int) -> dict:
    """Interruptions can arrive while the director (an LLM call) is thinking about this turn: keep their effect."""
    for k in ("interruption_log", "interrupt_lost", "interrupt_debt", "left_because"):
        if k in live:
            state[k] = live[k]
    extra = live.get("interrupt_lost", 0) - lost0
    if extra:
        state["interest"] = max(1, state.get("interest", 5) - extra)
    return state


def interruption_level(count: int, personality: str) -> tuple[str | None, str | None, str | None]:
    irritated, disengaged, leave = INTERRUPT_THRESHOLDS.get(personality, DEFAULT_THRESHOLDS)
    level = "leave" if count >= leave else "disengaged" if count >= disengaged else "irritated" if count >= irritated else None
    return (level, *INTERRUPT_TEXT[level]) if level else (None, None, None)


def on_interruption(state: dict, personality: str, mode: str, t_ms: int | None, first: str = "They", channel: str = "voice") -> dict:
    """Called each time the user interrupts the character. Updates state in place and says what the app should do.
    The interrupt exit (at the personality's threshold) is the ONLY way interruptions end a conversation: the interest they
    cost does not shorten the networking-event time budget."""
    log_ = state.setdefault("interruption_log", [])
    # voice: one barge-in can fire the event twice. Text: every message sent while they're talking is its own interruption.
    if channel == "voice" and t_ms is not None and log_ and log_[-1] is not None and t_ms - log_[-1] < INTERRUPT_DEBOUNCE_MS:
        return {"counted": False, "interruptions": len(log_), "interest": state.get("interest")}
    before, _, _ = interruption_level(len(log_), personality)
    log_.append(t_ms)
    n = len(log_)
    state["interrupt_debt"] = state.get("interrupt_debt", 0.0) + INTERRUPT_DROP.get(personality, 0.75)
    whole = int(state["interrupt_debt"])
    state["interrupt_debt"] -= whole
    if whole:
        new = max(1, state.get("interest", 5) - whole)
        state["interrupt_lost"] = state.get("interrupt_lost", 0) + (state.get("interest", 5) - new)
        if new != state.get("interest"):
            state.setdefault("interest_history", []).append(
                {"turn": state.get("turn", 0), "value": new, "reason": f"you cut them off ({n} time{'s' if n > 1 else ''} so far)"})
        state["interest"] = new
    level, direction, cue = interruption_level(n, personality)
    out = {"counted": True, "interruptions": n, "interest": state.get("interest"), "level": level, "leave": False,
           "stage_direction": "", "cue": ""}
    if level and level != before:      # each step is sent once
        out["stage_direction"] = f"[Stage direction] {direction}"
        out["cue"] = cue.format(first=first)
        if level == "leave":
            out["leave"] = True
            state["left_because"] = "interruptions"
            state["phase"] = "closing"
    return out


# (seconds left for "time is up", seconds left for "nearly out of time"). The 3D lift ride is 40 s of a 42 s session
# (lift3d.js RIDE_S, arrive() ends the chat at 40 s): "soon" at 24 s, so a 30 s pitch isn't cut off after one line, and
# "up" at 30 s, 10 s before the doors open, so the goodbye is actually heard.
CUE_AT = {"lift": (-999, 12), "elevator": (10, 25), "default": (10, 90)}   # lift: the goodbye is cued by the game at exactly 0:00


def _time_direction(mode: str, elapsed_s: float, state: dict | None = None) -> tuple[str | None, bool, bool, str | None]:
    """Hard time rules, enforced in code so every conversation ends naturally.
    Returns (note, closing, leave_now, key)."""
    if mode == "event" and state is not None:
        remaining = state.get("time_budget_s", 300) - elapsed_s
        coffee = state.get("coffee") == "accepted"
        if remaining <= -25:
            return (None, True, True, "leave")
        if remaining <= 0:
            return ("You have to go now. Say a short, natural goodbye in one sentence (warm if you enjoyed it, polite if not).", True, False, "up")
        if remaining <= (90 if coffee else 40):
            return ("You need to leave soon. In your next reply, mention naturally that you have to go in a minute and start wrapping up.", True, False, "soon")
        return (None, False, False, None)
    total = MODES.get(mode, MODES["coffee"])["minutes"] * 60
    remaining = total - elapsed_s
    up_at, soon_at = CUE_AT.get(mode, CUE_AT["default"])   # keep in step with static/app.js tick()
    if remaining <= up_at:   # early: in voice the app hangs up at 0 (static/app.js tick)
        return ("Time is up. Wrap up now in one or two sentences and say goodbye warmly or politely, depending on how it went.", True, False, "up")
    if remaining <= soon_at and mode == "lift":
        return ("Your floor is a few seconds away. Keep your next reply very short. Do NOT say goodbye or that this is your stop yet: you'll be told when the doors open.", True, False, "soon")
    if remaining <= soon_at:
        return ("You're nearly out of time. Start bringing the conversation to a natural close within your next reply or two.", True, False, "soon")
    return (None, False, False, None)


def _invite_decision(state: dict, personality: str, place: str, elapsed_s: float) -> str:
    """Decides in code (not by the model) whether the character goes somewhere with the user right now."""
    what = INVITE_PLACES.get(place, "go somewhere else")
    remaining = state.get("time_budget_s", 300) - elapsed_s
    keen = state["interest"] >= INVITE_MIN_INTEREST.get(personality, 6)
    if keen and state["turn"] > 1 and remaining > 20:
        state["invite"] = {"status": "accepted", "place": place, "turn": state["turn"]}
        state["time_budget_s"] = state.get("time_budget_s", 300) + 120   # settling in somewhere buys a bit more time
        return f"They invited you to {what} together. You're happy to: say yes naturally and head over with them. One short sentence."
    state["invite"] = {"status": "declined", "place": place, "turn": state["turn"]}
    why = "you've only just started talking" if state["turn"] <= 1 else ("you need to leave soon" if remaining <= 20 else "you're not that keen")
    return f"They invited you to {what}, but {why}. Politely say you'll stay here for now, in one sentence."


def _intro_decision(state: dict, personality: str, name: str, people: list) -> str:
    """Decides in code (not by the model) whether the character introduces the user to someone they know."""
    target = next((p for p in people if name and (name.lower() in p.get("name", "").lower() or p.get("name", "").lower().split()[0] == name.lower().split()[0])), None)
    if not target:
        return f"They asked you to introduce them to {name}, but you don't know anyone by that name here. Say so briefly and kindly."
    keen = state["interest"] >= INTRO_MIN_INTEREST.get(personality, 7)
    if keen and state["turn"] > 2:
        state["intro"] = {"status": "accepted", "to": target.get("id"), "name": target.get("name")}
        return (f"They asked you to introduce them to {target['name']}, and you like them enough to do it: say yes warmly and say "
                f"you'll walk them over to {target['name'].split()[0]} right now. One or two sentences.")
    state["intro"] = {"status": "declined", "to": target.get("id"), "name": target.get("name")}
    why = "you've only just met them" if state["turn"] <= 2 else "you don't know them well enough yet to vouch for them"
    return (f"They asked you to introduce them to {target['name']}, but {why}. Politely say no for now in one sentence — e.g. "
            f"suggest they go and say hello themselves, or that you'd be happy to once you know them better.")


def _coffee_decision(state: dict, personality: str, elapsed_s: float) -> str:
    """Decides in code (not by the model) whether the character accepts a coffee chat."""
    too_early = state["turn"] <= 2
    remaining = state.get("time_budget_s", 300) - elapsed_s
    keen = state["interest"] >= COFFEE_MIN_INTEREST.get(personality, 6)
    if keen and not too_early and remaining > 15:
        state["coffee"], state["coffee_turn"] = "accepted", state["turn"]
        state["time_budget_s"] = state.get("time_budget_s", 300) + 30   # a good moment: they linger a little
        return ("They asked to meet up for a coffee another day, and you're genuinely interested: say yes warmly and suggest "
                "next week (don't name an exact date or time). One or two natural sentences.")
    state["coffee"], state["coffee_turn"] = "declined", state["turn"]
    why = "it's too early — you barely know them" if too_early else ("you're short on time" if remaining <= 15 else "you're not keen enough")
    return (f"They asked for a coffee chat, but {why}. Decline politely in one sentence; if they've been decent, offer to "
            "connect on LinkedIn instead. Don't apologise at length.")


def update(state: dict, transcript: list[dict], *, profile: dict, personality: str, mode: str, elapsed_s: float,
           channel: str = "text") -> dict:
    """Run after each completed user turn. Returns the new state (with stage_direction)."""
    live, state = state, dict(state)
    lost0 = state.get("interrupt_lost", 0)
    state["turn"] = state.get("turn", 0) + 1

    if config.MOCK_MODE:
        result = _mock_update(state, transcript, profile.get("people_here"))
    else:
        prompt = (
            f"CHARACTER: {profile.get('full_name') or 'the professional'} — personality: "
            f"{PERSONALITIES.get(personality, PERSONALITIES['friendly'])['label']}\n"
            f"MODE: {MODES[mode]['label']}. Elapsed: {int(elapsed_s)}s."
            + (" They have agreed to meet for coffee another day." if state.get("coffee") == "accepted" else "")
            + (f" They are now at {INVITE_AT[state['invite']['place']]} together." if (state.get("invite") or {}).get("status") == "accepted" else "") + "\n"
            f"CURRENT STATE: phase={state['phase']}, topic={state['current_topic']}, interest={state['interest']}/10, "
            f"topics already covered={state['topics_covered']}\n"
            f"WHAT THE HUMAN HAS SHARED SO FAR: {state['user_facts'] or 'nothing yet'}\n\n"
            + (f"PEOPLE THE CHARACTER KNOWS HERE: {', '.join(p.get('name', '') for p in profile.get('people_here') or [])}\n\n" if profile.get("people_here") else "")
            + f"CONVERSATION SO FAR:\n{_format_transcript(transcript)}\n\n"
            "Update the state for the human's LATEST turn."
        )
        try:
            result = llm.structured(DIRECTOR_SYSTEM, prompt, STATE_SCHEMA, effort="low", max_tokens=3000)
        except llm.LLMError as e:
            log.warning("Conversation Manager skipped a turn: %s", e)
            state["stage_direction"] = ""   # don't resend the previous turn's direction as if it were new
            return _keep_interruptions(state, live, lost0)  # conversation continues; character just doesn't get a new direction

    # --- enforce invariants in code ---
    state = _keep_interruptions(state, live, lost0)
    delta = max(-2, min(2, int(result.get("interest_delta", 0))))
    if personality in ("busy", "difficult", "formal") and delta > 1:
        delta = 1  # reserved characters warm up slowly
    new_interest = max(1, min(10, state["interest"] + delta))
    if new_interest != state["interest"]:
        state["interest_history"].append({"turn": state["turn"], "value": new_interest, "reason": result.get("interest_reason", "")})
    state["interest"] = new_interest
    if mode == "event" and state.get("coffee") != "accepted":
        # interest buys (or costs) time: each step is ~20 s
        state["time_budget_s"] = max(90, min(600, state.get("time_budget_s", 300) + delta * 20))

    if result.get("current_topic") and result["current_topic"] != state["current_topic"]:
        if state["current_topic"] not in state["topics_covered"]:
            state["topics_covered"].append(state["current_topic"])
    state["current_topic"] = result.get("current_topic") or state["current_topic"]
    state["phase"] = result.get("phase", state["phase"])
    for fact in result.get("new_user_facts", []):
        if fact and fact not in state["user_facts"]:
            state["user_facts"].append(fact)
    for key in ("user_intent", "repetition_detected", "user_dominating"):
        state[key] = result.get(key, state.get(key))

    direction = result.get("stage_direction", "").strip()
    intro_to = (result.get("user_asked_intro_to") or "").strip()
    if mode == "event" and intro_to and not (state.get("intro") or {}).get("status") == "accepted":
        direction = _intro_decision(state, personality, intro_to, profile.get("people_here") or [])
    elif mode == "event" and (result.get("user_invited_to") or "") in INVITE_PLACES and not (state.get("invite") or {}).get("status") == "accepted":
        direction = _invite_decision(state, personality, result["user_invited_to"], elapsed_s)
    elif mode == "event" and result.get("user_asked_coffee_chat") and state.get("coffee") == "none":
        direction = _coffee_decision(state, personality, elapsed_s)
    elif mode == "event" and (state.get("invite") or {}).get("status") == "accepted" and direction:
        direction = f"(You're now at {INVITE_AT[state['invite']['place']]} with them; there's time to go deeper.) " + direction
    time_note, closing, _leave, _key = _time_direction(mode, elapsed_s, state)
    if time_note:
        direction = time_note + (" " + direction if direction and not closing else "")
        state["phase"] = "closing"
        state["closing_triggered"] = True
    _lvl, cut_note, _cue = interruption_level(len(state.get("interruption_log") or []), personality)
    if cut_note:   # the director's per-turn note must not undo the irritation
        direction = cut_note + (" " + direction if direction and _lvl == "irritated" else "")
    mood = _mood_line(state["interest"])
    tag = _tag_hint(state["interest"], personality) if channel == "voice" else ""
    state["stage_direction"] = f"[Stage direction] {direction} (Your current engagement: {mood}.{tag})".strip()
    return state


def _mood_line(interest: int) -> str:
    if interest <= 2:
        return "low — you're looking for a polite exit"
    if interest <= 4:
        return "lukewarm — polite but not invested"
    if interest <= 6:
        return "neutral to mildly interested"
    if interest <= 8:
        return "genuinely interested"
    return "very engaged — you're enjoying this conversation"


def _tag_hint(interest: int, personality: str) -> str:
    """Voice only: which expressive audio tag suits the character's mood right now (a hint, never an order)."""
    tags = PERSONALITIES.get(personality, {}).get("voice_tags") or []
    low = [t for t in ("sighs", "slow") if t in tags]
    high = [t for t in ("laughs", "excited") if t in tags]
    if interest <= 4 and low:
        return f" If it fits, a [{low[0]}] can show it."
    if interest >= 8 and high:
        return f" If something genuinely lands, a [{high[0]}] is fine."
    return ""


def _mock_invite(text: str) -> str:
    """Offline stand-in: 'shall we sit by the fire?' -> 'fire'."""
    if not re.search(r"\b(shall we|should we|want to|wanna|let'?s|join me|come with me|walk with me|care to|how about we|fancy)\b", text, re.I):
        return ""
    for place, pat in (("fire", r"fire|campfire|fire ?pit"), ("bar", r"\bbar\b|a drink|drinks"), ("food", r"\b(food|eat|turkey|ham|carvery|snack)\b"),
                       ("quiet", r"sit|seat|quiet|armchair|corner|sofa")):
        if re.search(pat, text, re.I):
            return place
    return ""


def _mock_intro(text: str, people: list) -> str:
    """Offline stand-in: 'could you introduce me to Sarah?' -> 'Sarah Lim'."""
    if not re.search(r"introduc|connect me|put me in touch|take me (?:over|to)|meet (?:her|him|them)", text, re.I):
        return ""
    for p in people:
        first = (p.get("name") or " ").split()[0]
        if first and re.search(rf"\b{re.escape(first)}\b", text, re.I):
            return p["name"]
    return ""


def _mock_update(state: dict, transcript: list[dict], people: list | None = None) -> dict:
    """Simple rule-based stand-in for offline testing (no API key)."""
    last = next((r["text"] for r in reversed(transcript) if r["role"] == "user"), "")
    words = len(last.split())
    facts = []
    m = re.search(r"\b(?i:i'?m|i am|my name is)\s+([A-Z][a-z]+)", last)
    if m:
        facts.append(f"Name might be {m.group(1)}")
    m = re.search(r"\b(?i:study|studying)\s+([a-zA-Z ]{3,30}?)(?:\s+at\s+([A-Z][A-Za-z]+))?[.,!]", last + ".")
    if m:
        facts.append(f"Studies {m.group(1).strip()}" + (f" at {m.group(2)}" if m.group(2) else ""))
    delta = 1 if "?" in last and words > 6 else (-1 if words > 80 else 0)
    return {
        "phase": "small_talk" if state["turn"] < 3 else "career_discussion",
        "current_topic": "career" if state["turn"] >= 3 else "small talk",
        "topic_exhausted": False,
        "interest_delta": delta,
        "interest_reason": "offline mock rule",
        "new_user_facts": facts,
        "user_intent": "asking_question" if "?" in last else "answering",
        "repetition_detected": False,
        "user_asked_intro_to": _mock_intro(last, people or []),
        "user_invited_to": _mock_invite(last),
        "user_asked_coffee_chat": bool(re.search(r"coffee|1[:\-]1|one[- ](?:on|to)[- ]one|grab a (?:drink|bite)|catch up properly", last, re.I)),
        "user_dominating": words > 80,
        "rapport_opportunity": "",
        "stage_direction": "Respond naturally to what they just said." if delta >= 0 else "They talked for a long time — keep your reply short and redirect.",
    }
