# AI Networking Simulator ("Rapport") — Project Progress

_Last updated: 24 Nov 2026_

**Full technical handoff: `rapport/CODEX_HANDOFF.md`. Rules for AI coding agents: `rapport/AGENTS.md`.**

## Decisions
- 24 Nov: No existing Versad project, so we're starting fresh. Lovable is paused (free credits ran out).
- 24 Nov: The demo must be built before the hackathon. On the day the team will have Lovable, Codex and ElevenLabs credits.
- Backend is Python (already installed on the Mac). Frontend is plain HTML/JS with Phaser 3.90 for the 2D world. No build step.

## Built and tested (offline mode)
- Dashboard: event, guest list, recent sessions, sample report, demo button
- 2D event world: walk with keys or by clicking, overheard lines, press E to talk, "met" mood rings
- 5 fictional characters in `data/characters.json`
- Custom practice: upload PDF/Word/txt or paste text, edit the profile
- Live conversation screen: voice orb, timer, interruption indicator, captions, Director view
- Conversation Manager (drama manager) and event recording
- Assessment Engine with anti-fabrication checks, plus a placeholder rubric
- Report screen with all 14 items from the brief
- Scripted 90-second demo, ending on the sample report

- **3D Elevator Pitch (25 Nov):** first-person lobby → call the lift → someone inside → you speak first → 2-min ride → they hold the door or leave → report

- **Rooftop networking party (25 Nov):** Christmas lobby; right lift → rooftop with 4 guests chatting in pairs (spoken + bubbles); personality-based time budgets; ask for a coffee chat → café corner; goodbyes; report

## Not yet verified (needs keys)
- Real voice with ElevenLabs, including interruptions
- Real Claude for the Conversation Manager, extraction and assessment

## Blockers / needed from the team
- **Official datathon rubric** (placeholder in use)
- Confirm the hackathon allows pre-built code
- Keys on the day: ElevenLabs and Claude
- Project moved to Desktop/Rapport and put in a private GitHub repo (25 Nov).
