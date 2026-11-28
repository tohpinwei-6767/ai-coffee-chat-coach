"""ElevenLabs Agents integration (server side).

The browser never sees the ElevenLabs API key. It asks us for a short-lived
conversation token, and the ElevenLabs browser library uses that token to open
a real-time WebRTC voice session (speech-to-text, turn-taking, barge-in and
streaming text-to-speech are all handled by ElevenLabs).
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
import urllib.error
import urllib.parse
import urllib.request

from . import config

log = logging.getLogger("rapport.voice")

API = "https://api.elevenlabs.io"


class VoiceError(RuntimeError):
    pass


def _request(method: str, path: str, body: dict | None = None, timeout: int = 20) -> dict:
    if not config.ELEVENLABS_API_KEY:
        raise VoiceError("ELEVENLABS_API_KEY is not set in .env")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method,
                                 headers={"xi-api-key": config.ELEVENLABS_API_KEY, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")[:500]
        if e.code == 401:
            raise VoiceError("ElevenLabs rejected the API key (401). Check ELEVENLABS_API_KEY and its permissions.") from e
        raise VoiceError(f"ElevenLabs error {e.code}: {detail}") from e
    except urllib.error.URLError as e:
        raise VoiceError(f"Could not reach ElevenLabs: {e.reason}") from e


def conversation_token(agent_id: str | None = None) -> dict:
    """Short-lived token for a WebRTC session (preferred: best audio + echo handling)."""
    agent_id = agent_id or config.agent_for("friendly")
    if not agent_id:
        raise VoiceError("No ElevenLabs agent yet. Run setup_agent.py or setup_agents.py first.")
    q = urllib.parse.urlencode({"agent_id": agent_id})
    try:
        token = _request("GET", f"/v1/convai/conversation/token?{q}")["token"]
        return {"conversationToken": token, "connectionType": "webrtc"}
    except (VoiceError, KeyError):
        # Fallback: signed WebSocket URL
        url = _request("GET", f"/v1/convai/conversation/get-signed-url?{q}")["signed_url"]
        return {"signedUrl": url, "connectionType": "websocket"}


def list_voices() -> list[dict]:
    data = _request("GET", "/v1/voices")
    out = []
    for v in data.get("voices", []):
        labels = v.get("labels") or {}
        out.append({
            "voice_id": v["voice_id"], "name": v.get("name", ""), "category": v.get("category", ""),
            "gender": labels.get("gender", ""), "accent": labels.get("accent", ""),
            "description": labels.get("description", "") or labels.get("descriptive", ""),
        })
    return out


# ---- Agent settings shared by all five agents (Creator plan). Source of truth: the "friendly" agent Marcus tuned in
# the dashboard on 27 Nov 2026 (GET /v1/convai/agents/<id>, saved as notes/friendly_agent_config.json); field names are
# exactly as the API returns them. setup_agents.py --update writes these, so dashboard edits made later get overwritten:
# change them here instead.

# Hard cap set on every agent: 16 minutes (about 15,200 credits at ~950/min), just above the 15-min coffee chat.
# The app itself hangs up when the chosen mode's time is up (static/app.js), so short modes still stop on time.
MAX_DURATION_S = 960
SILENCE_END_CALL_S = 30            # nobody says anything for 30 s -> the call ends

# What the character says when MAX_DURATION_S is reached (in character, so it sounds like they had to go).
GOODBYES = {
    "friendly":  "Ah, sorry, I've got to run, someone's waving me over. Really great chatting with you!",
    "busy":      "Sorry, I really have to go now. Good luck with everything.",
    "curious":   "Oh no, I've completely lost track of time and I've got to dash. That was fun, though. Let's stay in touch!",
    "formal":    "I'm afraid I must excuse myself now, I have another commitment. Thank you for the conversation.",
    "difficult": "Right, I need to get going. Good luck.",
}
SHARED_GOODBYE = "Sorry, I have to head off now. It was good talking to you."

LLM_SETTINGS = {"temperature": 0.7, "max_tokens": 200}          # llm + reasoning_effort come from config (VOICE_LLM, VOICE_REASONING)
TTS_SETTINGS = {"model_id": "eleven_v4_turbo", "expressive_mode": True, "stability": 0.35}
# Per-personality TTS model (A/B test 27 Nov: v3 Conversational kept the Singaporean accent best for the chatty
# characters; v4 Turbo with a higher similarity for the rest). v3 Conversational adds ~65-180 ms per reply.
PERSONALITY_TTS = {
    "friendly": {"model_id": "eleven_v3_conversational"},
    "curious": {"model_id": "eleven_v3_conversational"},
    "busy": {"model_id": "eleven_v4_turbo", "similarity_boost": 0.92},
    "difficult": {"model_id": "eleven_v4_turbo", "similarity_boost": 0.92},
    "formal": {"model_id": "eleven_v4_turbo", "similarity_boost": 0.92},
}   # v4 Turbo, expressive: [laughs] etc. performed
# Keyterms bias speech-to-text towards these words (ElevenLabs allows up to 50). Singlish ones so a Singaporean user's
# "can or not" or "paiseh" is transcribed as said.
ASR_KEYTERMS = ["LinkedIn", "NTU", "ElevenLabs",
                "lah", "leh", "lor", "meh", "hor", "sia", "shiok", "sian", "paiseh", "jialat", "makan", "walao", "can or not"]
assert len(ASR_KEYTERMS) <= 50
ASR_SETTINGS = {"provider": "scribe_v3_live", "quality": "high", "keywords": ASR_KEYTERMS}
VAD_SETTINGS = {"background_voice_detection": True}             # ignore other people talking in the background
# Backchannels that should NOT count as interrupting the character: the dashboard's English list plus yeah/yep/ya/mhm
# (28 Nov). Ignored words also don't fire the browser's onInterruption, so they never count towards irritation.
IGNORE_TERMS = ["mmhmm", "uhhuh", "uh huh", "uh", "mm", "hmm", "mhm", "okay", "ok", "okey", "i see", "go on", "go ahead", "right",
                "gotcha", "yeah", "yep", "ya"]   # backchannels: saying these while they talk doesn't cut them off
SHARED_TURN_SETTINGS = {
    "turn_model": "turn_v3",
    "speculative_turn": True,                  # starts preparing the reply before your turn has fully ended (faster)
    "interruption_ignore_terms": IGNORE_TERMS,
    "interruption_ignore_term_languages": ["en"],
    "merge_with_default_ignore_terms": False,
    "silence_end_call_timeout": float(SILENCE_END_CALL_S),
    "noisy_environment_detection": False,      # stays off: it would tell the judge to "move somewhere quieter"
}

# Turn-taking per personality (docs: /docs/eleven-agents/customization/conversation-flow).
# These can't be changed per session (not in the overrides list), so setup_agents.py creates one agent per personality.
#   turn_eagerness: patient | normal | eager   (eager = jumps in quickly, i.e. cuts you off sooner)
#   turn_timeout:   seconds of silence before the agent takes its turn
#   soft_timeout:   a short filler said while the reply is still being generated (timeout_seconds -1 = off)
TURN_PROFILES: dict[str, dict] = {
    # friendly/formal were "patient"; test 3 showed patient + a noisy room kept the user's turn open for 20–36 s.
    "friendly":  {"turn_eagerness": "normal",  "turn_timeout": 12},
    "busy":      {"turn_eagerness": "eager",   "turn_timeout": 5},
    "curious":   {"turn_eagerness": "normal",  "turn_timeout": 10},
    "formal":    {"turn_eagerness": "normal",  "turn_timeout": 10},
    "difficult": {"turn_eagerness": "eager",   "turn_timeout": 6},
}
SHARED_TURN = {"turn_eagerness": "normal", "turn_timeout": 10}

# Soft timeout: if the reply hasn't started after SOFT_TIMEOUT_S, the agent says a short filler so there's no dead air.
# ElevenLabs writes it with a lightweight LLM from the last few messages (contextual), using the prompt below; if that
# fails it falls back to the first static filler. The static ones are neutral (fit any moment: never "good point" or a
# laugh, which can't be judged blind). The main fix is the reply's own opener (engine/character.py opener_rule).
SOFT_TIMEOUT_S = 1.5
FILLERS = {
    "friendly":  ["Hmm…", "Let me think ah…", "Mm, okay…", "Ah, hmm…", "Okay, so…", "Mm, wait ah…"],
    "curious":   ["Ooh, hmm…", "Let me think ah…", "Mm, okay…", "Hmm, wait…", "Okay, so…", "Ah, hmm…"],
    "busy":      ["Mm.", "Right…", "Hm.", "Okay…", "Mm, so…"],
    "difficult": ["Hm.", "Mm.", "Right…", "Okay…", "Hm, well…"],
    "formal":    ["Hmm…", "Let me think…", "Right, so…", "Mm, well…", "I see…"],
}
FILLER_STYLE = {
    "friendly": "warm, casual Singaporean English (a particle like ah or lah is fine)",
    "curious": "eager, casual Singaporean English (a particle like ah is fine)",
    "busy": "clipped and brief, one or two words",
    "difficult": "dry and brief, one or two words",
    "formal": "polished and measured, no slang",
}


def filler_prompt(personality: str | None) -> str:
    style = FILLER_STYLE.get(personality or "", FILLER_STYLE["friendly"])
    return ("You are about to answer, but need a second to think. Say ONLY a tiny spoken filler of 1 to 4 words that fits "
            f"what the other person just said, in this style: {style}. After a question: a thinking sound (\"Hmm, let me "
            "think…\"). After sad or bad news: something sympathetic (\"Oh no…\"), never a laugh. Otherwise neutral "
            "(\"Mm, okay…\"). Never praise (no \"good point\", \"great question\"), never laugh, never answer the "
            "question, never describe actions. Output the filler words only.")


def _turn_config(personality: str | None) -> dict:
    prof = TURN_PROFILES.get(personality or "", SHARED_TURN)
    turn = {**SHARED_TURN_SETTINGS, "turn_timeout": float(prof["turn_timeout"]), "turn_eagerness": prof["turn_eagerness"]}
    fillers = FILLERS.get(personality or "", FILLERS["friendly"])
    turn["soft_timeout_config"] = {
        "timeout_seconds": SOFT_TIMEOUT_S, "message": fillers[0], "additional_soft_timeout_messages": fillers[1:],
        "use_llm_generated_message": True, "llm_generated_message_prompt_override": filler_prompt(personality),
        "randomize_fillers": True, "max_soft_timeouts_per_generation": 1, "pause_after_filler": False,
        "disable_until_first_user_message": True,   # no filler before they've said anything
    }
    return turn


def _analysis_settings() -> dict:
    from . import el_analysis   # local import: el_analysis imports this module
    return el_analysis.platform_settings()


# Per-session overrides the app sends (server.py). ElevenLabs closes the call (1008 "Override for field ...
# is not allowed by config") if one isn't allowed. On the FREE plan the first_message override is not
# available at all (dashboard: "First message overrides are not available on the Free plan"), even though
# the API still reads it back as true. So we never override first_message: each agent's first message is
# the dynamic variable {{opening_line}}, and the app passes the line per session in dynamic_variables.
# This works on every plan. (On a paid plan a first_message override would also work.)
OVERRIDE_PERMISSIONS = {
    "conversation_config_override": {
        "agent": {"language": True, "prompt": {"prompt": True}},
        "tts": {"voice_id": True, "speed": True},   # speed: per-character pace (data/character_voices.json)
    }
}
OPENING_VAR = "opening_line"
DEFAULT_OPENING = "Hi there."   # placeholder used if a session doesn't send opening_line
AGENT_OPENING = {
    "first_message": "{{%s}}" % OPENING_VAR,
    "dynamic_variables": {"dynamic_variable_placeholders": {OPENING_VAR: DEFAULT_OPENING}},
}


def _llm_settings() -> dict:
    out = {"llm": config.VOICE_LLM, **LLM_SETTINGS}
    if config.VOICE_REASONING:
        out["reasoning_effort"] = config.VOICE_REASONING
    return out


MAX_SUPPORTED_VOICES = 9   # ElevenLabs multi-voice: at most 10 voices per agent, including the default one


# ---- Per-character voices (data/character_voices.json: Voice Design voices, light Singaporean English) ----
SPEED_RANGE = (0.7, 1.2)   # what ElevenLabs accepts for tts speed
_CV: tuple[float, dict] | None = None


def load_character_voices() -> dict:
    """data/character_voices.json (re-read when the file changes). Missing or broken file = {} (agent defaults)."""
    global _CV
    p = config.DATA_DIR / "character_voices.json"
    try:
        m = p.stat().st_mtime
        if not _CV or _CV[0] != m:
            _CV = (m, json.loads(p.read_text()))
        return _CV[1]
    except Exception:
        return {}


def _speed(v) -> float | None:
    try:
        return round(min(max(float(v), SPEED_RANGE[0]), SPEED_RANGE[1]), 2)
    except (TypeError, ValueError):
        return None


def _designed(v: dict) -> bool:
    """Our own Voice Design voices: kept out of the premade fallback pool (app.js voiceFor does the same)."""
    return v.get("category") == "generated" or (v.get("name") or "").startswith("Rapport")   # "Rapport – X", "Rapport lib – X"


AGENT_DEFAULT = "agent"   # Custom practice dropdown value: use the ElevenLabs agent's own default voice

# Closest personalities, nearest first: used when no designed voice of the right gender has the exact personality.
CLOSEST = {
    "friendly": ["friendly", "curious", "formal", "busy", "difficult"],
    "curious": ["curious", "friendly", "busy", "formal", "difficult"],
    "busy": ["busy", "difficult", "formal", "curious", "friendly"],
    "difficult": ["difficult", "busy", "formal", "curious", "friendly"],
    "formal": ["formal", "busy", "difficult", "friendly", "curious"],
}
# Common first names (English, Singaporean Chinese, Malay, Indian), only to avoid giving a woman a man's voice or the
# reverse. Ambiguous names are left out on purpose: unknown gender = the agent's default voice.
_FEMALE = set("""sarah priya germaine meiling mei ling rachel rebecca jessica jennifer emily emma olivia sophia sophie grace
hannah chloe charlotte amelia isabella mia ella lily zoe natalie nicole michelle stephanie amanda melissa samantha laura
anna hui wen xin jia yi shu ting qian fang yan joanne joyce cheryl sharon shirley vivian wendy winnie yvonne angela
angeline audrey belinda carol caroline catherine cindy claire clara clarissa daphne denise diana elaine eleanor elizabeth
esther eunice evelyn fiona gillian gwen hazel helen irene jacqueline jane janet jasmine jean jenny joan josephine judy julia
karen kate katherine kathleen kimberly linda lisa louise lucy lydia margaret maria mary megan melanie miranda monica nancy
nina pamela patricia pauline phoebe rose ruth sandra serena sheila siti nur nurul aisyah aishah fatimah farah nadia noor
zarina aishwarya ananya deepa divya kavya lakshmi meera nisha pooja radha rani shalini shanti sunita swati anjali kavitha
geetha vani valerie veronica victoria abigail alicia allison amy ashley bella brenda bridget celine chelsea crystal debbie
dorothy eva faith gloria heather ivy jade janice jolene karen kelly leah lena lorraine madeline mandy maureen melody nora
olive priscilla regina rosalind sabrina selina sylvia tiffany tracy vanessa wei""".split()) - {"wei", "ling", "yi", "jia", "xin", "wen"}
_MALE = set("""marcus jovan pinwei daniel ethan john james michael david robert william richard joseph thomas charles christopher
matthew anthony mark donald steven paul andrew joshua kenneth kevin brian george timothy ronald edward jason jeffrey ryan
jacob gary nicholas eric jonathan stephen larry justin scott brandon benjamin samuel gregory alexander frank patrick
raymond jack dennis jerry tyler aaron jose adam henry nathan douglas zachary peter kyle walter harold jeremy ethan carl
keith roger gerald christian terry sean arthur austin noah lawrence jesse joe bryan billy jordan albert dylan bruce willie
gabriel alan juan logan wayne ralph roy eugene randy vincent russell louis philip bobby johnny bradley darren desmond
dominic edmund elliot gavin glenn ivan jared jeremiah jerome kelvin leon lionel malcolm marvin melvin nigel oscar owen
quentin reuben rodney ronald shawn simon spencer stanley terence victor warren xavier zack wilson clement clarence cedric
eugene ernest gordon herbert irwin jonas julian kenny lester lucas luke max mason nicholas oliver ray reginald roland
rupert sebastian shane trevor tristan wesley muhammad mohammad mohamed ahmad ahmed abdul hafiz hakim ismail iskandar
farid faisal haziq hazwan irfan khairul syed zul zulkifli amir arif aziz rajesh ramesh suresh mahesh ganesh vijay arjun
rahul ravi sanjay karthik kumar prakash anand ashok deepak dinesh harish naveen pradeep rajiv sunil vikram venkat
wei jun jie hao kai ming hong zhi""".split()) - {"wei", "jun", "kai", "ming", "hong", "zhi", "jie", "hao"}


def profile_gender(profile: dict | None) -> str | None:
    """'female', 'male' or None (unknown). From, in order: a gender field; a world character with the same name; pronouns
    like "(She/Her)" in the name, headline or About; a common first name. Unknown is fine: the caller uses the
    agent's default voice and says so."""
    p = profile if isinstance(profile, dict) else {}
    g = str(p.get("gender") or "").strip().lower()
    if g in ("female", "f", "woman"): return "female"
    if g in ("male", "m", "man"): return "male"
    name = str(p.get("full_name") or "").strip()
    try:
        for c in json.loads((config.DATA_DIR / "characters.json").read_text()).get("characters", []):
            if name and (c.get("profile") or {}).get("full_name") == name and (c.get("voice_hint") or {}).get("gender") in ("female", "male"):
                return c["voice_hint"]["gender"]
    except Exception:
        pass
    text = " ".join(str(p.get(k) or "") for k in ("full_name", "preferred_name", "headline", "summary")).lower()
    she = len(re.findall(r"\bshe\s*/\s*(?:her|they)\b", text))
    he = len(re.findall(r"\bhe\s*/\s*(?:him|they)\b", text))
    if she and not he: return "female"
    if he and not she: return "male"
    first = re.split(r"[\s(]+", (str(p.get("preferred_name") or "").strip() or name).lower())[0] if (p.get("preferred_name") or name) else ""
    first = re.sub(r"[^a-z]", "", first)
    if first in _FEMALE and first not in _MALE: return "female"
    if first in _MALE and first not in _FEMALE: return "male"
    return None


def call_voice(character_id: str | None, personality: str, picked: str | None = None, profile: dict | None = None,
               gender: str | None = None) -> dict:
    """Which voice and speed a call uses. Returns {"voice_id": str|None, "speed": float|None, "source": str}.
    - a world character listed in data/character_voices.json: their designed voice and speed (lift, rooftop, groups);
    - Custom practice: the voice picked in the dropdown; left on "Auto", a designed voice of the PROFILE's gender with
      the closest personality (never a woman's name with a man's voice); gender unknown = the agent's default voice;
      "agent" = the agent's default voice;
    - someone who isn't a world character (Custom practice, the menu's personalised practice with id "personal"):
      same as Auto, using `gender` when the user chose one;
    - anyone else (a world character not in the file): the voice the browser picked, else the agent default.
    voice_id None means: send no voice override (the agent's default voice is used)."""
    cv = load_character_voices()
    voices, pspeed = cv.get("voices") or {}, cv.get("personality_speed") or {}
    speed = _speed(pspeed.get(personality))
    if character_id and isinstance(voices.get(character_id), dict) and voices[character_id].get("voice_id"):
        v = voices[character_id]
        return {"voice_id": v["voice_id"], "speed": _speed(v.get("speed")) or speed, "source": f"character:{character_id}"}
    if picked == AGENT_DEFAULT:
        return {"voice_id": None, "speed": speed, "source": "agent default (picked)"}
    if picked:
        return {"voice_id": picked, "speed": speed, "source": "picked"}
    if not character_id or character_id not in _world_personalities():   # Auto: the person's gender, then the closest personality
        gender = gender if gender in ("female", "male") else profile_gender(profile)
        if not gender:
            return {"voice_id": None, "speed": speed, "source": "agent default (gender unknown)", "gender": None}
        pers = {cid: c.get("personality") for cid, c in _world_personalities().items()}
        mine = [cid for cid, v in voices.items() if isinstance(v, dict) and v.get("voice_id") and v.get("gender") == gender]
        for want in CLOSEST.get(personality, [personality]):
            for cid in mine:
                if pers.get(cid) == want:
                    return {"voice_id": voices[cid]["voice_id"], "speed": speed, "source": f"{gender}, closest:{cid}", "gender": gender}
        if mine:
            return {"voice_id": voices[mine[0]]["voice_id"], "speed": speed, "source": f"{gender}:{mine[0]}", "gender": gender}
    return {"voice_id": None, "speed": speed, "source": "agent default"}


def _world_personalities() -> dict:
    try:
        return {c["id"]: c for c in json.loads((config.DATA_DIR / "characters.json").read_text()).get("characters", [])}
    except Exception:
        return {}


def character_voices(voices: list[dict], characters: list[dict] | None = None) -> list[dict]:
    """Multi-voice for 3D group chats (Pin Wei's group chat contract): one voice per world character, labelled with
    their first name, so a reply like "<Sarah>Hi.</Sarah><Priya>Hello.</Priya>" is spoken in two voices.
    Uses each character's designed voice from data/character_voices.json (the same one call_voice() sends in a solo
    call), so a person sounds the same alone and in a group. A character not in that file falls back to the SAME voice
    as static/app.js voiceFor() (gender pool, nth character of that gender). Untagged text uses the session's own voice."""
    designed = load_character_voices().get("voices") or {}
    if characters is None:
        try:
            characters = json.loads((config.DATA_DIR / "characters.json").read_text()).get("characters", [])
        except Exception:
            characters = []
    out, seen, same_gender = [], set(), {}
    for c in characters:
        hint, prof = c.get("voice_hint"), c.get("profile") or {}
        mine = (designed.get(c.get("id")) or {}).get("voice_id") if isinstance(designed.get(c.get("id")), dict) else None
        if not mine and (not [v for v in (voices or []) if not _designed(v)] or not hint and not isinstance(hint, dict)):   # same as app.js `!character?.voice_hint`
            continue
        hint = hint if isinstance(hint, dict) else {}
        g = (hint.get("gender") or "").lower()
        same_gender[g] = same_gender.get(g, -1) + 1   # nth character of this gender: spreads them over the voices
        premade = [v for v in (voices or []) if not _designed(v)]   # same pool as app.js voiceFor()
        pool = [v for v in premade if (v.get("gender") or "").lower() == g] or premade or [{"voice_id": None}]
        label = ((prof.get("preferred_name") or "").strip() or (prof.get("full_name") or "").strip().split(" ")[0])
        if not label or label in seen:
            continue
        seen.add(label)
        # ElevenLabs shows every label + description to the LLM, in solo calls too: keep it short and say it's group-only
        out.append({"label": label, "voice_id": mine or pool[same_gender.get(g, 0) % len(pool)]["voice_id"],
                    "description": f"Only in a group conversation the prompt says {label} is part of: {label}'s lines. Never otherwise."})
    return out[:MAX_SUPPORTED_VOICES]


def managed_config(personality: str | None = None, voices: list[dict] | None = None) -> dict:
    """Every conversation_config setting this app manages for an agent (the prompt text itself is sent per session).
    The voice_id is NOT included, so a voice picked in the dashboard is kept. With `voices` (voice.list_voices()),
    it also sets tts.supported_voices for group chats; that can't be sent per session, only set on the agent."""
    tts = {**TTS_SETTINGS, **PERSONALITY_TTS.get(personality or "", {})}
    sp = _speed((load_character_voices().get("personality_speed") or {}).get(personality or ""))
    if sp:   # the agent's default pace; each call also sends its character's own speed as an override
        tts["speed"] = sp
    if voices is not None:
        tts["supported_voices"] = character_voices(voices)
    return {
        "agent": {
            **AGENT_OPENING,          # first line comes from the opening_line dynamic variable
            "language": "en",
            "max_conversation_duration_message": GOODBYES.get(personality or "", SHARED_GOODBYE),
            "prompt": _llm_settings(),
        },
        "tts": tts,
        "asr": dict(ASR_SETTINGS),
        "vad": dict(VAD_SETTINGS),
        "turn": _turn_config(personality),
        "conversation": {"max_duration_seconds": MAX_DURATION_S},
    }


def config_changes(current: dict, wanted: dict, path: str = "") -> list[tuple[str, object, object]]:
    """Leaf-by-leaf differences between an agent's current conversation_config and `wanted` (for the dry run)."""
    out = []
    for k, v in wanted.items():
        here, cur = f"{path}.{k}" if path else k, (current or {}).get(k)
        if isinstance(v, dict) and isinstance(cur, dict):
            out += config_changes(cur, v, here)
        elif isinstance(v, list) and isinstance(cur, list) and v and all(isinstance(x, dict) for x in v + cur):
            # lists of objects (supported_voices): the API adds its own fields and may reorder, so pair them by label
            # and compare only the fields we set
            by = {c.get("label"): c for c in cur}
            if len(v) != len(cur) or any({f: (by.get(w.get("label")) or {}).get(f) for f in w} != w for w in v):
                out.append((here, cur, v))
        elif cur != v:
            out.append((here, cur, v))
    return out


def update_agent(agent_id: str, personality: str | None = None, voices: list[dict] | None = None) -> None:
    """Agent update (free, no conversation): every managed setting from this file, without recreating the agent."""
    _request("PATCH", f"/v1/convai/agents/{urllib.parse.quote(agent_id)}",
             {"conversation_config": managed_config(personality, voices)}, timeout=60)


def agent_config(voice_id: str | None = None, personality: str | None = None, voices: list[dict] | None = None) -> dict:
    """An agent we create once. Per-session prompt/voice are sent as overrides; turn-taking is per agent."""
    cc = managed_config(personality, voices)
    cc["agent"]["prompt"]["prompt"] = "You are a professional at a networking event. (Replaced per session.)"
    if voice_id:
        cc["tts"]["voice_id"] = voice_id
    return {
        "name": "Rapport – networking character" + (f" ({personality})" if personality else ""),
        "conversation_config": cc,
        "platform_settings": {
            **_analysis_settings(),   # ElevenLabs post-call analysis criteria (data/elevenlabs_analysis.json)
            "overrides": OVERRIDE_PERMISSIONS,
        },
    }


def create_agent(voice_id: str | None = None, personality: str | None = None, voices: list[dict] | None = None) -> str:
    agent_id = _request("POST", "/v1/convai/agents/create", agent_config(voice_id, personality, voices), timeout=60)["agent_id"]
    enable_overrides(agent_id)
    return agent_id


def enable_overrides(agent_id: str) -> dict:
    """Agent update (free, no conversation): allow the prompt/language/voice overrides and set the first
    message to the {{opening_line}} dynamic variable with a default placeholder."""
    _request("PATCH", f"/v1/convai/agents/{urllib.parse.quote(agent_id)}",
             {"conversation_config": {"agent": AGENT_OPENING},
              "platform_settings": {"overrides": OVERRIDE_PERMISSIONS}}, timeout=60)
    _ALLOWED.pop(agent_id, None)
    return allowed_overrides(agent_id)


_ALLOWED: dict[str, tuple[float, dict]] = {}


def allowed_overrides(agent_id: str) -> dict:
    """Which per-session overrides this agent allows: {"first_message", "language", "prompt", "voice_id"} -> bool.
    One read of the agent, cached for 5 minutes."""
    import time
    hit = _ALLOWED.get(agent_id)
    if hit and time.time() - hit[0] < 300:
        return hit[1]
    o = ((get_agent(agent_id).get("platform_settings") or {}).get("overrides") or {}).get("conversation_config_override") or {}
    a, t = o.get("agent") or {}, o.get("tts") or {}
    out = {"first_message": bool(a.get("first_message")), "language": bool(a.get("language")),
           "prompt": bool((a.get("prompt") or {}).get("prompt")), "voice_id": bool(t.get("voice_id")),
           "speed": bool(t.get("speed"))}
    _ALLOWED[agent_id] = (time.time(), out)
    return out


def safe_overrides(agent_id: str, overrides: dict) -> tuple[dict, list[str]]:
    """Drop any override the agent doesn't allow (sending it would end the call at once).
    first_message is ALWAYS dropped (not available on the free plan; the API flag can't be trusted for it),
    so pass the opening line via dynamic_variables instead. Returns (overrides to send, names of dropped
    fields other than first_message). If the agent can't be read, the rest is sent unchanged."""
    agent, tts, dropped = dict(overrides.get("agent") or {}), dict(overrides.get("tts") or {}), []
    agent.pop("firstMessage", None)
    try:
        ok = allowed_overrides(agent_id)
    except VoiceError:
        ok = {"prompt": True, "language": True, "voice_id": True, "speed": False}
    for key, flag in (("prompt", "prompt"), ("language", "language")):
        if key in agent and not ok[flag]:
            agent.pop(key); dropped.append(flag)
    if "voiceId" in tts and not ok["voice_id"]:
        tts.pop("voiceId"); dropped.append("voice_id")
    if "speed" in tts and not ok.get("speed"):
        tts.pop("speed"); dropped.append("speed")
    out = {"agent": agent} if agent else {}
    if tts:
        out["tts"] = tts
    return out, dropped


def get_agent(agent_id: str) -> dict:
    return _request("GET", f"/v1/convai/agents/{urllib.parse.quote(agent_id)}")


# ---------------- after a voice call: fill in lines we missed ----------------
def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (text or "").lower()).strip()


def backfill_transcript(s) -> dict:
    """ElevenLabs keeps its own transcript of every call. A user line can reach us after the call was saved (the 40 s
    lift ends while their last sentence is still being transcribed), so after a call we read ElevenLabs' transcript
    (GET /v1/convai/conversations/{id}: free, no credits) and add any USER line we don't have, at its time in the call.
    Also fixes a near-zero duration from ElevenLabs' call length. Saves the session if anything changed.
    Returns {"added": n, "done": bool} (done = ElevenLabs has finished with the call, no need to ask again)."""
    if getattr(s, "channel", None) != "voice" or not getattr(s, "el_conversation_id", None) or not config.ELEVENLABS_API_KEY:
        return {"added": 0, "done": True}
    try:
        conv = _request("GET", f"/v1/convai/conversations/{urllib.parse.quote(s.el_conversation_id)}")
    except Exception as e:   # never break saving over this
        log.warning("transcript backfill for %s: %s", s.id, e)
        return {"added": 0, "done": False}
    added, changed = 0, False
    with s.lock:
        ours = [_norm(l["text"]) for l in s.transcript if l["role"] == "user"]
        for t in conv.get("transcript") or []:
            text = (t.get("message") or "").strip()
            n = _norm(text)
            if t.get("role") != "user" or not n or text.startswith("(The lift has stopped at your floor") or any(n == o or n in o or o in n for o in ours if o):   # the game's 0:00 cue is not the player's line
                continue
            s.transcript.append({"turn": 0, "role": "user", "text": text, "t_ms": int(float(t.get("time_in_call_secs") or 0) * 1000),
                                 "source": "elevenlabs_transcript"})
            ours.append(n); added += 1
        if added:
            s.transcript.sort(key=lambda l: l.get("t_ms") or 0)
            for i, l in enumerate(s.transcript, 1):
                l["turn"] = i
            changed = True
        dur = (conv.get("metadata") or {}).get("call_duration_secs")
        if dur and s.ended_at is not None and s.ended_at - s.started_at < 1:
            s.ended_at = s.started_at + float(dur); changed = True
    if changed:
        s.save()
        log.info("session %s: added %d user line(s) from the ElevenLabs transcript", s.id, added)
    return {"added": added, "done": conv.get("status") in ("done", "failed")}


# ---------------- text mode: read the character's reply aloud in their own voice ----------------
TTS_CACHE = config.DATA_DIR / "cache" / "tts"   # git-ignored ("cache/")
TTS_MAX_CHARS = 700
_GROUP_PART_RE = re.compile(r"<([A-Z][\w ]{0,30})>(.*?)</\1>", re.S)


def _voice_by_first_name() -> dict:
    out = {}
    for cid, v in (load_character_voices().get("voices") or {}).items():
        if isinstance(v, dict) and v.get("voice_id"):
            out[(v.get("name") or cid).split()[0].lower()] = (cid, v)
    return out


def tts_parts(s, text: str) -> list[dict]:
    """Text mode read-aloud: the reply as one or more clips in the speaker's own ElevenLabs voice (a group reply is one
    clip per person). Only for text the character actually said in this session (no free-form TTS from the browser).
    Cached on disk, so a repeat costs nothing. Returns [] (silent, subtitles only) when there's no voice for them."""
    from . import character   # local import: character imports nothing from here at module level
    text = (text or "").replace("[offline demo]", "").strip()
    if not text or not config.ELEVENLABS_API_KEY or len(text) > TTS_MAX_CHARS:
        return []
    said = {character.clean_spoken(l["text"]).replace("[offline demo]", "").strip() for l in s.transcript if l["role"] == "ai"}
    if character.clean_spoken(text) not in said:
        return []
    t = {**TTS_SETTINGS, **PERSONALITY_TTS.get(s.personality, {})}
    groups = _GROUP_PART_RE.findall(text)
    if groups:
        names = _voice_by_first_name()
        parts = [(names.get(n.split()[0].lower(), (None, None))[1], body) for n, body in groups]
    else:
        tv = getattr(s, "tts_voice", None) or {}
        parts = [({"voice_id": tv.get("voice_id"), "speed": tv.get("speed")}, text)] if tv.get("voice_id") else []
    out = []
    for v, body in parts:
        body = character.clean_spoken(body).strip()
        if not v or not v.get("voice_id") or not body:
            continue
        settings = {"stability": t.get("stability", 0.35), "similarity_boost": t.get("similarity_boost", 0.75), "speed": _speed(v.get("speed")) or 1.0}
        key = hashlib.sha1(json.dumps([v["voice_id"], t["model_id"], settings, body]).encode()).hexdigest()[:20]
        path = TTS_CACHE / f"{key}.mp3"
        if not path.exists():
            try:
                audio = _tts_bytes(v["voice_id"], body, t["model_id"], settings)
            except Exception as e:   # no robotic fallback: that part is just silent
                log.warning("text-mode TTS failed: %s", e)
                continue
            TTS_CACHE.mkdir(parents=True, exist_ok=True)
            path.write_bytes(audio)
        out.append({"url": f"/api/tts/{key}.mp3"})
    return out


def _tts_bytes(voice_id: str, text: str, model_id: str, settings: dict) -> bytes:
    req = urllib.request.Request(f"{API}/v1/text-to-speech/{urllib.parse.quote(voice_id)}?output_format=mp3_44100_64",
                                 json.dumps({"text": text, "model_id": model_id, "voice_settings": settings}).encode(),
                                 {"xi-api-key": config.ELEVENLABS_API_KEY, "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()
