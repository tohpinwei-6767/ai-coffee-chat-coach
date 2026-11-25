"""Builds data/sample_report.json: a hand-written, clearly labelled SAMPLE report
for the scripted demo conversation. It runs through the real Assessment Engine
validator, so every evidence quote is checked against the transcript.

Run:  .venv/bin/python tools/make_sample_report.py
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from engine import assessment  # noqa: E402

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

RAW = {
    "overall_summary": "A short but well-handled conversation with a busy professional: Jun opened with a researched question that clearly raised Sarah's engagement and closed politely with a next step. The weakest area was self-presentation — Jun never explained why M&A or what they bring.",
    "criteria": [
        {"id": "questions", "evidence_status": "sufficient", "score": 80,
         "explanation": "The opening question was specific and showed preparation; the follow-up on how to practise was relevant and practical. The MBA question was answerable from basic research and used up limited time.",
         "evidence": [{"turn": 4, "quote": "what made you go from a boutique back to a bigger bank", "note": "Specific, researched question."},
                      {"turn": 6, "quote": "did you do an MBA", "note": "Closed question with low value."}],
         "improvement": "Replace easily-researched questions with ones only she can answer, e.g. what she looks for in interns."},
        {"id": "listening", "evidence_status": "sufficient", "score": 72,
         "explanation": "Jun built on Sarah's advice with a follow-up and acknowledged her time pressure, but didn't respond to her point about the hard career decision before switching topic.",
         "evidence": [{"turn": 10, "quote": "how would you practise that", "note": "Follow-up on what she said."},
                      {"turn": 6, "quote": "That makes sense", "note": "Brief acknowledgement, then a topic change."}],
         "improvement": "Reflect one detail back before moving on (\"Cross-border deals sound like a big draw — what made it a hard call?\")."},
        {"id": "rapport", "evidence_status": "sufficient", "score": 75,
         "explanation": "Thanking her for her time, recognising she was busy, and the well-researched opener built goodwill with a reserved character. Little personal common ground was explored.",
         "evidence": [{"turn": 2, "quote": "Thanks so much for making the time", "note": "Warm opener."},
                      {"turn": 12, "quote": "I know you're busy, so I won't keep you", "note": "Respected her time."}],
         "improvement": "Find one point of genuine common ground (e.g. a deal or sector you both find interesting)."},
        {"id": "clarity", "evidence_status": "sufficient", "score": 74,
         "explanation": "Lines were concise and easy to follow, suited to a busy listener. Goals were stated briefly but without specifics.",
         "evidence": [{"turn": 8, "quote": "I'm hoping to break into M&A, maybe through a summer analyst internship", "note": "Clear but hedged (\"maybe\")."}],
         "improvement": "State goals with conviction and one concrete reason."},
        {"id": "self_presentation", "evidence_status": "sufficient", "score": 60,
         "explanation": "Jun introduced their name, year and course, and closed with a clear next step, but never explained their motivation for M&A or any relevant experience.",
         "evidence": [{"turn": 2, "quote": "I'm Jun, I'm a second-year finance student at NTU", "note": "Basic introduction."},
                      {"turn": 12, "quote": "Would it be okay to connect on LinkedIn", "note": "Clear next step."}],
         "improvement": "Add a one-line 'why' and one proof point (a course project, club, or internship)."},
    ],
    "focus_areas": {
        "quality_of_questions": "Strong opener based on her career history; one low-value MBA question.",
        "active_listening": "Good follow-up on practising pitches; missed a chance to explore why her move was 'a hard call'.",
        "rapport": "Polite and respectful of her time — effective with a busy, reserved character.",
        "clarity": "Concise, suitable for a time-pressed conversation.",
        "self_presentation": "Name and course only — no motivation or evidence of interest in M&A.",
    },
    "conversation_flow": "Balanced turn-taking (Jun ~38% of words). The one interruption at turn 10 was a short, relevant clarifying question and Sarah engaged positively, so it is not counted against Jun.",
    "character_impression": "I came in distracted, but Jun had clearly looked me up, which I respected. The question about practising pitches was a good one. I still don't really know why Jun wants M&A — but I'd accept the LinkedIn request.",
    "strengths": [{"point": "Researched, specific opening question", "turn": 4},
                  {"point": "Relevant clarifying interruption that kept the conversation useful", "turn": 10},
                  {"point": "Respectful close with a clear next step", "turn": 12}],
    "areas_to_improve": [{"point": "Explain your motivation and experience, not just your course", "turn": 8},
                         {"point": "Avoid questions you could answer from the profile", "turn": 6},
                         {"point": "Reflect back details before changing topic", "turn": 6}],
    "better_responses": [
        {"turn": 8, "suggested": "I'm aiming for M&A — I led our investment club's case on a regional healthcare deal and loved working out why the buyer paid what it did. Your summer programme is top of my list.",
         "why": "Adds a reason and a proof point, which gives Sarah something to react to and remember."},
        {"turn": 6, "suggested": "When you were deciding to go back to Meridian, what made it a hard call?",
         "why": "Builds on what she just said and invites a story only she can tell, instead of a fact you could look up."},
    ],
    "recommendations": [
        "Prepare a 20-second intro: who you are, why this field, one proof point.",
        "For each person, plan one question that only they can answer.",
        "Before changing topic, reflect one detail back to show you listened.",
        "Keep your close as clean as here — ask for a specific next step.",
    ],
}

rubric = assessment.load_rubric()
validated = assessment._validate(RAW, rubric, transcript)
assert validated["evidence_dropped"] == 0, f"{validated['evidence_dropped']} sample quotes don't match the transcript"
report = {
    "session_id": "sample", "generated_at": time.time(), "is_sample": True, "status": "ok",
    "rubric": {"name": rubric["name"], "is_placeholder": rubric.get("is_placeholder", False), "source": rubric.get("source", "")},
    "mode": "coffee", "personality": "busy", "channel": "voice",
    "character": {"name": "Sarah Lim", "title": "Vice President, Investment Banking", "company": "Meridian Capital Asia"},
    "analytics": {
        "duration_s": 95, "user_turns": 6, "ai_turns": 7, "user_words": 92, "ai_words": 150, "user_word_share": 0.38,
        "user_questions": 4, "interruptions_by_user": 1, "ai_speaking_s": None, "user_speaking_s": None, "avg_response_latency_s": None,
        "interest_trajectory": [
            {"turn": 0, "value": 4, "reason": "Starting level for a busy & reserved person"},
            {"turn": 2, "value": 6, "reason": "Asked a specific, researched question about her career move"},
            {"turn": 4, "value": 7, "reason": "Shared interest: wants M&A, her field"},
            {"turn": 5, "value": 8, "reason": "Focused follow-up question; good listening"},
        ],
        "notes": ["Sample data: speaking-time metrics are only measured in real voice sessions."],
    },
    "transcript": transcript,
    **validated,
}
out = assessment.SAMPLE_REPORT_FILE
out.write_text(json.dumps(report, indent=2, ensure_ascii=False))
print(f"Wrote {out.name}: overall {report['overall_score']} ({report['overall_band']}), all evidence quotes verified.")
