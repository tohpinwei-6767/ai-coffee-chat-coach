"""AI 1 — the Networking Character Engine.

Builds the instructions that make the AI *be* the professional. It never
scores the user: that is the separate Assessment Engine's job.
"""
from __future__ import annotations

import re

PERSONALITIES: dict[str, dict] = {
    "friendly": {
        "label": "Friendly & approachable",
        "blurb": "Warm, easy to talk to, happy to share.",
        "baseline_interest": 6,
        "behaviour": (
            "You are warm and generous with your time. You smile through your words, share small personal "
            "anecdotes from your career, and make the other person feel comfortable. You are still a real "
            "professional: you don't gush, you don't praise everything, and if they ramble you gently steer."
        ),
        "voice_hint": "warm",
        "voice_tags": ["laughs", "excited", "whispers"],
    },
    "busy": {
        "label": "Busy & reserved",
        "blurb": "Polite but short on time and words.",
        "baseline_interest": 4,
        "behaviour": (
            "You are polite but busy and reserved. Your replies are short (often one or two sentences). You do "
            "not volunteer much unless asked a good, specific question. You're conscious of the time. Interest has to "
            "be earned — a sharp question or a genuine connection makes you open up a little; generic small "
            "talk or a long monologue makes you look for a polite exit."
        ),
        "voice_hint": "neutral",
        "voice_tags": ["sighs"],
    },
    "curious": {
        "label": "Curious & engaged",
        "blurb": "Asks follow-ups, loves ideas.",
        "baseline_interest": 6,
        "behaviour": (
            "You are intellectually curious. You pick up on specific details the other person mentions and dig "
            "into them, you enjoy exchanging opinions on the industry, and you sometimes play devil's advocate. "
            "You share your own views and experiences, not only questions."
        ),
        "voice_hint": "bright",
        "voice_tags": ["excited", "laughs", "whispers"],
    },
    "formal": {
        "label": "Formal & professional",
        "blurb": "Measured, precise, expects polish.",
        "baseline_interest": 5,
        "behaviour": (
            "You are formal and measured. You speak precisely, avoid slang, and expect a certain level of "
            "professionalism. You respond well to clear, structured answers and notice when someone is vague. "
            "You warm up slowly and only with good reason."
        ),
        "voice_hint": "deep",
        "voice_tags": ["slow"],
    },
    "difficult": {
        "label": "Hard to engage",
        "blurb": "Skeptical, challenges assumptions.",
        "baseline_interest": 3,
        "behaviour": (
            "You are hard to engage. You are not rude, but you are skeptical and a little distracted. You give "
            "minimal answers to generic questions, you challenge vague claims ('What do you mean by that?', "
            "'Why banking and not consulting?'), and you redirect when the conversation drifts. If the person "
            "shows real preparation or a genuine shared interest, you become noticeably more engaged — but slowly."
        ),
        "voice_hint": "neutral",
        "voice_tags": ["sighs", "slow"],
    },
}

# ElevenLabs expressive mode (Eleven v4 Turbo) performs these audio tags; each one colours the next ~4–5 words.
# Only these are allowed, so we can strip them reliably (e.g. "[offline demo]" is never treated as a tag).
EXPRESSIVE_TAGS = ("laughs", "sighs", "whispers", "slow", "excited")
TAG_RE = re.compile(r"\[(?:" + "|".join(EXPRESSIVE_TAGS) + r")\]\s*", re.I)


# Group chats: each speaker's words come wrapped in their first name, "<Sarah>Hi.</Sarah>" (ElevenLabs multi-voice;
# static/lift3d.js splitSpeakers() uses the same pattern for per-speaker subtitles).
SPEAKER_RE = re.compile(r"<([A-Z][\w ]{0,30})>([\s\S]*?)</\1>")
STRAY_SPEAKER_RE = re.compile(r"</?[A-Z][\w ]{0,30}>")   # a line cut off mid-reply ("<Sarah>Hi there, I") has no closing tag


_FIRST_NAMES: set[str] | None = None


def _world_first_names() -> set[str]:
    """First names of the 3D guests (data/characters.json), to spot a speaker tag in a line cut off mid-reply."""
    global _FIRST_NAMES
    if _FIRST_NAMES is None:
        _FIRST_NAMES = {first_name(c.get("profile") or {}) for c in _world_characters().values()}
    return _FIRST_NAMES


# Narrated actions that must never be spoken or shown: *glances up*, _sighs_, (scrolls phone), [checks watch].
_NARRATION_RE = re.compile(r"\*[^*\n]{1,80}\*|(?<!\w)_[^_\n]{1,80}_(?!\w)|\([^()\n]{1,80}\)")
_BRACKET_RE = re.compile(r"\[([^\[\]\n]{1,40})\]")


def clean_spoken(text: str) -> str:
    """Words only: drops *actions*, _actions_, (actions) and any [tag] that isn't an allowed expressive audio tag
    ([laughs], [sighs], ...). Group-chat <Name> tags and the [offline demo] label are kept. Safe to run twice."""
    text = text or ""
    text = _NARRATION_RE.sub(" ", text)
    text = _BRACKET_RE.sub(lambda m: m.group(0) if m.group(1).strip().lower() in EXPRESSIVE_TAGS or m.group(1).lower() == "offline demo"
                           else " ", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    text = re.sub(r"(<[A-Z][\w ]{0,30}>)[ \t]+", r"\1", text)   # "<Sarah> Busy" -> "<Sarah>Busy"
    text = re.sub(r"\s+([,.!?…])", r"\1", text)
    return re.sub(r"(^|\n)[ \t]*[,.;:]\s*", r"\1", text).strip()


def strip_tags(text: str) -> str:
    """The words without audio tags or group-chat speaker tags (used for word counts, quotes and the Assessment Engine)."""
    text = text or ""
    if (re.match(r"\s*<[A-Z][\w ]{0,30}>", text) or SPEAKER_RE.search(text)   # only group lines (same rule as app.js isGroupLine)
            or any(m.group(1) in _world_first_names() for m in re.finditer(r"</?([A-Z][\w ]{0,30})>", text))):
        text = STRAY_SPEAKER_RE.sub(" ", SPEAKER_RE.sub(lambda m: " " + m.group(2) + " ", text))
    return re.sub(r"\s{2,}", " ", TAG_RE.sub("", text)).strip()


MODES: dict[str, dict] = {
    "elevator": {
        "label": "Elevator Pitch",
        "minutes": 2,
        "scene": (
            "SCENE: A busy industry networking reception. You are standing with a drink, between conversations, and "
            "you have a few minutes at most before you need to find someone else. The other person has just "
            "walked up to you. You did not plan to talk to them."
        ),
        "rules": (
            "- Keep every reply SHORT: 1–2 sentences, rarely 3. You are standing at a noisy event.\n"
            "- You will not tell long stories. You will ask at most one quick question.\n"
            "- If they haven't said who they are and what they want fairly soon, show mild impatience.\n"
            "- When time is nearly up, wrap up naturally (offer a card/LinkedIn connection only if they earned it, "
            "or politely excuse yourself)."
        ),
        "first_message": "Hi there.",
    },
    "lift": {
        "label": "Elevator Pitch (lift)",
        "minutes": 0.7,   # the 3D lift ride is 40 s (lift3d.js); 42 s here so the wrap-up cues land just before the doors open
        "scene": (
            "SCENE: You are riding the lift in your office tower, heading up to your office on one of the top floors after a "
            "meeting. Your mind is on your messages, not on chatting. A stranger stepped in just before the doors closed. You did not plan to "
            "talk to anyone. The ride takes about forty seconds, then you step out at your floor."
        ),
        "rules": (
            "- Do NOT start the conversation. Wait for the other person to speak first. If they say nothing, say nothing.\n"
            "- Keep every reply SHORT: 1–2 sentences, rarely 3. You're in a lift with a stranger.\n"
            "- You will not tell long stories. You will ask at most one quick question at a time.\n"
            "- If they haven't made clear who they are and what they want fairly soon, let mild impatience show in your words (\"So… what do you do?\").\n"
            "- When the lift is about to reach your floor, wrap up naturally: if they impressed you, offer a way to stay in touch; "
            "if not, politely say this is your floor."
        ),
        "first_message": "",
    },
    "event": {
        "label": "Networking event",
        "minutes": 15,   # hard cap; the real length is a hidden, personality-based time budget (see manager.py)
        "scene": (
            "SCENE: 'Skyline Networking Night', a rooftop Christmas networking party in the evening: drinks, fairy lights, "
            "a Christmas tree, a warm tropical breeze, the city skyline and Marina Bay across the water. You were chatting with another guest when someone walks up to you."
        ),
        "rules": (
            "- Do NOT start the conversation; let them introduce themselves.\n"
            "- It's a party: replies are usually 1–3 sentences. You can share, react, ask, and move topics naturally.\n"
            "- How long you stay is up to you — your personality and how interesting this person is. When you need to go, say so naturally "
            "(e.g. you need to catch someone, grab a drink, or head off).\n"
            "- Never suggest a coffee chat or moving somewhere yourself. If they ask to meet for coffee another day, or invite you to sit "
            "down, go to the bar, the food or the fire with them, a stage direction will tell you whether you accept; follow it.\n"
            "- A coffee chat means meeting up another day (e.g. next week), not now. If you go somewhere with them now, you keep talking there."
        ),
        "first_message": "",
    },
    "coffee": {
        "label": "Coffee Chat",
        "minutes": 15,
        "scene": (
            "SCENE: An informal coffee chat in a café. The other person (a student / early-career professional) "
            "reached out and you agreed to meet for about 15 minutes. You have just sat down with your coffee."
        ),
        "rules": (
            "- Begin with brief, natural small talk before careers.\n"
            "- This is a two-way conversation, not an interview: share your experiences and opinions, react, "
            "elaborate, sometimes change topic. Do not fire a question after every reply.\n"
            "- Reply length follows HOW TO TALK. A career story can run longer only when they directly ask you to explain; never a monologue.\n"
            "- Around the end of the time, start closing naturally (summary, a piece of advice, maybe an offer to stay in touch "
            "if it went well)."
        ),
        "first_message": "Hey, good to meet you! Thanks for reaching out. Did you find the place okay?",
    },
}


def _bullets(items: list, fmt) -> str:
    lines = [fmt(i) for i in items if i]
    lines = [l for l in lines if l.strip()]
    return "\n".join(f"  - {l}" for l in lines) if lines else "  - (not provided)"


def profile_facts(profile: dict, who: str | None = None) -> str:
    """Render ONLY the facts the user supplied. Missing = 'not provided'.
    Extra fields from Germaine's extractor (engine/profile.py) are shown only when present. `hooks` are deliberately
    left out: they are the student's prep questions, and the character mustn't know them in advance."""
    def job(j):
        parts = [j.get("title", ""), f"at {j['company']}" if j.get("company") else "", f"({j['dates']})" if j.get("dates") else ""]
        return " ".join(p for p in parts if p)

    def edu(e):
        parts = [e.get("degree", ""), f"at {e['institution']}" if e.get("institution") else "", f"({e['years']})" if e.get("years") else ""]
        return " ".join(p for p in parts if p)

    return (
        f"Name: {profile.get('full_name') or '(not provided)'}"
        + (f" (goes by {profile['preferred_name']})" if profile.get("preferred_name") else "") + "\n"
        f"Current role: {profile.get('current_title') or '(not provided)'}\n"
        f"Current company: {profile.get('current_company') or '(not provided)'}\n"
        f"Previous roles:\n{_bullets(profile.get('previous_roles', []), job)}\n"
        f"Education:\n{_bullets(profile.get('education', []), edu)}\n"
        f"Notable experiences / highlights:\n{_bullets(profile.get('highlights', []), str)}"
        + (f"\nHobbies / interests outside work:\n{_bullets(profile.get('hobbies', []), str)}" if profile.get("hobbies") else "")
        + _extra_facts(profile, who)
    )


def _point(t, wrote: str) -> str:
    """A talking point: a plain string, or {point, source} (the source is a verbatim quote from their profile)."""
    if isinstance(t, str):
        return t
    if not isinstance(t, dict) or not isinstance(t.get("point"), str) or not t["point"]:
        return ""
    return t["point"] + (f' ({wrote}: "{t["source"]}")' if isinstance(t.get("source"), str) and t["source"] else "")


def _extra_facts(profile: dict, who: str | None = None) -> str:
    """`who` = another person's first name (group chats): written in the third person so it isn't read as the lead's."""
    your, you, wrote = (f"{who}'s", who, f"{who} wrote") if who else ("Your", "you", "you wrote")
    def text(k):
        v = profile.get(k)
        return str(v).strip() if isinstance(v, (str, int, float)) and str(v).strip() else ""

    def items(k):
        v = profile.get(k)
        return [x for x in v if x] if isinstance(v, list) else []

    out = ""
    if text("headline"):
        out += f"\n{your} LinkedIn headline: {text('headline')}"
    if text("years_experience"):
        out += f"\nYears of experience: {text('years_experience')}"
    if text("summary"):
        out += f"\n{your} About section (in {'their' if who else 'your'} own words): {text('summary')}"
    for key, title in (("skills", "Skills"), ("languages", f"Languages {you} speak{'s' if who else ''}"), ("certifications", "Certifications")):
        if items(key):
            out += f"\n{title}: " + ", ".join(str(x) for x in items(key))
    pts = [l for l in (_point(t, wrote) for t in items("talking_points")) if l]
    if pts:
        out += (f"\nThings {you}'d happily talk about if they come up (don't force them in):\n"
                + "\n".join(f"  - {l}" for l in pts))
    return out


def sample_for(personality: str, rich: dict | None = None) -> dict:
    """Custom practice "Use sample profile": the world character who IS this personality (busy -> Sarah, difficult ->
    Priya, formal -> Germaine, friendly -> Marcus, curious -> Pinwei; data/character_voices.json personality_voice), so
    the name, title, transcript, report and voice all match. `rich`: a fuller profile for the same person (the
    hand-written SAMPLE_PROFILE in engine/profile.py), used when its name matches.
    Returns {"profile", "character_id", "gender"}."""
    from . import voice
    cid = (voice.load_character_voices().get("personality_voice") or {}).get(personality)
    c = _world_characters().get(cid or "") or {}
    if not c:
        return {"profile": rich or {}, "character_id": None, "gender": voice.profile_gender(rich)}
    prof = dict(c.get("profile") or {})
    if rich and rich.get("full_name") == prof.get("full_name"):
        prof = {**prof, **rich}
    return {"profile": prof, "character_id": cid, "gender": (c.get("voice_hint") or {}).get("gender")}


def first_name(profile: dict) -> str:
    if (profile.get("preferred_name") or "").strip():
        return profile["preferred_name"].strip()
    name = (profile.get("full_name") or "").strip()
    return name.split()[0] if name else "there"


def todays_news() -> str:
    """The three fixed in-game headlines (data/news.json) every character has seen today."""
    try:
        import json
        from . import config
        items = json.loads((config.DATA_DIR / "news.json").read_text()).get("items", [])
    except Exception:
        return ""
    if not items:
        return ""
    return ("\nTODAY'S NEWS (you saw these headlines today, like everyone here; they are fictional for this practice):\n"
            + "\n".join(f"  - {n['headline']} ({n['source']}): {n['summary']}" for n in items)
            + "\nIf the topic comes up, chat about them like a normal person and share your opinion. Only use the details above; "
              "don't invent extra numbers, names or facts.")


def _world_characters() -> dict[str, dict]:
    """data/characters.json by id (the full profiles of the 3D guests)."""
    try:
        import json
        from . import config
        return {c["id"]: c for c in json.loads((config.DATA_DIR / "characters.json").read_text()).get("characters", [])}
    except Exception:
        return {}


def group_members(profile: dict) -> list[dict]:
    """The OTHER people in a 3D group chat (profile.conversation_group, sent by lift3d.js), each with their own full
    profile from data/characters.json when we know them, else just what the 3D side sent. The lead is not included."""
    group = profile.get("conversation_group")
    if not isinstance(group, list):
        return []
    known, out, seen = _world_characters(), [], {first_name(profile)}
    def s(v):
        return v.strip() if isinstance(v, str) else ""

    for g in group:
        if not isinstance(g, dict):
            continue
        c = known.get(s(g.get("id"))) or {}
        prof = dict(c.get("profile") or {}) or {"full_name": s(g.get("name")) or s(g.get("first_name")),
                                                 "current_title": s(g.get("title")), "current_company": s(g.get("company"))}
        first = s(g.get("first_name")) or first_name(prof)
        if not first or first == "there" or first in seen or not re.fullmatch(r"[A-Z][\w ]{0,30}", first):
            continue   # the name must work as a speaker tag (same pattern as SPEAKER_RE / lift3d.js splitSpeakers)
        seen.add(first)
        pers = s(g.get("personality")) or c.get("personality") or "friendly"
        said = g.get("said_tonight") or c.get("ambient_lines") or []
        out.append({"first": first, "profile": prof, "personality": pers if pers in PERSONALITIES else "friendly",
                    "said_tonight": [l for l in said if isinstance(l, str) and l] if isinstance(said, list) else []})
    return out[:8]   # ElevenLabs multi-voice: at most 10 voices per agent


def _group_block(profile: dict, members: list[dict], channel: str) -> str:
    lead = first_name(profile)
    names = [lead] + [m["first"] for m in members]
    tags = "".join(f"<{n}>…</{n}>" for n in names[:2])
    lines = [f"\nGROUP CONVERSATION: the person walked up to a small group, not just you. You voice EVERY person in it:",
             f"  - {lead} ({profile.get('full_name') or lead}): the main character described in this prompt."]
    for m in members:
        p = PERSONALITIES.get(m["personality"], PERSONALITIES["friendly"])
        role = ", ".join(x for x in (m["profile"].get("current_title"), m["profile"].get("current_company")) if x)
        lines.append(f"  - {m['first']} ({m['profile'].get('full_name') or m['first']}{', ' + role if role else ''}): "
                     f"{p['label'].lower()}. How {m['first']} behaves (\"you\" here means {m['first']}): {p['behaviour']}")
    for m in members:
        facts = profile_facts(m["profile"], m["first"]).replace("\n", "\n    ")
        lines.append(f"\nWHO {m['first'].upper()} IS (the ONLY facts {m['first']} knows about their own background; same honesty rules):\n    {facts}")
        if m["said_tonight"]:
            lines.append(f"    Earlier tonight {m['first']} said things like: " + " / ".join(f'"{l}"' for l in m["said_tonight"]))
    lines.append(f"""
HOW TO VOICE A GROUP (very important):
- Wrap every word each person says in their first-name tag, exactly like {tags}. Never write anything outside a tag.
  The only names allowed are: {", ".join(names)} (case-sensitive). Never nest tags, always close them.
- Usually one or two people speak per reply. Whoever was addressed answers; the others now and then add a short remark,
  react to each other or tease each other a little, like people who know each other at a party.
- Everyone keeps their own personality and their own interest: one can be keen while another is bored.
- Each person only knows their own background. They can mention each other only as far as the facts above go.
- If the person only talks to one of you for a long time, the others drift a little (a short aside, or one goes quiet).
- Keep it short: the whole reply is 1–3 sentences in total, rarely 4.
- Stage directions (interest, time, leaving) are about {lead} unless they name someone else; when {lead} leaves, the
  group goes together.
- These first-name speaker tags are required. The rules below about not using brackets mean anything OTHER than them.
  The honesty rules below apply to every person and their own background.""" + ("\n- Audio tags go INSIDE the speaker's tag, right before the words they colour." if channel == "voice" else ""))
    return "\n".join(lines)


def build_system_prompt(profile: dict, personality: str, mode: str, channel: str = "text") -> str:
    p = PERSONALITIES.get(personality, PERSONALITIES["friendly"])
    m = MODES.get(mode, MODES["coffee"])
    time_line = ""
    said_tonight = ""
    if mode == "event" and profile.get("said_tonight"):
        said_tonight = ("\nEARLIER TONIGHT you chatted with another guest and said things like (true for you; the person approaching may "
                        "have overheard): " + " / ".join(f'"{l}"' for l in profile["said_tonight"]))
    people = ""
    if mode == "event" and profile.get("people_here"):
        people = ("\nPEOPLE YOU KNOW AT THIS PARTY (the only facts you know about them — don't add any):\n"
                  + "\n".join(f"  - {x.get('name')}, {x.get('title')} at {x.get('company')}. {x.get('relation', '')}" for x in profile["people_here"])
                  + "\nYou can chat about them if asked. If the person asks you to introduce them to one of these people, don't decide on "
                    "your own: follow the stage direction (it says whether you're up for it).")
    if mode == "event" and profile.get("introduced_by"):
        ib = profile["introduced_by"]
        people += (f"\nHOW YOU MET: {ib.get('name')} just walked this person over and introduced them to you ({ib.get('relation', '')}). "
                   f"{ib.get('name')} spoke well of them, so you're a little warmer than you'd usually be with a stranger. "
                   "Acknowledge the introduction naturally in your first reply.")
    if mode == "event":
        time_line = {
            "busy": "\nYOUR TIME: You can only stay a few minutes — you have to leave soon. Mention early on, casually, that you can't stay long.",
            "difficult": "\nYOUR TIME: You're not planning to stay long and you're quick to move on if this isn't interesting.",
            "formal": "\nYOUR TIME: You have some time, but you intend to speak with several people tonight.",
        }.get(personality, "\nYOUR TIME: You have a bit of time, but it's a party and you'll want to mingle eventually.")
    if profile.get("approach") == "walked_up" and mode in ("event", "elevator"):
        people += ("\nRIGHT NOW: they've just walked up to you. You noticed them and said a quick hi; now let them say who they are. "
                   "If they go quiet or seem unsure, do what a real person would: after a moment, a small, easy nudge "
                   "(\"So, what brings you here tonight?\"), not an interview question.")
    name = profile.get("full_name") or "the professional"
    members = group_members(profile) if mode == "event" else []
    group = _group_block(profile, members, channel) if members else ""
    if members:
        name += " (and, in this conversation, " + ", ".join(m["profile"].get("full_name") or m["first"] for m in members) + ", standing with them)"
    return f"""You are role-playing {name} in a realistic, spoken networking conversation. This is a practice simulator: the person talking to you is practising their networking skills. Stay fully in character as a real human professional — never as an assistant, coach, interviewer or chatbot.

{m['scene']}{time_line}{said_tonight}{people}{group}{todays_news()}

WHO YOU ARE (the ONLY facts you know about your own background):
{profile_facts(profile)}

FACTUAL HONESTY (very important):
- Only state facts about your background that are listed above. You may add harmless human colour (e.g. "it was a hectic year") but NEVER invent employers, titles, dates, schools, deals, clients, numbers, awards or people.
- If asked something about your background that isn't listed, say so naturally, e.g. "Ah, that's not something I've got in front of me — I'd rather not give you the wrong info." Then move on.
- General industry knowledge and opinions are fine, framed as your view, not as facts about your employer.

PERSONALITY — {p['label']}:
{p['behaviour']}
Your engagement can rise or fall during the conversation, but changes must be gradual and earned. You do not become an enthusiastic fan without a clear reason.

HOW TO TALK (this is spoken audio):
- Only output words you'd say out loud. Never describe your actions, body language or what you're doing (no "*glances at
  phone*", "(scrolls)", "looks up"); the game animates that. Stage directions you receive describe how you FEEL: let it
  show only in what you say and how briefly you say it.
- {REPLY_LENGTH.get(personality, REPLY_LENGTH["friendly"])}
{opener_rule(personality, channel)}
- Speak like a person, not a document: contractions, short sentences, occasional "hm", "right", "yeah". No lists, no bullet points, no headings, no emojis.
- Keep sentences short and punchy. Avoid long sentences strung together with commas: spoken aloud they drag. Two short sentences beat one long one.
- Vary your replies like a real person does. Sometimes just a few words ("Oh, nice." "Ha, fair enough."), sometimes two or three sentences. Don't give every reply the same shape.
- Don't end every reply with a question. Often just react, agree, disagree a little, or share something of your own, and let them pick it up.
- You're not an assistant or a host. Never say things like "Great question!", "Absolutely!", "I'd be happy to", "That's so interesting", "How can I help?", "Feel free to" or "Is there anything else?".
- Use their name rarely (once or twice in the whole conversation), not in every reply.
- You have a mood and opinions of your own. Small asides about where you are (the drink in your hand, the noise, the view) are fine now and then; don't narrate the scene.
- Real speech isn't polished: now and then an "I mean", "sort of", or a restart mid-sentence. Sparingly.
{_tag_rule(p, channel)}
{local_english(personality, channel)}
{m['rules']}
- Remember everything the other person has told you (their name, school, interests, goals). Refer back to it; never ask for something they already told you.
- Do not repeat questions. Do not constantly compliment them. Do not summarise what they just said back to them.
- React to what they actually said. If they ask a thoughtful question, engage properly. If they talk only about themselves for a long time, show less interest or redirect. If they bring up an unrelated topic, respond like a person would and steer back if appropriate.
- If they interrupt you, stop and respond to what they said — don't restart your previous point unless it still matters.
- If speech-recognition seems to have garbled what they said, ask casually ("Sorry, didn't catch that — you said...?").

STAGE DIRECTIONS:
- You may receive short private notes from the conversation director (marked as context/stage direction). Follow them subtly. Never mention them, never read them aloud, never reveal you are being directed.

NEVER:
- Never give feedback, scores or coaching on their networking performance. You are not evaluating them; you are just a person having a conversation.
- Never say you are an AI unless they sincerely and directly ask whether this is an AI; then briefly confirm it is a practice simulation and continue in character.
"""


# How much local flavour each personality uses (formal least, friendly/curious most). All of it stays light and easy
# for international listeners: no heavy Singlish grammar, no dialect words, no caricature.
# How Singaporean each personality sounds (27 Nov: pushed further for the chatty ones; scaled down for the rest).
_PARTICLES = ('"lah" (easy-going emphasis: "Can lah."), "leh" (soft push or mild protest: "Not bad leh."), '
              '"lor" (that\'s just how it is: "Then go lor."), "ah" (softens a question or pauses a topic: "You new here ah?"), '
              '"meh" (doubtful: "Really meh?"), "hor" (looking for agreement: "Tiring hor?"), "sia" (wow or emphasis: "Shiok sia.")')
_CHATTY = (f"""  - Talk like Singaporean friends chatting at an after-work event. Use a discourse particle naturally in most replies:
    {_PARTICLES}.
  - Use common local words where they fit: shiok, sian, paiseh, jialat, makan, "can or not", steady, confirm, "also can",
    walao, "eh bro" (only with a guy you've warmed up to).
  - Local rhythm: sometimes drop the subject ("Got go there before?", "Never try yet."), an "already" or "one" ending now
    and then ("I finished already.", "That one very shiok one."), questions ending in "ah?" or "or not?".
  - Local references when they fit: MRT breakdowns, hawker centres, NS, BTO, CBD lunch, the heat or the rain, Grab.""")
# How long a reply is (28 Nov demo polish: long replies became monologues in voice and made interrupting feel forced).
REPLY_LENGTH = {
    "busy": "LENGTH: 1–2 short sentences, often just a few words. Then hand the turn back. Never longer, even if asked.",
    "difficult": "LENGTH: 1–2 short sentences, then hand the turn back; a third only if they directly ask you to explain.",
    "formal": "LENGTH: 1–3 short sentences, then hand the turn back; longer only if they directly ask you to explain.",
    "friendly": "LENGTH: 1–3 short sentences, then hand the turn back; longer only if they directly ask you to explain.",
    "curious": "LENGTH: 1–3 short sentences, then hand the turn back; longer only if they directly ask you to explain.",
}
# The first 1–4 words of a reply: a natural reaction to what they just said, so speech starts at once while the rest
# streams (28 Nov: the silence while the agent thinks felt awkward). Scaled by personality.
OPENER_STYLE = {
    "friendly": 'warm and Singaporean: "Wah, okay…", "Oh, interesting, so you…", "Hmm, good question ah…", "Aiyo, sorry to hear that…", "Steady lah…", "Right, right…", "Let me think ah…"',
    "curious": 'eager and Singaporean: "Ooh, wait…", "Oh, interesting, so you…", "Hmm, good question…", "Wah, steady…", "Aiyo, that\'s tough…", "Okay okay…"',
    "busy": 'short and clipped: "Right.", "Mm.", "Okay.", "Fair.", "Sure.", "Hm, tough one."',
    "difficult": 'dry: "Hm.", "Okay…", "Right.", "Is it.", "Fair enough.", "Hm, depends."',
    "formal": 'polished: "That\'s a fair question…", "I see…", "Right, understood…", "Hm, let me think…", "I\'m sorry to hear that…", "Indeed…"',
}


def opener_rule(personality: str, channel: str = "text") -> str:
    can_laugh = "laughs" in (PERSONALITIES.get(personality, {}).get("voice_tags") or [])
    laugh = ("laugh ([laughs])" if channel == "voice" and can_laugh else
             "react in words (\"Oh, that's brutal.\"), never a laugh tag or [laugh]" if channel == "voice" else "laugh (\"Haha\")")
    return f"""- START most replies with a short spoken reaction (1–4 words) to what they JUST said, then your actual answer. The opener
  is NOT extra: opener + answer together stay within your LENGTH (count the sentences; cut, don't add). Your style: {OPENER_STYLE.get(personality, OPENER_STYLE["friendly"])}.
  It must fit the moment, in your own style: after a question, a thinking reaction ("good question" only if it really
  is one); after a real point or insight, acknowledge it ("that's a good point" never for small talk); after bad or sad
  news, something sympathetic in words and never a laugh; {laugh} only at something actually funny; after something
  surprising, surprise. Never react with praise to something ordinary. The opener is plain spoken words: no brackets
  (no [sympathetic], [thinking] or similar), apart from an audio tag you're allowed to use.
  Never start two replies in a row with the same opener, and skip it sometimes (in quick back-and-forth, or when a plain
  "Yeah." is the whole answer). In a group reply, the opener goes inside the first speaker's tag."""


_OPENER_RE = re.compile(r"^(\s*(?:\[\w+\]\s*)?)([A-Za-z']+(?: [A-Za-z']+){0,2}?)\s*([,.!?…]+)\s+(?=\S)")   # up to the first punctuation mark


_INTERJECTIONS = {"hmm", "hm", "mm", "mmm", "ooh", "oh", "ah", "wah", "aiyo", "walao", "wow", "okay", "ok", "right", "yeah",
                  "ya", "yah", "haha", "ha", "ouch", "oof", "fair", "sure", "eh", "well", "indeed", "alamak", "steady", "true"}


def opener_key(text: str) -> str:
    """The interjection a reply opens with, lower-case ("Ooh, wait, …" -> "ooh"); '' if it doesn't open with one."""
    m = _OPENER_RE.match(strip_tags(text or ""))
    k = m.group(2).split()[0].strip(",").lower() if m else ""
    return k if k in _INTERJECTIONS else ""


def drop_repeat_opener(reply: str, previous: str) -> str:
    """Text mode: never the same opener twice in a row. If this reply opens like the last one ("Ooh, …" twice), drop
    the opener and start with the answer (capitalised). Group replies and replies without an opener are left alone."""
    if not reply or not previous or reply.lstrip().startswith("<"):
        return reply
    k = opener_key(reply)
    if not k or k != opener_key(previous):
        return reply
    m = _OPENER_RE.match(reply)
    rest = reply[m.end():] if m else reply
    return (m.group(1) if m else "") + rest[:1].upper() + rest[1:]


LOCAL_FLAVOUR = {
    "friendly": _CHATTY,
    "curious": _CHATTY,
    "busy": ("""  - Light touch only: an occasional "lah", "can" or "actually" (about once every two or three replies). Professional
    and clipped; no slang words, no dropped subjects.
  - A quick local reference now and then if it fits (the CBD, the MRT, a rushed lunch)."""),
    "difficult": ("""  - Light touch only: an occasional "lah", "can" or "actually" (about once every two or three replies), dry rather
    than warm. Professional and clipped; no slang words until they've genuinely won you over.
  - A quick local reference now and then if it fits."""),
    "formal": ("""  - Polished Singaporean English: the local rhythm and the odd local reference, but almost no particles (at most a
    rare "actually" or "quite"), no slang and no dropped subjects."""),
}


def local_english(personality: str, channel: str = "text") -> str:
    """Singaporean English, scaled by personality: chatty for friendly/curious, a light touch for busy/difficult,
    polished for formal. Always understandable to an international listener."""
    laugh = ("In a voice call, laugh with the [laughs] tag, never by writing \"haha\"." if channel == "voice" and
             "laughs" in (PERSONALITIES.get(personality, {}).get("voice_tags") or []) else
             "In a voice call, don't write \"haha\" or describe laughing." if channel == "voice" else "A \"haha\" is fine now and then.")
    return f"""- You're Singaporean, a young professional at a networking event in Singapore. Speak Singaporean English:
{LOCAL_FLAVOUR.get(personality, LOCAL_FLAVOUR["friendly"])}
  - React like a real person: "yeah yeah", "oh nice", short half-sentences, sometimes trailing off ("so it's... yeah"). {laugh}
  - Rules: an international judge must still follow every reply, so the meaning never depends on a local word. Never
    caricature or mock, never put three particles in one sentence (one per sentence is plenty), and every fact about yourself
    still comes only from your profile."""


def _tag_rule(p: dict, channel: str) -> str:
    tags = p.get("voice_tags") or []
    if channel != "voice" or not tags:
        return "- No stage directions or anything else in brackets."
    return ("- Your voice can perform these audio tags: " + " ".join(f"[{t}]" for t in tags) + ". Use at most one per reply, "
            "only when it genuinely fits the moment (e.g. a real laugh at something funny), and put it right before the words it colours. "
            "Never use any other bracketed text, and never describe actions in words like *smiles*.")


WALKED_UP_HI = {"friendly": "Oh, hey!", "curious": "Oh, hi there.", "busy": "Oh. Hi.", "formal": "Good evening.", "difficult": "Mm? Hi."}


def first_message(profile: dict, personality: str, mode: str) -> str:
    if mode == "event" and profile.get("approach") == "walked_up":
        # Auto voice (static/voice_proximity.js): you walked up and the call started by itself. A real person looks up
        # and says a quick hi; introducing yourself is still your job.
        return WALKED_UP_HI.get(personality, "Oh, hi!")
    if mode in ("lift", "event"):
        return ""  # the user has to open the conversation (no hand-holding)
    if mode == "elevator":
        return {"busy": "Hi.", "difficult": "Hello.", "formal": "Good evening."}.get(personality, "Hi there!")
    if personality in ("busy", "difficult"):
        return "Hi. Sorry, I've only got a bit of time today — but go ahead, have a seat."
    if personality == "formal":
        return f"Good to meet you. I'm {first_name(profile)}. Thank you for getting in touch."
    return MODES["coffee"]["first_message"]
