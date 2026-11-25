/* The rooftop crowd: people standing in pairs, chatting to each other.
 *
 * Lines are pre-written (free, instant, offline). The nearest pair within earshot
 * is spoken aloud with the browser's built-in voices, louder as you get closer;
 * every line also shows as a speech bubble. When you walk up, the pair stops and
 * looks at you — the Façade-style moment before you speak.
 */
import * as THREE from "three";

// 0/1 = which person in the pair speaks. "{me}" = one of their own ambient lines, "{reply}" = a short reaction.
const EXCHANGES = [
  [[0, "Did you try the mulled wine? It's surprisingly good."], [1, "Not yet. I've been eyeing the mince pies, though."], [0, "Go for both. It's Christmas."]],
  [[0, "Any plans for the holidays?"], [1, "Staying in town, mostly. Catching up on sleep."], [0, "Honestly, that sounds perfect."]],
  [[0, "{me}"], [1, "{reply}"], [0, "Yeah. It's been a year."]],
  [[1, "{me}"], [0, "{reply}"]],
  [[0, "Can you believe it's actually snowing?"], [1, "I know! Feels like a proper Christmas for once."]],
  [[0, "So how do you know the organisers?"], [1, "We worked together years ago. You?"], [0, "Friend of a friend. I mostly came for the view."]],
  [[1, "This view never gets old."], [0, "Right? You can see the whole river from up here."]],
  [[1, "{me}"], [0, "Oh nice, how's that going?"], [1, "Busy. But good busy."]],
  [[0, "Are you doing anything for New Year?"], [1, "Still deciding. Probably something quiet."]],
  [[0, "{me}"], [1, "{reply}"]],
];
const REPLIES = ["Ha, I can imagine.", "Oh, nice!", "That's a lot.", "Fair enough!", "Wow, good for you.", "Sounds like a busy month."];

const HEAR_RANGE = 9, BUBBLE_RANGE = 12, APPROACH_RANGE = 3.2;

function voiceFor(gender, index) {
  const vs = (window.speechSynthesis?.getVoices() || []).filter((v) => /^en[-_]/i.test(v.lang));
  const female = vs.filter((v) => /Samantha|Karen|Serena|Moira|Tessa|Victoria|Fiona|Female/i.test(v.name));
  const male = vs.filter((v) => /Daniel|Alex|Aaron|Rishi|Fred|Arthur|Oliver|Male/i.test(v.name));
  const pool = (gender === "male" ? male : female);
  return pool.length ? pool[index % pool.length] : vs[index % Math.max(1, vs.length)] || null;
}

/**
 * people: [{ c (character), h (human from makeHuman) }] — consecutive pairs [0,1], [2,3].
 * container: element the bubbles live in (the canvas parent). camera: THREE camera.
 */
export function makeCrowd({ people, container, camera, getPlayer, canSpeak }) {
  const tmp = new THREE.Vector3();
  const pairs = [];
  for (let i = 0; i + 1 < people.length; i += 2) pairs.push({ members: [people[i], people[i + 1]], queue: [], cur: null, wait: 1 + Math.random() * 2, last: -1, paused: false });
  people.forEach((p, i) => {
    p.bubble = document.createElement("div"); p.bubble.className = "bubble3d"; p.bubble.style.display = "none"; container.appendChild(p.bubble);
    p.voiceIndex = i;
  });
  let audible = null; // the line currently being spoken aloud
  let lastT = performance.now();

  function pickExchange(pair) {
    let k; do { k = Math.floor(Math.random() * EXCHANGES.length); } while (k === pair.last && EXCHANGES.length > 1);
    pair.last = k;
    pair.queue = EXCHANGES[k].map(([who, text]) => {
      const sp = pair.members[who];
      if (text === "{me}") text = sp.c.ambient_lines?.[Math.floor(Math.random() * sp.c.ambient_lines.length)] || "It's been a busy year.";
      if (text === "{reply}") text = REPLIES[Math.floor(Math.random() * REPLIES.length)];
      return { who, text };
    });
  }

  function distTo(p) { const pl = getPlayer(); return Math.hypot(p.h.root.position.x - pl.x, p.h.root.position.z - pl.z); }

  function startLine(pair) {
    const { who, text } = pair.queue.shift();
    const sp = pair.members[who], ls = pair.members[1 - who];
    const words = text.split(/\s+/).length;
    pair.cur = { sp, ls, text, until: performance.now() + (900 + words * 330), spoken: false };
    sp.h.state.speaking = true;
    sp.bubble.textContent = text;
    // speak aloud if this pair is within earshot and nothing else is speaking
    const d = distTo(sp);
    if (canSpeak() && window.speechSynthesis && d < HEAR_RANGE && !speechSynthesis.speaking) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voiceFor(sp.c.look?.body || sp.c.voice_hint?.gender, sp.voiceIndex);
      u.volume = Math.max(0.08, Math.min(1, 1 - (d - 1.5) / (HEAR_RANGE - 1.5)));
      u.rate = 1.02; u.pitch = 0.95 + (sp.voiceIndex % 3) * 0.05;
      const cur = pair.cur;
      u.onend = u.onerror = () => { if (pair.cur === cur) pair.cur.until = 0; if (audible === u) audible = null; };
      audible = u; cur.spoken = true; cur.until = performance.now() + 15000; // ends on speech end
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
      const [a, b] = pair.members;
      const near = Math.min(distTo(a), distTo(b)) < APPROACH_RANGE;
      const involved = pair.members.includes(talkingTo);
      pair.paused = near || involved;
      if (pair.cur && (now > pair.cur.until)) endLine(pair);
      if (pair.paused) {
        // finish the current line quickly, then both look at you
        if (pair.cur && pair.cur.spoken && involved) { speechSynthesis.cancel(); endLine(pair); }
        if (!pair.cur) for (const p of pair.members) p.h.state.lookAt = new THREE.Vector3(pl.x, pl.eye, pl.z);
      } else if (!pair.cur) {
        pair.wait -= dt;
        if (pair.wait <= 0) {
          if (!pair.queue.length) { pickExchange(pair); }
          startLine(pair);
          if (!pair.queue.length) pair.wait = 3 + Math.random() * 4; else pair.wait = 0.35;
        }
      }
      if (!pair.paused || pair.cur) {
        // look at each other while chatting
        a.h.head.getWorldPosition(tmp); b.h.state.lookAt = tmp.clone();
        b.h.head.getWorldPosition(tmp); a.h.state.lookAt = tmp.clone();
      }
    }
    // speech bubbles follow heads on screen
    const rect = container.getBoundingClientRect();
    for (const p of people) {
      const pair = pairs.find((x) => x.members.includes(p));
      const show = !hidden && pair?.cur?.sp === p && distTo(p) < BUBBLE_RANGE && p !== talkingTo;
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
