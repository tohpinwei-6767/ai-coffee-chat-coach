/* 3D office people, built in code from smooth shapes (no downloaded models).
 *
 * makeHuman(look) returns { root, setPose..., update(dt, t) } with procedural
 * animation: walking, idle breathing, talking hand gestures, holding a phone,
 * turning the head toward a point, and holding a door open.
 * People face +Z by default. Units are metres; root sits on the floor.
 */
import * as THREE from "three";

import { photo } from "./textures3d.js";

const matCache = new Map();
const fabricDone = new Set();
/** Woven-cloth relief on suit and trouser colours (normal map from Poly Haven, shared per colour). */
function fabric(color) {
  if (fabricDone.has(color)) return; fabricDone.add(color);
  const mt = mat(color); mt.roughness = 0.88;
  photo(mt, "fabric_pattern_05", 6, 6, { normal: 0.35, diffuse: false });   // this asset is relief only (no colour image)
}
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, flatShading: false, roughness: 0.7, metalness: 0, ...opts }));
  return matCache.get(key);
}

function mesh(geo, color, parent, { x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, opts } = {}) {
  const m = new THREE.Mesh(geo, mat(color, opts));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const DEFAULT_LOOK = { body: "male", skin: "#d9a679", hair: "#1a120c", hair_style: "short", suit: "#374151", trousers: "#374151", shirt: "#f5f5f4", tie: "#7f1d1d", shoes: "#111111" };

export function makeHuman(lookIn = {}) {
  const look = { ...DEFAULT_LOOK, ...lookIn };
  const female = look.body === "female";
  const root = new THREE.Group();
  root.scale.setScalar(female ? 0.95 : 1);

  // ---- skeleton (groups are the joints) ----
  // Smooth, rounded shapes (capsules, a lathed torso) and softer materials so people match the realistic setting.
  const darker = (c, k = 0.75) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString();
  const cap = (r, len) => new THREE.CapsuleGeometry(r, Math.max(0.001, len), 6, 16);
  const limb = (r0, r1, len) => new THREE.CylinderGeometry(r0, r1, len, 18);   // tapered, like a real arm or leg
  const skirt = look.bottom === "skirt";
  fabric(look.suit); fabric(look.trousers);
  const hips = new THREE.Group(); hips.position.y = 0.98; root.add(hips);
  mesh(new THREE.CylinderGeometry(female ? 0.14 : 0.15, female ? 0.165 : 0.155, 0.2, 24), look.trousers, hips, { y: -0.02, sz: 0.66 });   // pelvis
  mesh(new THREE.CylinderGeometry(female ? 0.142 : 0.152, female ? 0.142 : 0.152, 0.03, 24), darker(look.shoes, 1), hips, { y: 0.075, sz: 0.67 });   // belt
  if (skirt) mesh(new THREE.CylinderGeometry(0.15, 0.215, 0.5, 26, 1, true), look.trousers, hips, { y: -0.2, sz: 0.72, opts: { side: THREE.DoubleSide } });

  const torso = new THREE.Group(); torso.position.y = 0.07; hips.add(torso);
  // jacket: a lathed profile (waist, chest, shoulders) squashed front-to-back
  const w = female ? 0.9 : 1;
  const prof = [[0.0, 0.15], [0.12, 0.155], [0.26, 0.185], [0.38, 0.2], [0.44, 0.19], [0.48, 0.13], [0.5, 0.06]].map(([y, r]) => new THREE.Vector2(r * w, y));
  mesh(new THREE.LatheGeometry(prof, 28), look.suit, torso, { sz: 0.6 });
  // shirt front, collar, lapels, buttons, tie
  const v = new THREE.Shape(); v.moveTo(-0.065, 0); v.lineTo(0.065, 0); v.lineTo(0, -0.19); v.closePath();
  mesh(new THREE.ShapeGeometry(v), look.shirt, torso, { y: 0.47, z: 0.112 });
  [1, -1].forEach((sd) => {
    const lap = new THREE.Shape(); lap.moveTo(0, 0); lap.lineTo(sd * 0.075, 0.005); lap.lineTo(sd * 0.02, -0.22); lap.closePath();
    const l = mesh(new THREE.ShapeGeometry(lap), darker(look.suit, 0.82), torso, { x: sd * 0.006, y: 0.475, z: 0.116 }); l.rotation.y = sd * 0.18;
  });
  mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 18, Math.PI * 1.3), look.shirt, torso, { y: 0.49, z: 0.01, sz: 0.9 }).rotation.set(Math.PI / 2, 0, Math.PI * 0.85);
  [0.2, 0.12].forEach((y) => mesh(new THREE.SphereGeometry(0.009, 8, 6), darker(look.suit, 0.5), torso, { y, z: 0.117 }));
  if (look.tie) {
    mesh(new THREE.SphereGeometry(0.016, 8, 6), look.tie, torso, { y: 0.46, z: 0.12, sx: 1.2, sz: 0.6 });
    const t = new THREE.Shape(); t.moveTo(-0.014, 0); t.lineTo(0.014, 0); t.lineTo(0.022, -0.17); t.lineTo(0, -0.2); t.lineTo(-0.022, -0.17); t.closePath();
    mesh(new THREE.ShapeGeometry(t), look.tie, torso, { y: 0.45, z: 0.121 });
  }
  mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.1, 16), look.skin, torso, { y: 0.52 });

  const head = new THREE.Group(); head.position.y = 0.54; torso.add(head);
  mesh(new THREE.SphereGeometry(0.108, 32, 24), look.skin, head, { y: 0.105, sx: 0.88, sy: 1.08, sz: 0.97 });
  mesh(new THREE.SphereGeometry(0.075, 24, 16), look.skin, head, { y: 0.055, z: 0.022, sx: 0.95, sy: 0.85, sz: 0.95 });   // jaw and chin
  // eyes (whites + pupils, so blinks and wide eyes read)
  const eyes = [0.037, -0.037].map((x) => {
    const e = new THREE.Group(); e.position.set(x, 0.118, 0.092); head.add(e);
    mesh(new THREE.SphereGeometry(0.016, 16, 12), "#f4f1ea", e, { sz: 0.55, opts: { roughness: 0.25 } });
    mesh(new THREE.SphereGeometry(0.0095, 12, 10), "#2a1d16", e, { z: 0.006, sz: 0.6, opts: { roughness: 0.15 } });
    return e;
  });
  mesh(new THREE.SphereGeometry(0.017, 12, 10), look.skin, head, { y: 0.085, z: 0.106, sx: 0.85, sy: 1.5, sz: 1.1 });   // nose
  // brows + a three-part mouth, so the face can show moods (see MOODS below)
  const brows = [0.037, -0.037].map((x) => mesh(new THREE.BoxGeometry(0.034, 0.008, 0.008), look.hair, head, { x, y: 0.143, z: 0.099 }));
  const lip = "#8a4a40";
  const mouth = new THREE.Group(); mouth.position.set(0, 0.046, 0.097); head.add(mouth);
  const mouthMid = mesh(new THREE.BoxGeometry(0.026, 0.006, 0.006), lip, mouth);
  const corners = [1, -1].map((sd) => { const c = new THREE.Group(); c.position.x = sd * 0.013; mouth.add(c); mesh(new THREE.BoxGeometry(0.014, 0.006, 0.006), lip, c, { x: sd * 0.007 }); c.userData.sd = sd; return c; });
  mesh(new THREE.SphereGeometry(0.02, 12, 10), look.skin, head, { x: 0.097, y: 0.1, sz: 0.5, sy: 1.25 });
  mesh(new THREE.SphereGeometry(0.02, 12, 10), look.skin, head, { x: -0.097, y: 0.1, sz: 0.5, sy: 1.25 });
  // hair: a fitted cap plus volume that depends on the style
  const hairCap = mesh(new THREE.SphereGeometry(0.116, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), look.hair, head, { y: 0.115, sx: 0.92, sy: 1.02, sz: 1.04, opts: { roughness: 0.6 } });
  hairCap.rotation.x = -0.22;
  mesh(new THREE.SphereGeometry(0.112, 24, 16), look.hair, head, { y: 0.1, z: -0.022, sx: 0.92, sy: 0.98, sz: 0.9, opts: { roughness: 0.6 } });   // back of the head
  if (look.hair_style === "bob") mesh(new THREE.SphereGeometry(0.13, 28, 18), look.hair, head, { y: 0.075, z: -0.02, sx: 0.95, sy: 0.82, sz: 0.92, opts: { roughness: 0.6 } });
  if (look.hair_style === "long") mesh(cap(0.1, 0.2), look.hair, head, { y: -0.02, z: -0.06, sx: 1.05, sz: 0.5, opts: { roughness: 0.6 } });
  if (look.hair_style === "bun") mesh(new THREE.SphereGeometry(0.052, 18, 14), look.hair, head, { y: 0.19, z: -0.085, opts: { roughness: 0.6 } });

  const arm = (side) => {
    const shoulder = new THREE.Group(); shoulder.position.set(0.205 * side * (female ? 0.92 : 1), 0.43, 0); torso.add(shoulder);
    mesh(new THREE.SphereGeometry(0.056, 18, 14), look.suit, shoulder, { y: -0.005, sx: 1.05, sz: 0.92 });   // shoulder (inside the sleeve)
    mesh(limb(0.053, 0.044, 0.3), look.suit, shoulder, { y: -0.15 });
    const elbow = new THREE.Group(); elbow.position.y = -0.3; shoulder.add(elbow);
    mesh(new THREE.SphereGeometry(0.044, 14, 10), look.suit, elbow);
    mesh(limb(0.044, 0.037, 0.26), look.suit, elbow, { y: -0.13 });
    mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 16), look.shirt, elbow, { y: -0.262 });   // shirt cuff
    const hand = new THREE.Group(); hand.position.y = -0.3; elbow.add(hand);
    mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.03, 12), look.skin, hand, { y: 0.02 });      // wrist
    mesh(new THREE.BoxGeometry(0.068, 0.075, 0.026), look.skin, hand, { y: -0.025 });            // palm
    for (let k = 0; k < 4; k++) mesh(new THREE.CylinderGeometry(0.0085, 0.0075, 0.065 - Math.abs(k - 1.5) * 0.008, 8), look.skin, hand, { x: -0.024 + k * 0.016, y: -0.094, z: 0.002 });   // fingers
    const thumb = mesh(new THREE.CylinderGeometry(0.009, 0.008, 0.05, 8), look.skin, hand, { x: side * -0.038, y: -0.025, z: 0.012 }); thumb.rotation.z = side * -0.55;
    return { shoulder, elbow, hand };
  };
  const L = arm(1), R = arm(-1);

  const leg = (side) => {
    const hip = new THREE.Group(); hip.position.set(0.088 * side, -0.05, 0); hips.add(hip);
    const legCol = skirt ? (look.legs || look.skin) : look.trousers;   // bare legs / tights under a skirt
    mesh(limb(0.074, 0.058, 0.46), legCol, hip, { y: -0.23 });
    const knee = new THREE.Group(); knee.position.y = -0.46; hip.add(knee);
    mesh(new THREE.SphereGeometry(0.058, 14, 10), legCol, knee);
    mesh(limb(0.058, skirt ? 0.036 : 0.05, 0.42), legCol, knee, { y: -0.21 });
    if (!skirt) mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.03, 16), darker(look.trousers, 0.9), knee, { y: -0.41 });   // trouser hem
    // a proper shoe: upper, rounded toe, heel and sole (a slim heeled shoe with a skirt)
    const shoe = new THREE.Group(); shoe.position.set(0, -0.43, 0.035); knee.add(shoe);
    const sm = { opts: { roughness: 0.35, metalness: 0.05 } };
    if (skirt) {
      mesh(new THREE.BoxGeometry(0.07, 0.04, 0.17), look.shoes, shoe, { y: -0.005, z: 0.03, ...sm });
      mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 14, 1, false, 0, Math.PI), look.shoes, shoe, { y: -0.005, z: 0.115, ...sm }).rotation.set(0, -Math.PI / 2, 0);
      mesh(new THREE.BoxGeometry(0.022, 0.05, 0.022), look.shoes, shoe, { y: -0.025, z: -0.04, ...sm });   // heel
    } else {
      mesh(new THREE.BoxGeometry(0.09, 0.06, 0.2), look.shoes, shoe, { y: 0, z: 0.025, ...sm });
      const toe = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 16, 1, false, 0, Math.PI), look.shoes, shoe, { y: 0, z: 0.125, ...sm }); toe.rotation.set(Math.PI / 2, Math.PI / 2, 0); toe.scale.set(1, 1, 0.66);
      mesh(new THREE.BoxGeometry(0.092, 0.012, 0.27), darker(look.shoes, 0.55), shoe, { y: -0.034, z: 0.04 });   // sole
    }
    return { hip, knee };
  };
  const LL = leg(1), RL = leg(-1);

  // phone in the right hand
  const phone = mesh(new THREE.BoxGeometry(0.075, 0.15, 0.012), "#0f172a", R.hand, { y: -0.04, z: 0.03, opts: { roughness: 0.3, metalness: 0.4 } });
  phone.rotation.x = 0.2;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.13), new THREE.MeshBasicMaterial({ color: "#93c5fd" }));
  screen.position.set(0, 0, 0.007); phone.add(screen);
  phone.visible = false;

  // serving tray (for the waitress), carried flat on the right hand
  const tray = new THREE.Group(); tray.position.set(0, -0.03, 0.12); R.hand.add(tray);
  const trayTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 14), mat("#cbd5e1", { metalness: 0.6, roughness: 0.3 }));
  tray.add(trayTop);
  [[-0.08, 0.04], [0.06, -0.06], [0.07, 0.07]].forEach(([x, z], i) => {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.12, 8), new THREE.MeshStandardMaterial({ color: ["#fca5a5", "#fde68a", "#bbf7d0"][i], transparent: true, opacity: 0.8 }));
    g.position.set(x, 0.07, z); tray.add(g);
  });
  tray.visible = false;

  // chef's carving knife (right hand) and hat
  const knife = new THREE.Group(); knife.position.set(0, -0.05, 0.02); R.hand.add(knife);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.2), mat("#e5e7eb", { metalness: 0.8, roughness: 0.2 })); blade.position.z = 0.12; knife.add(blade);
  knife.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.025, 0.08), mat("#3f2a1d")));
  knife.visible = false;
  // cleaner's broom (both hands)
  const broom = new THREE.Group(); broom.position.set(0, -0.05, 0.04); R.hand.add(broom);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 8), mat("#8b5a2b")); stick.rotation.x = 1.2; stick.position.set(0, -0.2, 0.45); broom.add(stick);
  const bristle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), mat("#3f3f46")); bristle.position.set(0, -0.42, 0.95); broom.add(bristle);
  broom.visible = false;
  if (look.hat === "chef") {
    mesh(new THREE.CylinderGeometry(0.105, 0.1, 0.05, 14), "#d9d5cc", head, { y: 0.2 });
    mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.14, 14), "#e2ded6", head, { y: 0.29 });
  }

  // ---- animation state ----
  // mood -> face: smile (+ up / - down), brow (+ = inner ends down/cross, - = inner up/sad), raise (brows up), lids (eye openness)
  const MOODS = {
    happy: { smile: 0.5, brow: -0.05, raise: 0.004, lids: 0.85 },
    pleasant: { smile: 0.25, brow: 0, raise: 0.002, lids: 1 },
    neutral: { smile: 0, brow: 0, raise: 0, lids: 1 },
    bored: { smile: -0.12, brow: -0.2, raise: 0, lids: 0.55 },
    annoyed: { smile: -0.35, brow: 0.38, raise: -0.003, lids: 0.8 },
    surprised: { smile: 0, brow: -0.1, raise: 0.014, lids: 1.3, open: 3 },
  };
  let blinkAt = 2 + Math.random() * 3;
  const st = {
    walking: false, walkSpeed: 1.3, phase: Math.random() * 6,
    speaking: false, phoneOut: false, holdDoor: false, sitting: false, tray: false, wave: false, carve: false, sweep: false, whisk: false,
    mood: "neutral", surpriseUntil: 0,
    lookAt: null,         // THREE.Vector3 in world space, or null
    t0: Math.random() * 10,
  };
  const cur = {}; // current joint angles (smoothed)
  const tmp = new THREE.Vector3(), headPos = new THREE.Vector3();

  function setJ(obj, axis, key, target, k) {
    cur[key] = lerp(cur[key] ?? target, target, k);
    obj.rotation[axis] = cur[key];
  }

  function update(dt, time) {
    const t = time + st.t0;
    const k = 1 - Math.pow(0.0005, dt); // smoothing, frame-rate independent
    const tgt = {
      Lsx: 0.05, Lsz: 0.1, Lex: -0.15, Rsx: 0.05, Rsz: -0.1, Rex: -0.15,
      LHx: 0, LKx: 0, RHx: 0, RKx: 0, hy: 0, hx: 0, tz: 0, hipY: 0.98,
    };
    // idle breathing / weight shift
    torso.scale.y = 1 + Math.sin(t * 1.7) * 0.008;
    tgt.tz = Math.sin(t * 0.45) * 0.025;

    if (st.walking) {
      st.phase += dt * st.walkSpeed * 5.2;
      const s = Math.sin(st.phase);
      tgt.LHx = -s * 0.5; tgt.RHx = s * 0.5;
      tgt.LKx = Math.max(0, s) * 0.75; tgt.RKx = Math.max(0, -s) * 0.75;
      tgt.Lsx = s * 0.4; tgt.Rsx = -s * 0.4; tgt.Lex = -0.25; tgt.Rex = -0.25;
      tgt.hipY = 0.98 + Math.abs(Math.cos(st.phase)) * 0.025;
      tgt.tz = 0;
    }
    if (st.sitting) { // seated on a chair: thighs forward, shins down
      tgt.LHx = tgt.RHx = -1.5; tgt.LKx = tgt.RKx = 1.5; tgt.hipY = 0.52; tgt.tz = 0;
      tgt.Lsx = tgt.Rsx = -0.35; tgt.Lex = tgt.Rex = -0.7;
    }
    if (st.phoneOut) {
      tgt.Rsx = -0.5; tgt.Rsz = 0.18; tgt.Rex = -1.45; tgt.hx = 0.45;
      tgt.Lsx = -0.1; tgt.Lsz = 0.05; tgt.Lex = -0.35;
    }
    if (st.speaking) {
      // natural-ish talking gestures from overlapping sine waves
      const a = Math.sin(t * 2.3) + 0.5 * Math.sin(t * 3.7 + 1.3);
      const b = Math.sin(t * 2.9 + 2.1) + 0.5 * Math.sin(t * 4.3);
      tgt.Lsx = -0.45 + a * 0.12; tgt.Lsz = 0.22 + b * 0.06; tgt.Lex = -1.05 + b * 0.2;
      if (!st.phoneOut) { tgt.Rsx = -0.4 + b * 0.12; tgt.Rsz = -0.22 - a * 0.06; tgt.Rex = -1.0 + a * 0.2; }
      tgt.hx += Math.sin(t * 4.1) * 0.04;
    }
    if (st.holdDoor) { tgt.Rsx = -0.35; tgt.Rsz = -1.25; tgt.Rex = -0.2; }
    if (st.tray) { tgt.Rsx = -0.35; tgt.Rsz = -0.25; tgt.Rex = -1.45; }          // forearm level, tray on the palm
    if (st.carve) { tgt.Rsx = -0.75 + Math.sin(t * 5.5) * 0.18; tgt.Rsz = -0.15; tgt.Rex = -0.85 + Math.sin(t * 5.5) * 0.15; tgt.Lsx = -0.55; tgt.Lsz = 0.2; tgt.Lex = -1.1; tgt.hx = 0.4; } // carving
    if (st.whisk) { tgt.Rsx = -0.75 + Math.sin(t * 14) * 0.06; tgt.Rsz = -0.25 + Math.sin(t * 14) * 0.1; tgt.Rex = -1.25; tgt.Lsx = -0.6; tgt.Lsz = 0.25; tgt.Lex = -1.3; tgt.hx = 0.45; } // whisking matcha
    if (st.sweep) { tgt.Rsx = -0.7 + Math.sin(t * 4) * 0.25; tgt.Rsz = 0.25; tgt.Rex = -0.3; tgt.Lsx = -0.9 + Math.sin(t * 4) * 0.25; tgt.Lsz = -0.2; tgt.Lex = -0.6; tgt.hx = 0.5; } // sweeping / tidying
    if (st.wave) { tgt.Rsx = -0.3; tgt.Rsz = -2.4 + Math.sin(t * 7) * 0.25; tgt.Rex = -0.5; } // "come on, follow me"

    // head turns toward a point of interest (clamped like a real neck)
    if (st.lookAt) {
      head.getWorldPosition(headPos);
      tmp.copy(st.lookAt).sub(headPos);
      const yawWorld = Math.atan2(tmp.x, tmp.z);
      let yaw = yawWorld - root.rotation.y;
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      tgt.hy = clamp(yaw, -1.1, 1.1);
      const horiz = Math.hypot(tmp.x, tmp.z);
      tgt.hx = clamp(-Math.atan2(tmp.y + 0.1, horiz), -0.4, 0.5) + (st.speaking ? Math.sin(t * 4.1) * 0.04 : 0);
    }

    setJ(L.shoulder, "x", "Lsx", tgt.Lsx, k); setJ(L.shoulder, "z", "Lsz", tgt.Lsz, k); setJ(L.elbow, "x", "Lex", tgt.Lex, k);
    setJ(R.shoulder, "x", "Rsx", tgt.Rsx, k); setJ(R.shoulder, "z", "Rsz", tgt.Rsz, k); setJ(R.elbow, "x", "Rex", tgt.Rex, k);
    const kWalk = st.walking ? 1 : k; // legs follow the walk cycle exactly
    setJ(LL.hip, "x", "LHx", tgt.LHx, kWalk); setJ(LL.knee, "x", "LKx", tgt.LKx, kWalk);
    setJ(RL.hip, "x", "RHx", tgt.RHx, kWalk); setJ(RL.knee, "x", "RKx", tgt.RKx, kWalk);
    setJ(head, "y", "hy", tgt.hy, k * 0.8); setJ(head, "x", "hx", tgt.hx, k * 0.8);
    setJ(hips, "z", "tz", tgt.tz, k);
    hips.position.y = lerp(hips.position.y, tgt.hipY, st.walking ? 1 : k);
    phone.visible = st.phoneOut && !st.tray;
    tray.visible = st.tray; knife.visible = st.carve && !st.tray; broom.visible = st.sweep;

    // ---- face ----
    const now = performance.now();
    const md = MOODS[now < st.surpriseUntil ? "surprised" : st.mood] || MOODS.neutral;
    for (const c of corners) setJ(c, "z", "mc" + c.userData.sd, c.userData.sd * md.smile, k);
    brows.forEach((b, i) => { setJ(b, "z", "bz" + i, (i === 0 ? 1 : -1) * md.brow, k); b.position.y = lerp(b.position.y, 0.146 + md.raise, k); });
    const talk = st.speaking ? 1.5 + Math.abs(Math.sin(t * 11) * 1.8 + Math.sin(t * 17) * 0.8) : 1;
    mouthMid.scale.y = lerp(mouthMid.scale.y, Math.max(talk, md.open || 1), 0.5);
    blinkAt -= dt;
    const blink = blinkAt < 0 ? 0.1 : 1;
    if (blinkAt < -0.13) blinkAt = 2.5 + Math.random() * 3.5;
    for (const e of eyes) e.scale.y = lerp(e.scale.y, Math.min(md.lids, 1.3) * blink, blink < 1 ? 1 : k);
    tray.rotation.x = -R.shoulder.rotation.x - R.elbow.rotation.x; // keep the tray level
  }

  /** Walk the root toward (x, z). Returns true when arrived. */
  function walkToward(x, z, dt, speed = 1.3) {
    const dx = x - root.position.x, dz = z - root.position.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { st.walking = false; return true; }
    st.walking = true; st.walkSpeed = speed;
    const step = Math.min(d, speed * dt);
    root.position.x += (dx / d) * step; root.position.z += (dz / d) * step;
    const want = Math.atan2(dx, dz);
    let diff = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y));
    root.rotation.y += diff * Math.min(1, dt * 8);
    return false;
  }

  function turnToward(yaw, dt) {
    const diff = Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y));
    root.rotation.y += diff * Math.min(1, dt * 4);
  }

  return { root, state: st, update, walkToward, turnToward, head };
}
