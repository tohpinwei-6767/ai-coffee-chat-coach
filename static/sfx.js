/* Sound effects generated with ElevenLabs Sound Effects (tools/generate_sfx.py -> static/sfx/).
 * Plays files listed in /sfx/manifest.json. If there is no manifest (not generated yet), everything is a silent no-op
 * and callers keep their built-in synth sounds: Sfx.play() returns false so they can fall back.
 */
window.Sfx = (() => {
  let sounds = {};               // id -> { file, loop }
  const loops = {};              // id -> HTMLAudioElement
  let current = null;            // the ambience loop that's playing
  fetch("/sfx/manifest.json").then((r) => (r.ok ? r.json() : null)).then((m) => { sounds = m?.sounds || {}; }).catch(() => {});

  const has = (id) => !!sounds[id];
  const gain = () => window.AudioMix?.sfxGain?.() ?? 1;   // SFX master, ducked while you're in a conversation (audio_mix.js)
  function play(id, volume = 0.6) {
    if (!has(id)) return false;
    try { const a = new Audio(`/sfx/${sounds[id].file}`); a.volume = Math.min(1, volume * gain()); a.play().catch(() => {}); return true; } catch { return false; }
  }
  /** Keeps one ambience loop playing (or none with id=null). Safe to call every frame. */
  function ambience(id, volume = 0.3) {
    if (id && !has(id)) id = null;
    if (current && current !== id) { loops[current].pause(); current = null; }
    if (!id) return;
    const a = loops[id] || (loops[id] = Object.assign(new Audio(`/sfx/${sounds[id].file}`), { loop: true, volume: 0 }));
    a.volume += (Math.min(1, volume * gain()) - a.volume) * 0.05;   // ease towards the target volume
    if (a.paused) a.play().catch(() => {});
    current = id;
  }
  return { play, ambience, has };
})();
