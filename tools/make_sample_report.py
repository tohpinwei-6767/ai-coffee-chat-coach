"""Builds data/sample_report.json: a hand-written, clearly labelled SAMPLE report
for the scripted demo conversation. It runs through the real Assessment Engine
validator, so every evidence quote is checked against the transcript, and the
"receipts" (questions, follow-ups, homework, interest moments) are counted by the
same code that counts them for real sessions.

Run:  .venv/bin/python tools/make_sample_report.py
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from engine import assessment, profile as profile_mod  # noqa: E402

LINES = [
    ("ai", 0, "Hi. Sorry, I've only got a bit of time today, but go ahead, have a seat."),
    ("user", 5, "Thanks so much for making the time, Sarah. I'm Jun, I'm a second-year finance student at NTU."),
    ("ai", 11, "Nice to meet you, Jun. Finance at NTU, okay. So what can I help you with?"),
    ("user", 16, "I read that you moved from Harbourline Partners back to Meridian. I was curious what made you go from a boutique back to a bigger bank?"),
    ("ai", 25, "Ha, you did your homework. Honestly? At a boutique you do everything yourself, which is great for learning. But I missed working on the bigger cross-border deals, and Meridian offered me a path to VP. It was a hard call, though."),
    ("user", 40, "That makes sense. What did you study before banking, did you do an MBA?"),
    ("ai", 45, "No MBA, actually. I did a BBA in finance at Lakeside. And if you're asking about anything after that, it's not something I've got in my background here, so I won't guess."),
    ("user", 56, "Got it. I'm hoping to break into M&A, maybe through a summer analyst internship."),
    ("ai", 61, "Okay so M&A, that's a good fit with what we do. The summer programme is competitive, and the thing I always…"),
    ("user", 68, "Sorry, can I ask, how would you practise that?"),
    ("ai", 72, "Good question. Pick a deal from the news every week and pitch it to a friend in sixty seconds. Since you're at NTU, find people from the investment club and grill each other."),
    ("user", 83, "That's really helpful. I know you're busy, so I won't keep you. Would it be okay to connect on LinkedIn?"),
    ("ai", 90, "Sure, go ahead. Send me a note about the deal you pitch first. I'd be curious. Good luck, Jun."),
]
transcript = [{"turn": i + 1, "role": r, "t_ms": s * 1000, "text": t, **({"interrupted": True} if i == 8 else {})}
              for i, (r, s, t) in enumerate(LINES)]

# The Conversation Manager counts STUDENT turns: student turn 2 = transcript turn 4, and so on.
STATE = {
    "coffee": "none", "coffee_turn": None,
    "interest_history": [
        {"turn": 0, "value": 4, "reason": "starting level for a busy & reserved person"},
        {"turn": 2, "value": 6, "reason": "asked a specific, researched question about her career move"},
        {"turn": 4, "value": 7, "reason": "shared interest: wants M&A, her field"},
        {"turn": 5, "value": 8, "reason": "focused follow-up question; good listening"},
    ],
}
EVENTS = [
    {"t_ms": 0, "type": "session_started", "speaker": "system", "turn": 0},
    {"t_ms": 16000, "type": "conversation_topic_changed", "speaker": "system", "turn": 4, "text": "her move from a boutique to a bigger bank"},
    {"t_ms": 25000, "type": "interest_changed", "speaker": "system", "turn": 4, "from": 4, "to": 6},
    {"t_ms": 40000, "type": "conversation_topic_changed", "speaker": "system", "turn": 6, "text": "her education"},
    {"t_ms": 56000, "type": "conversation_topic_changed", "speaker": "system", "turn": 8, "text": "Jun's goal: M&A internship"},
    {"t_ms": 61000, "type": "interest_changed", "speaker": "system", "turn": 8, "from": 6, "to": 7},
    {"t_ms": 68000, "type": "user_interrupted_ai", "speaker": "user", "turn": 9},
    {"t_ms": 72000, "type": "interest_changed", "speaker": "system", "turn": 10, "from": 7, "to": 8},
    {"t_ms": 83000, "type": "conversation_topic_changed", "speaker": "system", "turn": 12, "text": "closing"},
    {"t_ms": 95000, "type": "conversation_ended", "speaker": "system", "turn": 13, "text": "user_ended"},
]

RAW = {
    "overall_summary": "You opened with a researched question (turn 4) that lifted Sarah's interest from 4 to 6 and you closed with a clear next step (turn 12). What held the score down is turn 8: you said you want M&A but never said why or what you bring.",
    "what_you_were_asking_for": "Advice on breaking into M&A through a summer analyst internship, plus a LinkedIn connection.",
    "criteria": [
        {"id": "questions", "evidence_status": "sufficient", "score": 78,
         "explanation": "Your opener at turn 4 could only be answered by Sarah and she said \"you did your homework\". The MBA question at turn 6 is answered by her profile (BBA at Lakeside) and cost you one of six turns.",
         "evidence": [{"turn": 4, "quote": "what made you go from a boutique back to a bigger bank", "note": "Specific, researched question."},
                      {"turn": 6, "quote": "did you do an MBA", "note": "Closed question, answerable from the profile."}],
         "improvement": "Replace any question you could look up with one about a decision she made."},
        {"id": "listening", "evidence_status": "sufficient", "score": 70,
         "explanation": "At turn 10 you cut in with a short question about how to practise what she was describing, and her interest went to 8. At turn 6 she had just called the move \"a hard call\" and you changed topic instead of asking why.",
         "evidence": [{"turn": 10, "quote": "how would you practise that", "note": "Follow-up on what she said."},
                      {"turn": 6, "quote": "That makes sense", "note": "Brief acknowledgement, then a topic change."}],
         "improvement": "Reflect one detail back before you move on, such as \"what made it a hard call?\"."},
        {"id": "rapport", "evidence_status": "sufficient", "score": 74,
         "explanation": "You used her name at turn 2 and read that she was busy at turn 12, which suits a reserved person. You spoke 38% of the words, so she had room to talk, but you never found common ground beyond M&A.",
         "evidence": [{"turn": 2, "quote": "Thanks so much for making the time", "note": "Warm opener."},
                      {"turn": 12, "quote": "I know you're busy, so I won't keep you", "note": "Read her time pressure."}],
         "improvement": "Pick one thing from her profile you genuinely care about and say why."},
        {"id": "clarity", "evidence_status": "sufficient", "score": 72,
         "explanation": "Your longest turn was 26 words, which fits a listener who said she had little time. Turn 8 hedged your goal with \"maybe\".",
         "evidence": [{"turn": 8, "quote": "I'm hoping to break into M&A, maybe through a summer analyst internship", "note": "Clear but hedged."}],
         "improvement": "State your goal in one sentence without \"maybe\"."},
        {"id": "self_presentation", "evidence_status": "sufficient", "score": 58,
         "explanation": "Turn 2 gave your name, year and course, and turn 12 asked for a specific next step. Nowhere did you say why M&A or give one proof point, so Sarah ended the chat still not knowing what you bring.",
         "evidence": [{"turn": 2, "quote": "I'm Jun, I'm a second-year finance student at NTU", "note": "Basic introduction."},
                      {"turn": 12, "quote": "Would it be okay to connect on LinkedIn", "note": "Clear next step."}],
         "improvement": "Add one sentence on why M&A and one proof point to your intro."},
    ],
    "character_impression": "I came in distracted, but Jun had clearly looked me up, which I respected. The question about practising pitches was a good one. I still don't really know why Jun wants M&A, but I'd accept the LinkedIn request.",
    "strengths": [{"point": "Opened with a question only Sarah could answer, and she noticed", "turn": 4},
                  {"point": "Interrupted once with a short, relevant question that she welcomed", "turn": 10},
                  {"point": "Closed by naming a specific next step while she was still engaged", "turn": 12}],
    "areas_to_improve": [{"point": "Said what you want without saying why or what you bring", "turn": 8},
                         {"point": "Asked a question the profile already answers", "turn": 6},
                         {"point": "Changed topic right after she called her move \"a hard call\"", "turn": 6}],
    "headline_fix": {
        "turn": 8,
        "problem": "You told Sarah your goal with no reason and no proof, so she had nothing to react to.",
        "try_instead": "I'm aiming for M&A. I led our investment club's case on a regional healthcare deal and loved working out why the buyer paid what it did. Your summer programme is top of my list.",
        "why": "Give her a reason and a proof point and she can picture you on her team, which is what gets a follow-up.",
    },
    "better_responses": [
        {"turn": 6, "suggested": "When you were deciding to go back to Meridian, what made it a hard call?",
         "why": "Build on what she just said and invite a story only she can tell, instead of a fact you could look up."},
    ],
    "next_time": [
        {"tip": "When she asks what you want, give the why in the same breath: \"M&A, because I liked arguing valuation at 2am more than the model itself.\"", "turn": 8},
        {"tip": "Swap the MBA question, which her profile answers, for one only she can: \"What did Harbourline teach you that Meridian couldn't?\"", "turn": 6},
        {"tip": "After she calls the move \"a hard call\", stay on it before changing topic: \"What made it hard, the people or the deals?\"", "turn": 6},
    ],
    "wrong_assumptions": [],
    "coach_line": "Your Harbourline question won her over and she said yes to LinkedIn. You lost points by asking an MBA question her profile answers, and by saying you want M&A without saying why.",
    "turns": [
        {"turn": 2, "label": "good", "note": "You used her name and thanked her for the time, which a busy person notices."},
        {"turn": 4, "label": "brilliant", "note": "Only Sarah could answer this, and she said \"you did your homework\"."},
        {"turn": 6, "label": "miss", "note": "She had just called her move \"a hard call\" and you asked about an MBA her profile already answers."},
        {"turn": 8, "label": "mistake", "note": "You said you want M&A and stopped there, no reason and nothing you have done."},
        {"turn": 10, "label": "good", "note": "A short question about how to practise, and she took it well."},
        {"turn": 12, "label": "good", "note": "You read that she was busy and asked for one specific next step."},
    ],
    "phases": [
        {"id": "opening", "verdict": "good", "note": "name, course, thanked her"},
        {"id": "questions", "verdict": "mixed", "note": "one brilliant, one you could have looked up"},
        {"id": "pitch", "verdict": "bad", "note": "what you want, not why"},
        {"id": "close", "verdict": "good", "note": "asked for LinkedIn, she said yes"},
    ],
}

rubric = assessment.load_rubric()
session_data = {
    "id": "sample", "mode": "coffee", "personality": "busy", "channel": "voice",
    "profile": profile_mod.SAMPLE_PROFILE, "transcript": transcript, "events": EVENTS, "state": STATE,
    "started_at": 0, "ended_at": 95,
    "analytics": {
        "duration_s": 95, "user_turns": 6, "ai_turns": 7, "user_words": 92, "ai_words": 150, "user_word_share": 0.38,
        "user_questions": 4, "interruptions_by_user": 1, "ai_speaking_s": None, "user_speaking_s": None, "avg_response_latency_s": None,
        "interest_trajectory": STATE["interest_history"],
        "notes": ["Sample data: speaking-time metrics are only measured in real voice sessions."],
    },
}
validated = assessment._validate(RAW, rubric, transcript)
assert validated["evidence_dropped"] == 0, f"{validated['evidence_dropped']} sample quotes don't match the transcript"
assert validated["headline_fix"] and validated["headline_fix"]["source"] == "model", "headline fix was rejected"
assert validated["slop_removed"] == 0, f"{validated['slop_removed']} sample sentences were flagged as generic; rewrite them"
assert [t["label"] for t in validated["turns"]] == ["good", "brilliant", "miss", "mistake", "good", "good"], validated["turns"]
assert [p["id"] for p in validated["phases"]] == ["opening", "questions", "pitch", "close"], validated["phases"]
assert validated["headline_fix"]["turn"] == 8 and validated["headline_fix"]["try_instead"], "the retry target should be the mistake at turn 8"
assert validated["coach_line"], "coach line missing"
base = assessment._base(session_data, rubric)
base["previous"] = None     # the sample never compares against a real session
report = {**base, "generated_at": time.time(), "is_sample": True, "status": "ok", **validated}
out = assessment.SAMPLE_REPORT_FILE
out.write_text(json.dumps(report, indent=2, ensure_ascii=False))
rc = report["receipts"]
print(f"Wrote {out.name}: overall {report['overall_score']} ({report['overall_band']}), all evidence quotes verified.")
print(f"  receipts: {rc['questions']} questions ({rc['open_questions']} open, {rc['follow_up_questions']} follow-ups), "
      f"homework {rc['homework']['used']}/{rc['homework']['total']}, {len(rc['moments'])} interest moments, "
      f"name used: {rc['used_their_name']}, next step: {rc['asked_next_step']}")
