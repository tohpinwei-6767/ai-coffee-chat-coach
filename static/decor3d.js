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
/** A snake plant (sansevieria) in a modern planter: tall, slim, upright leaves that don't block the view. */
let snakeLeafTex = null;
export function snakePlant(kit, parent, x, z, h = 1.0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  // planter: matte charcoal ceramic cylinder with a thin brass rim
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.46, 28), new THREE.MeshStandardMaterial({ color: "#2b2b2e", roughness: 0.55 }));
  pot.position.y = 0.23; pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.012, 8, 32), new THREE.MeshStandardMaterial({ color: "#b8955a", metalness: 0.8, roughness: 0.3 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.46; g.add(rim);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), new THREE.MeshStandardMaterial({ color: "#2a1d14", roughness: 1 }));
  soil.rotation.x = -Math.PI / 2; soil.position.y = 0.44; g.add(soil);
  // leaf texture: dark green with wavy pale bands and yellow edges
  if (!snakeLeafTex) {
    const c = document.createElement("canvas"); c.width = 64; c.height = 256; const x2 = c.getContext("2d");
    x2.fillStyle = "#2f5d2a"; x2.fillRect(0, 0, 64, 256);
    for (let y = 0; y < 256; y += 9) { x2.strokeStyle = y % 18 ? "rgba(150,190,120,.35)" : "rgba(20,45,20,.5)"; x2.lineWidth = 3; x2.beginPath(); for (let xx = 0; xx <= 64; xx += 8) x2.lineTo(xx, y + Math.sin(xx * 0.2 + y) * 3); x2.stroke(); }
    x2.fillStyle = "#d8c65a"; x2.fillRect(0, 0, 5, 256); x2.fillRect(59, 0, 5, 256);
    snakeLeafTex = new THREE.CanvasTexture(c); snakeLeafTex.colorSpace = THREE.SRGBColorSpace;
  }
  const leafMat = new THREE.MeshStandardMaterial({ map: snakeLeafTex, roughness: 0.45, side: THREE.DoubleSide });
  const shape = new THREE.Shape(); shape.moveTo(-0.04, 0); shape.quadraticCurveTo(-0.055, 0.5, 0, 1); shape.quadraticCurveTo(0.055, 0.5, 0.04, 0); shape.lineTo(-0.04, 0);
  const geo = new THREE.ShapeGeometry(shape, 10);
  const uv = geo.attributes.uv, pos = geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 0.055) / 0.11, pos.getY(i));
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + (i % 3) * 0.4, r = 0.03 + (i % 4) * 0.035;
    const leaf = new THREE.Mesh(geo, leafMat);
    const lh = h * (0.65 + ((i * 37) % 10) / 28);
    leaf.scale.set(1 + (i % 2) * 0.3, lh, 1);
    leaf.position.set(Math.cos(a) * r, 0.42, Math.sin(a) * r);
    leaf.rotation.set(Math.sin(a) * 0.1, a + 1.2, Math.cos(a) * 0.12);
    leaf.castShadow = true; g.add(leaf);
  }
  return g;
}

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

let needleTex = null;
function needleTexture() {   // short criss-crossing needle strokes in a few greens
  if (needleTex) return needleTex;
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.fillStyle = "#1d4d2b"; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * 128, y = Math.random() * 128, a = Math.random() * Math.PI, l = 3 + Math.random() * 6;
    g.strokeStyle = ["#2f6b3a", "#3c7d44", "#245a31", "#4a8a4f", "#173f24"][i % 5]; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  needleTex = new THREE.CanvasTexture(c); needleTex.colorSpace = THREE.SRGBColorSpace; needleTex.wrapS = needleTex.wrapT = THREE.RepeatWrapping; needleTex.repeat.set(3, 3);
  return needleTex;
}

/** A Christmas tree with baubles, fairy lights and a star. Returns the group. */
export function christmasTree(kit, parent, x, z, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); parent.add(g);
  const rnd = kit.mulberry(Math.round(x * 100 + z * 7));
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.4, 8), kit.m("#991b1b")); pot.position.y = 0.2; g.add(pot);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.4, 6), kit.m("#5b3a1e")); trunk.position.y = 0.55; g.add(trunk);
  // a full, realistic fir: a dense dark core plus hundreds of drooping, needle-textured branches in layers
  const needles = needleTexture();
  const core = new THREE.MeshStandardMaterial({ color: "#123d22", map: needles, roughness: 0.9 });
  [[0.82, 1.1, 1.0], [0.66, 1.0, 1.65], [0.48, 0.9, 2.2], [0.28, 0.7, 2.7]].forEach(([r, h, y]) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 24), core); cone.position.y = y; cone.castShadow = true; g.add(cone);
  });
  const branchGeo = new THREE.ConeGeometry(0.09, 1, 6, 1, true); branchGeo.translate(0, 0.5, 0); branchGeo.rotateZ(-Math.PI / 2);   // points along +x
  const branchMat = new THREE.MeshStandardMaterial({ color: "#2f6b3a", map: needles, roughness: 0.85, side: THREE.DoubleSide });
  const tiers = 14, perTier = 22, branches = new THREE.InstancedMesh(branchGeo, branchMat, tiers * perTier);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  let n = 0;
  for (let t = 0; t < tiers; t++) {
    const y = 0.62 + t * 0.17, len = 0.95 * (1 - t / tiers) + 0.12;
    for (let k = 0; k < perTier; k++) {
      const a = (k / perTier) * Math.PI * 2 + t * 0.37 + rnd() * 0.2;
      e.set(0, -a, -0.35 - rnd() * 0.25); q.setFromEuler(e);   // spread round and droop down
      sc.set(len * (0.8 + rnd() * 0.35), 1 + rnd() * 0.4, 1 + rnd() * 0.4);
      pos.set(0, y + rnd() * 0.06, 0);
      mtx.compose(pos, q, sc); branches.setMatrixAt(n++, mtx);
    }
  }
  branches.castShadow = true; g.add(branches);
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
    if (gapAngle !== null) { const da = Math.atan2(Math.sin(a - gapAngle), Math.cos(a - gapAngle)); if (Math.abs(da) < gapWidth) continue; }   // keep the view of the landmark clear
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

/** Marina Bay Sands-style landmark across the bay, modelled on the real thing at dusk:
 *  three dark towers covered in warm amber windows, each standing on two legs (one straight, one curving out at the base),
 *  joined on top by the long "boat" SkyPark (with trees on it) that overhangs past the last tower, gardens and still
 *  water at the foot with a faint reflection. Lit softly, not glowing. Returns { update(t) }. */
export function marinaBay(kit, parent, x, groundY, z, { scale = 1, ry = 0 } = {}) {
  const g = new THREE.Group(); g.position.set(x, groundY, z); g.rotation.y = ry; g.scale.setScalar(scale); parent.add(g);
  // window texture: dark bronze glass, rows of small warm windows (most lit, some dim), thin floor lines
  const winTex = kit.canvasTex(128, 512, (c, w, h) => {
    c.fillStyle = "#150d08"; c.fillRect(0, 0, w, h);
    for (let y = 1; y < h; y += 4) {
      c.fillStyle = "#3a2618"; c.fillRect(0, y + 3, w, 1);
      for (let xx = 1; xx < w; xx += 3) {
        const r = Math.random();
        c.fillStyle = r < 0.5 ? (Math.random() < 0.8 ? "#ffa84a" : "#ffd08a") : r < 0.7 ? "#5a3418" : "#1c120b";
        c.fillRect(xx, y, 2, 2);
      }
    }
  });
  winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
  const faceMat = (rx, ry2) => { const t = winTex.clone(); t.repeat.set(rx, ry2); t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color: "#3b2a20", map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0.8, roughness: 0.55, metalness: 0.2 }); };
  const edgeMat = new THREE.MeshStandardMaterial({ color: "#7a4c30", emissive: "#8a4a22", emissiveIntensity: 0.35, roughness: 0.6 });   // up-lit tower edges
  const H = 150, W = 26, SL = 30;             // tower height, width (along the row), slices per leg
  const towerMats = [];
  const leg = (tx, zIn, zOut) => {            // a leg built from horizontal slices whose depth follows the curve
    for (let k = 0; k < SL; k++) {
      const y0 = (k / SL) * H, y1 = ((k + 1) / SL) * H, ym = (y0 + y1) / 2;
      const a = zIn(ym), b = zOut(ym), d = Math.max(1, b - a);
      const front = faceMat(W / 6, (y1 - y0) / 9); towerMats.push(front);
      const mats = [edgeMat, edgeMat, edgeMat, edgeMat, front, front];
      const slab = new THREE.Mesh(new THREE.BoxGeometry(W, y1 - y0 + 0.05, d), mats);
      slab.position.set(tx, ym, (a + b) / 2); g.add(slab);
    }
  };
  const ease = (y) => { const s = Math.min(1, y / (H * 0.62)); return 1 - (1 - s) * (1 - s); };   // curve flattens out by 62% height
  [-62, 0, 62].forEach((tx) => {
    leg(tx, () => -9, () => 0);                                                     // straight leg
    leg(tx, (y) => 16 - 13 * ease(y), (y) => 30 - 17 * ease(y));                    // curved leg, flared at the base
  });
  // SkyPark "boat": a long, thin deck with a rounded overhanging bow; trees silhouetted on top; soft warm edge light
  const deckMat = new THREE.MeshStandardMaterial({ color: "#4e463f", roughness: 0.7 });
  const L = 250, D = 30, cxDeck = 22;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(L, 3.5, D), deckMat); deck.position.set(cxDeck, H + 3.5, 1); g.add(deck);
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, 5, 24, 1, false, -Math.PI / 2, Math.PI), deckMat); bow.position.set(cxDeck + L / 2, H + 4, 1); g.add(bow);
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, L, 20, 1, false, Math.PI, Math.PI), deckMat);
  hull.rotation.z = Math.PI / 2; hull.scale.set(0.28, 1, 1); hull.position.set(cxDeck, H + 1.6, 1); g.add(hull);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(L, 0.7, D + 0.4), new THREE.MeshStandardMaterial({ color: "#f3c98b", emissive: "#e0a15a", emissiveIntensity: 0.6 })); rim.position.set(cxDeck, H + 6.6, 1); g.add(rim);
  const treeMat = new THREE.MeshStandardMaterial({ color: "#0d1a14", roughness: 1 });
  for (let i = 0; i < 44; i++) { const tr = new THREE.Mesh(new THREE.IcosahedronGeometry(2 + Math.random() * 1.4, 0), treeMat); tr.position.set(cxDeck - L / 2 + 8 + i * 5.4, H + 8.6 + Math.random(), 1 + (Math.random() - 0.5) * 22); g.add(tr); }
  // gardens and still water at the foot, with a faint upside-down reflection of the towers
  const water = new THREE.Mesh(new THREE.CircleGeometry(170, 32), new THREE.MeshStandardMaterial({ color: "#0b1424", roughness: 0.08, metalness: 0.6 }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, 0.4, 80); g.add(water);
  for (let i = 0; i < 60; i++) { const tr = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + Math.random() * 3, 0), treeMat); tr.position.set(-110 + Math.random() * 230, 3, 38 + Math.random() * 10); g.add(tr); }
  const refl = new THREE.Group(); refl.scale.y = -1; refl.position.y = 0.8; g.add(refl);
  const reflMat = new THREE.MeshBasicMaterial({ color: "#8a5a30", transparent: true, opacity: 0.18, depthWrite: false });
  [-62, 0, 62].forEach((tx) => { const r = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.6, 4), reflMat); r.position.set(tx, H * 0.3, 44); refl.add(r); });
  // the newer curved tower beside the three (on the side away from the SkyPark bow): a slim glass slab that narrows at
  // the waist and flares out near the top, crowned with a flat oval sky deck
  const T4 = { x: -128, z: -4, h: 170 };
  for (let k = 0, n = 34; k < n; k++) {
    const y0 = (k / n) * T4.h, y1 = ((k + 1) / n) * T4.h, u = (y0 + y1) / 2 / T4.h;
    const flare = 1 - 0.16 * Math.sin(Math.min(1, u / 0.85) * Math.PI) + (u > 0.82 ? (u - 0.82) * 1.6 : 0);
    const mat = faceMat(9, (y1 - y0) / 9); mat.color.set("#d9dee4"); mat.metalness = 0.35; mat.roughness = 0.35; mat.emissiveIntensity = 0.32;   // pale silvery glass, softly lit
    const slice = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, y1 - y0 + 0.05, 28, 1, true), mat);
    slice.scale.set(17 * flare, 1, 8.5 * flare); slice.position.set(T4.x, (y0 + y1) / 2, T4.z); g.add(slice);
  }
  const t4Top = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3, 32), deckMat); t4Top.scale.set(24, 1, 13); t4Top.position.set(T4.x, T4.h + 1.5, T4.z); g.add(t4Top);
  const t4Rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 40), new THREE.MeshStandardMaterial({ color: "#f3c98b", emissive: "#e0a15a", emissiveIntensity: 0.7 }));
  t4Rim.rotation.x = Math.PI / 2; t4Rim.scale.set(24, 13, 13); t4Rim.position.set(T4.x, T4.h + 3, T4.z); g.add(t4Rim);
  const t4Refl = new THREE.Mesh(new THREE.BoxGeometry(30, T4.h * 0.55, 4), reflMat); t4Refl.position.set(T4.x, T4.h * 0.27, 44); refl.add(t4Refl);

  // an observation wheel on the far side of the bow, slowly turning, its rim and capsules lit
  const FW = { x: -250, z: -40, r: 56, hub: 72 };
  const wheel = new THREE.Group(); wheel.position.set(FW.x, FW.hub, FW.z); wheel.rotation.y = 0.35; g.add(wheel);
  const rotor = new THREE.Group(); wheel.add(rotor);
  const steel = new THREE.MeshStandardMaterial({ color: "#9aa3ad", emissive: "#4a5a6a", emissiveIntensity: 0.25, roughness: 0.5, metalness: 0.4 });
  const lit = new THREE.MeshStandardMaterial({ color: "#dfe9ff", emissive: "#bcd2ff", emissiveIntensity: 1.1 });
  rotor.add(new THREE.Mesh(new THREE.TorusGeometry(FW.r, 0.9, 6, 96), lit));
  rotor.add(new THREE.Mesh(new THREE.TorusGeometry(FW.r - 4, 0.45, 6, 96), steel));
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.25, FW.r, 0.25), steel); spoke.position.set(Math.cos(a) * FW.r / 2, Math.sin(a) * FW.r / 2, 0); spoke.rotation.z = a - Math.PI / 2; rotor.add(spoke);
    const cap = new THREE.Mesh(new THREE.CapsuleGeometry(1.3, 3.2, 4, 8), lit); cap.rotation.z = Math.PI / 2; cap.position.set(Math.cos(a) * (FW.r + 2.2), Math.sin(a) * (FW.r + 2.2), 0); rotor.add(cap);
  }
  const hubM = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3, 16), steel); hubM.rotation.x = Math.PI / 2; rotor.add(hubM);
  for (const sx of [-1, 1]) {   // the A-frame legs and the terminal building below
    const legM = new THREE.Mesh(new THREE.BoxGeometry(1.6, FW.hub + 6, 1.6), steel);
    legM.position.set(FW.x + sx * 16 * Math.cos(0.35), (FW.hub - 2) / 2, FW.z - sx * 16 * Math.sin(0.35) * -1); legM.rotation.z = sx * 0.22; g.add(legM);
  }
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(70, 10, 26), new THREE.MeshStandardMaterial({ color: "#2a2f38", emissive: "#3a3020", emissiveIntensity: 0.4, roughness: 0.6 }));
  terminal.position.set(FW.x, 5, FW.z + 6); g.add(terminal);

  return { update(t) { const k = 0.78 + 0.06 * Math.sin(t * 0.35); towerMats.forEach((mt) => (mt.emissiveIntensity = k)); rotor.rotation.z = t * 0.01; } };
}

/** Dusk sky dome (gradient), drawn without fog. */
export function duskSky(kit, parent, cx, cz) {
  const tex = kit.canvasTex(16, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#0b1640"); gr.addColorStop(0.4, "#1d2f6e"); gr.addColorStop(0.58, "#3a3f86"); gr.addColorStop(0.68, "#8a5a8e"); gr.addColorStop(0.74, "#d98a6a"); gr.addColorStop(1, "#1c2040");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
  dome.position.set(cx, -20, cz); parent.add(dome);
  return dome;
}

/** A realistic-looking fire: soft additive flame sprites that rise, flicker and fade, plus embers. Returns { update(dt, t) }. */
export function flames(parent, x, y, z, { radius = 0.35, count = 46 } = {}) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,230,160,1)"); gr.addColorStop(0.3, "rgba(255,150,40,0.8)"); gr.addColorStop(0.65, "rgba(230,70,10,0.35)"); gr.addColorStop(1, "rgba(200,40,0,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const ember = i >= count - 8;
    const mt = new THREE.SpriteMaterial({ map: tex, color: ember ? "#ffb060" : "#ffffff", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const sp = new THREE.Sprite(mt); parent.add(sp);
    parts.push({ sp, ember, life: Math.random(), speed: ember ? 0.9 + Math.random() * 0.6 : 0.6 + Math.random() * 0.5, ox: (Math.random() - 0.5) * radius * 1.6, oz: (Math.random() - 0.5) * radius * 1.6, seed: Math.random() * 10 });
  }
  return {
    update(dt, t) {
      for (const p of parts) {
        p.life += dt * p.speed * (p.ember ? 0.5 : 1);
        if (p.life > 1) { p.life -= 1; p.ox = (Math.random() - 0.5) * radius * 1.6; p.oz = (Math.random() - 0.5) * radius * 1.6; }
        const k = p.life, h = p.ember ? k * 2.2 : k * 0.95;
        const sway = Math.sin(t * 3 + p.seed) * 0.05 * k;
        p.sp.position.set(x + p.ox * (1 - k * 0.7) + sway, y + h, z + p.oz * (1 - k * 0.7));
        const size = p.ember ? 0.035 : (0.3 * (1 - k) + 0.07) * (0.85 + 0.3 * Math.sin(t * 17 + p.seed));
        p.sp.scale.set(size, size * (p.ember ? 1 : 1.5), 1);
        p.sp.material.opacity = p.ember ? (1 - k) * 0.9 : Math.sin(Math.PI * Math.min(1, k * 1.2)) * 0.38;
      }
    },
  };
}
