"""One-time setup: creates the ElevenLabs voice agent and saves its ID to .env.

Run:  .venv/bin/python setup_agent.py
"""
import sys

from engine import config, voice

if not config.ELEVENLABS_API_KEY:
    sys.exit("ELEVENLABS_API_KEY is missing. Add it to the .env file first (see README.md).")

if config.ELEVENLABS_AGENT_ID and "--force" not in sys.argv:
    sys.exit(f"An agent already exists: {config.ELEVENLABS_AGENT_ID}\nRun with --force to create a new one.")

print("Creating the Rapport voice agent on ElevenLabs...")
try:
    agent_id = voice.create_agent()
except voice.VoiceError as e:
    sys.exit(f"Failed: {e}")
config.save_env_value("ELEVENLABS_AGENT_ID", agent_id)
print(f"Done. Agent ID {agent_id} saved to .env")
print("Restart the app so it picks up the new agent.")
print("Tip: setup_agents.py creates one agent per personality (different turn-taking); this shared one stays the fallback.")
