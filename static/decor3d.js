/* Christmas decorations, falling snow and a city skyline — all built from simple shapes.
 * Used by the 3D lobby and the rooftop party. `kit` is the helper set from lift3d.js:
 * { box, m, canvasTex, textPlane, plant, mulberry }.
 */
import * as THREE from "three";

// Shared twinkling bulb materials (one per colour); their glow is animated in updateDecor().
const BULB_COLOURS = ["#ff4d4d", "#ffd166", "#4ade80", "#60a5fa", "#fff7d6"];
const bulbMats = BULB_COLOURS.map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2, roughness: 0.4 }));
const warmBulb = new THREE.MeshStandardMaterial({ color: "#ffe2a8", emissive: "#ffd58a", emissiveIntensity: 1.6, roughness: 0.4 });
const bulbGeo = new THREE.SphereGeometry(0.035, 6, 4);

export function updateDecor(t) {
  bulbMats.forEach((mt, i) => { mt.emissiveIntensity = 0.7 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7)); });
  warmBulb.emissiveIntensity = 1.4 + 0.25 * Math.sin(t * 1.3);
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

/** A ring of city buildings around a centre point, for the rooftop at dusk.
 *  Varied shapes (boxes, stepped towers, round towers, slim spires, low blocks), darker facades and
 *  only some windows lit — whole floors are often dark, like a real evening skyline. */
export function skylineRing(kit, parent, cx, cz, { inner = 22, outer = 130, groundY = -80, count = 110, dusk = true } = {}) {
  const rnd = kit.mulberry(99);
  // window textures: each row (floor) is either mostly dark or partly lit; styles differ per texture
  const win = (lit, darkFloors, style) => {
    const t = kit.canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = style === 2 ? "#111827" : "#161b26"; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h; y += 16) {
        const floorDark = rnd() < darkFloors;
        for (let x = 6; x < w; x += style === 1 ? 10 : 14) {
          const on = !floorDark && rnd() < lit;
          g.fillStyle = on ? (rnd() < 0.75 ? "#fcd34d" : rnd() < 0.5 ? "#fca5a5" : "#bae6fd") : (rnd() < 0.15 ? "#334155" : "#0b1120");
          if (style === 1) g.fillRect(x, y, 6, 12);      // narrow vertical windows
          else if (style === 2) g.fillRect(x - 2, y + 2, 12, 6); // ribbon windows
          else g.fillRect(x, y, 9, 10);
        }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  };
  const texes = [win(0.35, 0.45, 0), win(0.22, 0.55, 1), win(0.45, 0.3, 2), win(0.12, 0.65, 0), win(0.28, 0.5, 1), win(0.06, 0.8, 2)];
  const facades = ["#1f2937", "#273244", "#334155", "#2b2f3a", "#3b3f4a", "#1e293b"];
  const ground = new THREE.Mesh(new THREE.CircleGeometry(outer + 40, 24), new THREE.MeshStandardMaterial({ color: "#151a24", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(cx, groundY, cz); parent.add(ground);
  // street-light speckles on the ground far below
  for (let i = 0; i < 160; i++) {
    const a = rnd() * Math.PI * 2, d = inner + rnd() * outer;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 4, 3), new THREE.MeshBasicMaterial({ color: rnd() < 0.8 ? "#fbbf24" : "#f8fafc" }));
    l.position.set(cx + Math.cos(a) * d, groundY + 0.6, cz + Math.sin(a) * d); parent.add(l);
  }
  const facadeMat = (w, h, i) => {
    const tex = texes[Math.floor(rnd() * texes.length)].clone(); tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, w / 8), Math.max(1, h / 16));
    return new THREE.MeshStandardMaterial({ color: facades[i % facades.length], map: tex, emissive: "#ffffff", emissiveMap: tex,
      emissiveIntensity: dusk ? 0.18 + rnd() * 0.3 : 0.1, roughness: 0.75 });
  };
  const add = (geo, mat, x, y, z) => { const b = new THREE.Mesh(geo, mat); b.position.set(x, y, z); parent.add(b); return b; };
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2, d = inner + rnd() * (outer - inner);
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, kind = rnd();
    if (kind < 0.4) {                       // plain block, mostly below the roof
      const w = 8 + rnd() * 14, dep = 8 + rnd() * 14, h = 18 + rnd() * 60;
      add(new THREE.BoxGeometry(w, h, dep), facadeMat(w, h, i), x, groundY + h / 2, z);
    } else if (kind < 0.62) {               // stepped tower (2–3 setbacks)
      let w = 12 + rnd() * 10, dep = 12 + rnd() * 10, y = groundY;
      const tiers = 2 + Math.floor(rnd() * 2);
      for (let k = 0; k < tiers; k++) {
        const h = 20 + rnd() * 30;
        add(new THREE.BoxGeometry(w, h, dep), facadeMat(w, h, i + k), x, y + h / 2, z);
        y += h; w *= 0.68; dep *= 0.68;
      }
    } else if (kind < 0.76) {               // round tower
      const r = 4 + rnd() * 5, h = 40 + rnd() * 75;
      add(new THREE.CylinderGeometry(r, r * 1.05, h, 14), facadeMat(r * 6, h, i), x, groundY + h / 2, z);
      add(new THREE.CylinderGeometry(r * 0.6, r, 3, 14), new THREE.MeshStandardMaterial({ color: "#475569" }), x, groundY + h + 1.5, z);
    } else if (kind < 0.86) {               // slim landmark tower with a spire
      const w = 7 + rnd() * 5, h = 95 + rnd() * 55;
      add(new THREE.BoxGeometry(w, h, w), facadeMat(w, h, i), x, groundY + h / 2, z);
      add(new THREE.ConeGeometry(w * 0.35, 14, 6), new THREE.MeshStandardMaterial({ color: "#94a3b8", metalness: 0.5 }), x, groundY + h + 7, z);
      add(new THREE.SphereGeometry(0.6, 6, 4), new THREE.MeshBasicMaterial({ color: "#ef4444" }), x, groundY + h + 14.5, z);
    } else {                                // low, wide block (malls, car parks)
      const w = 20 + rnd() * 16, dep = 16 + rnd() * 14, h = 8 + rnd() * 14;
      add(new THREE.BoxGeometry(w, h, dep), facadeMat(w, h, i), x, groundY + h / 2, z);
    }
  }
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
