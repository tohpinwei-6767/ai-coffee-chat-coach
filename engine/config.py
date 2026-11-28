"""Loads settings from the .env file. Secret keys stay on the server only."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT / ".env"
DATA_DIR = ROOT / "data"
SESSIONS_DIR = DATA_DIR / "sessions"
SESSIONS_DIR.mkdir(parents=True, exist_ok=True)


def _load_env() -> None:
    if not ENV_FILE.exists():
        return
    for line in ENV_FILE.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.split(" #", 1)[0].strip().strip('"').strip("'")
        if value.startswith("your-") and value.endswith("-here"):
            value = ""  # untouched placeholder from .env.example = not set
        os.environ.setdefault(key.strip(), value)


_load_env()


def _env(key: str, default: str = "") -> str:
    return os.environ.get(key, default).strip()


# ---------- the "thinking" LLM: Conversation Manager, text-mode replies, profile extraction, Assessment Engine ----------
# LLM_PROVIDER picks who runs it: "anthropic" (default) or "openai". The character's *voice* LLM is separate (VOICE_LLM).
LLM_PROVIDER = _env("LLM_PROVIDER", "anthropic").lower()
if LLM_PROVIDER not in ("anthropic", "openai"):
    LLM_PROVIDER = "anthropic"

ANTHROPIC_API_KEY = _env("ANTHROPIC_API_KEY")
CLAUDE_MODEL = _env("CLAUDE_MODEL", "claude-opus-5-5")            # Assessment Engine (and everything else by default)
CLAUDE_FAST_MODEL = _env("CLAUDE_FAST_MODEL") or CLAUDE_MODEL       # optional cheaper/faster model for the per-turn calls

OPENAI_API_KEY = _env("OPENAI_API_KEY")
OPENAI_MODEL = _env("OPENAI_MODEL")                                 # required when LLM_PROVIDER=openai (no guessed default)
OPENAI_FAST_MODEL = _env("OPENAI_FAST_MODEL") or OPENAI_MODEL
OPENAI_REASONING = _env("OPENAI_REASONING").lower() in ("1", "true", "yes")   # only for reasoning models
OPENAI_BASE_URL = _env("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")

if LLM_PROVIDER == "openai":
    LLM_READY = bool(OPENAI_API_KEY and OPENAI_MODEL)
    LLM_MODEL, LLM_FAST_MODEL = OPENAI_MODEL, OPENAI_FAST_MODEL
    LLM_LABEL = f"OpenAI {OPENAI_MODEL}" if OPENAI_MODEL else "OpenAI (OPENAI_MODEL not set)"
else:
    LLM_READY = bool(ANTHROPIC_API_KEY)
    LLM_MODEL, LLM_FAST_MODEL = CLAUDE_MODEL, CLAUDE_FAST_MODEL
    LLM_LABEL = f"Claude {CLAUDE_MODEL}"

# ---------- ElevenLabs ----------
ELEVENLABS_API_KEY = _env("ELEVENLABS_API_KEY")
ELEVENLABS_AGENT_ID = _env("ELEVENLABS_AGENT_ID")                   # the single, shared agent (setup_agent.py)
PERSONALITY_KEYS = ("friendly", "busy", "curious", "formal", "difficult")
# One agent per personality, each with its own turn-taking (setup_agents.py). Any missing one falls back to the shared agent.
ELEVENLABS_AGENT_IDS = {p: _env(f"ELEVENLABS_AGENT_ID_{p.upper()}") for p in PERSONALITY_KEYS}
# Model ElevenLabs uses to speak as the character (set when the agent is created).
VOICE_LLM = _env("VOICE_LLM", "claude-opus-4-7")   # cheaper fallback: claude-sonnet-5
# Reasoning effort of the voice LLM. "none" = no thinking before speaking (test 3: thinking made replies ~1–1.6 s slower).
VOICE_REASONING = _env("VOICE_REASONING", "none")
COACH_VOICE_ID = _env("COACH_VOICE_ID")                             # optional voice for the spoken report card
SCRIBE_MODEL = _env("SCRIBE_MODEL", "scribe_v2")                    # speech metrics (Scribe)

PORT = int(_env("PORT", "8765") or 8765)
HOST = _env("HOST", "127.0.0.1")        # 0.0.0.0 on a host like Render, where the platform's proxy connects from outside

# Offline demo mode: no usable LLM key -> scripted stand-in Conversation Manager / replies / assessment.
MOCK_MODE = not LLM_READY
VOICE_READY = bool(ELEVENLABS_API_KEY and (ELEVENLABS_AGENT_ID or any(ELEVENLABS_AGENT_IDS.values())))
# Third state: the character talks live through ElevenLabs, but manager + assessment use the offline logic.
VOICE_ONLY_MODE = MOCK_MODE and VOICE_READY


def agent_for(personality: str) -> str:
    """The ElevenLabs agent for this personality, falling back to the shared agent, then to any per-personality agent."""
    return (ELEVENLABS_AGENT_IDS.get(personality) or ELEVENLABS_AGENT_ID
            or next((a for a in ELEVENLABS_AGENT_IDS.values() if a), ""))


def mode_label() -> str:
    if VOICE_ONLY_MODE:
        return "VOICE LIVE · manager OFFLINE (no LLM key: scripted director + no scored review)"
    if MOCK_MODE:
        return "OFFLINE DEMO (no LLM key)"
    return f"{LLM_LABEL}" + (f" (fast: {LLM_FAST_MODEL})" if LLM_FAST_MODEL != LLM_MODEL else "")


def save_env_value(key: str, value: str) -> None:
    """Add or replace one KEY=value line in .env (used by setup_agent.py / setup_agents.py)."""
    lines = ENV_FILE.read_text().splitlines() if ENV_FILE.exists() else []
    lines = [l for l in lines if not l.strip().startswith(f"{key}=")]
    lines.append(f"{key}={value}")
    ENV_FILE.write_text("\n".join(lines) + "\n")
