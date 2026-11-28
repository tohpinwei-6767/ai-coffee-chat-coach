"""One-time setup: creates ONE ElevenLabs agent PER PERSONALITY and saves their IDs to .env.

Each agent has its own turn-taking (see engine/voice.py TURN_PROFILES): the busy and difficult
characters jump in quickly ("eager"), the friendly one waits patiently, and some say a short
filler (contextual, 1.5 s) while they think. Prompt, first line and voice are still sent per conversation.
Creating agents uses no conversation minutes.

Run:  .venv/bin/python setup_agents.py              (skips personalities that already have an agent)
      .venv/bin/python setup_agents.py --force      (recreates all five)
      .venv/bin/python setup_agents.py busy friendly (only these)
      .venv/bin/python setup_agents.py --update        (update existing agents in place: overrides, {{opening_line}}
                                                     first message, turn-taking, voice LLM + reasoning effort; free)
      .venv/bin/python setup_agents.py --update --dry-run   (read-only: show what --update would change on each agent)
      (--fix-overrides is the old name for --update)

All agent settings (LLM, TTS, ASR, turn-taking, time limits, goodbye lines) live in engine/voice.py managed_config().
--update overwrites dashboard edits to those fields, so change them there.
"""
import sys

from engine import config, voice

if not config.ELEVENLABS_API_KEY:
    sys.exit("ELEVENLABS_API_KEY is missing. Add it to the .env file first (see README.md).")

force = "--force" in sys.argv
wanted = [a for a in sys.argv[1:] if not a.startswith("--")] or list(config.PERSONALITY_KEYS)
bad = [w for w in wanted if w not in config.PERSONALITY_KEYS]
if bad:
    sys.exit(f"Unknown personality: {', '.join(bad)}. Choose from: {', '.join(config.PERSONALITY_KEYS)}")

def _voices():
    """The account's voices (one read-only GET), for the group-chat multi-voice list (voice.character_voices)."""
    try:
        return voice.list_voices()
    except voice.VoiceError as e:
        print(f"  (couldn't list voices, so group-chat voices are left as they are: {e})")
        return None


if "--dry-run" in sys.argv:
    # Read-only: one GET per agent plus one for the voice list, nothing is changed.
    voices = _voices()
    for p in wanted:
        agent_id = config.ELEVENLABS_AGENT_IDS.get(p)
        if not agent_id:
            print(f"\n{p}: no agent yet (would be created by setup_agents.py without --update)")
            continue
        try:
            cur = voice.get_agent(agent_id)
        except voice.VoiceError as e:
            print(f"\n{p}: couldn't read {agent_id}: {e}"); continue
        changes = voice.config_changes(cur.get("conversation_config") or {}, voice.managed_config(p, voices))
        ov = ((cur.get("platform_settings") or {}).get("overrides") or {})
        ov_changes = voice.config_changes(ov, voice.OVERRIDE_PERMISSIONS, "platform_settings.overrides")
        print(f"\n{p} ({agent_id}): {len(changes) + len(ov_changes)} change(s)")
        for path, old, new in changes + ov_changes:
            print(f"  {path}: {old!r} -> {new!r}")
    print("\nDry run only: nothing was changed. Apply with: .venv/bin/python setup_agents.py --update")
    sys.exit(0)

if "--update" in sys.argv or "--fix-overrides" in sys.argv:
    bad_agents = 0
    voices = _voices()
    for p in wanted:
        agent_id = config.ELEVENLABS_AGENT_IDS.get(p)
        if not agent_id:
            print(f"  {p:9} no agent yet (run without --fix-overrides first)")
            continue
        try:
            voice.update_agent(agent_id, p, voices)
            ok = voice.enable_overrides(agent_id)
        except voice.VoiceError as e:
            print(f"  {p:9} FAILED: {e}"); bad_agents += 1; continue
        off = [k for k, v in ok.items() if not v and k != "first_message"]   # first_message: not used (free plan)
        ag = voice.get_agent(agent_id)["conversation_config"]["agent"]
        opening_ok = ag.get("first_message") == voice.AGENT_OPENING["first_message"]
        default = ((ag.get("dynamic_variables") or {}).get("dynamic_variable_placeholders") or {}).get(voice.OPENING_VAR)
        turn = voice.get_agent(agent_id)["conversation_config"]["turn"]
        llm_ok = ag["prompt"].get("llm") == config.VOICE_LLM and (ag["prompt"].get("reasoning_effort") or "") == config.VOICE_REASONING
        print(f"  {p:9} {agent_id}  prompt/language/voice overrides: {'allowed' if not off else 'NOT ' + ', '.join(off)}"
              f" | first message: {ag.get('first_message')!r} (default {default!r})"
              f"\n            turn: {turn.get('turn_eagerness')}, {turn.get('turn_timeout')}s"
              f" | voice LLM: {ag['prompt'].get('llm')}, reasoning {ag['prompt'].get('reasoning_effort')!r}")
        left = voice.config_changes(voice.get_agent(agent_id)["conversation_config"], voice.managed_config(p, voices))
        if left:
            print("            NOT applied: " + ", ".join(path for path, _, _ in left))
        bad_agents += bool(off) or not opening_ok or not llm_ok or bool(left)
    sys.exit(1 if bad_agents else 0)

created, failed = [], []
voices = _voices() if any(force or not config.ELEVENLABS_AGENT_IDS.get(p) for p in wanted) else None
for p in wanted:
    key = f"ELEVENLABS_AGENT_ID_{p.upper()}"
    if config.ELEVENLABS_AGENT_IDS.get(p) and not force:
        print(f"  {p:9} already has an agent: {config.ELEVENLABS_AGENT_IDS[p]} (use --force to recreate)")
        continue
    prof = voice.TURN_PROFILES[p]
    try:
        agent_id = voice.create_agent(personality=p, voices=voices)
    except voice.VoiceError as e:
        print(f"  {p:9} FAILED: {e}")
        failed.append(p)
        continue
    config.save_env_value(key, agent_id)
    created.append(p)
    print(f"  {p:9} created {agent_id}  (eagerness={prof['turn_eagerness']}, timeout={prof['turn_timeout']}s, "
          f"filler after {voice.SOFT_TIMEOUT_S}s: contextual, else {voice.FILLERS[p][0]!r})")

print(f"\nDone: {len(created)} created, {len(failed)} failed. IDs are saved in .env.")
if created:
    print("Restart the app so it picks up the new agents.")
sys.exit(1 if failed else 0)
