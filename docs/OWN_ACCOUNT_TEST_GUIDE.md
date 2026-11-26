# Testing Rapport's voice on YOUR OWN ElevenLabs account (Germaine, Jovan)

This uses your own free credits (10,000 a month), not Marcus's. One test of 2 × 1 minute costs about **1,900 credits**.
Never paste your key into a chat (including Claude), a screenshot, the group chat or GitHub. Only into `.env`.

## 1. Make an ElevenLabs key (2 min)
elevenlabs.io → sign in → **Developers → API Keys → Create key**. Permissions:
- ElevenLabs Agents: **Write**
- Voices: **Read**
- Text to Speech, Speech to Text: **on**
- User: **Read** (lets you and the app see your credit balance)

## 2. Get the code (test from Marcus's branch, never commit to it)
In your `ai-coffee-chat-coach` folder:
```
git status                                # must show no changes of yours; if it does, ask before continuing
git fetch
git switch marcus/elevenlabs-showcase
git pull
```
First time only: `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`

**Testing needs no commits.** `.env`, `data/sessions/`, `data/reports/` are git-ignored and the exported files go to your Desktop.
- **Don't commit to `marcus/elevenlabs-showcase` and never push to it.**
- If you need to change anything, make your own branch from it first and work there:
  ```
  git switch -c jovan/test-4               # or germaine/test-4
  ```
  Push only your own branch (`git push -u origin jovan/test-4`) and tell Marcus.

## 3. Put your key in `.env`
```
cp -n .env.example .env                   # only if you don't have a .env yet
open -e .env
```
Set `ELEVENLABS_API_KEY=` to **your** key and save. If you have lines starting with `ELEVENLABS_AGENT_ID` from Marcus, **delete them** (those agents are in his account).

## 4. Create the agents on your account (free, no minutes)
```
.venv/bin/python setup_agents.py
```
It should print 5 lines "created agent_…" and "Done: 5 created, 0 failed".

## 5. Start the app
```
.venv/bin/python server.py
```
Open http://localhost:8765. The top should say **VOICE LIVE · manager OFFLINE**. That's expected without an LLM key: real voice, scripted director, no scored review.

## 6. Test 4: busy vs friendly (about 2 min total)
**Wear a headset with a mic, in a quiet room.** (Laptop mics in a noisy room made the AI wait 20–36 s in our last test.)

For each call: **Custom practice → Use sample profile** (don't type your own name; the character should be **Sarah Lim**) → personality → **Elevator Pitch** → **Voice** → **Start**. End each call with **End** after about **1 minute**.

| Call | Personality | Say this opening, word for word | Notice |
|---|---|---|---|
| 4a | **Busy** | "Hi, I'm ___, I'm studying ___ and I'm really interested in your work at ___." | How fast does she reply or cut in? Short answers? A quick "Mm."? |
| 4b | **Friendly** | the same line | Longer pauses? "Mm, yeah…" while thinking? Warmer? |

Don't press **Play** on the coach card (it uses extra credits).

## 7. Send Marcus the results
After **each** call, in the same folder:
```
.venv/bin/python tools/export_conversation.py
```
It saves `~/Desktop/rapport-conv_….json` (no key inside). Send Marcus:
- that file for 4a and for 4b. Marcus can't look up your conversation ID himself, because it's in your account;
- the conversation ID (it's in the file name);
- 2–3 lines on what you heard (speed, interruptions, did she sound busy vs warm, any [laughs]/[sighs]);
- your remaining credit balance (elevenlabs.io, bottom-left).

Stop the server with **Ctrl+C** when you're done.

## If something goes wrong
- The call drops within a second, or the AI is silent: **don't retry**. Run the export command and send Marcus the file.
- `setup_agents.py` says the key was rejected: check the key's permissions (step 1).
- The page doesn't say VOICE LIVE: the key isn't saved in `.env`, or the app wasn't restarted after editing it.
