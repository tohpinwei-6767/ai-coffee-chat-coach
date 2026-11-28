/**
 * Pre-recorded scripted lines (owner: Marcus). Every scripted line in the app is spoken by a Singaporean ElevenLabs
 * voice: static/voice_lines/manifest.json maps speaker + exact text to an mp3 (tools/make_voice_lines.py).
 * No clip = no sound (the caller still shows the subtitle). Never the browser's robotic voices.
 *
 *   VoiceLines.play(speaker, text, { volume }) -> HTMLAudioElement | null   (starts playing)
 *   VoiceLines.has(speaker, text) -> bool
 *   VoiceLines.speakerFor(character) -> speaker id for a world character, or for the menu's "personal" person the
 *       character whose voice their call uses (so their scripted lines match the call)
 *
 * Speakers: concierge, receptionist, bartender, chef, ham_chef, waiter, jun (scripted demo), and the world characters'
 * ids (sarah, marcus, priya, daniel, meiling, ethan).
 */
const state = { lines: {}, loaded: false };
const ready = fetch("/voice_lines/manifest.json", { cache: "no-cache" })
  .then((r) => (r.ok ? r.json() : { lines: {} }))
  .then((m) => { state.lines = m.lines || {}; state.loaded = true; })
  .catch(() => { state.loaded = true; });

const norm = (t) => String(t ?? "").trim();
function file(speaker, text) { return speaker && state.lines[speaker]?.[norm(text)]; }

function play(speaker, text, { volume = 1 } = {}) {
  const f = file(speaker, text);
  if (!f) return null;
  const a = new Audio(`/voice_lines/${f}`);
  a.volume = Math.max(0, Math.min(1, volume));
  a.play().catch(() => {});   // autoplay blocked before the first click: the subtitle still shows
  return a;
}

const CAST = new Set(["sarah", "marcus", "priya", "daniel", "meiling", "ethan"]);
function speakerFor(c) {
  if (!c) return null;
  if (CAST.has(c.id)) return c.id;
  // the menu's personalised practice: the server reports whose voice the call uses ("female, closest:sarah")
  const S_ = typeof S !== "undefined" ? S : {};
  const m = /closest:(\w+)|character:(\w+)|:(\w+)$/.exec(S_.voiceSource || "");
  const id = m && (m[1] || m[2] || m[3]);
  if (CAST.has(id)) return id;
  const g = (c.voice_hint?.gender || c.look?.body || "").toLowerCase();
  return g === "male" ? "marcus" : g === "female" ? "sarah" : null;
}

export const VoiceLines = { ready, play, has: (s, t) => !!file(s, t), speakerFor, _state: state };
window.VoiceLines = VoiceLines;   // for the classic scripts (demo.js)
