/* Christmas decorations, swaying palms, a city skyline and a Marina Bay Sands-style backdrop — all built from simple shapes.
 * Used by the 3D lobby and the rooftop party. `kit` is the helper set from lift3d.js:
 * { box, m, canvasTex, textPlane, plant, mulberry }.
 */
import * as THREE from "three";

// Shared twinkling bulb materials (one per colour); their glow is animated in updateDecor().
const BULB_COLOURS = ["#ff4d4d", "#ffd166", "#4ade80", "#60a5fa", "#fff7d6"];
const bulbMats = BULB_COLOURS.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2, roughness: 0.4 }));
const warmBulb = new THREE.MeshStandardMaterial({ color: "#ffe2a8", emissive: "#ffd58a", emissiveIntensity: 1.6, roughness: 0.4 });
const bulbGeo = new THREE.SphereGeometry(0.035, 6, 4);

// Christmas-light programmes: the coloured bulbs blink in patterns that change every few seconds.
const PROGRAMMES = [
  (i, t) => (Math.floor(t * 2.5) + i) % 2 === 0,                       // alternate
  (i, t) => Math.floor(t * 4) % BULB_COLOURS.length === i,              // chase
  (i, t) => Math.sin(t * 3 + i * 1.3) > -0.2,                           // twinkle
  () => true,                                                           // all on
  (i, t) => Math.floor(t * 1.6) % 2 === 0,                              // slow flash
];
const swayers = [];
/** Register something that sways in the breeze: rotates about its own origin. */
export function addSway(obj, amount = 0.05, speed = 1.2) { swayers.push({ obj, amount, speed, phase: Math.random() * 6, rx: obj.rotation.x, rz: obj.rotation.z }); }

export function updateDecor(t) {
  const prog = PROGRAMMES[Math.floor(t / 6) % PROGRAMMES.length];
  bulbMats.forEach((mt, i) => { mt.emissiveIntensity = prog(i, t) ? 2.1 : 0.12; });
  warmBulb.emissiveIntensity = 1.4 + 0.25 * Math.sin(t * 1.3);
  // a warm tropical breeze: slow swell plus little gusts
  const gust = 0.6 + 0.4 * Math.sin(t * 0.23) + 0.25 * Math.sin(t * 0.71);
  for (const s of swayers) {
    const w = s.amount * gust;
    s.obj.rotation.z = s.rz + Math.sin(t * s.speed + s.phase) * w;
    s.obj.rotation.x = s.rx + Math.sin(t * s.speed * 0.8 + s.phase * 1.7) * w * 0.6;
  }
}

/** A potted palm whose fronds move in the breeze (tropical rooftop). */
export function pottedPalm(kit, parent, x, z, h = 2.4) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.5, 10), kit.m("#6b4a35")); pot.position.y = 0.25; g.add(pot);
  const trunk = new THREE.Group(); trunk.position.y = 0.5; g.add(trunk);
  const bark = kit.m("#7a5a3a");
  for (let i = 0; i < 6; i++) {   // ringed trunk, gently curved
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, h / 6, 8), bark);
    seg.position.set(Math.sin(i * 0.35) * 0.05 * i, (i + 0.5) * (h / 6), 0); trunk.add(seg);
  }
  const crown = new THREE.Group(); crown.position.set(Math.sin(5 * 0.35) * 0.25, 0.5 + h, 0); g.add(crown);
  const leaf = kit.m("#2f7d32"), leaf2 = kit.m("#3f9a3a");
  for (let i = 0; i < 8; i++) {
    const frond = new THREE.Group(); frond.rotation.y = (i / 8) * Math.PI * 2 + 0.2; crown.add(frond);
    const arm = new THREE.Group(); arm.rotation.z = -0.5 - (i % 2) * 0.25; frond.add(arm);   // droop
    for (let k = 0; k < 5; k++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.22 - k * 0.03), k % 2 ? leaf : leaf2);
      blade.position.x = 0.15 + k * 0.24; blade.position.y = -k * k * 0.018; blade.rotation.z = -k * 0.08; arm.add(blade);
    }
    addSway(arm, 0.09, 1.1 + (i % 3) * 0.2);
  }
  addSway(crown, 0.04, 0.7);
  return g;
}

/** A low-poly Christmas tree with baubles, fairy lights and a star. Returns the group. */
export function christmasTree(kit, parent, x, z, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); parent.add(g);
  const rnd = kit.mulberry(Math.round(x * 100 + z * 7));
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.4, 8), kit.m("#991b1b")); pot.position.y = 0.2; g.add(pot);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.4, 6), kit.m("#5b3a1e")); trunk.position.y = 0.55; g.add(trunk);
  const green = kit.m("#1f6f43");
  [[0.9, 1.0, 0.95], [0.72, 0.9, 1.6], [0.52, 0.8, 2.2], [0.3, 0.6, 2.7]].forEach(([r, h, y]) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), green); cone.position.y = y; cone.castShadow = true; g.add(cone);
  });
  // baubles + lights spiralling round the tree
  for (let i = 0; i < 46; i++) {
    const y = 0.75 + (i / 46) * 2.2, r = 0.88 * (1 - (y - 0.6) / 2.5) + 0.04, a = i * 2.35;
    const bauble = i % 3 === 0;
    const s = new THREE.Mesh(bauble ? new THREE.SphereGeometry(0.06, 8, 6) : bulbGeo, bauble ? kit.m(["#dc2626", "#facc15", "#e5e7eb", "#2563eb"][i % 4], { metalness: 0.5, roughness: 0.3 }) : bulbMats[i % bulbMats.length]);
    s.position.set(Math.cos(a) * r, y + rnd() * 0.05, Math.sin(a) * r); g.add(s);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: "#fde047", emissive: "#facc15", emissiveIntensity: 1.5 }));
  star.position.y = 3.12; g.add(star);
  presents(kit, g, 0, 0);
  return g;
}

/** A few wrapped presents around a point. */
export function presents(kit, parent, x, z) {
  const rnd = kit.mulberry(Math.round(x * 31 + z * 17 + 5));
  const cols = [["#dc2626", "#facc15"], ["#2563eb", "#e5e7eb"], ["#16a34a", "#dc2626"], ["#f8fafc", "#dc2626"], ["#7c3aed", "#fde047"]];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4, d = 0.7 + rnd() * 0.25;
    const s = 0.22 + rnd() * 0.18, [c1, c2] = cols[i % cols.length];
    const b = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s), kit.m(c1)); b.position.set(x + Math.cos(a) * d, s * 0.4, z + Math.sin(a) * d); b.rotation.y = rnd() * 3; b.castShadow = true; parent.add(b);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.82, s * 0.18), kit.m(c2)); rib.position.copy(b.position); rib.rotation.y = b.rotation.y; parent.add(rib);
  }
}

/** A wreath with a red bow, hung on a wall. ry = which way it faces. */
export function wreath(kit, parent, x, y, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 6, 14), kit.m("#1f6f43")); g.add(ring);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), i % 2 ? kit.m("#dc2626") : bulbMats[i % bulbMats.length]);
    b.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0.08); g.add(b);
  }
  const bow = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 4), kit.m("#b91c1c"));
  [-1, 1].forEach((s) => { const c = bow.clone(); c.rotation.z = s * Math.PI / 2; c.position.set(s * 0.08, -0.32, 0.1); g.add(c); });
  return g;
}

/** A sagging garland (or plain string of fairy lights) between two points. */
export function garland(kit, parent, a, b, { sag = 0.35, leaves = true, warm = false, spacing = 0.28 } = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
  const n = Math.max(2, Math.round(len / spacing));
  const green = kit.m("#1f6f43");
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = A.clone().lerp(B, t); p.y -= Math.sin(Math.PI * t) * sag;
    if (leaves) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), green); l.position.copy(p); parent.add(l); }
    const bulb = new THREE.Mesh(bulbGeo, warm ? warmBulb : bulbMats[i % bulbMats.length]);
    bulb.position.copy(p); bulb.position.y -= leaves ? 0.06 : 0.02; parent.add(bulb);
  }
}

/** Hanging bauble from the ceiling. */
export function hangingBauble(kit, parent, x, y, z, color = "#dc2626", r = 0.16) {
  const str = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.6, 4), kit.m("#d4d4d8")); str.position.set(x, y + 0.3 + r, z); parent.add(str);
  const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), kit.m(color, { metalness: 0.6, roughness: 0.25 })); b.position.set(x, y, z); parent.add(b);
}

/** Falling snow inside a box region. Returns { update(dt) }. */
export function snow(parent, { minX, maxX, minZ, maxZ, minY = 0, maxY = 12 }, count = 900) {
  const pos = new Float32Array(count * 3), speed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = minX + Math.random() * (maxX - minX);
    pos[i * 3 + 1] = minY + Math.random() * (maxY - minY);
    pos[i * 3 + 2] = minZ + Math.random() * (maxZ - minZ);
    speed[i] = 0.4 + Math.random() * 0.6;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#ffffff", size: 0.06, transparent: true, opacity: 0.9, depthWrite: false }));
  parent.add(pts);
  let t = 0;
  return {
    points: pts,
    update(dt) {
      t += dt;
      for (let i = 0; i < count; i++) {
        pos[i * 3 + 1] -= speed[i] * dt;
        pos[i * 3] += Math.sin(t * 0.8 + i) * 0.12 * dt;
        if (pos[i * 3 + 1] < minY) pos[i * 3 + 1] = maxY;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

/** A ring of city buildings around a centre point, for the rooftop at night.
 *  New York-inspired shapes (no cone tops): Art Deco setback towers with stepped crowns and masts, flat-topped glass
 *  towers, brick mid-rises with rooftop water tanks, slim "pencil" towers, round towers and low blocks. Windows switch
 *  on and off over time and red aircraft beacons blink. Leaves a gap for the Marina Bay Sands backdrop.
 *  Returns { update(t) }. */
export function skylineRing(kit, parent, cx, cz, { inner = 22, outer = 130, groundY = -80, count = 110, dusk = true, gapAngle = null, gapWidth = 0.5 } = {}) {
  const rnd = kit.mulberry(99);
  // window textures: each row (floor) is either mostly dark or partly lit; styles differ per texture
  const grids = [];
  const winRect = (g, style, x, y) => { if (style === 1) g.fillRect(x, y, 6, 12); else if (style === 2) g.fillRect(x - 2, y + 2, 12, 6); else g.fillRect(x, y, 9, 10); };
  const win = (lit, darkFloors, style, base = "#161b26") => {
    const t = kit.canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h; y += 16) {
        const floorDark = rnd() < darkFloors;
        for (let x = 6; x < w; x += style === 1 ? 10 : 14) {
          const on = !floorDark && rnd() < lit;
          g.fillStyle = on ? (rnd() < 0.75 ? "#fcd34d" : rnd() < 0.5 ? "#fca5a5" : "#bae6fd") : (rnd() < 0.15 ? "#334155" : "#0b1120");
          winRect(g, style, x, y);
        }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; grids.push({ t, style }); return t;
  };
  const texes = [win(0.35, 0.45, 0), win(0.22, 0.55, 1), win(0.45, 0.3, 2), win(0.12, 0.65, 0), win(0.28, 0.5, 1), win(0.06, 0.8, 2)];
  const brickTex = win(0.3, 0.4, 0, "#5a3328");          // brick mid-rises
  const glassTex = win(0.4, 0.35, 2, "#16324a");         // blue-green curtain wall
  const facades = ["#2b3140", "#343c4c", "#3d4556", "#2f3440", "#454b58", "#28303e"];
  const ground = new THREE.Mesh(new THREE.CircleGeometry(outer + 40, 24), new THREE.MeshStandardMaterial({ color: "#151a24", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(cx, groundY, cz); parent.add(ground);
  // street lights far below
  for (let i = 0; i < 160; i++) {
    const a = rnd() * Math.PI * 2, d = inner + rnd() * outer;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 4, 3), new THREE.MeshBasicMaterial({ color: rnd() < 0.8 ? "#fbbf24" : "#f8fafc" }));
    l.position.set(cx + Math.cos(a) * d, groundY + 0.6, cz + Math.sin(a) * d); parent.add(l);
  }
  const facadeMat = (w, h, i, tex0) => {
    const tex = (tex0 || texes[Math.floor(rnd() * texes.length)]).clone(); tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, w / 8), Math.max(1, h / 16));
    return new THREE.MeshStandardMaterial({ color: tex0 === brickTex ? "#8a5a4a" : tex0 === glassTex ? "#6f8fa8" : facades[i % facades.length], map: tex, emissive: "#ffffff", emissiveMap: tex,
      emissiveIntensity: dusk ? 0.22 + rnd() * 0.3 : 0.1, roughness: tex0 === glassTex ? 0.35 : 0.75, metalness: tex0 === glassTex ? 0.3 : 0 });
  };
  const plain = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
  const add = (geo, mat, x, y, z) => { const b = new THREE.Mesh(geo, mat); b.position.set(x, y, z); parent.add(b); return b; };
  const beacons = [];
  const beacon = (x, y, z) => { const mt = new THREE.MeshBasicMaterial({ color: "#ff2a2a" }); add(new THREE.SphereGeometry(0.7, 6, 4), mt, x, y, z); beacons.push({ mt, phase: rnd() * 6 }); };
  const mast = (x, y, z, h) => { add(new THREE.CylinderGeometry(0.25, 0.45, h, 6), plain("#8b95a5", { metalness: 0.6 }), x, y + h / 2, z); beacon(x, y + h + 0.5, z); };
  const crownLights = (x, y, z, w, dep) => {   // a lit band at the top, like a lit-up crown
    add(new THREE.BoxGeometry(w * 1.02, 1.2, dep * 1.02), new THREE.MeshBasicMaterial({ color: ["#fde68a", "#e0e7ff", "#fbcfe8"][Math.floor(rnd() * 3)] }), x, y, z);
  };
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, d = inner + rnd() * (outer - inner);
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, kind = rnd();
    if (gapAngle !== null) { const da = Math.atan2(Math.sin(a - gapAngle), Math.cos(a - gapAngle)); if (Math.abs(da) < gapWidth && d > inner + 20) continue; }
    if (kind < 0.22) {                      // Art Deco setback tower: tiers shrink, stepped crown, mast
      let w = 14 + rnd() * 8, dep = 12 + rnd() * 8, y = groundY;
      const tiers = 3 + Math.floor(rnd() * 2);
      for (let k = 0; k < tiers; k++) {
        const h = k === 0 ? 45 + rnd() * 30 : 12 + rnd() * 16;
        add(new THREE.BoxGeometry(w, h, dep), facadeMat(w, h, i + k), x, y + h / 2, z);
        y += h; w *= 0.74; dep *= 0.74;
      }
      for (let k = 0; k < 3; k++) { const h = 2.2; add(new THREE.BoxGeometry(w, h, dep), plain("#a8a29e", { metalness: 0.4 }), x, y + h / 2, z); y += h; w *= 0.7; dep *= 0.7; }
      if (rnd() < 0.7) mast(x, y, z, 10 + rnd() * 14); else beacon(x, y + 0.6, z);
    } else if (kind < 0.42) {               // flat-topped glass tower with a plant room on the roof
      const w = 12 + rnd() * 10, dep = 12 + rnd() * 10, h = 60 + rnd() * 70;
      add(new THREE.BoxGeometry(w, h, dep), facadeMat(w, h, i, glassTex), x, groundY + h / 2, z);
      add(new THREE.BoxGeometry(w * 0.5, 4, dep * 0.5), plain("#4b5563"), x, groundY + h + 2, z);
      if (rnd() < 0.5) crownLights(x, groundY + h - 0.6, z, w, dep);
      if (h > 100) beacon(x, groundY + h + 4.6, z);
    } else if (kind < 0.62) {               // brick mid-rise with a timber water tank on the roof
      const w = 10 + rnd() * 10, dep = 10 + rnd() * 10, h = 20 + rnd() * 35;
      add(new THREE.BoxGeometry(w, h, dep), facadeMat(w, h, i, brickTex), x, groundY + h / 2, z);
      add(new THREE.BoxGeometry(w + 0.4, 0.8, dep + 0.4), plain("#3b2a22"), x, groundY + h + 0.4, z);   // cornice
      const tx = x + (rnd() - 0.5) * w * 0.4, tz = z + (rnd() - 0.5) * dep * 0.4, ty = groundY + h + 0.8;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => add(new THREE.BoxGeometry(0.3, 3, 0.3), plain("#2a2a2a"), tx + sx * 1.2, ty + 1.5, tz + sz * 1.2));
      add(new THREE.CylinderGeometry(1.8, 1.8, 3.4, 10), plain("#6b4a32"), tx, ty + 4.7, tz);
      add(new THREE.CylinderGeometry(0.4, 1.95, 1.0, 10), plain("#4a3322"), tx, ty + 6.9, tz);           // low, flat cap
    } else if (kind < 0.72) {               // slim "pencil" tower, flat top, lit crown, beacon
      const w = 6 + rnd() * 4, h = 120 + rnd() * 50;
      add(new THREE.BoxGeometry(w, h, w), facadeMat(w, h, i), x, groundY + h / 2, z);
      crownLights(x, groundY + h - 3, z, w, w);
      beacon(x, groundY + h + 0.8, z);
    } else if (kind < 0.84) {               // round tower, flat top
      const r = 4 + rnd() * 5, h = 40 + rnd() * 75;
      add(new THREE.CylinderGeometry(r, r * 1.05, h, 16), facadeMat(r * 6, h, i), x, groundY + h / 2, z);
      add(new THREE.CylinderGeometry(r * 0.75, r * 0.75, 2.5, 16), plain("#475569"), x, groundY + h + 1.25, z);
      if (h > 95) beacon(x, groundY + h + 3, z);
    } else {                                // low, wide block (malls, car parks)
      const w = 20 + rnd() * 16, dep = 16 + rnd() * 14, h = 8 + rnd() * 14;
      add(new THREE.BoxGeometry(w, h, dep), facadeMat(w, h, i), x, groundY + h / 2, z);
    }
  }
  let nextFlip = 0;
  return {
    update(t) {
      beacons.forEach((b) => b.mt.color.set(Math.sin(t * 2.2 + b.phase) > 0.55 ? "#ff3030" : "#3a0808"));
      if (t > nextFlip) {   // somebody switches a light on or off somewhere in the city
        nextFlip = t + 0.15;
        const gd = grids[Math.floor(Math.random() * grids.length)], c = gd.t.userData.canvas, g = c.getContext("2d");
        const step = gd.style === 1 ? 10 : 14, cols = Math.floor((c.width - 6) / step), rows = Math.floor((c.height - 6) / 16);
        for (let k = 0; k < 4; k++) {
          const x = 6 + Math.floor(Math.random() * cols) * step, y = 6 + Math.floor(Math.random() * rows) * 16;
          g.fillStyle = Math.random() < 0.45 ? (Math.random() < 0.75 ? "#fcd34d" : "#bae6fd") : "#0b1120"; winRect(g, gd.style, x, y);
        }
        gd.t.needsUpdate = true;
      }
    },
  };
}

/** Marina Bay Sands-style landmark far across the bay: three slab towers on splayed legs, joined by a long
 *  "boat" deck on top that overhangs at one end, lit up at night, standing at the edge of dark water. */
export function marinaBay(kit, parent, x, groundY, z, { scale = 1, ry = 0 } = {}) {
  const g = new THREE.Group(); g.position.set(x, groundY, z); g.rotation.y = ry; g.scale.setScalar(scale); parent.add(g);
  const water = new THREE.Mesh(new THREE.CircleGeometry(120, 24), new THREE.MeshStandardMaterial({ color: "#0e1a33", roughness: 0.15, metalness: 0.5 }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, 0.3, 45); g.add(water);
  const winTex = kit.canvasTex(64, 256, (c, w, h) => {
    c.fillStyle = "#9aa3b5"; c.fillRect(0, 0, w, h);
    for (let y = 2; y < h; y += 6) for (let xx = 2; xx < w; xx += 5) { c.fillStyle = Math.random() < 0.55 ? "#fde8b0" : "#4b5568"; c.fillRect(xx, y, 3, 3); }
  });
  winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping; winTex.repeat.set(3, 6);
  const towerMat = new THREE.MeshStandardMaterial({ color: "#b8c0cc", map: winTex, emissive: "#ffffff", emissiveMap: winTex, emissiveIntensity: 0.55, roughness: 0.5 });
  const H = 120, W = 22, legT = 5;
  [-50, 0, 50].forEach((tx) => {
    // two legs: one straight, one leaning outward, meeting at the top (the famous splayed shape)
    const a = new THREE.Mesh(new THREE.BoxGeometry(W, H, legT), towerMat); a.position.set(tx, H / 2, -legT * 0.6); g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(W, H * 1.02, legT), towerMat); b.position.set(tx, H / 2, legT * 0.6 + 6); b.rotation.x = -0.1; g.add(b);
    const core = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, H * 0.35, 7), towerMat); core.position.set(tx, H * 0.82, 3); g.add(core);
  });
  // the SkyPark "boat": a long deck across all three towers, overhanging past the last one
  const deckMat = new THREE.MeshStandardMaterial({ color: "#cfd6df", roughness: 0.5 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(175, 5, 16), deckMat); deck.position.set(14, H + 4.5, 3); g.add(deck);
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 175, 16, 1, false, Math.PI, Math.PI), deckMat);
  hull.rotation.z = Math.PI / 2; hull.scale.set(1, 1, 0.45); hull.position.set(14, H + 2, 3); g.add(hull);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(176, 0.8, 16.4), new THREE.MeshBasicMaterial({ color: "#9cc4ff" })); glow.position.set(14, H + 7.2, 3); g.add(glow);
  for (let i = 0; i < 30; i++) { const tr = new THREE.Mesh(new THREE.SphereGeometry(1.4, 6, 4), new THREE.MeshStandardMaterial({ color: "#2f5d3a" })); tr.position.set(-70 + i * 5.6, H + 8.3, 3 + (i % 2 ? 4 : -4)); g.add(tr); }
  // night lighting: a slowly shifting wash on the towers
  return { update(t) { towerMat.emissiveIntensity = 0.5 + 0.12 * Math.sin(t * 0.4); glow.material.color.setHSL(0.6 + 0.08 * Math.sin(t * 0.25), 0.8, 0.75); } };
}

/** Dusk sky dome (gradient), drawn without fog. */
export function duskSky(kit, parent, cx, cz) {
  const tex = kit.canvasTex(16, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#1e1b4b"); gr.addColorStop(0.45, "#5b3a7a"); gr.addColorStop(0.62, "#c2577a"); gr.addColorStop(0.72, "#f59e5b"); gr.addColorStop(1, "#2a2140");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(170, 24, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
  dome.position.set(cx, -20, cz); parent.add(dome);
  return dome;
}
