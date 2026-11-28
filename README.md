# AI Coffee Chat Coach  (codename: Rapport)

**AI Voice Hackathon · 28 Nov 2026 · Track 2: ElevenLabs**

**Live demo: https://ai-networking-coach.onrender.com/** (free hosting: the first visit after a quiet spell takes about a minute to wake up; use Chrome and allow the microphone for the voice conversations)

Practise networking out loud with an AI that plays the person you're about to meet. It's a practice persona built only
from a LinkedIn-style profile plus a personality; it never clones a real person or their voice. Try an **elevator pitch**
in a lift, or work the room at a **rooftop networking party** and land a **coffee chat**. Afterwards, a separate AI reviews
the conversation with quotes as evidence.

> **New to the project? Read [`HANDOVER.md`](HANDOVER.md) first.** It covers what's built, what isn't, the architecture,
> every prompt, known gaps, and the task split.
> AI coding assistants: read [`AGENTS.md`](AGENTS.md) for the project rules.

## ▶ Play the latest demo (5 minutes, no API keys needed)

First accept the GitHub invite for this repo (check your email or github.com/notifications), otherwise step 1 says
"repository not found". Then, in Terminal:

```bash
# 1. download the project
gh repo clone tohpinwei-6767/ai-coffee-chat-coach
cd ai-coffee-chat-coach

# 2. install (once)
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt

# 3. start the game
.venv/bin/python server.py
```

Open **http://localhost:8765** in **Chrome**.
- Keep that Terminal window open while you play. To stop the game, click into it and press **Ctrl + C**.
- Need to run another command meanwhile? Open a new Terminal window (⌘N); don't type into the running one.
- **"Address already in use"?** Something else is using the port. Run `PORT=8766 .venv/bin/python server.py` and open
  **http://localhost:8766** instead.
- **Getting updates later:** in the `ai-coffee-chat-coach` folder run `git pull`, then start the game again (step 3).
- Without keys it runs in **offline demo mode**: everything works, but people's replies are scripted placeholders.

**Controls:** WASD to walk · two-finger swipe or drag to look · aim with the centre dot and press **E** to use things ·
**X** for the phone. Left lift = elevator pitch, right lift = rooftop networking party. On the roof you can talk to
people, ask for a coffee chat or an introduction to someone they know, get a drink or food, sit down, and recycle.

## Status (27 Nov 2026)
- Works end to end in **offline demo mode** (no keys): 3D lobby → elevator-pitch lift / rooftop party → conversation (text) → report.
- The **real ElevenLabs voice** and **real Claude** code paths are written but **not yet tested with real keys**.
- The review scores against the team's own rubric, `data/rubric.json` (v1, equal weights). Change weights only with the team's agreement.
- Demo-day steps for when the keys arrive: [`docs/DEMO_DAY_CHECKLIST.md`](docs/DEMO_DAY_CHECKLIST.md).

## ElevenLabs features (branch `marcus/elevenlabs-showcase`, NOT LIVE-TESTED unless noted)
| Feature | What it does | Turn it on |
|---|---|---|
| **LLM switch** | `LLM_PROVIDER=anthropic` (default) or `openai` runs the Conversation Manager, text replies and review. With only an ElevenLabs key you get **voice live, manager offline** (banner shown). | `.env` |
| **Expressive tags** | Eleven v4 Turbo performs `[laughs]`, `[sighs]`, `[whispers]`, `[slow]` and `[excited]`. Each personality has its own set (`character.py`), stage directions hint at one by interest, and captions show them as labels. | on in voice mode |
| **Turn-taking per personality** | One agent per personality: busy and difficult are *eager*, friendly is *patient*, plus short fillers ("Mm."). Calls can last up to 20 minutes. | `setup_agents.py` |
| **Spoken report card** | A coach voice (ElevenLabs TTS) reads the top takeaways and one fix, built in code from the evidence-checked report. No voice cloning. | Play button on the report |
| **ElevenLabs second opinion** | ElevenLabs' post-call analysis (criteria in `data/elevenlabs_analysis.json`), shown separately and **never used for the score**. | automatic for voice calls |
| **How you sounded** | ElevenLabs Scribe on your mic only: pace, filler words, hesitations. The audio isn't stored, and accent is never judged. | automatic for voice calls |
| **Sound effects** | Lift chime, doors and ambience loops, generated once into `static/sfx/`. The app stays silent without them. | `tools/generate_sfx.py` (uses credits) |

Setup order with an ElevenLabs key: `setup_agents.py` (or `setup_agent.py` for a single shared agent), then optionally `tools/generate_sfx.py --dry-run` followed by a real run. Re-run the agent setup with `--force` after changing `engine/voice.py` turn profiles or `data/elevenlabs_analysis.json`.

## Review and profiles (Germaine)
- **Custom practice**: upload a LinkedIn PDF ("Save to PDF" on LinkedIn) or paste profile text. The extractor reads the PDF in code (works offline) and, with a key, adds talking points and a **prep card** of questions only that person can answer, each tied to a quote from the document.
- **Report**: built like a chess game review. Every line you said gets a label (brilliant, great, good, miss, mistake, blunder) and a one-line note, the character's interest is the graph, and you can step through your turns. **Receipts** (questions, follow-ups, your share of the words, name use, next step, silences, topic changes, profile facts you used) are counted in code and show even without a key. Group chats: who was there, who said what, and whether you included everyone.
- Everything the model writes is checked in code: quotes must exist in the transcript, tips must point at a turn, generic sentences are deleted.

**Hear it in your voice.** With the presenter's own Instant Voice Clone (`tools/clone_voice.py add <recording>`, their consent, deleted after the event with `delete`), the report's suggested lines get a "Hear it in your voice" button: the stronger version of your weak line, in your own voice. Only lines already in the saved report can be spoken; nothing is faked when no clone exists.

## Requirements
- **Python 3.10+** (check with `python3 --version`)
- A modern browser (**Chrome** recommended) and an internet connection (3D and voice libraries load from a CDN)
- Optional, for real AI: an **Anthropic** API key and an **ElevenLabs** API key (see below)

## Setup

```bash
# 1. get the code
gh repo clone tohpinwei-6767/ai-coffee-chat-coach
cd ai-coffee-chat-coach

# 2. install dependencies into a private virtual environment
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip install -r requirements.txt

# 3. create your own .env from the template
cp .env.example .env                             # Windows: copy .env.example .env
```

Open `.env` and replace the placeholders with **your own** keys:

| Variable | What it's for |
|---|---|
| `ANTHROPIC_API_KEY` | Claude: persona text replies, Conversation Manager, profile extraction, end-of-session review |
| `ELEVENLABS_API_KEY` | ElevenLabs: real-time voice (speech-to-text, interruptions, text-to-speech) |
| `ELEVENLABS_AGENT_ID` | Filled in automatically by `setup_agent.py` (below) |
| `CLAUDE_MODEL`, `VOICE_LLM`, `PORT` | Optional overrides (see comments in `.env.example`) |
| `VOICE_LLM` | LLM the ElevenLabs agents speak with. Default `claude-opus-4-7`; `claude-sonnet-5` is the cheaper fallback. Apply with `setup_agents.py --update` |

Leaving the placeholders is fine: the app runs in **offline demo mode** with scripted replies.

If you're using voice, create the ElevenLabs agent once (this writes `ELEVENLABS_AGENT_ID` into your `.env`):

```bash
.venv/bin/python setup_agent.py
```

> Never commit `.env` and never paste keys into the group chat. `.env` is already in `.gitignore`.

## Run locally

**Deploy a free demo:** follow [`docs/RENDER.md`](docs/RENDER.md). The repo includes a Render Blueprint;
add your existing keys in Render's dashboard. Free hosting does not retain generated reports after restarts or redeploys.

**Optional voice navigation (3D lobby and rooftop):** hold **M** to enable the navigation microphone,
then allow microphone access. Release **M** to close the microphone and submit the recorded instruction. Walking continues hands-free.
The compact indicator appears only in the rooftop networking area: green while M is held in a navigable scene, red otherwise; it is not a toggle. Say "forward", "back", "step left", "step right", "turn left",
"turn right", "turn around", or "stop". Steps move about one metre, turns rotate 45 degrees
(turn around: 180). WASD and arrows always work and cancel voice movement immediately.
Voice navigation pauses during conversations, panels, seating, lift travel and when the tab loses focus.
Hold M only while speaking. Press M again or use WASD to cancel a submitted request or walk. After a conversation or loss of focus,
release and hold M again to listen; the microphone never restarts on its own. Headphones reduce
pickup of ambient character speech. This uses ElevenLabs speech-to-text credits and needs
`ELEVENLABS_API_KEY` with Speech to Text access, but no new agent or LLM key. The held recording is uploaded on release
for transcription and is not saved by this app. No key/microphone: use the existing keyboard controls.
When the rooftop lift opens, a small “Hold M for voice navigation” prompt appears until the first M press.
On release, ElevenLabs streams "Processing your instruction", followed by "Moving toward…" once a
route is confirmed. Ambient audio ducks during the announcement. M, WASD and conversation starts
interrupt it; failed or cancelled requests never announce a successful destination. This uses Text to
Speech access on the same key; optionally set `NAVIGATION_VOICE_ID` (otherwise the coach/account voice).
If speech playback fails, navigation still works with text feedback in the dropdown.
Use localhost or HTTPS for browser microphone access.
Hover over the small indicator for bullet-point instructions, or click its dropdown arrow to keep
them open. Click again, click outside, or press Escape to close. Opening help does not activate the mic.

**Natural destinations:** with a configured Claude or OpenAI backend, describe a destination you
can see: "I'd like some food", "walk toward the bar", "join the two people talking in front", or
"let's approach Sarah". The LLM interprets the request against current scene targets (including
group sizes and screen positions), and can only choose one of their IDs. It receives scene metadata,
not screenshots. JavaScript plans a collision-checked route and stops nearby; items aren't consumed
automatically. Unclear/unavailable targets prompt clarification. Stop, WASD, conversations, panels,
scene changes, pressing M again and loss of focus cancel routes and outstanding AI requests. Short movement commands
continue working without a backend LLM key. Destination requests use the configured per-turn model
(`CLAUDE_FAST_MODEL` / `OPENAI_FAST_MODEL`, falling back to the main model).

Voice-navigation regression checks: with an **offline** server on port 8770 and Playwright installed,
run `node tools/test_voice_navigation.cjs` (or set `PLAYWRIGHT_MODULE` to its module path).
The suite uses Chrome, a fake microphone and simulated speech-to-text and LLM responses; it does not test live
speech recognition or spend API credits. Use `TEST_BASE_URL` to select another offline server.
Set `TEST_PROCEDURAL=1` to exercise the built-in procedural asset fallback without downloading
external furniture/textures and avatar models; movement and collision geometry are unchanged.

```bash
.venv/bin/python server.py          # Windows: .venv\Scripts\python server.py
```

Open **http://localhost:8765**. On macOS you can also double-click `start.command`, which does setup and run in one go.

The top bar shows **Claude connected / Offline demo** and **Voice ready / Voice not set up**.

**Try it:**
1. Click **Skyline Tower · 3D**. Walk with **WASD**, look by **two-finger swipe or drag**, aim and press **E**, and press **X** for the phone.
2. **Left** lift button = elevator pitch; **right** lift button = rooftop networking party.
3. **▶ Watch a 90-second demo** plays a scripted example with no setup.

To stop the server, press **Ctrl + C** in the terminal.

## Check your changes
There are no automated tests yet. Before pushing:

```bash
.venv/bin/python -m py_compile server.py setup_agent.py setup_agents.py engine/*.py tools/*.py
```

Then start the server, click through what you changed, and keep the browser console open (no red errors).

## Working together
- Work on your own branch, e.g. `marcus/<feature>`, and open a pull request into `main`. Don't push straight to `main`.
- Stick to the file ownership in `HANDOVER.md` §11 to avoid merge conflicts.

## Project layout (short)
```
server.py            local web server + JSON API (holds the keys)
engine/              persona prompt, Conversation Manager, sessions, review, ElevenLabs, Claude wrapper
static/              the web app (plain HTML/CSS/JS; Three.js 3D world)
data/                characters, the rubric, sample report
tools/               helper scripts
docs/                early planning notes
```

## Rough costs
- ElevenLabs: the free plan has 15 agent minutes/month; Starter is US$6/month for 75 minutes; extra minutes are US$0.08 each. The persona's LLM is billed on top.
- Claude: about 1–2 US cents per user turn; a review is a few cents more.
