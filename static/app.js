/* Rapport — core client: navigation, profile setup, and the live conversation.
 *
 * Voice mode: ElevenLabs Agents does speech-to-text, turn-taking, barge-in
 * (it stops the AI's audio the moment you talk over it) and streaming speech.
 * This file listens to its events, records them as structured events on our
 * server, and passes the Conversation Manager's stage directions back into the
 * live character via sendContextualUpdate().
 *
 * Other scripts (dashboard.js, world.js, report.js, demo.js) use the globals
 * defined here: $, api, esc, S, go, startConversation, ...
 */
const $ = (id) => document.getElementById(id);
const api = async (path, body) => {
  const res = await fetch(path, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// ElevenLabs expressive audio tags (must match character.EXPRESSIVE_TAGS): performed by the voice, shown as labels in captions.
const TAG_RE = /\[(laughs|sighs|whispers|slow|excited|happy|shocked|angry|neutral|awkward)\]\s*/gi;   // + the 3D face emotion tags
// 3D group chats: "<Sarah>Hi.</Sarah><Priya>Hello.</Priya>" (character.SPEAKER_RE, lift3d.js splitSpeakers) -> "Sarah: Hi. Priya: Hello."
// Only lines that ARE group lines (start with a speaker tag, or contain a closed pair) are touched, so "<Enter>" or "I <3" stay.
const SPEAKER_PAIR = /<([A-Z][\w ]{0,30})>([\s\S]*?)<\/\1>/g;
const isGroupLine = (s) => /^\s*<[A-Z][\w ]{0,30}>/.test(s) || new RegExp(SPEAKER_PAIR.source).test(s)
  || [...s.matchAll(/<\/?([A-Z][\w ]{0,30})>/g)].some((m) => (S.characters || []).some((c) => (c.profile?.preferred_name || c.profile?.full_name?.split(" ")[0]) === m[1]));   // cut mid-line: "Oh yes. <Priya>Well I"
const speakerText = (s) => { s = String(s ?? ""); return !isGroupLine(s) ? s
  : s.replace(SPEAKER_PAIR, " $1: $2 ").replace(/<\/?[A-Z][\w ]{0,30}>/g, " ").replace(/\s{2,}/g, " ").trim(); };
// Words only: drop *actions*, _actions_, (actions) and [tags] that aren't allowed audio tags. Mirrors engine/character.py clean_spoken.
const SPOKEN_TAGS = ["laughs", "sighs", "whispers", "slow", "excited", "offline demo"];
const cleanSpoken = (s) => String(s ?? "")
  .replace(/\*[^*\n]{1,80}\*|(?<!\w)_[^_\n]{1,80}_(?!\w)|\([^()\n]{1,80}\)/g, " ")
  .replace(/\[([^\[\]\n]{1,40})\]/g, (m, t) => (SPOKEN_TAGS.includes(t.trim().toLowerCase()) ? m : " "))
  .replace(/[ \t]{2,}/g, " ").replace(/(<[A-Z][\w ]{0,30}>)[ \t]+/g, "$1").replace(/\s+([,.!?…])/g, "$1").replace(/(^|\n)[ \t]*[,.;:]\s*/g, "$1").trim();
const stripTags = (s) => speakerText(s).replace(TAG_RE, "").replace(/\s{2,}/g, " ").trim();
const tagHtml = (s) => esc(speakerText(s)).replace(TAG_RE, (_m, tag) => `<i class="etag" title="ElevenLabs expressive tag">[${tag.toLowerCase()}]</i> `);
const initials = (name) => (name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

const S = {
  status: null, characters: null, event: null, voices: [],
  personality: "friendly", mode: "coffee", channel: "voice",          // custom-practice choices
  session: null, conv: null, startedAt: 0, timerId: null, minutes: 15, // live session
  aiSpeaking: false, userSpeaking: false, vadLowSince: 0, muted: false,
  userTurnSeq: 0, closingSent: { soon: false, up: false }, ended: true,
  origin: "setup", npcId: null, demo: false, screen: "dashboard", view: "2d", interest: null,
};
const t = () => Date.now() - S.startedAt; // ms since session start

// ---------------- navigation ----------------
const SCREENS = ["dashboard", "setup", "world", "lift3d", "live", "reports", "report"];
function show(id) {
  if (S.screen === "world" && id !== "world") window.World?.leave();
  if (S.screen === "lift3d" && id !== "lift3d") window.Lift3D?.leave();
  SCREENS.forEach((x) => $(x).classList.toggle("hidden", x !== id));
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.go === id || (id === "report" && b.dataset.go === "reports")));
  $("nav").classList.toggle("hidden", id === "live");
  S.screen = id;
  window.scrollTo(0, 0);
}
function go(id) {
  if (S.screen === "live" && !S.ended) return; // finish the conversation first
  show(id);
  if (id === "dashboard") window.Dashboard?.refresh();
  if (id === "reports") window.Dashboard?.renderReportList();
  if (id === "world") window.World?.enter();
  if (id === "lift3d") {
    if (window.Lift3D) window.Lift3D.enter();
    else document.getElementById("l3Hint").textContent = "The 3D engine didn't load — check your internet connection.";
  }
}
document.querySelectorAll("#nav button").forEach((b) => (b.onclick = () => go(b.dataset.go)));

// ---------------- boot ----------------
async function init() {
  try {
    [S.status, { characters: S.characters, event: S.event }] = await Promise.all([api("/api/status"), api("/api/characters")]);
  } catch (e) {
    document.body.insertAdjacentHTML("afterbegin", `<div class="demo-banner">Can't reach the Rapport server: ${esc(e.message)}. Is start.command running?</div>`);
    return;
  }
  const llmName = S.status.llm_provider === "openai" ? "OpenAI" : "Claude";
  $("statusPills").innerHTML = [
    S.status.mock_mode ? `<span class="pill warn">${S.status.voice_only_mode ? "Manager offline" : "Offline demo"}, no ${llmName} key</span>` : `<span class="pill ok">${llmName} connected</span>`,
    S.status.voice_ready ? `<span class="pill ok">Voice ready</span>` : `<span class="pill warn">Voice not set up</span>`,
  ].join("");
  if (S.status.voice_only_mode) {   // third state: real ElevenLabs voice, scripted director, no scored review
    document.body.insertAdjacentHTML("afterbegin", `<div class="demo-banner" id="voiceOnlyBanner">🎙 <b>Voice live, manager offline.</b> The character talks for real through ElevenLabs, but there's no ${llmName} key, so the hidden director is scripted and the review won't be scored.</div>`);
  }

  // custom practice screen
  renderChoices("personalities", S.status.personalities, "personality", (v) => v.blurb);
  renderChoices("modes", Object.fromEntries(Object.entries(S.status.modes).filter(([k]) => k !== "lift" && k !== "event")), "mode", (v) => `${v.minutes === 2 ? "1–2" : "~" + v.minutes} min`);
  setChannel(S.status.voice_ready ? "voice" : "text");
  document.querySelectorAll("#channel button").forEach((b) => (b.onclick = () => setChannel(b.dataset.v)));
  if (S.status.voice_ready) {
    api("/api/voices").then(({ voices, character_voices }) => {
      S.characterVoices = character_voices || {};
      $("voicePick").options[0].textContent = "Auto: Singaporean voice that fits the personality";
      S.voices = voices.filter((v) => !(v.category === "generated" || /^Rapport/.test(v.name || "")));   // voiceFor's premade pool
      // the Rapport characters' designed voices first (light Singaporean English), then the account's other voices
      const mine = new Set(Object.values(S.characterVoices?.voices || {}).map((v) => v.voice_id));
      $("voicePick").innerHTML += `<option value="agent">ElevenLabs agent default</option>`
        + Object.values(S.characterVoices?.voices || {}).map((v) => `<option value="${esc(v.voice_id)}">${esc(v.name)}'s voice · ${esc(v.gender || "")} · Singaporean</option>`).join("")
        + voices.filter((v) => !mine.has(v.voice_id)).map((v) => `<option value="${v.voice_id}">${esc(v.name)}${v.gender ? " · " + esc(v.gender) : ""}${v.accent ? " · " + esc(v.accent) : ""}</option>`).join("");
    }).catch(() => {});
  }
  $("loadSample").onclick = async () => {
    await loadSample();
    $("extractMsg").textContent = ""; $("startMsg").textContent = "";
    $("sampleNote").classList.remove("hidden");
  };
  // while the sample is in use, picking a personality swaps in that personality's own person (name + voice match)
  document.querySelectorAll("#personalities button").forEach((b) => b.addEventListener("click", () => { if (usingSample()) loadSample(); }));
  $("extractBtn").onclick = extractProfile;
  $("uploadFile").onchange = uploadProfile;
  $("startBtn").onclick = startCustom;
  restoreProfile();

  window.Dashboard?.init();
  go("lift3d");   // the game opens on its loading screen, then the start menu
}

// ---- "Use sample profile": one sample person per personality (busy Sarah, difficult Priya, formal Germaine,
// friendly Marcus, curious Pinwei), so the name, transcript, report and Singaporean voice all match ----
async function loadSample() {
  const s = await api(`/api/sample-profile/${encodeURIComponent(S.personality)}`);
  S.sample = s; fillProfile(s.profile);
  try { localStorage.setItem("rapport.sample", JSON.stringify(s)); } catch {}
}
/** The form still holds the sample person (not edited to someone else). */
function usingSample() { return !!S.sample?.profile?.full_name && $("f_name").value.trim() === S.sample.profile.full_name; }

function renderChoices(elId, items, key, sub) {
  $(elId).innerHTML = Object.entries(items).map(([k, v]) =>
    `<button class="choice${S[key] === k ? " sel" : ""}" data-k="${k}"><b>${esc(v.label)}</b><span>${esc(sub(v))}</span></button>`).join("");
  $(elId).querySelectorAll("button").forEach((b) => (b.onclick = () => {
    S[key] = b.dataset.k;
    $(elId).querySelectorAll("button").forEach((x) => x.classList.toggle("sel", x === b));
  }));
}

function setChannel(v) {
  if (v === "voice" && !S.status.voice_ready) v = "text";
  S.channel = v;
  document.querySelectorAll("#channel button").forEach((b) => b.classList.toggle("sel", b.dataset.v === v));
  $("voicePickWrap").classList.toggle("hidden", v !== "voice");
  $("channelNote").textContent = !S.status.voice_ready
    ? "Voice needs the ElevenLabs key + agent (see README). Text mode works now."
    : v === "voice" ? "Use headphones if you can — it stops the AI hearing itself. You can talk over the AI at any time. Your mic is also analysed once for pace and filler words (ElevenLabs Scribe; the audio isn't stored)."
      : "Text mode is for testing the character without using voice minutes.";
}

// ---------------- profile form ----------------
const lines = (s) => (s || "").split("\n").map((x) => x.trim()).filter(Boolean);
function readProfile() {
  const split3 = (l) => l.split("|").map((x) => x.trim());
  return {
    ...(window.ProfilePrep?.extras() || {}),   // fields the form doesn't show (About, skills, prep questions): profile_prep.js
    full_name: $("f_name").value.trim(), current_title: $("f_title").value.trim(), current_company: $("f_company").value.trim(),
    previous_roles: lines($("f_prev").value).map((l) => { const [title = "", company = "", dates = ""] = split3(l); return { title, company, dates }; }),
    education: lines($("f_edu").value).map((l) => { const [degree = "", institution = "", years = ""] = split3(l); return { degree, institution, years }; }),
    highlights: lines($("f_high").value),
  };
}
function fillProfile(p) {
  $("f_name").value = p.full_name || ""; $("f_title").value = p.current_title || ""; $("f_company").value = p.current_company || "";
  $("f_prev").value = (p.previous_roles || []).map((r) => [r.title, r.company, r.dates].join(" | ")).join("\n");
  $("f_edu").value = (p.education || []).map((e) => [e.degree, e.institution, e.years].join(" | ")).join("\n");
  $("f_high").value = (p.highlights || []).join("\n");
  window.ProfilePrep?.show(p);
}
document.head.appendChild(Object.assign(document.createElement("script"), { src: "/profile_prep.js" }));   // prep card (Germaine)
function saveProfile(p) { try { localStorage.setItem("rapport.profile", JSON.stringify(p)); } catch {} }
function restoreProfile() {
  try {
    const p = JSON.parse(localStorage.getItem("rapport.profile") || "null"); if (p) fillProfile(p);
    const s = JSON.parse(localStorage.getItem("rapport.sample") || "null");
    S.sample = s && p && s.profile?.full_name === p.full_name ? s : null;
  } catch {}
}

async function extractProfile() {
  $("extractMsg").textContent = "Extracting…"; $("extractBtn").disabled = true;
  try { fillProfile(await api("/api/profile/extract", { text: $("pasteText").value })); $("extractMsg").textContent = "Done — review and edit below."; $("sampleNote").classList.add("hidden"); }
  catch (e) { $("extractMsg").textContent = e.message; }
  finally { $("extractBtn").disabled = false; }
}

async function uploadProfile(e) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { $("extractMsg").textContent = "That file is larger than 5 MB."; return; }
  $("extractMsg").textContent = `Reading ${file.name}…`;
  try {
    const b64 = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(",")[1] || "");
      r.onerror = () => reject(new Error("Couldn't read the file."));
      r.readAsDataURL(file);
    });
    const res = await api("/api/profile/upload", { filename: file.name, data: b64 });
    fillProfile(res.profile);
    $("pasteText").value = res.text;
    $("sampleNote").classList.add("hidden");
    $("extractMsg").textContent = `Extracted from ${file.name} — please review and edit below.` + (S.status.mock_mode ? " (Offline mode: only a rough guess — add a Claude or OpenAI key for proper extraction.)" : "");
  } catch (err) { $("extractMsg").textContent = err.message; }
}

async function startCustom() {
  $("startMsg").textContent = "";
  const profile = readProfile();
  if (!profile.full_name) { $("startMsg").textContent = "Add at least the person's name (or use the sample profile)."; return; }
  saveProfile(profile);
  $("startBtn").disabled = true;
  try {
    // sample person: send their character id, so the server uses THEIR voice; else the server picks a voice of the
    // profile's gender (or the agent default if it can't tell) - engine/voice.py call_voice
    const sample = usingSample() ? S.sample : null;
    await startConversation({ profile, personality: S.personality, mode: S.mode, channel: S.channel, voice_id: $("voicePick").value || null, origin: "setup",
      npcId: sample?.character_id || null, gender: sample?.gender || "female" });
  } catch (e) { $("startMsg").textContent = e.message; show("setup"); }
  finally { $("startBtn").disabled = false; }
}

/** Picks a stable ElevenLabs voice for a world character, matching its gender hint. */
function voiceFor(character, index) {
  if (!S.voices.length || !character?.voice_hint) return null;
  const g = (character.voice_hint.gender || "").toLowerCase();
  const pool = S.voices.filter((v) => (v.gender || "").toLowerCase() === g);
  const list = pool.length ? pool : S.voices;
  // nth character of this gender (not the overall index), so people in one group don't share a voice.
  // Must match engine/voice.py character_voices() (group-chat multi-voice).
  const same = (S.characters || []).filter((c) => c?.voice_hint && (c.voice_hint.gender || "").toLowerCase() === g);
  const n = same.indexOf(character), k = n >= 0 ? n : index;
  if (k < 0) return null;   // not a world character (the menu's personalised practice): the server picks by gender
  return list[k % list.length].voice_id;
}

// ---------------- starting a session (used by custom practice AND the world) ----------------
async function startConversation({ profile, personality, mode, channel, voice_id = null, origin = "setup", npcId = null, view = "2d", gender = "female", inWorld = false }) {
  window.VoiceNav?.pauseConversation();
  try {
    if (channel === "voice") {
      try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((tr) => tr.stop()); }
      catch { throw new Error("Microphone permission was blocked. Allow the mic in your browser's address bar and try again."); }
    }
    // character_id: the server sends that character's own designed voice + pace (data/character_voices.json)
    const res = await api("/api/session/start", { profile, personality, mode, channel, voice_id, character_id: npcId,
      gender: origin === "setup" ? null : gender, clone_voice: channel === "voice" && cloneOptIn() });   // Custom practice: the server reads the gender from the profile itself
    Object.assign(S, {
      session: res, mode: res.mode, personality: res.personality, channel, minutes: res.minutes,
      ended: false, lastCoffee: null, closingSent: { soon: false, up: false }, userTurnSeq: 0, origin, npcId, demo: false, view, interest: null, npcGender: gender, leaving: false, lastPoll: Date.now(),
      aiSpeaking: false, userSpeaking: false, muted: false, cue: "",
      inWorld,   // 3D walk-up chat: stay in the 3D world (subtitles only), no conversation screen
    });
    S.voiceSource = res.voice_source || "";   // whose voice this call uses (static/voice_lines.js speakerFor)
    if (origin === "setup" && res.gender) S.npcGender = res.gender;   // read-aloud / avatar voice matches the person
    enterLive(profile);
    if (channel === "voice") {
      try { await startVoice(res); }
      catch (e) { S.ended = true; clearInterval(S.timerId); stopMicRecording(false); if (S.inWorld) throw e; show(origin); if (origin === "world") window.World?.enter(); if (origin === "lift3d") window.Lift3D?.enter(); throw e; }
    } else startText(res);
  } catch (error) {
    window.VoiceNav?.resumeConversation();
    throw error;
  }
}

function enterLive(profile) {
  if (!S.inWorld) show("live");
  $("live").classList.toggle("live-3d", S.view === "3d");
  if (S.view === "3d" && !S.inWorld) window.Lift3D?.mountInLive();
  $("whoName").textContent = profile.full_name;
  $("whoName").dataset.first = profile.preferred_name || profile.full_name.split(/\s+/)[0];
  $("whoTitle").textContent = [profile.current_title, profile.current_company].filter(Boolean).join(" · ");
  $("avatar").textContent = initials(profile.full_name);
  $("modeBadge").textContent = S.status.modes[S.mode].label + " · " + S.status.personalities[S.personality].label;
  $("captions").innerHTML = ""; $("dFacts").innerHTML = ""; $("dDirection").textContent = "—";
  $("dPhase").textContent = "opening"; $("dTopic").textContent = "—";
  $("textForm").classList.toggle("hidden", S.channel !== "text");
  $("muteBtn").classList.toggle("hidden", S.channel !== "voice");
  ["chipMic", "chipUser", "chipAi"].forEach((id) => $(id).classList.toggle("hidden", S.channel !== "voice"));
  $("muteBtn").textContent = "Mute mic"; $("chipMic").textContent = "🎙 Mic on";
  $("demoBanner").classList.add("hidden");
  setInterest(null);
  S.startedAt = Date.now();
  clearInterval(S.timerId); S.timerId = setInterval(tick, 500); tick();
}

// ---------------- voice mode ----------------
async function startVoice(res) {
  if (!window.ElevenLabsClient) throw new Error("The ElevenLabs voice library didn't load (check your internet connection).");
  setStatus("Connecting to voice…"); setOrb("thinking");
  if (res.voice_warning) logEvent("voice_warning", "system", res.voice_warning);
  const warn = (res.voice_warning ? " ⚠ " + res.voice_warning : "") + (res.voice_note ? " · " + res.voice_note : "");
  S.conv = await window.ElevenLabsClient.Conversation.startSession({
    ...res.voice,                       // conversationToken + connectionType (or signedUrl)
    overrides: res.overrides,           // this character's prompt and voice
    dynamicVariables: res.dynamic_variables,  // opening_line = the character's first line (free-plan safe)
    onConnect: (info) => { saveConversationId(0, info?.conversationId); setStatus((res.first_message ? "Connected — say hello when you're ready." : "Connected — they're on their phone. Your move: say something.") + warn); setOrb("listening"); },
    onDisconnect: (d) => { if (!S.ended) { logEvent("connection_error", "system", d?.message || d?.reason || "disconnected"); finish(d?.reason === "agent" ? "agent_ended" : "disconnected"); } },
    onError: (msg) => { setStatus("Voice error: " + msg); logEvent("connection_error", "system", String(msg)); },
    onModeChange: ({ mode }) => {
      const speaking = mode === "speaking";
      if (speaking === S.aiSpeaking) return;
      S.aiSpeaking = speaking;
      logEvent(speaking ? "ai_started_speaking" : "ai_finished_speaking", "ai");
      $("chipAi").textContent = speaking ? `${firstName()} is speaking` : "Listening…";
      $("chipAi").classList.toggle("ai-on", speaking);
      setOrb(speaking ? "speaking" : (S.userSpeaking ? "user" : "listening"));
    },
    onVadScore: ({ vadScore }) => onVad(vadScore),
    onInterruption: () => {
      window.Lift3D?.onInterrupted?.();
      // ElevenLabs has already cut the AI's audio. Record it and show it.
      reportInterruption();
      flashInterrupt();
      S.aiSpeaking = false; setOrb("user");
    },
    onAgentResponseCorrection: (c) => {
      // What the AI actually got to say before being interrupted.
      api(`/api/session/${S.session.session_id}/correct`, { text: c.corrected_agent_response }).catch(() => {});
      const last = [...$("captions").querySelectorAll(".line.ai")].pop();
      if (last) { last.querySelector(".txt").textContent = c.corrected_agent_response; last.classList.add("cut"); }
    },
    onMessage: (m) => onMessage(m),
  });
  startMicRecording();
}

// ---------------- speech metrics: record ONLY your mic during a voice call, analysed once by ElevenLabs Scribe ----------------
async function startMicRecording() {
  if (!window.MediaRecorder || S.rec) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const mime = MediaRecorder.isTypeSupported?.("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : { audioBitsPerSecond: 64000 });   // 64 kbps: clean enough to clone from
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.start(1000);
    S.rec = { rec, stream, chunks };
  } catch { S.rec = null; }   // no recording = speech metrics show "Not measured"
}
async function stopMicRecording(upload) {
  const r = S.rec; S.rec = null;
  if (!r) return;
  await new Promise((done) => { r.rec.onstop = done; try { r.rec.stop(); } catch { done(); } });
  r.stream.getTracks().forEach((tr) => tr.stop());
  if (!upload) return;
  const blob = new Blob(r.chunks, { type: r.rec.mimeType || "audio/webm" });
  if (blob.size < 2000 || blob.size > 6e6) return;
  const b64 = await new Promise((resolve) => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result).split(",")[1] || ""); fr.onerror = () => resolve(""); fr.readAsDataURL(blob); });
  if (!b64) return;
  setStatus(cloneOptIn() ? "Measuring your speaking pace and cloning your voice (ElevenLabs)…" : "Measuring your speaking pace (ElevenLabs Scribe)…");
  try {
    const res = await api(`/api/session/${S.session.session_id}/speech`, { data: b64, mime: blob.type });
    if (res.own_voice) {   // report.js shows "Hear it in your voice" when this is true
      if (S.status) S.status.own_voice_ready = !!res.own_voice_ready;
      setStatus(res.own_voice.note);
    }
  } catch {}
}

// ---------------- "Clone my voice from this call" (consent tick box, off by default; remembered on this device) ----------------
const CLONE_KEY = "rapport.cloneFromCall";
function cloneOptIn() { try { return localStorage.getItem(CLONE_KEY) === "1"; } catch { return false; } }
function mountCloneTick() {
  if ($("cloneTick")) return;
  const at = $("channelNote");
  if (!at) return;
  const lab = document.createElement("label");
  lab.className = "readaloud clone-tick";
  lab.title = "Your mic audio from the call makes an ElevenLabs voice clone, then is discarded. One clone is kept and replaced by your next call.";
  lab.innerHTML = `<input type="checkbox" id="cloneTick" /> 🗣 Clone my voice from this call, so the report can play the better lines in my own voice (voice calls, needs 30 s+ of you talking; headphones recommended)`;
  at.before(lab);
  const box = $("cloneTick");
  box.checked = cloneOptIn();
  box.onchange = () => { try { localStorage.setItem(CLONE_KEY, box.checked ? "1" : "0"); } catch {} };
}
document.addEventListener("DOMContentLoaded", mountCloneTick);
if (document.readyState !== "loading") mountCloneTick();

/** Tells our server the ElevenLabs conversation ID, so the report can fetch ElevenLabs' post-call analysis. */
function saveConversationId(tries = 0, fromEvent = null) {
  let cid = fromEvent;
  try { cid = cid || S.conv?.getId?.(); } catch {}
  if (!cid) { if (tries < 10 && !S.ended) setTimeout(() => saveConversationId(tries + 1), 500); return; }
  S.elConversationId = cid;
  api(`/api/session/${S.session.session_id}/meta`, { el_conversation_id: cid }).catch(() => {});
}

/** Each interruption costs the character's interest; after a personality-dependent number they get irritated, check out,
 * then leave
 * (engine/manager.py on_interruption). The server answers with the new interest and, at a step, a stage direction. */
async function reportInterruption() {
  if (!S.session || S.demo) return;
  const id = S.session.session_id;
  try {
    const r = await api(`/api/session/${id}/event`, { type: "user_interrupted_ai", speaker: "user", t_ms: t() });
    if (S.ended || S.session?.session_id !== id || !r.counted) return;
    if (r.interest != null) { S.interest = r.interest; setInterest(r.interest); }
    if (r.stage_direction) { S.conv?.sendContextualUpdate(r.stage_direction); updateDirector(null, r.stage_direction); }
    if (r.cue) {
      S.cue = r.cue; setStatus(r.cue);   // stays on the status line (text replies don't clear it)
      window.Lift3D?.onCue?.(r.cue);     // optional hook: 3D walk-up chats have no conversation screen, so the game can show it
    }
    if (r.leave) leaveAfterReply();
  } catch {}
}
/** Voice: the exit line comes in their next reply, so wait for it to start (up to 12 s) before they leave. */
async function leaveAfterReply() {
  if (S.channel === "voice") {
    const t0 = Date.now();
    while (!S.aiSpeaking && !S.ended && Date.now() - t0 < 12000) await new Promise((r) => setTimeout(r, 250));
  }
  theyLeave("interrupted");
}

// Dev only (?dev=1 in the URL): a button that fakes one interruption, to test every interrupt-disengage stage quickly.
if (new URLSearchParams(location.search).has("dev")) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "chip"; b.id = "devInterrupt"; b.textContent = "⚡ Simulate interruption (dev)";
  b.onclick = () => { if (S.session && !S.ended) { reportInterruption(); flashInterrupt(); } };
  ($("chipInterrupt")?.parentElement || document.body).appendChild(b);
}

function flashInterrupt() {
  const chip = $("chipInterrupt"); chip.classList.remove("hidden");
  clearTimeout(chip._t); chip._t = setTimeout(() => chip.classList.add("hidden"), 2500);
}

function onVad(score) {
  const now = Date.now();
  const on = window.Settings?.vadOn?.() ?? 0.6;   // microphone sensitivity (Settings)
  if (score > on) {
    S.vadLowSince = 0;
    if (!S.userSpeaking && !S.muted) {
      S.userSpeaking = true;
      logEvent("user_started_speaking", "user");
      $("chipUser").classList.add("on");
      if (!S.aiSpeaking) setOrb("user");
    }
  } else if (S.userSpeaking && score < on / 2) {
    if (!S.vadLowSince) S.vadLowSince = now;
    else if (now - S.vadLowSince > 700) endUserSpeech();
  }
}
function endUserSpeech() {
  if (!S.userSpeaking) return;
  S.userSpeaking = false; S.vadLowSince = 0;
  logEvent("user_finished_speaking", "user");
  $("chipUser").classList.remove("on");
  if (!S.aiSpeaking) setOrb("thinking");
}

async function onMessage(m) {
  const role = (m.role || m.source) === "user" ? "user" : "ai";
  const text = (m.message || "").trim();
  if (!text) return;
  if (role === "user" && text.startsWith("(The lift has stopped at your floor")) return;   // the game's 0:00 cue, not the player
  addCaption(role, text);
  if (role === "user") {
    endUserSpeech();
    const seq = ++S.userTurnSeq;
    try {
      const r = await api(`/api/session/${S.session.session_id}/line`, { role, text, t_ms: t() });
      // Ignore directions for an older turn if the user has already said something newer.
      if (seq === S.userTurnSeq && r.stage_direction && S.conv && !S.ended) S.conv.sendContextualUpdate(r.stage_direction);
      updateDirector(r.state, r.stage_direction);
    } catch (e) { console.warn("manager:", e.message); }
  } else {
    api(`/api/session/${S.session.session_id}/line`, { role, text, t_ms: t() }).catch(() => {});
  }
}

// ---------------- text mode ----------------
function startText(res) {
  setStatus(res.first_message ? "Text mode — type what you'd say out loud." : "They're on their phone. Your move — type what you'd say.");
  if (res.first_message) { addCaption("ai", res.first_message); speakReply(res.first_message); }
  setOrb("listening");
  $("textInput").value = "";
  if (!S.inWorld) $("textInput").focus();   // in the 3D world, Enter opens a small type line instead
  $("textForm").onsubmit = async (e) => {
    e.preventDefault();
    const text = $("textInput").value.trim();
    if (!text || S.ended) return;
    // typing while they talk = interrupting them; so is sending within 1.5 s of them finishing (talking over the end of their sentence)
    if (!interruptSpeech() && READ.endedAt && Date.now() - READ.endedAt < 1500) { READ.endedAt = 0; reportInterruption(); flashInterrupt(); }
    $("textInput").value = ""; addCaption("user", text); setOrb("thinking"); setStatus(`${firstName()} is typing…`); showTyping(true);
    try {
      const r = await api(`/api/session/${S.session.session_id}/text`, { text });
      showTyping(false);
      addCaption("ai", r.reply); updateDirector(r.state, r.stage_direction); setOrb("listening"); setStatus(S.cue || "");
      speakReply(r.reply);   // read-aloud plays the reply itself (its opener included); there's no separate filler clip in text mode
    } catch (err) { showTyping(false); setStatus(err.message); setOrb("listening"); }
  };
}

// ---------------- read replies aloud in text mode: the character's own ElevenLabs voice ----------------
// The server turns the reply into clips in the speaker's voice (engine/voice.py tts_parts; cached, ~0.2 credits per
// character the first time). No voice = subtitles only. Never the browser's robotic voices.
const READ = { audio: null, parts: [], i: 0, text: "", group: false, endedAt: 0 };
document.getElementById("readAloud")?.closest("label")?.setAttribute("title", "Reads replies in the character's own Singaporean ElevenLabs voice (about 0.2 credits per character)");
async function speakReply(text) {
  if (!$("readAloud")?.checked || S.ended || S.demo || !S.session) return;
  const id = S.session.session_id;
  let parts = [];
  try { parts = (await api(`/api/session/${id}/tts`, { text })).parts || []; } catch { return; }
  if (!parts.length || S.ended || S.session?.session_id !== id) return;
  stopReading();
  Object.assign(READ, { parts, i: 0, text: stripTags(text.replace(/^\[offline demo\]\s*/i, "")), group: isGroupLine(text) });
  S.aiSpeaking = true; setOrb("speaking");
  playReadPart();
}
function playReadPart() {
  const a = new Audio(READ.parts[READ.i].url);
  a.volume = window.Settings?.voice ?? 1;
  READ.audio = a;
  a.onended = a.onerror = () => {
    if (READ.audio !== a) return;
    if (++READ.i < READ.parts.length) return playReadPart();
    READ.audio = null; S.aiSpeaking = false; READ.endedAt = Date.now(); if (!S.ended) setOrb("listening");
  };
  a.play().catch(() => a.onended());
}
function stopReading() { const a = READ.audio; READ.audio = null; if (a) a.pause(); S.aiSpeaking = false; window.Lift3D?.onInterrupted?.(); }
function interruptSpeech() {
  if (!READ.audio) return false;
  const a = READ.audio, frac = (READ.i + (a.duration ? a.currentTime / a.duration : 0)) / READ.parts.length;
  const said = READ.text.slice(0, Math.floor(READ.text.length * frac)).replace(/\s+\S*$/, "") + "…";
  stopReading();
  reportInterruption(); flashInterrupt();
  // group line: READ.text has lost the speaker tags, so only mark the saved line as cut (the report needs who said what)
  api(`/api/session/${S.session.session_id}/correct`, { text: said, keep_text: READ.group }).catch(() => {});
  const last = [...$("captions").querySelectorAll(".line.ai")].pop();
  if (last) { last.querySelector(".txt").textContent = said; last.classList.add("cut"); }
  return true;
}

// ---------------- timer + closing ----------------
async function tick() {
  const secs = Math.floor(t() / 1000), total = S.minutes * 60;
  $("timer").textContent = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  $("ringFg").style.strokeDashoffset = String(641 * (1 - Math.min(1, secs / total)));
  const remaining = total - secs;
  // Hard stop: a voice call ends when the mode's time is up (credits). If they're mid-sentence, up to 8 s to finish it.
  // (Every agent also has a 16-min cap on the ElevenLabs side, engine/voice.py MAX_DURATION_S.)
  // (the 3D lift ends its own call at 0:00 after the goodbye: lift3d.js liftArrived)
  if (S.channel === "voice" && !S.ended && S.conv && remaining <= 0 && (!S.aiSpeaking || remaining <= -8) && !(S.inWorld && S.mode === "lift")) { finish("time_limit"); return; }
  if (S.mode === "event") {
    if (!S.ended && Date.now() - (S.lastPoll || 0) > 5000) { S.lastPoll = Date.now(); pollEventTime(); }
    return;
  }
  if (S.channel !== "voice" || S.ended || !S.conv) return;
  // same seconds as engine/manager.py CUE_AT: the 40 s lift ride cues late so the pitch isn't cut off after one line
  // lift: no early goodbye; a "keep it short" cue at 12 s, and the goodbye itself at exactly 0:00 (lift3d.js liftArrived)
  const [upAt, soonAt] = S.mode === "lift" ? [-999, 12] : S.mode === "elevator" ? [10, 25] : [10, 90];
  const key = remaining <= upAt ? "up" : remaining <= soonAt ? "soon" : null;   // "up" early so the goodbye fits
  if (key && !S.closingSent[key]) {
    S.closingSent[key] = true;
    try { const r = await api(`/api/session/${S.session.session_id}/time`, {}); if (r.stage_direction) { S.conv.sendContextualUpdate(r.stage_direction); updateDirector(null, r.stage_direction); } } catch {}
  }
}

// ---------------- networking event: hidden time budget, goodbyes ----------------
async function pollEventTime() {
  if (S.ended || !S.session || S.leaving) return;
  try {
    const r = await api(`/api/session/${S.session.session_id}/time`, {});
    if (r.stage_direction) { S.conv?.sendContextualUpdate(r.stage_direction); updateDirector(null, r.stage_direction); }
    if (r.leave) theyLeave();
  } catch {}
}
async function theyLeave(reason = null) {
  if (S.leaving || S.ended) return;
  S.leaving = true;
  if (S.channel === "text" && reason === "interrupted") {
    // the reply to the message that interrupted them already carries the exit line; give it a moment to arrive
    await new Promise((r) => setTimeout(r, 2500));
  } else if (S.channel === "text") {  // in text mode they say goodbye on their own
    try { const r = await api(`/api/session/${S.session.session_id}/nudge`, {}); addCaption("ai", r.reply); speakReply(r.reply); } catch {}
  }
  const inLift = S.origin === "lift3d" && S.mode === "lift";
  if (!inLift) window.Lift3D?.onLeave?.();   // rooftop: they walk off while saying goodbye
  setStatus("They're heading off…");
  const t0 = Date.now();
  await new Promise((r) => setTimeout(r, 800));
  while (S.aiSpeaking && Date.now() - t0 < 9000) await new Promise((r) => setTimeout(r, 300));
  if (inLift) {
    // 3D lift: after the goodbye, the lift stops at the next floor and they step out (lift3d.js, Lift3D.onLeave returns a
    // Promise that resolves once they're out), then the report opens. Without that hook the report just opens.
    const id = S.session.session_id;
    const out = window.Lift3D?.onLeave?.({ reason });   // called BEFORE finish so the lift scene isn't reset
    await finish("they_left", { quiet: true });         // hang up + save; the 3D view goes full screen
    if (out?.then) await Promise.race([out, new Promise((r) => setTimeout(r, 15000))]);
    if (!S.inWorld) openReport(id, { backTo: "lift3d" });   // 3D walk-up chats (Pin Wei's PR #7) stay in the world; finish() told Lift3D
    return;
  }
  setTimeout(() => finish("they_left"), 1800);
}

// ---------------- ending ----------------
$("endBtn").onclick = () => $("confirmEnd").showModal();
$("cancelEnd").onclick = (e) => { e.preventDefault(); $("confirmEnd").close(); };
$("confirmEndBtn").onclick = () => { $("confirmEnd").close(); if (S.demo) endDemo(); else finish("user_ended"); };
$("muteBtn").onclick = () => {
  S.muted = !S.muted; S.conv?.setMicMuted(S.muted);
  logEvent(S.muted ? "mic_muted" : "mic_unmuted", "user");
  $("muteBtn").textContent = S.muted ? "Unmute mic" : "Mute mic";
  $("chipMic").textContent = S.muted ? "🔇 Mic muted" : "🎙 Mic on";
};

async function finish(reason, { quiet = false } = {}) {
  if (S.ended) return;
  S.ended = true; clearInterval(S.timerId);
  stopReading();
  setStatus("Saving the conversation…"); setOrb("thinking");
  try { await S.conv?.endSession(); } catch {}
  S.conv = null;
  if (S.channel === "voice") await stopMicRecording(true);
  try {
    const summary = await api(`/api/session/${S.session.session_id}/end`, { reason });
    if (S.origin === "world" && S.npcId) window.World?.recordMeeting(S.npcId, summary.final_state?.interest);
    if (quiet || S.inWorld) {  // 3D: saved; the report is opened later from the game or the Reports page
      if (summary.final_state?.interest != null) S.interest = summary.final_state.interest;
      if (S.inWorld) { window.Lift3D?.onChatEnded?.(S.session.session_id, reason); return; }
      show("lift3d"); window.Lift3D?.resume(); return;
    }
    await openReport(S.session.session_id, { backTo: S.origin });
  } catch (e) { setStatus("Couldn't save: " + e.message); if (S.inWorld) window.Lift3D?.onChatEnded?.(S.session.session_id, reason, e.message); }
  finally { window.VoiceNav?.resumeConversation(); }
}

/** Shows the report screen and asks the Assessment Engine for the report. */
async function openReport(id, { backTo = "reports" } = {}) {
  show("report");
  $("reportBody").innerHTML = `<div class="card wide loading"><div class="spinner"></div><h2>Reviewing your conversation…</h2><p class="muted">The Assessment Engine is reading the transcript and checking every quote it uses as evidence. This can take up to a minute.</p></div>`;
  try {
    const report = await api(`/api/report/${id}`, {});
    window.Report.render(report, { backTo });
    if (report.status === "ok" && backTo === "world" && S.npcId) window.World?.recordMeeting(S.npcId, undefined, report.overall_score);
  } catch (e) {
    $("reportBody").innerHTML = `<div class="card wide"><h2>Couldn't build the report</h2><p class="error">${esc(e.message)}</p><button class="primary" onclick="openReport('${esc(id)}')">Try again</button></div>`;
  }
}

// ---------------- helpers ----------------
function logEvent(type, speaker, text = "") {
  if (!S.session || S.demo) return;
  api(`/api/session/${S.session.session_id}/event`, { type, speaker, text, t_ms: t() }).catch(() => {});
}
function setStatus(s) { $("statusLine").textContent = s; }
function setOrb(state) { $("orb").dataset.state = state; }
function firstName() { return $("whoName").dataset.first || "They"; }
/** Offline replies keep "[offline demo]" in the transcript (demo data is labelled); on screen it's a small tag. */
function offlineTag(text) {
  const m = /^\[offline demo\]\s*/i.exec(text || "");
  return m ? `<span class="badge" style="font-size:.7em;opacity:.6;margin-right:.4em" title="Scripted offline reply (no LLM key)">offline</span>${tagHtml(text.slice(m[0].length))}` : tagHtml(text);
}
function captionHtml(role, text, cut, turn) {
  return `<div class="line ${role === "user" ? "user" : "ai"}${cut ? " cut" : ""}"${turn ? ` id="line-${turn}"` : ""}><span class="meta">${role === "user" ? "You" : esc(firstName())}${turn ? ` · turn ${turn}` : ""}</span><span class="txt">${role === "user" ? esc(text) : offlineTag(text)}</span></div>`;
}
/** Text mode: "… is typing" with animated dots while Claude writes the reply (no filler audio). */
function showTyping(on) {
  document.getElementById("typingLine")?.remove();
  if (!on) return;
  if (!document.getElementById("typingCss")) {
    document.head.insertAdjacentHTML("beforeend", `<style id="typingCss">
      .typing-dots span{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:currentColor;opacity:.35;animation:tdot 1.2s infinite}
      .typing-dots span:nth-child(2){animation-delay:.2s}.typing-dots span:nth-child(3){animation-delay:.4s}
      @keyframes tdot{0%,60%,100%{opacity:.35;transform:none}30%{opacity:1;transform:translateY(-3px)}}</style>`);
  }
  $("captions").insertAdjacentHTML("beforeend", `<div class="line ai" id="typingLine"><span class="meta">${esc(firstName())} is typing</span><span class="txt typing-dots" aria-label="typing"><span></span><span></span><span></span></span></div>`);
  $("captions").scrollTop = $("captions").scrollHeight;
}
function addCaption(role, text) {
  if (role === "ai") text = cleanSpoken(text);   // never show narrated actions (*glances up*, (scrolls phone))
  if (S.view === "3d") window.Lift3D?.onCaption(role, text);
  $("captions").insertAdjacentHTML("beforeend", captionHtml(role, text));
  $("captions").scrollTop = $("captions").scrollHeight;
}
function setInterest(n) {
  if ($("dInterest")) $("dInterest").style.width = n ? `${n * 10}%` : "0%";
  if ($("dInterestN")) $("dInterestN").textContent = n ? `${n}/10` : "–";
  // subtle cue on the character's avatar: a ring that cools from green to amber to red as interest drops
  const ring = !n ? "" : n >= 7 ? "#4ade80" : n >= 5 ? "#93c5fd" : n >= 3 ? "#f59e0b" : "#ef4444";
  const av = $("avatar");
  if (av) { av.style.transition = "box-shadow .6s"; av.style.boxShadow = ring ? `0 0 0 3px ${ring}` : ""; }
}
function updateDirector(st, direction) {
  if (st) {
    if (st.interest != null) S.interest = st.interest;
    if (st.coffee === "accepted" && S.view === "3d" && S.lastCoffee !== "accepted") window.Lift3D?.onCoffeeAccepted?.();
    S.lastCoffee = st.coffee;
    if (st.invite?.status === "accepted" && S.view === "3d") window.Lift3D?.onInviteAccepted?.(st.invite.place);
    if (st.intro?.status === "accepted" && S.view === "3d") window.Lift3D?.onIntroAccepted?.(st.intro.to);
    $("dPhase").textContent = (st.phase || "").replace("_", " ");
    $("dTopic").textContent = st.current_topic || "—";
    setInterest(st.interest);
    $("dFacts").innerHTML = (st.user_facts || []).map((f) => `<li>${esc(f)}</li>`).join("") || "<li class='muted'>Nothing yet</li>";
  }
  if (direction) $("dDirection").textContent = direction.replace("[Stage direction] ", "");
}
document.querySelectorAll(".side-tabs button").forEach((b) => (b.onclick = () => {
  document.querySelectorAll(".side-tabs button").forEach((x) => x.classList.toggle("active", x === b));
  $("captions").classList.toggle("hidden", b.dataset.tab !== "captions");
  $("director").classList.toggle("hidden", b.dataset.tab !== "director");
}));

// Voice-reactive orb: scale with input/output volume.
(function animateOrb() {
  const orb = $("orb");
  if (S.conv && !S.ended) {
    let v = 0;
    try { v = S.aiSpeaking ? S.conv.getOutputVolume() : S.conv.getInputVolume(); } catch {}
    orb.style.setProperty("--s", (1 + Math.min(0.25, (v || 0) * 0.5)).toFixed(3));
  } else orb.style.setProperty("--s", "1");
  requestAnimationFrame(animateOrb);
})();

// Shared hover tooltip (used by charts in report.js)
function showTip(html, x, y) { const tip = $("tooltip"); tip.innerHTML = html; tip.classList.remove("hidden"); tip.style.left = `${x + 12}px`; tip.style.top = `${y + 12}px`; }
function hideTip() { $("tooltip").classList.add("hidden"); }

window.addEventListener("DOMContentLoaded", () => setTimeout(init, 0));
