# AI Coffee Chat Coach  (codename: Rapport)

**AI Voice Hackathon · 28 Nov 2026 · Track 2: ElevenLabs**

Practise networking out loud with an AI that plays the person you're about to meet. It's a practice persona built only
from a LinkedIn-style profile plus a personality; it never clones a real person or their voice. Try an **elevator pitch**
in a lift, or work the room at a **rooftop networking party** and land a **coffee chat**. Afterwards, a separate AI reviews
the conversation with quotes as evidence.

> **New to the project? Read [`HANDOVER.md`](HANDOVER.md) first.** It covers what's built, what isn't, the architecture,
> every prompt, known gaps, and the task split.
> AI coding assistants: read [`AGENTS.md`](AGENTS.md) for the project rules.

## Status (25 Nov 2026)
- Works end to end in **offline demo mode** (no keys): 3D lobby → elevator-pitch lift / rooftop party → conversation (text) → report.
- The **real ElevenLabs voice** and **real Claude** code paths are written but **not yet tested with real keys**.
- The review uses a **placeholder rubric** (`data/rubric.json`).

## Requirements
- **Python 3.10+** (check with `python3 --version`)
- A modern browser (**Chrome** recommended) and an internet connection (3D and voice libraries load from a CDN)
- Optional, for real AI: an **Anthropic** API key and an **ElevenLabs** API key (see below)

## Setup

```bash
# 1. get the code
gh repo clone <owner>/<repo>
cd <repo>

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

Leaving the placeholders is fine: the app runs in **offline demo mode** with scripted replies.

If you're using voice, create the ElevenLabs agent once (this writes `ELEVENLABS_AGENT_ID` into your `.env`):

```bash
.venv/bin/python setup_agent.py
```

> Never commit `.env` and never paste keys into the group chat. `.env` is already in `.gitignore`.

## Run locally

```bash
.venv/bin/python server.py          # Windows: .venv\Scripts\python server.py
```

Open **http://localhost:8765**. On macOS you can also double-click `start.command`, which does setup and run in one go.

The top bar shows **Claude connected / Offline demo** and **Voice ready / Voice not set up**.

**Try it:**
1. Click **Skyline Tower · 3D**. Walk with **WASD**, look by **two-finger swipe or drag**, use **E**, and press **X** for the phone.
2. **Left** lift button = elevator pitch; **right** lift button = rooftop networking party.
3. **▶ Watch a 90-second demo** plays a scripted example with no setup.

To stop the server, press **Ctrl + C** in the terminal.

## Check your changes
There are no automated tests yet. Before pushing:

```bash
.venv/bin/python -m py_compile server.py setup_agent.py engine/*.py tools/*.py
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
data/                characters, placeholder rubric, sample report
tools/               helper scripts
docs/                early planning notes
```

## Rough costs
- ElevenLabs: the free plan has 15 agent minutes/month; Starter is US$6/month for 75 minutes; extra minutes are US$0.08 each. The persona's LLM is billed on top.
- Claude: about 1–2 US cents per user turn; a review is a few cents more.
