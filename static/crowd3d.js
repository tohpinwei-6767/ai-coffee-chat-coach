/* The rooftop crowd: small groups (a pair standing, three on the sofas) chatting to each other.
 *
 * Lines are pre-written (free, instant, offline). A line is spoken aloud with the browser's
 * built-in voices only when you're close (full volume within ~2 m, silent beyond ~4.5 m);
 * (no speech bubbles: only the person you are talking to gets subtitles). When you walk up, the group stops
 * and looks at you — the Façade-style moment before you speak.
 */
import * as THREE from "three";

const SHOW_BUBBLES = false;   // subtitles are only for the person you are talking to

// 0/1 = which person in the pair speaks. "{me}" = one of their own ambient lines, "{reply}" = a short reaction.
const EXCHANGES = [
  [[0, "Did you try the mulled wine? It's surprisingly good."], [1, "Not yet. I've been eyeing the mince pies, though."], [0, "Go for both. It's Christmas."]],
  [[0, "Any plans for the holidays?"], [1, "Staying in town, mostly. Catching up on sleep."], [0, "Honestly, that sounds perfect."]],
  [[0, "{me}"], [1, "{reply}"], [0, "Yeah. It's been a year."]],
  [[1, "{me}"], [0, "{reply}"]],
  [[0, "Still twenty-eight degrees at night. Christmas in Singapore!"], [1, "I know! Shorts and Santa hats, the classic."]],
  [[0, "So how do you know the organisers?"], [1, "We worked together years ago. You?"], [0, "Friend of a friend. I mostly came for the view."]],
  [[1, "This view never gets old."], [0, "Right? You can see the whole river from up here."]],
  [[1, "{me}"], [0, "Oh nice, how's that going?"], [1, "Busy. But good busy."]],
  [[0, "Are you doing anything for New Year?"], [1, "Still deciding. Probably something quiet."]],
  [[0, "{me}"], [1, "{reply}"]],
];
const REPLIES = ["Ha, I can imagine.", "Oh, nice!", "That's a lot.", "Fair enough!", "Wow, good for you.", "Sounds like a busy month."];

const BUBBLE_RANGE = 12, APPROACH_RANGE = 1.4;   // they only stop chatting once you step right up to them

function voiceFor(gender, index) {
  const vs = (window.speechSynthesis?.getVoices() || []).filter((v) => /^en[-_]/i.test(v.lang));
  const female = vs.filter((v) => /Samantha|Karen|Serena|Moira|Tessa|Victoria|Fiona|Female/i.test(v.name));
  const male = vs.filter((v) => /Daniel|Alex|Aaron|Rishi|Fred|Arthur|Oliver|Male/i.test(v.name));
  const pool = (gender === "male" ? male : female);
  return pool.length ? pool[index % pool.length] : vs[index % Math.max(1, vs.length)] || null;
}

/**
 * groups: [[{ c (character), h (human from makeHuman) }, ...], ...] — 2 or 3 people each.
 * container: element the bubbles live in (the canvas parent). camera: THREE camera.
 * hear: { full, silent } distances in metres for the spoken audio.
 */
export function makeCrowd({ groups, container, camera, getPlayer, canSpeak, hear = { full: 2.2, silent: 4.5 } }) {
  const tmp = new THREE.Vector3();
  const people = groups.flat();
  const pairs = groups.map((members) => ({ members, roles: members.slice(0, 2), queue: [], cur: null, wait: 1 + Math.random() * 2, last: -1, paused: false }));
  const volumeAt = (d) => (d <= hear.full ? 1 : Math.max(0, 1 - (d - hear.full) / (hear.silent - hear.full)));
  people.forEach((p, i) => {
    p.bubble = document.createElement("div"); p.bubble.className = "bubble3d"; p.bubble.style.display = "none"; container.appendChild(p.bubble);
    p.voiceIndex = i;
  });
  let audible = null; // the line currently being spoken aloud
  let lastT = performance.now();

  function pickExchange(pair) {
    let k; do { k = Math.floor(Math.random() * EXCHANGES.length); } while (k === pair.last && EXCHANGES.length > 1);
    pair.last = k;
    // in a group of three, a different two carry each exchange (the third listens)
    const m = pair.members.filter((p) => !p.away).sort(() => Math.random() - 0.5);
    if (m.length < 2) { pair.queue = []; return; }   // someone has wandered off (e.g. making an introduction)
    pair.roles = [m[0], m[1]];
    pair.queue = EXCHANGES[k].map(([who, text]) => {
      const sp = pair.roles[who];
      if (text === "{me}") text = sp.c.ambient_lines?.[Math.floor(Math.random() * sp.c.ambient_lines.length)] || "It's been a busy year.";
      if (text === "{reply}") text = REPLIES[Math.floor(Math.random() * REPLIES.length)];
      return { who, text };
    });
  }

  function distTo(p) { const pl = getPlayer(); return Math.hypot(p.h.root.position.x - pl.x, p.h.root.position.z - pl.z); }

  function startLine(pair) {
    const { who, text } = pair.queue.shift();
    const sp = pair.roles[who], ls = pair.roles[1 - who];
    const words = text.split(/\s+/).length;
    pair.cur = { sp, ls, text, until: performance.now() + (900 + words * 330), spoken: false };
    sp.h.state.speaking = true;
    sp.h.state.mood = Math.random() < 0.45 ? "happy" : "pleasant";   // chatting at a party: mostly smiles
    sp.bubble.textContent = text;
    // speak aloud only if you're close enough to hear and nothing else is speaking
    const d = distTo(sp), vol = volumeAt(d);
    if (canSpeak() && window.speechSynthesis && vol > 0.05 && !speechSynthesis.speaking) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voiceFor(sp.c.look?.body || sp.c.voice_hint?.gender, sp.voiceIndex);
      u.volume = vol;
      u.rate = 1.02; u.pitch = 0.95 + (sp.voiceIndex % 3) * 0.05;
      const cur = pair.cur;
      u.onend = u.onerror = () => { if (pair.cur === cur) pair.cur.until = 0; if (audible === u) audible = null; };
      audible = u; cur.spoken = true; cur.utter = u; cur.until = performance.now() + 15000; // ends on speech end
      speechSynthesis.speak(u);
    }
  }

  function endLine(pair) {
    if (!pair.cur) return;
    pair.cur.sp.h.state.speaking = false;
    pair.cur = null;
  }

  function update(_dt, { talkingTo = null, hidden = false } = {}) {
    const now = performance.now(), pl = getPlayer();
    const dt = Math.min(1, (now - lastT) / 1000); lastT = now;   // real seconds, even on slow machines
    for (const pair of pairs) {
      const near = Math.min(...pair.members.map(distTo)) < APPROACH_RANGE;
      const involved = pair.members.includes(talkingTo);
      pair.paused = near || involved;
      // walked out of earshot mid-line: the audio stops, the subtitle carries on
      if (pair.cur?.utter && audible === pair.cur.utter && distTo(pair.cur.sp) > hear.silent + 0.5) {
        pair.cur.utter.onend = pair.cur.utter.onerror = null; speechSynthesis.cancel(); audible = null; pair.cur.utter = null;
        pair.cur.until = now + 300 * pair.cur.text.split(/\s+/).length;
      }
      if (pair.cur && (now > pair.cur.until)) endLine(pair);
      if (pair.paused) {
        // finish the current line quickly, then both look at you
        if (pair.cur && pair.cur.spoken && involved) { speechSynthesis.cancel(); endLine(pair); }
        if (!pair.cur) for (const p of pair.members) p.h.state.lookAt = new THREE.Vector3(pl.x, pl.eye, pl.z);
      } else if (!pair.cur) {
        pair.wait -= dt;
        if (pair.wait <= 0) {
          if (!pair.queue.length) { pickExchange(pair); }
          if (pair.queue.length) startLine(pair); else pair.wait = 3;
          if (!pair.queue.length) pair.wait = 3 + Math.random() * 4; else pair.wait = 0.35;
        }
      }
      if (!pair.paused || pair.cur) {
        // everyone looks at whoever is talking; the talker looks at the other person in the exchange
        const [a, b] = pair.roles, speaker = pair.cur?.sp || a, other = speaker === a ? b : a;
        speaker.h.head.getWorldPosition(tmp); const at = tmp.clone();
        other.h.head.getWorldPosition(tmp); speaker.h.state.lookAt = tmp.clone();
        for (const p of pair.members) if (p !== speaker && !p.away) p.h.state.lookAt = at;
      }
    }
    // speech bubbles follow heads on screen
    const rect = container.getBoundingClientRect();
    for (const p of people) {
      const pair = pairs.find((x) => x.members.includes(p));
      const show = SHOW_BUBBLES && !hidden && pair?.cur?.sp === p && distTo(p) < BUBBLE_RANGE && p !== talkingTo;
      if (!show) { p.bubble.style.display = "none"; continue; }
      p.h.head.getWorldPosition(tmp); tmp.y += 0.45; tmp.project(camera);
      if (tmp.z > 1 || Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1) { p.bubble.style.display = "none"; continue; }
      p.bubble.style.display = "block";
      p.bubble.style.left = `${(tmp.x * 0.5 + 0.5) * rect.width}px`;
      p.bubble.style.top = `${(-tmp.y * 0.5 + 0.5) * rect.height}px`;
      p.bubble.style.opacity = String(Math.max(0.35, Math.min(1, 1.4 - distTo(p) / BUBBLE_RANGE)));
    }
  }

  function silence() {
    if (audible && window.speechSynthesis) speechSynthesis.cancel();
    audible = null;
    for (const pair of pairs) endLine(pair);
  }

  function moveBubblesTo(el) { people.forEach((p) => el.appendChild(p.bubble)); container = el; }

  const debug = () => pairs.map((p) => ({ line: p.cur?.text || null, paused: p.paused, wait: +p.wait.toFixed(1) }));
  return { update, silence, moveBubblesTo, pairs, debug };
}
