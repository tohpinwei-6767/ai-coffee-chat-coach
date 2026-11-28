# Deploy Rapport on Render (free demo)

The app runs as one Python Web Service that serves both the website and API. There is no frontend build step.
The root `render.yaml` creates only a free web service, with `/api/status` as its health check.
`.python-version` selects the latest Render-supported Python 3.12 patch; `python -u server.py` streams server logs.

## 1. Put the deployment changes on GitHub

Merge the deployment pull request into `main`, then deploy `main` below. Voice navigation is already on `main`.
To preview before merging, select `feat/render_deployment` as the Blueprint branch instead; change the deployment
branch to `main` after merging. A push to a different branch does not update your live service.

## 2. Connect Render to the private GitHub repository

1. Sign in at https://dashboard.render.com/ and connect GitHub.
2. Grant the Render GitHub installation access to `tohpinwei-6767/ai-coffee-chat-coach`.
   The repository can stay private. If it does not appear, the repository owner or organization administrator may
   need to grant installation access.
3. Select **New → Blueprint**, then connect that repository.
4. Use branch **main** (or the preview branch from step 1), and Blueprint Path **render.yaml**.
5. Name the Blueprint, for example `rapport-demo`. Confirm it lists the `rapport` web service on the **Free** plan.
   Do not add a disk or database for this demo.

Render's [Blueprint guide](https://render.com/docs/infrastructure-as-code) describes the connection flow.

## 3. Enter the existing credentials

The Blueprint asks for three values. Copy their existing values from your local `.env` into Render's form:

| Variable | Needed for |
| --- | --- |
| `ANTHROPIC_API_KEY` | AI replies, natural destination interpretation, profiles and assessment |
| `ELEVENLABS_API_KEY` | Live character voice, navigation transcription and spoken navigation feedback |
| `ELEVENLABS_AGENT_ID` | Existing shared ElevenLabs agent; reuse it without rerunning setup |

Do not paste placeholder strings such as `your-agent-id-here`. For an offline scripted preview, use the manual
Web Service settings below and omit provider credentials. Do not put credentials in `render.yaml`, GitHub, or browser code.

Your current local setup also has five personality agents. Add their existing values under the new service's
**Environment** page to preserve the current voice turn-taking behavior (otherwise the shared agent handles all five):

```text
ELEVENLABS_AGENT_ID_FRIENDLY
ELEVENLABS_AGENT_ID_BUSY
ELEVENLABS_AGENT_ID_CURIOUS
ELEVENLABS_AGENT_ID_FORMAL
ELEVENLABS_AGENT_ID_DIFFICULT
```

You can use **Add variable → Import from .env** to add existing nonempty values in bulk. Remove placeholder entries,
and keep `HOST=0.0.0.0`. Do not import a local `PORT` override; Render supplies its own `PORT`.
Save and deploy after adding variables. See [Render's environment-variable guide](https://render.com/docs/configure-environment-variables).

Additional variables are optional:

| Variable | When to add it |
| --- | --- |
| `CLAUDE_MODEL`, `CLAUDE_FAST_MODEL` | If you override model names locally, copy those same working values |
| `COACH_VOICE_ID`, `NAVIGATION_VOICE_ID` | To keep a specific narrator; otherwise an account voice is used |
| `MY_VOICE_ID` | Only for the existing ElevenLabs "Hear it in your voice" clone |
| `OWN_VOICE_PROVIDER=inworld`, `INWORLD_API_KEY`, `INWORLD_VOICE_ID` | Only if you already use Inworld for that optional feature |

The Blueprint defaults to Anthropic, matching the current local configuration. To use OpenAI instead, set
`LLM_PROVIDER=openai`, `OPENAI_API_KEY`, and `OPENAI_MODEL` in Render; copy any local `OPENAI_FAST_MODEL` and
`OPENAI_REASONING` overrides too. The character's ElevenLabs agent is separate from this backend choice.

## 4. Deploy and open the website

1. Click **Deploy Blueprint** / **Apply** to create the service.
2. Open the `rapport` service and watch the build/deploy logs until Render marks it **Live**.
3. Open the service's `https://…onrender.com` URL in Chrome.
4. Allow microphone permission when starting voice or holding **M**. Use the HTTPS address for microphone access.

The Blueprint already configures these values; if you create a Web Service manually, enter them yourself:

| Setting | Value |
| --- | --- |
| Runtime / Language | Python |
| Branch | `main` (or `feat/render_deployment` for preview) |
| Root Directory | Leave empty |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `python -u server.py` |
| Instance Type | Free |
| Health Check Path | `/api/status` |
| Environment | `HOST=0.0.0.0`, `LLM_PROVIDER=anthropic`, plus your credentials |

Do not use `./start.command` on Render; it is the local macOS launcher. Do not run a second Python server or
`setup_agents.py` during each deployment. The configured agents already live in ElevenLabs.

## 5. Check the deployed app

1. Open `https://YOUR-SERVICE.onrender.com/api/status`. For the fully configured demo, expect `mock_mode: false`
   and `voice_ready: true`. `own_voice_ready: false` is fine if you did not configure a clone.
   The health check does not validate provider credentials or model access; test a real conversation too.
2. Open the lobby and check WASD, mouse look, the phone and both lift buttons.
3. Take the right lift to networking. Hold **M**, say "walk toward the bar", and release **M**.
   Confirm processing feedback, navigation, and that WASD cancels walking.
4. Start a short voice conversation, end it, and open its report. Confirm evidence and transcripts display.
5. If you need an offline check, use the sample report and scripted demo; they do not require API credentials.

For a local deployment smoke check without exposing your `.env` or spending API credits:

```bash
.venv/bin/python tools/test_render_deployment.py
```

It copies only Git-tracked runtime files into a temporary directory, starts the same Python entry point with
Render-style `HOST`/`PORT`, and checks health, frontend files, sample data, and a saved offline text session/report.

## 6. Understand the free-demo behavior

- Render [sleeps free services after 15 idle minutes](https://render.com/docs/free); waking takes about a minute.
- Generated session JSON, report JSON and cached audio are temporary. They are lost when the service restarts,
  redeploys or spins down. Existing reports on your laptop are not uploaded by deploying the repo.
- Live sessions are in Python memory, so a restart interrupts active conversations. Deploy updates between demos.
- Leave auto-deploy enabled if you want pushes/merges to the selected branch to publish new versions automatically.
- The current demo has a shared recent-session list and no per-user accounts. Use sample profiles and demo
  conversations when sharing the public link.
- Render's free compute does not make Anthropic or ElevenLabs usage free; those APIs use their own credits.

For durable report storage later, use a paid disk with explicit storage-path configuration, or add external storage.
Mounting an empty disk over the repository's entire `data/` directory would hide its required world/rubric files.

## Troubleshooting

- **Repository missing:** grant Render's GitHub installation access; the repo does not need to be public.
- **No open port / deployment timeout:** keep `HOST=0.0.0.0`, remove a local `PORT` override, and use `python -u server.py`.
- **Offline banner:** check the backend API key and `LLM_PROVIDER`, then redeploy.
- **Voice unavailable:** add the ElevenLabs key and shared agent ID (or personality IDs), then redeploy.
- **Provider error despite healthy status:** inspect Render logs and provider permissions, credits, model access,
  and agent overrides. Reuse the same working values as localhost.
- **Mic fails:** use HTTPS, allow mic permission, and check the selected input device in Chrome.
- **Older code appears:** check the service's branch and deployed commit, then hard-refresh the browser.
- **Reports disappeared:** expected on the free plan after restart, redeploy or spin-down; this is not persistent storage.
