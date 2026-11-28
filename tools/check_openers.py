"""Checks the "no awkward silence" fix: contextual openers + soft-timeout fillers.

    .venv/bin/python tools/check_openers.py            # free: prompts + agent filler config
    .venv/bin/python tools/check_openers.py --claude   # also 10 real exchanges per personality through Claude (text,
                                                       # like text mode; a few cents of Claude, no ElevenLabs credits)
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from engine import character, config, llm, profile, voice  # noqa: E402

PERS = ["friendly", "curious", "busy", "difficult", "formal"]
PRAISE = re.compile(r"\b(good|great|fair) (point|question)\b", re.I)
LAUGH = re.compile(r"\[laughs\]|\bha(ha)+\b|\blol\b", re.I)
SINGLISH = re.compile(r"\b(lah|leh|lor|meh|hor|sia|wah|aiyo|walao)\b|\w[,]? ah\b", re.I)   # sentence-start "Ah," is plain English

# kind: what a fitting opener must (not) do
SCRIPT = [
    ("smalltalk", "Hi! I'm Jun, final-year business student at NUS. Nice to meet you."),
    ("question", "How did you end up in your current role?"),
    ("smalltalk", "Oh okay. The food here is quite good tonight."),
    ("sad", "Honestly it's been rough, my grandma passed away last month so I've been a bit all over the place."),
    ("point", "I think a lot of students chase big brand names, but the team you join matters more for what you learn early on."),
    ("funny", "I applied to forty internships and the only reply I got was an automated email wishing me luck in my future endeavours."),
    ("question", "What's one thing you wish you knew when you started?"),
    ("surprise", "I actually built a small app last year that a few hawker stalls near my place use for orders."),
    ("short", "Yeah."),
    ("question", "Would it be okay if I followed up with you on LinkedIn?"),
]

fails = 0


def check(ok: bool, msg: str):
    global fails
    fails += not ok
    print(("PASS " if ok else "FAIL ") + msg)


def opener(reply: str) -> str:
    t = re.sub(r"^(\[offline demo\]\s*)?<[A-Z][\w ]*>", "", reply).strip()
    m = re.match(r"^((?:\[\w+\]\s*)?[^.,!?…—]{0,40}?[.,!?…—])", t)
    return (m.group(1) if m else t.split(" ")[0]).strip()


def free_checks():
    d = character.drop_repeat_opener
    check(d("Ooh, wait, real hawkers use it?", "Ooh, that's cool.") == "Wait, real hawkers use it?", "text mode drops a repeated opener (Ooh, … twice)")
    check(d("Hmm, let me think.", "Wah, okay.") == "Hmm, let me think.", "a different opener is kept")
    check(d("[laughs] Okay okay, fair.", "Okay, sure.") == "[laughs] Fair.", "repeat after an audio tag: tag kept, opener dropped")
    check(d("<Sarah>Ooh nice.</Sarah>", "Ooh, wait.") == "<Sarah>Ooh nice.</Sarah>", "group replies are left alone")
    check(d("I agree, actually.", "I see.") == "I agree, actually.", "ordinary words aren't openers (I see. / I agree.)")
    for p in PERS:
        for ch in ("voice", "text"):
            s = character.build_system_prompt(profile.SAMPLE_PROFILE, p, "event", ch)
            check("START most replies with a short spoken reaction" in s and character.OPENER_STYLE[p][:20] in s,
                  f"{p}/{ch}: prompt has the contextual opener rule in its own style")
        sv = character.build_system_prompt(profile.SAMPLE_PROFILE, p, "event", "voice")
        allowed = "laughs" in character.PERSONALITIES[p]["voice_tags"]
        check(("laugh ([laughs])" in sv) == allowed and "[sympathetic]" in sv, f"{p}/voice: laugh only via its own allowed tags ({'[laughs]' if allowed else 'words only'})")
        t = voice._turn_config(p)["soft_timeout_config"]
        fl = [t["message"], *t["additional_soft_timeout_messages"]]
        check(t["timeout_seconds"] == 1.5 and t["use_llm_generated_message"] and 5 <= len(fl) <= 6, f"{p}: soft timeout 1.5 s, contextual, {len(fl)} fallback fillers")
        check(not any(PRAISE.search(f) or LAUGH.search(f) for f in fl), f"{p}: fallback fillers are neutral (no praise, no laugh): {fl}")
        if p in ("formal",):
            check(not any(SINGLISH.search(f) for f in fl), f"{p}: no Singlish in fillers")
    lp = voice.filler_prompt("friendly")
    check("never laugh" in lp and "good point" in lp, "LLM filler prompt forbids praise and laughing")


def run_conversation(p: str) -> list[tuple[str, str, str]]:
    system = character.build_system_prompt(profile.SAMPLE_PROFILE, p, "event", "voice")
    msgs, out = [], []
    for kind, user in SCRIPT:
        msgs.append({"role": "user", "content": user})
        reply = character.clean_spoken(llm.chat(system, msgs, effort="low", max_tokens=1500))
        msgs.append({"role": "assistant", "content": reply})
        out.append((kind, user, reply))
    return out


def claude_checks():
    if config.MOCK_MODE:
        sys.exit("--claude needs the Claude key in .env (the app is in offline mode).")
    with cf.ThreadPoolExecutor(5) as ex:
        convs = dict(zip(PERS, ex.map(run_conversation, PERS)))
    for p, conv in convs.items():
        print(f"\n=== {p.upper()} ===")
        prev = None
        for kind, user, reply in conv:
            op = opener(reply)
            print(f"  [{kind:9}] YOU: {user[:70]}\n              {p}: {reply}")
            low = reply.lower()
            if kind == "sad":
                check(not LAUGH.search(reply) and not PRAISE.search(reply), f"{p}: no laugh/praise after sad news (opener {op!r})")
            if kind in ("smalltalk", "short", "sad"):
                check(not PRAISE.search(reply), f"{p}: no 'good point/question' after {kind}")
            if kind == "funny" and p in ("friendly", "curious"):
                pass   # laughing is allowed here, not required
            key = " ".join(re.findall(r"[a-z']+", op.lower())[:2])
            check(not (prev and key and key == prev), f"{p}: opener differs from the previous one ({op!r})")
            prev = key
            if p == "formal":
                check(not SINGLISH.search(" ".join(reply.split()[:4])), f"formal: polished opener, no Singlish ({op!r})")
            body = re.sub(r"[.!?…]{2,}", "…", re.sub(r"\[\w+\]", "", reply)[len(op):].lstrip(".…"))   # the opener isn't a sentence; "..." is one mark
            cap = 3 if p in ("busy", "difficult") else 4   # LENGTH (2 or 3 sentences) + 1 for a short fragment ("So, final year.")
            n = len(re.findall(r"[.!?…](\s|$)", body))
            check(n <= cap, f"{p}: still short after the opener ({n} sentences, {len(reply.split())} words)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--claude", action="store_true")
    a = ap.parse_args()
    free_checks()
    if a.claude:
        claude_checks()
    print("\nALL PASS" if not fails else f"\n{fails} FAILED")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
