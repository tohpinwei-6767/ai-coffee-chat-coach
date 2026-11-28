"""Offline check: characters never narrate their actions out loud ("*scrolls phone*", "(glances up)").

Run: .venv/bin/python tools/check_no_narration.py   (no API keys, no credits)

1. 20 sample replies written the way the model slips (phone / distracted / leaving states) go through
   character.clean_spoken(): no narration is left, the spoken words and allowed audio tags ([laughs], [sighs]) stay.
2. Every prompt for a phone/distracted state (lift ride, walk-up, every personality, voice and text) carries the
   words-only rule and no instruction that describes a physical action.
3. The interruption stage directions describe inner state, not actions.
4. 20 offline (mock) text-mode replies in the lift with a disengaged character contain no narration.
"""
from __future__ import annotations

import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.setdefault("ANTHROPIC_API_KEY", "")
from engine import character, config, manager, profile, session  # noqa: E402

NARRATION = re.compile(r"\*[^*]+\*|\([^)]*\)|\b_[^_]+_\b|\[(?!(laughs|sighs|whispers|slow|excited|offline demo)\])[^\]]*\]", re.I)
ACTION_WORDS = re.compile(r"\b(glanc\w*|scroll\w*|looks? (up|down|away|at)|checks? (his|her|my|the|their) (phone|watch)|on your phone|"
                          r"glance at|stay on your phone|nods?|shrugs?)\b", re.I)

SAMPLES = [
    ("*scrolls phone* Hm? Oh. Hi.", "Hm? Oh. Hi."),
    ("*glances up from phone* Sorry, what was that?", "Sorry, what was that?"),
    ("(glances at the floor numbers) So... what do you do?", "So... what do you do?"),
    ("Mm. Right. *looks around the room*", "Mm. Right."),
    ("*checks watch* I've got a call at seven, actually.", "I've got a call at seven, actually."),
    ("[sighs] It's been a long week.", "[sighs] It's been a long week."),
    ("[laughs] Okay lah, fair enough.", "[laughs] Okay lah, fair enough."),
    ("[glances at phone] Sorry, go on.", "Sorry, go on."),
    ("_puts phone away_ Okay, you have my attention.", "Okay, you have my attention."),
    ("Sorry, I should go say hi to someone. *walks off*", "Sorry, I should go say hi to someone."),
    ("(distracted) Mm.", "Mm."),
    ("Oh, hey! *smiles* Didn't see you there.", "Oh, hey! Didn't see you there."),
    ("*nods* Can.", "Can."),
    ("Right, this is me. (steps out of the lift) Good luck!", "Right, this is me. Good luck!"),
    ("[looks up] Oh. Hi.", "Oh. Hi."),
    ("*shrugs* Not really my area lah.", "Not really my area lah."),
    ("<Sarah>*sips wine* Busy year.</Sarah> <Priya>[laughs] Same.</Priya>", "<Sarah>Busy year.</Sarah> <Priya>[laughs] Same.</Priya>"),
    ("[offline demo] *scrolls phone* Mm.", "[offline demo] Mm."),
    ("I mean... (pauses) it depends.", "I mean... it depends."),
    ("[whispers] Don't tell my boss. *winks*", "[whispers] Don't tell my boss."),
]

fails = 0


def check(ok: bool, msg: str):
    global fails
    fails += not ok
    print(("PASS " if ok else "FAIL ") + msg)


# 1. the filter
for raw, want in SAMPLES:
    got = character.clean_spoken(raw)
    check(got == want and not NARRATION.search(got), f"clean_spoken({raw!r}) -> {got!r}")
check(character.clean_spoken(character.clean_spoken(SAMPLES[0][0])) == SAMPLES[0][1], "clean_spoken is idempotent")

# 2. prompts for phone / distracted states
RULE = "Only output words you'd say out loud"
bad_prompts = 0
for p in character.PERSONALITIES:
    for mode in ("lift", "event", "coffee", "elevator"):
        for ch in ("voice", "text"):
            prof = {**profile.SAMPLE_PROFILE, "approach": "walked_up"} if mode == "event" else profile.SAMPLE_PROFILE
            s = character.build_system_prompt(prof, p, mode, ch)
            bad = ACTION_WORDS.findall(s.replace("(no \"*glances at\n  phone*\", \"(scrolls)\", \"looks up\")", ""))
            if RULE not in s or bad:
                bad_prompts += 1
                print(f"   prompt {p}/{mode}/{ch}: rule={'yes' if RULE in s else 'MISSING'} action words={bad}")
check(not bad_prompts, f"words-only rule present and no action instructions in all {len(character.PERSONALITIES) * 8} prompts")

# 3. interruption directions
for level, (direction, _cue) in manager.INTERRUPT_TEXT.items():
    check(not ACTION_WORDS.search(direction), f"interruption direction '{level}' describes inner state only")

# 4. offline replies, distracted character in the lift
config.MOCK_MODE = True
import tempfile, pathlib  # noqa: E401,E402
config.SESSIONS_DIR = pathlib.Path(tempfile.mkdtemp())   # don't leave test sessions in data/sessions
s = session.create(profile.SAMPLE_PROFILE, "busy", "lift", "text")
s.state["interrupt_level"] = "disengaged"
replies = [s.text_reply(f"Hi, sorry, quick question number {i}?") for i in range(20)]
leaked = [r for r in replies if NARRATION.search(character.clean_spoken(r)) or NARRATION.search(r.replace("[offline demo]", ""))]
check(not leaked, f"20 offline lift replies (distracted): no narration{'' if not leaked else ': ' + repr(leaked[:2])}")

print("\nALL PASS" if not fails else f"\n{fails} FAILED")
sys.exit(1 if fails else 0)
