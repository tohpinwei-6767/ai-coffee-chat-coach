# Demo day checklist (Sat 28 Nov 2026)

Everything here is blocked only on API keys. Do the "before keys" part at home; the "with keys" part takes about ten minutes once a key is in `.env`.

## Before keys (do at home)

- [ ] `git pull` on main, `.venv/bin/pip install -r requirements.txt`, `.venv/bin/python server.py`, open http://localhost:8765 in Chrome. Everything must work in offline demo mode: lobby, lift pitch, rooftop, report.
- [ ] Copy `.env.example` to `.env` (already done on Germaine's Mac). Leave the placeholders until a key arrives.
- [ ] Charge laptops. Bring a mobile hotspot: the venue has no Wi-Fi. The 3D libraries and fonts load from a CDN, so the hotspot is needed even for offline mode.
- [ ] Decide who holds the keys. One person types them into their own `.env`; nobody pastes a key into the group chat.
- [ ] Pick the demo laptop and rehearse the one-minute flow on it: Home, Enter Skyline Tower, elevator pitch (40 s), report.

## With an LLM key (Claude or OpenAI)

1. Open `.env`. For Claude: set `ANTHROPIC_API_KEY=` and keep `LLM_PROVIDER=anthropic`. For OpenAI: set `LLM_PROVIDER=openai`, `OPENAI_API_KEY=` and `OPENAI_MODEL=` (a current model id from the OpenAI docs).
2. Restart the server. The terminal line under "Rapport is running" should say Claude (or OpenAI), not offline.
3. Run one text conversation (Custom practice, sample profile, text mode), end it, open the report. Check: the review has a score, every one of your turns has a label, the coach line reads like a person, no quotes were dropped (the rubric section says how many were dropped).
4. Upload a real LinkedIn PDF on Custom practice. Check the prep card shows questions with source quotes, then run a conversation and confirm the report says which prep questions you used.

## With the ElevenLabs key

Each live voice minute costs about 950 credits on the free plan. Test once, briefly.

1. In `.env` set `ELEVENLABS_API_KEY=`.
2. Create the agents once: `.venv/bin/python setup_agents.py` (writes the agent ids into `.env`). If you change turn-taking later: `.venv/bin/python setup_agents.py --update`.
3. Restart the server. The terminal line under "Rapport is running" should say voice ready.
4. Do one 40-second lift pitch with the mic. Check: the character speaks, you can interrupt, the report has "How you sounded" numbers, and the spoken coach card plays.
5. Optional, uses credits: `.venv/bin/python tools/generate_sfx.py --dry-run`, then without `--dry-run`, for the lift chime and ambience.

## "Hear it in your voice" (the presenter's own cloned voice)

Needs an ElevenLabs plan with Instant Voice Cloning (Starter or above) and a key with Voices read and write.

1. Record 1–3 minutes of the presenter talking (Voice Memos, phone mic, quiet room, the voice they use when networking). Keep the file outside the repo, e.g. on the Desktop.
2. `.venv/bin/python tools/clone_voice.py add ~/Desktop/<file>.m4a --name "<Name> (Rapport demo)"`. It saves `MY_VOICE_ID` in `.env`.
3. Restart the server. Open a report: "Try this instead" in the step panel and "Try these instead" in the breakdown get a "Hear it in your voice" button. Each line costs about 200 credits the first time, then it is cached.
4. **After the event**: `.venv/bin/python tools/clone_voice.py delete`. Only the presenter's own voice, with their consent; never clone anyone else.

**On the demo laptop (or any teammate's).** The clones live in the shared ElevenLabs and Inworld accounts, so a laptop needs only the ids, not new recordings. In its `.env`: the same ElevenLabs and Inworld keys, plus `MY_VOICE_ID=…`, `INWORLD_VOICE_ID=…` and `OWN_VOICE_PROVIDER=inworld` copied from Germaine's. Restart the server and read the banner: it says which voice "Hear it in your voice" will play, or that no clone is set. Leave the "Clone my voice from this call" tick box off unless the person speaking wants their own voice; a call clone always wins over the preset one. **Nobody runs `delete` on either tool until after the event**: the accounts are shared, so a delete removes the voice for everyone.

**Inworld as the second vendor.** With `INWORLD_API_KEY` in `.env`: `.venv/bin/python tools/clone_voice_inworld.py add <take1> <take2>` (first 30 s of each), then `OWN_VOICE_PROVIDER=inworld` and restart. The same button plays the Inworld clone. After the event: `.venv/bin/python tools/clone_voice_inworld.py delete`.

## If something fails on the day

- "Address already in use": `PORT=8766 .venv/bin/python server.py` and open http://localhost:8766.
- Voice connects then dies after a second: `.venv/bin/python setup_agents.py --fix-overrides`.
- Review is slow: the assessment runs on the main model with medium effort; a 6-turn conversation takes about 20 to 40 seconds. Start it while you talk about the receipts, which show instantly.
- No key at all: the whole demo still runs in offline mode. The report shows receipts, moments, homework and the turn labels derived from the interest changes; it just has no score.

## Deploying for the submission link (Render)

The app is one Python server, so it runs on Render's free plan as is. `render.yaml` in the repo describes the service.

1. The repo must be reachable by Render: make it public (Settings, Danger Zone, Change visibility) or have the owner connect GitHub to Render. Nothing secret is in git; `.env` is ignored.
2. On render.com: New, Blueprint, paste the repo URL. Render reads `render.yaml` and asks for the secret values: paste each key and id from your `.env` (Claude, ElevenLabs and the five agent ids, `MY_VOICE_ID`, Inworld key and voice id).
3. Deploy. The first build takes a few minutes. The URL is `https://rapport-….onrender.com`; the page needs https for the microphone, which Render gives.
4. Known limits of the free plan: the service sleeps after 15 minutes idle and the first visitor waits about a minute while it wakes; the disk is wiped on each deploy, so reports do not persist; one instance, so one live voice call at a time is the safe assumption.
5. Check after deploy: open `/api/status` on the URL (voice_ready and own_voice_ready true), then the sample report and the voice button.
