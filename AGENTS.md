# AGENTS.md — rules for AI coding agents (Codex, Claude Code, etc.)

Rapport is an AI networking simulator: the user walks around a 3D office tower (lobby → elevator-pitch lift or
rooftop networking party; a legacy 2D event also exists),
talks (by voice) to AI professionals built from LinkedIn-style profiles, and gets an
evidence-based report scored against the datathon rubric. Read `CODEX_HANDOFF.md`
for the full picture before changing anything.

## Run / check
- Start: `./start.command` (creates `.venv`, installs `requirements.txt`, serves http://localhost:8765).
- Syntax check: `.venv/bin/python -m py_compile server.py setup_agent.py setup_agents.py engine/*.py tools/*.py`
- No API keys = offline demo mode (scripted replies). Everything must keep working in that mode.
- Regenerate the sample report after changing the rubric or validator: `.venv/bin/python tools/make_sample_report.py`

## Non-negotiable product rules
1. **Two separate AIs.** The character (`engine/character.py`, spoken by ElevenLabs) never scores the user.
   The Assessment Engine (`engine/assessment.py`) runs only after a session ends. Don't merge them.
2. **No fabrication.** Characters may only state facts in their profile; missing facts → "I don't know".
   The assessment keeps its code-level safeguards: quotes are verified against the transcript,
   no evidence → "insufficient evidence", the overall score is computed in code from rubric weights.
3. **The rubric is data.** `data/rubric.json` is the team's own rubric (v1); the hackathon publishes no official one.
   Edit criteria, signals and anchors there; never hard-code criteria in code or UI. Don't change weights without the team's approval.
4. **Honest metrics.** Anything not measured is shown as "Not measured" — never estimate and present as fact.
   Don't penalise accent, pitch or speech-recognition errors. Interruptions are judged in context.
5. **Secrets stay server-side.** API keys live only in `.env` (git-ignored) and are used in Python.
   The browser only receives short-lived ElevenLabs conversation tokens.
6. **Label demo data.** Sample/scripted content must always show a visible SAMPLE / SCRIPTED banner.
7. **No hand-holding in event mode.** Don't add timers/hints showing how long a character has; whether a coffee chat is
   accepted is decided in code (`manager._coffee_decision`), not by the model.
8. **Original look.** Inspired by Façade's *mechanics* (free speech, drama manager, moods). Do not copy
   Façade's name in-product, characters, art or layout.

## Conventions
- Backend: Python 3 standard library HTTP server (`server.py`) + `engine/` modules. Dependencies pinned in `requirements.txt`.
- Frontend: plain HTML/CSS/JS in `static/` (no build step). Third-party libs only via pinned CDN URLs in `static/index.html`.
- Claude calls go through `engine/llm.py` (model from `CLAUDE_MODEL`, default `claude-opus-5-5`).
- Character/world content lives in `data/characters.json` — edit data, not code (including each person's 3D `look`).
- 3D: Three.js is imported as an ES module via the importmap in `static/index.html`; `lift3d.js` is a module that uses the
  global app state (`S`, `startConversation`, `finish`) from the classic scripts.
