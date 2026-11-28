/**
 * The 3D world's sound mix in one place (owner: Marcus). Tune MIX below, or live with the panel at ?dev=1.
 *
 *  - Ambient NPC speech is positional: full level within `ambient.full` metres, a quiet murmur fading out between
 *    `ambient.full` and `ambient.silent`, nothing beyond.
 *  - While you're in a conversation (voice call or text read-aloud), ambient speech, sound effects and music duck to
 *    `duck` of their level, fading over `fadeMs`, and come back when it ends.
 *  - Your conversation partner's voice is never ducked (it doesn't go through here).
 *
 *   AudioMix.ambientGain(metres)  -> volume 0..1 for an ambient line at that distance (duck included)
 *   AudioMix.staffGain()          -> multiplier for staff lines (bartender, chef, …): ducked during a conversation
 *   AudioMix.sfxGain() / musicGain() / duckTarget()
 *   AudioMix.update(talking)      -> call every frame with "am I in a conversation?"
 */
export const MIX = {
  ambient: {
    level: 0.85,      // ambient chatter at full level (close by), before ducking
    full: 3,          // metres: full level within this
    murmur: 0.3,      // level just past `full`: a quiet murmur…
    silent: 8,        // …fading to nothing here; inaudible beyond
  },
  duck: 0.12,         // ambient speech, SFX and music while you're in a conversation (0.10–0.15)
  fadeMs: 300,        // duck / restore fade
  sfx: 1,             // sound effects master
  music: 1,           // music master
  maxAmbient: 2,      // ambient lines audible at once across the whole room (one per group, always)
  lineGapMs: [600, 1100],      // pause between two lines of the same exchange
  exchangeGapMs: [4500, 9000], // pause before a group starts its next exchange
};
const DEFAULTS = JSON.parse(JSON.stringify(MIX));
const STORE = "rapport.mix";
try { deepAssign(MIX, JSON.parse(localStorage.getItem(STORE) || "{}")); } catch {}

let talking = false, duckNow = 1, lastT = performance.now();

function deepAssign(dst, src) {
  for (const [k, v] of Object.entries(src || {})) {
    if (!(k in dst)) continue;
    if (v && typeof v === "object" && !Array.isArray(v)) deepAssign(dst[k], v); else dst[k] = v;
  }
}

/** Each frame: ease the duck towards its target over MIX.fadeMs. */
function update(isTalking) {
  const now = performance.now(), dt = Math.min(200, now - lastT); lastT = now;
  talking = !!isTalking;
  const target = duckTarget(), step = dt / Math.max(1, MIX.fadeMs) * (1 - MIX.duck);
  duckNow = duckNow < target ? Math.min(target, duckNow + step) : Math.max(target, duckNow - step);
  if (panel) paintPanel();
}
const duckTarget = () => (talking ? MIX.duck : 1);
const duck = () => duckNow;

function distanceCurve(d) {
  const a = MIX.ambient;
  if (d <= a.full) return 1;
  if (d >= a.silent) return 0;
  return a.murmur * (1 - (d - a.full) / (a.silent - a.full));   // quiet murmur, fading out
}
const voiceSetting = () => (window.Settings?.voice ?? 1);
function ambientGain(d) { return Math.max(0, Math.min(1, MIX.ambient.level * distanceCurve(d) * duckNow * voiceSetting())); }
const staffGain = () => duckNow;
const sfxGain = () => MIX.sfx * duckNow;
const musicGain = () => MIX.music;   // music is ducked with a ramp of its own (lift3d.js: setVolume(…, fadeMs))
const gap = ([lo, hi]) => (lo + Math.random() * (hi - lo)) / 1000;   // seconds

// ---------------- dev-only volume panel: ?dev=1 ----------------
let panel = null;
const FIELDS = [
  ["ambient.level", "Ambient voices (close)", 0, 1, 0.05], ["ambient.full", "Full level within (m)", 0.5, 6, 0.5],
  ["ambient.murmur", "Murmur level (3–8 m)", 0, 1, 0.05], ["ambient.silent", "Inaudible beyond (m)", 3, 15, 0.5],
  ["duck", "Duck during your chat", 0, 0.5, 0.01], ["fadeMs", "Duck fade (ms)", 0, 1500, 50],
  ["sfx", "SFX master", 0, 1.5, 0.05], ["music", "Music master", 0, 1.5, 0.05],
  ["maxAmbient", "Ambient lines at once", 1, 4, 1],
];
const getPath = (p) => p.split(".").reduce((o, k) => o[k], MIX);
function setPath(p, v) { const ks = p.split("."), last = ks.pop(); ks.reduce((o, k) => o[k], MIX)[last] = v; }
function save() { try { localStorage.setItem(STORE, JSON.stringify(MIX)); } catch {} }

function mountPanel() {
  if (panel || !/[?&]dev=1\b/.test(location.search)) return;
  panel = document.createElement("div");
  panel.id = "mixPanel";
  panel.style.cssText = "position:fixed;right:10px;bottom:10px;z-index:99999;background:rgba(15,15,20,.92);color:#eee;font:12px/1.3 system-ui;padding:8px 10px;border-radius:10px;width:220px;max-height:60vh;overflow:auto;box-shadow:0 6px 24px rgba(0,0,0,.4)";
  panel.innerHTML = `<details open><summary style="cursor:pointer"><b>Sound mix (dev)</b> <span id="mixState" style="opacity:.8;font-size:11px"></span></summary>
    ${FIELDS.map(([p, label, lo, hi, st]) => `<label style="display:block;margin-top:4px;font-size:11px">${label} <span data-v="${p}" style="float:right"></span>
      <input type="range" data-p="${p}" min="${lo}" max="${hi}" step="${st}" style="width:100%;height:14px;margin:0"></label>`).join("")}
    <div style="margin-top:6px"><button id="mixReset">Reset</button> <button id="mixCopy">Copy MIX</button> <button id="mixHide" style="float:right">×</button></div></details>`;
  document.body.appendChild(panel);
  panel.querySelectorAll("input[data-p]").forEach((inp) => {
    inp.value = getPath(inp.dataset.p);
    inp.oninput = () => { setPath(inp.dataset.p, +inp.value); save(); paintPanel(); };
  });
  panel.querySelector("#mixReset").onclick = () => { deepAssign(MIX, JSON.parse(JSON.stringify(DEFAULTS))); save(); panel.querySelectorAll("input[data-p]").forEach((i) => (i.value = getPath(i.dataset.p))); };
  panel.querySelector("#mixCopy").onclick = () => navigator.clipboard?.writeText(JSON.stringify(MIX, null, 2));
  panel.querySelector("#mixHide").onclick = () => { panel.remove(); panel = null; };
  paintPanel();
}
function paintPanel() {
  panel.querySelectorAll("[data-v]").forEach((s) => (s.textContent = getPath(s.dataset.v)));
  const st = panel.querySelector("#mixState");
  if (st) st.textContent = `${talking ? "in chat: ducked" : "not ducked"} ${Math.round(duckNow * 100)}%`;
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountPanel); else mountPanel();

export const AudioMix = { MIX, update, duck, duckTarget, ambientGain, staffGain, sfxGain, musicGain, gap, distanceCurve, isTalking: () => talking };
window.AudioMix = AudioMix;   // for the classic scripts (sfx.js)
