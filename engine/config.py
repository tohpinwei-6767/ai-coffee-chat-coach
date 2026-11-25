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

ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")
ELEVENLABS_API_KEY = os.environ.get("ELEVENLABS_API_KEY", "")
ELEVENLABS_AGENT_ID = os.environ.get("ELEVENLABS_AGENT_ID", "")

# Backend "thinking" model: Conversation Manager, profile extraction, (later) assessment.
CLAUDE_MODEL = os.environ.get("CLAUDE_MODEL", "claude-opus-5-5")
# Model ElevenLabs uses to speak as the character (set when the agent is created).
VOICE_LLM = os.environ.get("VOICE_LLM", "claude-sonnet-5-5")

PORT = int(os.environ.get("PORT", "8765"))

# Offline demo mode: no Claude key -> scripted stand-in replies so the app can be tested.
MOCK_MODE = not ANTHROPIC_API_KEY
VOICE_READY = bool(ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID)


def save_env_value(key: str, value: str) -> None:
    """Add or replace one KEY=value line in .env (used by setup_agent.py)."""
    lines = ENV_FILE.read_text().splitlines() if ENV_FILE.exists() else []
    lines = [l for l in lines if not l.strip().startswith(f"{key}=")]
    lines.append(f"{key}={value}")
    ENV_FILE.write_text("\n".join(lines) + "\n")
