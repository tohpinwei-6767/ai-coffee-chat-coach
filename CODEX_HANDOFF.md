# Rapport — handoff for hackathon day

> Latest: 3D Skyline Tower (Christmas lobby, elevator-pitch lift, rooftop networking party). See sections 2b and 2c.

_Prepared 24 Nov 2026. Everything below was built and tested in **offline demo mode** (no API keys)._

## 1. What it is (30 seconds)
A Façade-inspired networking simulator. You walk around a 2D rooftop networking event, approach
one of five AI professionals, and **talk to them by voice**. Each has a profile-based background and a
personality; a hidden **Conversation Manager** (our "drama manager") tracks topic, phase, the person's
interest (1–10) and what you've told them, and quietly steers their next reply. After the chat, a
separate **Assessment Engine** scores you against the rubric with verified quotes as evidence.

User journey: **Dashboard → Event world → walk up, press E → voice conversation → Report → back to the event.**

## 2. Status

| Area | Status | Where |
|---|---|---|
| Dashboard (start screen, guest list, recent sessions) | ✅ Built, tested | `static/dashboard.js` |
| 2D event world (walk, click-to-move, overheard lines, talk prompt, "met" moods) | ✅ Built, tested | `static/world.js` |
| Custom practice (upload PDF/Word/txt, paste, edit profile) | ✅ Built, tested | `static/app.js`, `engine/documents.py`, `engine/profile.py` |
| 5 fictional characters | ✅ | `data/characters.json` |
| Character engine (AI 1) | ✅ Built | `engine/character.py` |
| Conversation Manager | ✅ Built; real-AI path **untested** | `engine/manager.py` |
| Real-time voice + barge-in (ElevenLabs Agents) | ✅ Written; **never run with a real key** | `engine/voice.py`, `static/app.js` (`startVoice`) |
| Event log + analytics | ✅ Tested | `engine/session.py` |
| Assessment Engine (AI 2) | ✅ Built; anti-fabrication checks tested; real-AI path **untested** | `engine/assessment.py` |
| Report screen (all 14 report items) | ✅ Tested with sample data | `static/report.js` |
| Scripted 90-second demo (Mac voices, no keys) | ✅ Tested | `static/demo.js` |
| **3D elevator pitch** (lobby → lift → ride → arrival) | ✅ Built, tested in text mode; mouse-look needs a real mouse (not automatable) | `static/lift3d.js`, `static/humans3d.js` |
| Official rubric | ❌ **Missing** — placeholder in use | `data/rubric.json` |

## 2b. 3D Elevator Pitch (added 25 Nov) — `static/lift3d.js`, `static/humans3d.js`
First-person 3D (Three.js 0.186.1 via importmap, pinned CDN). Clean low-poly look, everything drawn in code.
- **Lobby:** WASD + mouse look (click to lock pointer, Esc frees). Reception desk with receptionist (turns head to you),
  sofas, plants, glass facade + skyline, two background walkers on loops, "SKYLINE TOWER" sign.
- **Lift:** walk to the call button → `E` → display counts down 12→G → ding → doors open → a random one of the
  5 characters is inside on their phone (appearance from `look` in `data/characters.json`).
- **Boarding:** step in → doors close → view turns to their face → start panel (voice/text). **The user must speak first**
  (backend mode `lift`, empty first message = ElevenLabs agent waits).
- **Ride = pitch:** 120 s; floor counter climbs to their floor. The 3D view moves into the live screen (`#stage3d`), so
  captions, Director view, end button etc. all still work.
- **Body language (no facial emotion yet):** talking hand gestures while they speak; head turns to you while you talk;
  phone out when bored/idle (interest ≤ 4), away when engaged; glances up when you enter.
- **Arrival:** doors open on an office floor showing their company + level. Interest ≥ 7 → they step out and **hold the
  door**; otherwise they walk off on their phone. Then the report (back button returns to the lobby with a new person).
- **Looking around:** two-finger touchpad swipe / mouse wheel, click-and-drag, or click for pointer-lock mouse-look.
  Inside the lift your look is an offset on top of facing the person and drifts back after 2.5 s idle (`applyLook`).
- **Panoramic lift:** glass back wall; a procedural city (`buildCity`) sinks as the floor counter climbs.
- **Text mode is the default for now**, with "Read replies aloud" (browser speech synthesis, gender-matched voice).
  Sending a message while they're talking interrupts them (logged as `user_interrupted_ai`, line cut + `/correct`).
- **In-game phone (X key or 📱 button):** "In the office today" — the 5 practice people with a face portrait
  (rendered from each 3D model), position, school and hobbies (`profile.hobbies`, which the AI also knows).
  Opening/closing it during a pitch is logged (`user_checked_phone` / `user_put_phone_away`).
  Planned next: the phone shows only who is actually in the lift / upstairs; a "fake LinkedIn" research mode.
- Test helpers: `Lift3D._debug()`, `_phone()`, `_teleport(x,z,yaw)`, `_press(code)`, `_look(dx,dy)`, `_city()`.
- **Later (agreed with the team):** choose the lift person = the user's own LinkedIn contact or "random" with a fake
  LinkedIn on a fake phone to practise researching; coffee chat in 3D; facial emotions.

## 2c. Skyline Tower: Christmas lobby + rooftop networking party (added 25 Nov)
Files: `static/lift3d.js` (main 3D + state machine), `static/rooftop3d.js` (party layout), `static/crowd3d.js`
(chatting pairs), `static/decor3d.js` (tree, wreaths, garlands, snow, skyline), `static/humans3d.js` (+ sitting pose).
- **Lobby:** Christmas tree, wreaths, garlands with twinkling lights, hanging baubles, "Season's Greetings", snow outside.
  Call panel has TWO buttons (raycast from the crosshair): **left = "E · Elevator pitch"** (left lift, unchanged flow),
  **right = "E · Networking session"** (right lift → rooftop).
- **Rooftop ("Skyline Networking Night"):** dusk sky, skyline far below, bar + bartender, café corner, lounge + fire pit,
  tree, heaters, string lights, snow. The **4 characters not in the left lift** stand in two pairs and chat using
  pre-written exchanges (`crowd3d.js`) — spoken aloud with browser voices for the nearest pair (louder when closer) +
  speech bubbles. Walk within ~3 m and the pair stops and looks at you. `E · Talk to <name>` opens the panel.
- **Conversation mode `event`:** no chat-type menu, no countdown — only an elapsed ⏱. Each personality has a hidden time
  budget (`manager.EVENT_BUDGET_S`) that moves with interest (±20 s per step). Busy people say early they can't stay.
  Near the end the character is told to wrap up; at the end the client polls `/time` → `leave` → (text mode) `/nudge`
  makes them say goodbye → they walk off → report.
- **Coffee chat:** only if the user asks. The Conversation Manager flags `user_asked_coffee_chat`; **code** decides
  (`_coffee_decision`): interest ≥ personality threshold (`COFFEE_MIN_INTEREST`), not in the first 2 turns, time left.
  Accepted → fade to the café corner, both seated, budget becomes ~15 min. Declined → polite no / offer LinkedIn.
  The assessment prompt is told whether/when they asked and the outcome.
- Characters know what they said earlier tonight (`ambient_lines` → `said_tonight` in the event prompt), so overheard
  lines can be used as conversation hooks.
- Test helpers: `Lift3D._goRoof()`, `_crowd()`.

## 3. How it fits together
```
Browser (static/)                         Python server (server.py, localhost:8765)
 ├ dashboard.js  ── GET /api/sessions ──▶  assessment.list_sessions
 ├ world.js (Phaser 3.90, CDN)
 ├ app.js ─ POST /api/session/start ─────▶ session.create → character.build_system_prompt
 │   │        ◀── ElevenLabs token + prompt overrides (key never leaves server)
 │   ├─ ElevenLabs Agents (WebRTC): STT, turn-taking, barge-in, TTS, character LLM
 │   ├─ POST /api/session/<id>/line (each user turn) → manager.update → stage direction
 │   │        ──▶ conversation.sendContextualUpdate(stage direction)
 │   ├─ POST /api/session/<id>/event (speaking, interruptions, mute…)
 │   └─ POST /api/session/<id>/end → data/sessions/<id>.json
 └ report.js ── POST /api/report/<id> ───▶ assessment.report_for → Claude (once) → data/reports/<id>.json
```
Other endpoints: `GET /api/status`, `/api/characters`, `/api/voices`, `/api/rubric`, `/api/sample-profile`;
`POST /api/profile/extract`, `/api/profile/upload`, `/api/session/<id>/text` (text mode), `/correct`, `/time`.

**Interruption handling:** ElevenLabs stops the AI's audio instantly when the user talks (barge-in). We log
`user_interrupted_ai`, replace the AI's transcript line with what it actually said (`onAgentResponseCorrection`),
and ignore stage directions for an older turn if the user has already spoken again (`userTurnSeq`).

## 4. Keys and accounts needed on the day
| Env var (in `.env`) | Get it from | Notes |
|---|---|---|
| `ELEVENLABS_API_KEY` | elevenlabs.io → profile → API Keys | Permissions: Agents (write), Voices (read), Text to Speech |
| `ELEVENLABS_AGENT_ID` | run `.venv/bin/python setup_agent.py` | Creates the agent with prompt/voice overrides enabled |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API keys | Needed for Conversation Manager (real), profile extraction, Assessment Engine |
Optional: `CLAUDE_MODEL` (default `claude-opus-5-5`), `VOICE_LLM` (the LLM ElevenLabs uses for the character, default `claude-sonnet-5-5`).

## 5. Day-of checklist (in order)
1. Put keys in `.env`, run `setup_agent.py`, restart. Top bar should say **Claude connected · Voice ready**.
2. **Voice smoke test** (most important): talk to Sarah with headphones. Check: she answers in voice; interrupt her mid-sentence — she stops; Director view updates; report generates.
3. Paste the **official rubric** into `data/rubric.json` (keep the structure; `is_placeholder: false`), then run `tools/make_sample_report.py` (update its hand-written scores/criteria ids to match the new rubric first).
4. Pick voices per character (dashboard voice list, or add `voice_id` handling in `data/characters.json`).
5. Tune character realism from real conversations (prompts in `engine/character.py`, director in `engine/manager.py`).
6. Record a backup demo video.

## 6. Ready-to-paste prompts for Codex
> Read AGENTS.md and CODEX_HANDOFF.md first. Then: …

- **Rubric:** "Here is the official datathon rubric: <paste>. Convert it into data/rubric.json using the existing structure (criteria id/name/weight/description, bands, scale). Set is_placeholder to false. Update tools/make_sample_report.py so its criteria ids match, run it, and make sure the report screen renders the new criteria."
- **Voice debugging:** "Voice mode fails with <error from the browser console / terminal>. The flow is in static/app.js startVoice() and engine/voice.py. Fix it without exposing the API key to the browser."
- **Per-character voices:** "Add an optional voice_id field per character in data/characters.json and use it in world.js openPanel() before falling back to voiceFor()."
- **Polish the world:** "Improve the 2D art in static/world.js (still drawn in code or with CC0 assets we add to static/assets/), keep the same mechanics and keep the original look (not Façade's)."
- **Lovable restyle (optional):** design screens in Lovable, then port the CSS/markup into static/ — keep element ids that the JS uses.

## 7. Known limitations / risks
- Real Claude + ElevenLabs paths are untested (no keys during prep). Expect small fixes on the day.
- The free ElevenLabs plan has 15 voice minutes/month; the character's LLM is billed by ElevenLabs on top. Use Elevator Pitch (2 min) for rehearsals.
- Live sessions are kept in server memory; restarting the server mid-conversation loses that live session (saved files stay).
- Speaking-time and response-latency metrics come from voice-activity events — only available in voice mode.
- The world needs internet for the Phaser and ElevenLabs CDN scripts and the Inter font.
- Text mode is for testing; the real demo is voice.
