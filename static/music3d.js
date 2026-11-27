/* Music: two recorded CC0 café tracks (menu: bossa nova, lobby: jazz piano; see static/music/CREDITS.txt) plus the
 * soft generated café jazz below, which still plays on the rooftop. Tracks crossfade when you move between them.
 *
 * Generated part: soft café / lounge music, made live with the Web Audio API.
 *
 * No recordings, so nothing to license: a mellow electric-piano chord progression,
 * a soft upright-style bass and quiet brushes, with a little echo. ~72 bpm.
 */

const BPM = 72, BEAT = 60 / BPM, BAR = BEAT * 4;
const N = (name) => {   // "D3" -> frequency
  const i = { C: -9, "C#": -8, D: -7, Eb: -6, E: -5, F: -4, "F#": -3, G: -2, Ab: -1, A: 0, Bb: 1, B: 2 }[name.slice(0, -1)];
  return 440 * Math.pow(2, (i + (Number(name.slice(-1)) - 4) * 12) / 12);
};
// ii–V–I–vi in C, jazz voicings, two bars each, then a turnaround
const PROGRESSION = [
  { chord: ["F3", "A3", "C4", "E4"], bass: ["D2", "A2", "D2", "F2"] },          // Dm9-ish
  { chord: ["F3", "A3", "B3", "E4"], bass: ["G2", "D2", "G2", "B2"] },          // G13
  { chord: ["E3", "G3", "B3", "D4"], bass: ["C2", "G2", "C2", "E2"] },          // Cmaj9
  { chord: ["E3", "G3", "C#4", "F4"], bass: ["A2", "E2", "A2", "C#3"] },        // A7b9
  { chord: ["F3", "A3", "C4", "E4"], bass: ["D2", "F2", "A2", "C3"] },
  { chord: ["F3", "A3", "B3", "Eb4"], bass: ["G2", "B2", "D2", "F2"] },         // G7alt
  { chord: ["E3", "A3", "B3", "D4"], bass: ["C2", "E2", "G2", "B2"] },          // C6/9
  { chord: ["Eb3", "G3", "Bb3", "D4"], bass: ["C2", "Eb2", "G2", "Bb2"] },      // Cm9 colour
];
// right-hand comping rhythm (beats within a bar) and a sparse melody line on top
const COMP = [0, 1.5, 2.5];
const MELODY = [["E5", 0, 1.5], ["D5", 2, 1], ["C5", 3, 1], ["B4", 4.5, 1.5], ["A4", 6, 2], ["G4", 8, 1], ["A4", 9, 1], ["C5", 10, 2],
  ["B4", 12, 1.5], ["A4", 14, 2], ["E5", 16.5, 1], ["D5", 18, 1], ["C5", 19, 2], ["B4", 21, 1], ["A4", 22, 2], ["G4", 24, 3]];

export function makeMusic() {
  let ctx = null, master = null, bus = null, noise = null, timer = null, nextBar = 0, barIndex = 0, playing = false;
  let synthGain = null, track = "synth", wantTrack = "synth";
  const FILES = { menu: "/music/menu_bossa.mp3", lobby: "/music/lobby_piano.mp3" }, LEVEL = { menu: 0.55, lobby: 0.45 };
  const recs = {};
  function rec(name) {   // a looping recorded track on its own fader
    if (!recs[name]) {
      const a = new Audio(FILES[name]); a.loop = true; a.preload = "auto";
      const g = ctx.createGain(); g.gain.value = 0; ctx.createMediaElementSource(a).connect(g).connect(master);
      recs[name] = { a, g };
    }
    return recs[name];
  }
  function crossfade(name, sec = 1.6) {
    track = name;
    const now = ctx.currentTime;
    const ramp = (g, v) => { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(v, now + sec); };
    ramp(synthGain, name === "synth" ? 1 : 0);
    for (const k of Object.keys(FILES)) {
      if (k === name) { const r = rec(k); r.a.play().catch(() => {}); ramp(r.g, LEVEL[k]); }
      else if (recs[k]) { ramp(recs[k].g, 0); const a = recs[k].a; setTimeout(() => { if (track !== k) a.pause(); }, sec * 1000 + 100); }
    }
  }
  let volume = 0;

  function setup() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // warm tone + a short echo
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200; lp.Q.value = 0.3;
    const delay = ctx.createDelay(1); delay.delayTime.value = BEAT * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.22;
    const wet = ctx.createGain(); wet.gain.value = 0.25;
    synthGain = ctx.createGain(); synthGain.gain.value = 1; synthGain.connect(master);
    bus = ctx.createGain(); bus.connect(lp); lp.connect(synthGain);
    lp.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(synthGain);
    const len = ctx.sampleRate * 0.4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    noise = buf;
  }

  function epiano(freq, at, dur, vel = 0.12) {
    const g = ctx.createGain(); g.connect(bus);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vel, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    [[1, "sine", 1], [2, "sine", 0.25], [3.01, "triangle", 0.06]].forEach(([mult, type, amp]) => {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.value = freq * mult; og.gain.value = amp;
      o.connect(og).connect(g); o.start(at); o.stop(at + dur + 0.05);
    });
  }
  function bass(freq, at, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.32, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(bus); o.start(at); o.stop(at + dur + 0.05);
  }
  function brush(at, amp) {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 5000; f.Q.value = 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(amp, at + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    s.connect(f).connect(g).connect(bus); s.start(at); s.stop(at + 0.35);
  }

  function scheduleBar(t0, i) {
    const p = PROGRESSION[i % PROGRESSION.length];
    COMP.forEach((b, k) => p.chord.forEach((n, j) => epiano(N(n), t0 + b * BEAT + j * 0.012, k === 0 ? BEAT * 1.8 : BEAT * 0.9, k === 0 ? 0.07 : 0.045)));
    p.bass.forEach((n, b) => bass(N(n), t0 + b * BEAT, BEAT * 0.9));
    for (let b = 0; b < 4; b++) { brush(t0 + b * BEAT, b % 2 ? 0.05 : 0.025); brush(t0 + (b + 0.66) * BEAT, 0.015); }
    // melody: 32 beats long, spans 8 bars
    const off = (i % 8) * 4;
    MELODY.forEach(([n, beat, len]) => { if (beat >= off && beat < off + 4) epiano(N(n), t0 + (beat - off) * BEAT, len * BEAT, 0.06); });
  }

  function pump() {
    if (track !== "synth") { nextBar = Math.max(nextBar, ctx.currentTime + 0.1); return; }   // resting while a recording plays
    while (nextBar < ctx.currentTime + 1.5) { scheduleBar(nextBar, barIndex++); nextBar += BAR; }
  }

  return {
    /** Needs a user gesture the first time (browser autoplay rules). */
    start() {
      try {
        if (!ctx) setup();
        if (ctx.state === "suspended") ctx.resume();
        if (!playing) { playing = true; nextBar = ctx.currentTime + 0.1; pump(); timer = setInterval(pump, 400); }
        if (wantTrack !== track) crossfade(wantTrack);
      } catch {}
    },
    /** Fade to a volume (0 = silent, 1 = normal) over `sec` seconds. */
    setVolume(v, sec = 1.2) {
      if (!ctx || v === volume) return;
      volume = v;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(v * 0.5, now + sec);
    },
    /** "menu" | "lobby" (recordings) or "synth" (the generated jazz). */
    setTrack(name) { wantTrack = name; if (ctx && playing && name !== track) crossfade(name); },
    get started() { return !!ctx; },
  };
}
