/* "Skyline Networking Night" — the rooftop Christmas party (reached by the right-hand lift).
 *
 * Built far away from the lobby (at x = RX) in the same 3D scene. Layout mirrors the
 * 2D event: bar (west), café corner (south-west), lounge (south-east), standing tables,
 * two lifts back down, a Christmas tree, string lights, swaying palms and a night skyline with a bay-front landmark.
 * It's a warm tropical night (Singapore at Christmas): no snow, just a breeze.
 */
import * as THREE from "three";
import { makeHuman } from "./humans3d.js";
import { makeAvatar } from "./avatar3d.js";
import { swapIn, place } from "./models3d.js";
import { christmasTree, garland, skylineRing, duskSky, presents, wreath, marinaBay, pottedPalm, snakePlant, flames } from "./decor3d.js";

export const RX = 400;                                  // where the rooftop lives in the scene
export const ROOF = { minX: RX - 12, maxX: RX + 12, minZ: -9, maxZ: 9 };

export function buildRooftop(kit) {
  const { box, m, textPlane, canvasTex } = kit;
  const g = new THREE.Group(); kit.scene.add(g);
  const X = (lx) => RX + lx;
  const col = (id) => ({ collide: "roof:" + id });

  // deck
  const deckTex = canvasTex(256, 256, (c, w) => {
    c.fillStyle = "#6b4a33"; c.fillRect(0, 0, w, w);
    for (let y = 0; y < w; y += 32) { c.fillStyle = y % 64 ? "#5e4130" : "#73513a"; c.fillRect(0, y, w, 30); c.fillStyle = "#3d2a1f"; c.fillRect(0, y + 30, w, 2); }
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? "30,18,10" : "150,110,80"},${Math.random() * 0.18})`; c.fillRect(Math.random() * w, Math.floor(Math.random() * 8) * 32 + Math.random() * 28, 6 + Math.random() * 18, 1); }
    for (let y = 0; y < w; y += 32) c.fillRect((y * 37) % w, y, 2, 30);   // plank joints
  });
  deckTex.magFilter = THREE.NearestFilter;
  deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping; deckTex.repeat.set(12, 9);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), kit.photo(new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85 }), "wood_floor_deck", 9, 7, { normal: 0.8, roughness: 0.8 }));
  deck.rotation.x = -Math.PI / 2; deck.position.set(RX, 0, 0); deck.receiveShadow = true; g.add(deck);
  // edge slab under the deck so the roof looks like a building top
  box(26, 1.2, 20, "#3f3f46", RX, -0.61, 0, g, { cast: false });

  // glass railings on three sides
  const glassMat = new THREE.MeshStandardMaterial({ color: "#bfdbfe", transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });
  const rail = (x, z, w, d) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), glassMat); p.position.set(x, 0.55, z); g.add(p);
    box(w + 0.04, 0.05, d + 0.04, "#cbd5e1", x, 1.12, z, g, { mat: { metalness: 0.7, roughness: 0.3 }, cast: false });
  };
  rail(RX, -9.6, 26, 0.06); rail(RX - 12.6, 0, 0.06, 19.2); rail(RX + 12.6, 0, 0.06, 19.2);
  rail(RX - 8, 9.6, 10, 0.06); rail(RX + 8, 9.6, 10, 0.06);

  // lift kiosk on the south side: a hollow shell around TWO real lift cars (built in lift3d.js), doors facing into the
  // party (north). Car interiors: x RX±1.25 ±1.0, z 9.38 → 11.58. The cars have glass backs, so the kiosk is open at the back.
  const dark = "#2a3140";
  const LIFT_X = [-1.25, 1.25];
  kit.photo(box(0.7, 3.1, 2.5, dark, X(-2.6), 1.55, 10.55, g, col("kiosk")).material, "brushed_concrete", 1, 1.5, { tint: "#7c7f88", normal: 0.6 });
  kit.photo(box(0.7, 3.1, 2.5, dark, X(2.6), 1.55, 10.55, g, col("kiosk")).material, "brushed_concrete", 1, 1.5, { tint: "#7c7f88", normal: 0.6 });
  box(5.9, 0.45, 2.6, dark, RX, 2.85, 10.55, g, { cast: false });                       // roof slab
  box(4.5, 0.8, 0.12, dark, RX, 2.7, 9.36, g, { cast: false });                         // lintel over both doors
  box(1.3, 2.3, 0.12, "#273244", RX, 1.15, 9.36, g, col("kiosk"));                       // wall between the doors
  box(0.4, 2.3, 0.12, dark, X(-2.05), 1.15, 9.36, g, col("kiosk"));
  box(0.4, 2.3, 0.12, dark, X(2.05), 1.15, 9.36, g, col("kiosk"));
  const st = { mat: { metalness: 0.6, roughness: 0.3 } };
  const lifts = LIFT_X.map((lx) => {
    box(0.06, 2.36, 0.14, "#9ca3af", X(lx - 0.63), 1.18, 9.34, g, st); box(0.06, 2.36, 0.14, "#9ca3af", X(lx + 0.63), 1.18, 9.34, g, st);
    box(1.32, 0.06, 0.14, "#9ca3af", X(lx), 2.33, 9.34, g, st);
    const doorMat = kit.metal ? kit.metal() : null;
    const dl = box(0.6, 2.3, 0.05, "#b8c0c8", X(lx - 0.3), 1.15, 9.36, g, doorMat ? { material: doorMat } : { mat: { metalness: 0.7, roughness: 0.25 } });
    const dr = box(0.6, 2.3, 0.05, "#b8c0c8", X(lx + 0.3), 1.15, 9.36, g, doorMat ? { material: doorMat } : { mat: { metalness: 0.7, roughness: 0.25 } });
    const disp = textPlane(0.5, 0.2, (c, w, h) => { c.fillStyle = "#0b0f19"; c.fillRect(0, 0, w, h); c.fillStyle = "#fbbf24"; c.font = `700 ${h * 0.7}px ui-monospace, Menlo, monospace`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("R", w / 2, h / 2 + 2); }, g, X(lx), 2.52, 9.29, Math.PI);
    return { cx: X(lx), doors: { l: dl, r: dr, cx: X(lx), open: 0, target: 0 }, display: disp };
  });
  // call panel between the doors: one ▼ button per lift (the right-hand button calls the right-hand lift, as you face it)
  box(0.36, 0.34, 0.03, "#d1d5db", RX, 1.2, 9.285, g, { mat: { metalness: 0.5 } });
  lifts.forEach((L, i) => {
    const bx = i === 0 ? 0.09 : -0.09;   // panel faces north (rotated), so world -x is on your right
    const b = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), new THREE.MeshStandardMaterial({ color: "#e5e7eb", emissive: "#000000" }));
    b.position.set(X(-bx), 1.22, 9.265); b.rotation.y = Math.PI; g.add(b);
    textPlane(0.07, 0.07, (c, w) => { c.fillStyle = "#374151"; c.beginPath(); c.moveTo(w * 0.2, w * 0.25); c.lineTo(w * 0.8, w * 0.25); c.lineTo(w / 2, w * 0.8); c.fill(); }, g, X(-bx), 1.22, 9.262, Math.PI);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.32), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(X(-bx), 1.2, 9.25); hit.rotation.y = Math.PI; g.add(hit);
    L.button = b; L.hit = hit;
  });
  textPlane(3.6, 0.5, (c, w, h) => { c.fillStyle = "#fde68a"; c.font = `700 ${h * 0.5}px Verdana, Tahoma, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("SKYLINE NETWORKING NIGHT", w / 2, h / 2); }, g, RX, 2.88, 9.22, Math.PI);
  wreath(kit, g, RX, 1.85, 9.28, Math.PI);

  const rndBar = kit.mulberry(77);
  // bar (west)
  kit.photo(box(0.9, 1.1, 6, "#3f2a1d", X(-10.2), 0.55, -1, g, col("bar")).material, "dark_wooden_planks", 1, 3, { tint: "#a08070", normal: 0.6, roughness: 0.5 });
  kit.photo(box(1.1, 0.06, 6.2, "#d6d3d1", X(-10.2), 1.12, -1, g).material, "marble_tiles", 0.5, 3, { normal: 0.2, roughness: 0.15 });
  // ---- the back bar: a wooden unit with backlit glass shelves of bottles, warm LED strips, TVs, a lit sign ----
  const BBX = X(-12.0), BZ = -1, BL = 6.4;
  kit.photo(box(0.5, 2.9, BL, "#2a1d16", BBX, 1.45, BZ, g, col("barback")).material, "dark_wooden_planks", 2, 3, { tint: "#8a6a55", normal: 0.6, roughness: 0.5, rotate: Math.PI / 2 });
  kit.photo(box(0.55, 0.9, BL, "#2a1d16", BBX + 0.27, 0.45, BZ, g).material, "wood_table_001", 3, 1, { tint: "#7a5a45", normal: 0.4, roughness: 0.45 });   // lower cabinets
  for (let k = 0; k < 4; k++) {   // under-counter fridges with glowing glass doors
    const fz = BZ - BL / 2 + 0.8 + k * 1.6;
    box(0.02, 0.7, 1.2, "#1a2630", BBX + 0.555, 0.45, fz, g, { cast: false, mat: { emissive: "#3b6a8a", emissiveIntensity: 0.35, metalness: 0.4, roughness: 0.2 } });
  }
  const glow = canvasTex(16, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#ffb347"); gr.addColorStop(1, "#7a2e0a"); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  [1.05, 1.5, 1.95].forEach((y) => {
    const back = new THREE.Mesh(new THREE.PlaneGeometry(BL - 0.3, 0.42), new THREE.MeshBasicMaterial({ map: glow, color: "#e0a060" })); back.position.set(BBX + 0.252, y + 0.21, BZ); back.rotation.y = Math.PI / 2; g.add(back);   // amber backlight
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, BL - 0.3), new THREE.MeshStandardMaterial({ color: "#cfe8ff", transparent: true, opacity: 0.35, roughness: 0.05 })); shelf.position.set(BBX + 0.4, y, BZ); g.add(shelf);
    box(0.03, 0.015, BL - 0.3, "#ffb04a", BBX + 0.54, y - 0.015, BZ, g, { cast: false, material: new THREE.MeshBasicMaterial({ color: "#ffb04a" }) });   // LED strip
    for (let k = 0; k < 22; k++) {   // a full row of bottles in different shapes and colours
      const bz = BZ - BL / 2 + 0.35 + k * ((BL - 0.7) / 21) + (rndBar() - 0.5) * 0.05, tall = 0.22 + rndBar() * 0.12;
      const col = ["#5a2a12", "#1f4d2b", "#c8a24a", "#7a1f1f", "#d9e4ea", "#3b2a1a", "#a65d1f"][k % 7];
      const bm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.85, emissive: col, emissiveIntensity: 0.12 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.038, tall, 12), bm); body.position.set(BBX + 0.4, y + 0.01 + tall / 2, bz); g.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.09, 10), bm); neck.position.set(BBX + 0.4, y + 0.01 + tall + 0.045, bz); g.add(neck);
      const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0385, 0.0385, tall * 0.35, 12, 1, true), new THREE.MeshStandardMaterial({ color: ["#f3e7c9", "#1b1b1b", "#e8d39a"][k % 3], roughness: 0.7 })); label.position.copy(body.position); label.position.y -= tall * 0.08; g.add(label);
    }
  });
  const barLight = new THREE.PointLight("#ffb060", 3.5, 6, 1.6); barLight.position.set(BBX + 1.2, 1.8, BZ); g.add(barLight);
  // two TVs showing the match, and a lit sign between them
  const pitchTex = canvasTex(256, 144, (c, w, h) => {
    c.fillStyle = "#2e8b3a"; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { c.fillStyle = x % 64 ? "#2a7f35" : "#33963f"; c.fillRect(x, 0, 32, h); }
    c.strokeStyle = "#e8f5e9"; c.lineWidth = 2; c.strokeRect(10, 10, w - 20, h - 20); c.beginPath(); c.moveTo(w / 2, 10); c.lineTo(w / 2, h - 10); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 18, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 16; i++) { c.fillStyle = i < 8 ? "#d62828" : "#f1faee"; c.beginPath(); c.arc(30 + Math.random() * (w - 60), 20 + Math.random() * (h - 40), 3, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = "rgba(0,0,0,.65)"; c.fillRect(8, 8, 74, 16); c.fillStyle = "#fff"; c.font = "bold 11px sans-serif"; c.fillText("LIV 1 - 1 ARS", 12, 20);
  });
  [BZ - 1.9, BZ + 1.9].forEach((tz) => {
    box(0.06, 0.66, 1.12, "#0b0b0d", BBX + 0.29, 2.42, tz, g, { cast: false, mat: { roughness: 0.3 } });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.58), new THREE.MeshBasicMaterial({ map: pitchTex, color: "#d8d8d8" })); scr.position.set(BBX + 0.325, 2.42, tz); scr.rotation.y = Math.PI / 2; g.add(scr);
  });
  textPlane(1.6, 0.4, (c, w, h) => { c.fillStyle = "#ffd08a"; c.shadowColor = "#ff9a2e"; c.shadowBlur = 18; c.font = `italic 700 ${h * 0.6}px Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Sky Bar", w / 2, h / 2); }, g, BBX + 0.27, 2.45, BZ, Math.PI / 2);
  // warm pendant lamps over the counter
  [-3.2, -1, 1.2].forEach((lz) => {
    box(0.01, 0.9, 0.01, "#111", X(-10.2), 2.55, lz, g, { cast: false });
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.22, 20, 1, true), new THREE.MeshStandardMaterial({ color: "#c27a2c", metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide })); shade.position.set(X(-10.2), 2.05, lz); g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshStandardMaterial({ color: "#fff1d0", emissive: "#ffcc80", emissiveIntensity: 2.2 })); bulb.position.set(X(-10.2), 1.97, lz); g.add(bulb);
  });
  // an amber LED line along the front edge of the counter
  box(0.02, 0.02, 6.1, "#ffb04a", X(-9.73), 1.06, -1, g, { cast: false, material: new THREE.MeshBasicMaterial({ color: "#ffb04a" }) });
  const stools = [];
  for (let i = 0; i < 4; i++) {
    const z = -3.4 + i * 1.15;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.07, 14), m("#7f1d1d", { roughness: 0.5 })); seat.position.set(X(-9.35), 0.76, z); g.add(seat);
    const leg = box(0.05, 0.75, 0.05, "#9ca3af", X(-9.35), 0.37, z, g, { mat: { metalness: 0.7 } });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 14), m("#9ca3af", { metalness: 0.7 })); ring.rotation.x = Math.PI / 2; ring.position.set(X(-9.35), 0.3, z); g.add(ring);
    swapIn(g, [seat, leg, ring], "bar_chair_round_01", { fit: "height", scale: 1.05 });
    kit.colliders.push({ minX: X(-9.35) - 0.12, maxX: X(-9.35) + 0.12, minZ: z - 0.12, maxZ: z + 0.12, id: "roof:stool" });
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(X(-9.35), 0.45, z); g.add(hit);
    stools.push({ x: X(-9.35), z, yaw: Math.PI / 2, hit, seat, eye: 1.48, kind: "stool", stand: { x: X(-8.75), z } });
  }
  garland(kit, g, [X(-11.72), 2.9, -4.2], [X(-11.72), 2.9, 2.2], { sag: 0.12 });   // along the top of the back bar
  const bartender = makeAvatar("business_male_04");   // bar staff share the waistcoat uniform with the chef
  bartender.root.position.set(X(-11.1), 0, -0.5); bartender.root.rotation.y = Math.PI / 2; g.add(bartender.root);

  // food counter (north): a chef carving a roast turkey
  const FX = X(1.6), FZ = -7.4;
  kit.photo(box(3.0, 0.92, 0.8, "#5a3a24", FX, 0.46, FZ, g, col("food")).material, "wood_table_001", 2, 1, { tint: "#8a6a55", normal: 0.5, roughness: 0.5 });
  box(3.2, 0.06, 0.95, "#e7e2d8", FX, 0.95, FZ, g);
  textPlane(1.8, 0.32, (c, w, h) => { c.fillStyle = "#fde68a"; c.font = `700 ${h * 0.55}px Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("CARVERY", w / 2, h / 2); }, g, FX, 0.6, FZ + 0.41, 0);
  swapIn(g, box(0.9, 0.04, 0.5, "#8b5a2b", FX, 1.0, FZ, g), "wooden_cutting_board", { fit: "width" });   // carving board
  // ---- a golden roast turkey on a white platter with cherries, little lemons, holly and carrots ----
  const roastTex = canvasTex(256, 256, (c, w) => {   // glossy golden-brown skin with darker crisp patches
    const gr = c.createRadialGradient(w * 0.45, w * 0.35, 10, w / 2, w / 2, w * 0.75); gr.addColorStop(0, "#c9823c"); gr.addColorStop(0.55, "#9a4f1c"); gr.addColorStop(1, "#5a2a0c");
    c.fillStyle = gr; c.fillRect(0, 0, w, w);
    for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(${Math.random() < 0.6 ? "90,40,12" : "255,210,140"},${Math.random() * 0.25})`; const r = 1 + Math.random() * 4; c.beginPath(); c.arc(Math.random() * w, Math.random() * w, r, 0, 7); c.fill(); }
  });
  const skin = new THREE.MeshPhysicalMaterial({ map: roastTex, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const turkey = new THREE.Group(); turkey.position.set(FX, 1.0, FZ); g.add(turkey);
  const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.025, 48), m("#f7f5f0", { roughness: 0.25 })); platter.scale.z = 0.72; platter.position.y = 0.025; turkey.add(platter);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.012, 8, 48), m("#d8c38a", { metalness: 0.6, roughness: 0.3 })); rim.rotation.x = Math.PI / 2; rim.scale.y = 0.72; rim.position.y = 0.04; turkey.add(rim);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 48, 32), skin); body.scale.set(1.25, 0.78, 0.98); body.position.y = 0.15; turkey.add(body);
  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 24), skin); breast.scale.set(1.3, 0.75, 1.1); breast.position.set(0.04, 0.22, 0); turkey.add(breast);
  [-1, 1].forEach((sd) => {
    const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 16), skin); thigh.scale.set(1.3, 0.9, 0.9); thigh.position.set(0.12, 0.13, sd * 0.1); turkey.add(thigh);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.022, 0.15, 16), skin); drum.position.set(0.22, 0.16, sd * 0.095); drum.rotation.z = -1.2; turkey.add(drum);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), m("#f3ead6", { roughness: 0.4 })); knob.position.set(0.29, 0.19, sd * 0.095); turkey.add(knob);
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), skin); wing.scale.set(1.4, 0.6, 0.7); wing.position.set(-0.08, 0.15, sd * 0.15); turkey.add(wing);
  });
  const garnish = (x, z, kind) => {
    if (kind === "cherry") [0, 0.03].forEach((o) => { const c = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), new THREE.MeshPhysicalMaterial({ color: "#a3121c", roughness: 0.15, clearcoat: 1 })); c.position.set(x + o, 0.06, z); turkey.add(c); });
    if (kind === "lemon") { const l = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), m("#f2d33c", { roughness: 0.4 })); l.position.set(x, 0.065, z); turkey.add(l); }
    if (kind === "holly") [0, 1].forEach((k) => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 6), m("#1f6b2c", { roughness: 0.35 })); h.scale.set(1.4, 0.15, 0.6); h.rotation.y = k * 1.2; h.position.set(x, 0.055, z); turkey.add(h); });
    if (kind === "carrot") { const ct = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.07, 10), m("#e8741c", { roughness: 0.5 })); ct.rotation.z = Math.PI / 2; ct.rotation.y = x * 7; ct.position.set(x, 0.055, z); turkey.add(ct); }
  };
  [[-0.27, 0.06, "cherry"], [0.27, -0.1, "cherry"], [-0.2, -0.15, "lemon"], [0.3, 0.12, "lemon"], [-0.05, 0.19, "holly"], [0.1, -0.19, "holly"], [-0.28, -0.04, "carrot"], [0.2, 0.18, "carrot"], [0.05, 0.2, "lemon"], [-0.15, 0.17, "cherry"]].forEach(([x, z, k]) => garnish(x, z, k));
  for (let i = 0; i < 4; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.08), m("#e7c08f", { roughness: 0.6 })); sl.position.set(FX - 0.55 + i * 0.03, 1.02 + i * 0.01, FZ + 0.16); sl.rotation.y = 0.3; g.add(sl); }
  for (let i = 0; i < 6; i++) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.015, 16), m("#f8fafc", { roughness: 0.3 })); pl.position.set(FX + 1.15, 0.99 + i * 0.016, FZ - 0.05); g.add(pl); }
  const dish = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.35), m("#9ca3af", { metalness: 0.6 })); dish.position.set(FX - 1.0, 1.01, FZ); g.add(dish);
  for (let i = 0; i < 12; i++) { const pt = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), m("#e6b450")); pt.position.set(FX - 1.18 + (i % 4) * 0.12, 1.06, FZ - 0.1 + Math.floor(i / 4) * 0.1); g.add(pt); }
  const lamp = new THREE.PointLight("#ffb46b", 1.6, 4, 1.8); lamp.position.set(FX, 1.9, FZ); g.add(lamp);
  box(0.04, 0.95, 0.04, "#52525b", FX - 1.4, 1.42, FZ - 0.3, g); box(0.04, 0.95, 0.04, "#52525b", FX + 1.4, 1.42, FZ - 0.3, g);
  box(2.9, 0.06, 0.4, "#3f3f46", FX, 1.9, FZ - 0.1, g);
  const chef = makeAvatar("business_male_04");
  chef.root.position.set(FX + 0.1, 0, FZ - 0.75); chef.state.carve = true; g.add(chef.root);

  // glazed ham station, next to the turkey
  const HX = X(4.7);
  kit.photo(box(1.7, 0.92, 0.8, "#5a3a24", HX, 0.46, FZ, g, col("food")).material, "wood_table_001", 1.2, 1, { tint: "#8a6a55", normal: 0.5, roughness: 0.5 });
  box(1.85, 0.06, 0.95, "#e7e2d8", HX, 0.95, FZ, g);
  textPlane(1.5, 0.3, (c, w, h) => { c.fillStyle = "#fde68a"; c.font = `700 ${h * 0.5}px Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("GLAZED HAM", w / 2, h / 2); }, g, HX, 0.6, FZ + 0.41, 0);
  swapIn(g, box(0.8, 0.04, 0.5, "#8b5a2b", HX, 1.0, FZ, g), "wooden_cutting_board", { fit: "width" });
  // ---- a spiced roast ham on a dark plate, carved slices fanned out, roast potatoes on the side ----
  const crustTex = canvasTex(256, 256, (c, w) => {   // deep red-brown spiced crust
    c.fillStyle = "#9a3b18"; c.fillRect(0, 0, w, w);
    for (let k = 0; k < 2200; k++) { c.fillStyle = ["#6e240c", "#c2552a", "#4a1708", "#d97a3c", "#2e0e04"][k % 5]; c.fillRect(Math.random() * w, Math.random() * w, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  });
  const meatTex = canvasTex(128, 128, (c, w) => {   // pink cut face with a fine grain and a crust ring
    const gr = c.createRadialGradient(w / 2, w / 2, 5, w / 2, w / 2, w / 2); gr.addColorStop(0, "#f2b6a8"); gr.addColorStop(0.82, "#e79a8a"); gr.addColorStop(0.9, "#b5532e"); gr.addColorStop(1, "#6e240c");
    c.fillStyle = gr; c.fillRect(0, 0, w, w);
    c.strokeStyle = "rgba(255,240,235,0.35)"; for (let k = 0; k < 40; k++) { c.beginPath(); c.moveTo(Math.random() * w, Math.random() * w); c.lineTo(Math.random() * w, Math.random() * w); c.stroke(); }
  });
  const crust = new THREE.MeshPhysicalMaterial({ map: crustTex, roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.5 }), meat = new THREE.MeshStandardMaterial({ map: meatTex, roughness: 0.6 });
  const plateH = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.28, 0.025, 48), m("#1d1d1f", { roughness: 0.4 })); plateH.position.set(HX, 1.035, FZ); g.add(plateH);
  const ham = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.3, 40, 1, false), [crust, meat, crust]); ham.rotation.z = Math.PI / 2; ham.position.set(HX - 0.05, 1.2, FZ); g.add(ham);
  const hamTop = new THREE.Mesh(new THREE.SphereGeometry(0.155, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), crust); hamTop.rotation.z = Math.PI / 2; hamTop.scale.set(1, 0.4, 1); hamTop.position.set(HX - 0.2, 1.2, FZ); g.add(hamTop);
  for (let i = 0; i < 3; i++) {   // carved slices: pink with a crust edge, fanned out on the plate
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.012, 32, 1, false, 0, Math.PI), [crust, meat, meat]);
    sl.position.set(HX + 0.16 + i * 0.05, 1.06 + i * 0.012, FZ + 0.05 - i * 0.03); sl.rotation.set(0, -0.6 + i * 0.25, 0); g.add(sl);
  }
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m("#8a4a2a", { roughness: 0.5, side: THREE.DoubleSide })); bowl.position.set(HX + 0.55, 1.08, FZ - 0.12); g.add(bowl);
  for (let i = 0; i < 6; i++) { const pt = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshPhysicalMaterial({ color: "#e0a441", roughness: 0.4, clearcoat: 0.5 })); pt.scale.set(1.2, 0.9, 1); pt.position.set(HX + 0.55 + Math.cos(i) * 0.04, 1.06, FZ - 0.12 + Math.sin(i * 2) * 0.04); g.add(pt); }
  place(g, "strawberry_chocolate_cake", { x: X(0.55), y: 0.98, z: -7.2, height: 0.16 });
  [[2.45, -7.15], [2.62, -7.3], [2.78, -7.12]].forEach(([lx, lz], i) => place(g, "croissant", { x: X(lx), y: 0.98, z: lz, width: 0.14, rotY: i * 1.3 }));
  const lamp2 = new THREE.PointLight("#ffb46b", 1.4, 3.5, 1.8); lamp2.position.set(HX, 1.9, FZ); g.add(lamp2);
  // a second chef carving the ham
  const hamChef = makeAvatar("chef_female_01");
  hamChef.root.position.set(HX + 0.05, 0, FZ - 0.75); hamChef.state.carve = true; hamChef.state.mood = "pleasant"; g.add(hamChef.root);

  // a second lounge: two sofas facing each other over a low table (you can sit here)
  const LX = X(-5.5), LZ = -4.6, seats = [];
  [[-1, LZ - 1.0, Math.PI], [1, LZ + 1.0, 0]].forEach(([sd, z, playerYaw]) => {
    const s1 = box(2.2, 0.45, 0.8, "#6b2a2a", LX, 0.225, z, g, col("sofa")); kit.photo(s1.material, "velour_velvet", 2, 1, { tint: "#b04848", normal: 0.7, roughness: 0.95 });
    const s2 = box(2.2, 0.5, 0.22, "#4a1d1d", LX, 0.7, z + sd * 0.38, g);   // backrest on the far side from the table
    const s3 = box(0.2, 0.62, 0.8, "#4a1d1d", LX - 1.1, 0.31, z, g), s4 = box(0.2, 0.62, 0.8, "#4a1d1d", LX + 1.1, 0.31, z, g);
    swapIn(g, [s1, s2, s3, s4], "sofa_02", { rotY: sd < 0 ? 0 : Math.PI });
    [-0.5, 0.5].forEach((dx) => {
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(LX + dx, 0.4, z); g.add(hit);
      seats.push({ x: LX + dx, z: z - sd * 0.05, yaw: playerYaw, hit, eye: 1.12, kind: "sofa", stand: { x: LX + dx * 3.3, z } });   // step out past the sofa's arm
    });
  });
  swapIn(g, box(1.2, 0.38, 0.6, "#3f2a1d", LX, 0.19, LZ, g, col("table")), "modern_coffee_table_01");
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), new THREE.MeshStandardMaterial({ color: "#fef3c7", emissive: "#fbbf24", emissiveIntensity: 1.2 })); candle.position.set(LX, 0.43, LZ); g.add(candle);
  const cl = new THREE.PointLight("#ffcf8a", 1.4, 3, 2); cl.position.set(LX, 0.7, LZ); g.add(cl);

  // empty standing bar tables dotted around
  const barTables = [[0.5, -2.2], [2.2, 5.4]];
  barTables.forEach(([lx, lz], i) => {
    const t1 = box(0.06, 1.05, 0.06, "#71717a", X(lx), 0.52, lz, g);
    const t2 = box(0.4, 0.03, 0.4, "#52525b", X(lx), 0.015, lz, g, { cast: false });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16), m("#e5e7eb")); top.position.set(X(lx), 1.06, lz); g.add(top);
    swapIn(g, [t1, t2, top], "side_table_tall_01", { fit: "height" });
    if (i % 2 === 0) { const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 8), new THREE.MeshStandardMaterial({ color: "#fca5a5", transparent: true, opacity: 0.6 })); gl.position.set(X(lx + 0.08), 1.14, lz); g.add(gl); }
    kit.colliders.push({ minX: X(lx) - 0.3, maxX: X(lx) + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3, id: "roof:ptable" });
  });

  // recycling corner (east): a bin and a bottle-return machine, like the ones around Singapore
  const BX = X(11.4);
  // a clean, professional stainless-steel bin with a black lid and a swing flap
  const steel = new THREE.MeshStandardMaterial({ color: "#d3d6db", metalness: 0.9, roughness: 0.22 });
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.82, 40), steel); bin.position.set(BX, 0.41, 1.3); bin.castShadow = true; g.add(bin);
  const binBase = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.04, 40), m("#1d1f22", { roughness: 0.6 })); binBase.position.set(BX, 0.02, 1.3); g.add(binBase);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.02), m("#111315", { roughness: 0.5 })); flap.position.set(BX - 0.2, 0.92, 1.3); flap.rotation.y = Math.PI / 2; flap.rotation.x = -0.6; g.add(flap);
  const binSign = new THREE.Mesh(new THREE.CircleGeometry(0.06, 24), new THREE.MeshBasicMaterial({ color: "#16a34a" })); binSign.position.set(BX - 0.243, 0.62, 1.3); binSign.rotation.y = -Math.PI / 2; g.add(binSign);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.245, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), m("#1d1f22", { roughness: 0.45, metalness: 0.3 })); lid.scale.y = 0.45; lid.position.set(BX, 0.82, 1.3); g.add(lid);
  kit.colliders.push({ minX: BX - 0.3, maxX: BX + 0.3, minZ: 1.0, maxZ: 1.6, id: "roof:bin" });
  box(0.75, 1.85, 0.8, "#e8efe9", BX, 0.925, -0.3, g, col("rvm"));
  box(0.77, 0.32, 0.82, "#0f7a4a", BX, 1.7, -0.3, g);
  const fit = (c, text, x, y, maxW, px, weight, family) => {   // text that shrinks to fit its width
    c.font = `${weight} ${px}px ${family}`; const tw = c.measureText(text).width;
    if (tw > maxW) c.font = `${weight} ${px * maxW / tw}px ${family}`;
    c.fillText(text, x, y);
  };
  const rvm = (c, w, h) => {
    c.fillStyle = "#0f7a4a"; c.fillRect(0, 0, w, h * 0.22);
    c.fillStyle = "#fff"; c.textAlign = "center"; fit(c, "♻ RECYCLE", w / 2, h * 0.11, w * 0.88, h * 0.075, 700, "Verdana, sans-serif");
    fit(c, "& REWARD", w / 2, h * 0.19, w * 0.88, h * 0.06, 700, "Verdana, sans-serif");
    c.fillStyle = "#0b1f17"; c.fillRect(w * 0.1, h * 0.28, w * 0.8, h * 0.2);
    c.fillStyle = "#86efac"; fit(c, "RETURN YOUR BOTTLES", w / 2, h * 0.36, w * 0.74, h * 0.05, 600, "ui-monospace, monospace"); fit(c, "& CANS HERE", w / 2, h * 0.43, w * 0.74, h * 0.05, 600, "ui-monospace, monospace");
    c.fillStyle = "#1f2937"; c.beginPath(); c.arc(w / 2, h * 0.62, w * 0.11, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#475569"; c.font = `600 ${h * 0.045}px Verdana, sans-serif`; c.fillText("Insert here", w / 2, h * 0.78);
    c.fillText("Earn points!", w / 2, h * 0.85);
  };
  const rvmFace = textPlane(0.7, 1.4, rvm, g, BX - 0.405, 1.05, -0.3, -Math.PI / 2);
  const rvmLight = new THREE.PointLight("#86efac", 0.8, 2, 2); rvmLight.position.set(BX - 0.7, 1.4, -0.3); g.add(rvmLight);

  // ---- quiet corner (south-west): two armchairs across a little table, a rug, a lamp. Somewhere to sit and talk properly ----
  const armchair = (lx, lz, faceYaw, tint) => {   // faceYaw: the way someone sitting in it faces (human convention)
    const a = new THREE.Group(); a.position.set(X(lx), 0, lz); a.rotation.y = faceYaw; g.add(a);
    const velvet = kit.photo(m(tint, { roughness: 0.95 }), "velour_velvet", 1, 1, { tint, normal: 0.7, roughness: 0.95 });
    const part = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), velvet); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; a.add(b); };
    part(0.78, 0.42, 0.72, 0, 0.21, 0); part(0.78, 0.55, 0.16, 0, 0.62, -0.3); part(0.14, 0.24, 0.72, -0.39, 0.5, 0); part(0.14, 0.24, 0.72, 0.39, 0.5, 0);
    swapIn(g, [a], "modern_arm_chair_01", { rotY: faceYaw });
    kit.colliders.push({ minX: X(lx) - 0.42, maxX: X(lx) + 0.42, minZ: lz - 0.42, maxZ: lz + 0.42, id: "roof:armchair" });
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(X(lx), 0.45, lz); g.add(hit);
    return { x: X(lx), z: lz, yaw: faceYaw + Math.PI, hit, eye: 1.12, kind: "chair", stand: { x: X(lx) + Math.sin(faceYaw) * 0.85, z: lz + Math.cos(faceYaw) * 0.85 } };
  };
  const rugQ = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.6), kit.photo(m("#4a3a32", { roughness: 1 }), "velour_velvet", 2, 2, { tint: "#8a6a58", normal: 0.4 }));
  rugQ.rotation.x = -Math.PI / 2; rugQ.position.set(X(-8.4), 0.012, 6.3); g.add(rugQ);
  const quietA = armchair(-9.45, 6.3, Math.PI / 2, "#4f6b4a"), quietB = armchair(-7.35, 6.3, -Math.PI / 2, "#4f6b4a");
  // a proper round café table between them (big enough for two coffees), walnut top on a black pedestal
  const QT = { x: X(-8.4), z: 6.3, r: 0.5, h: 0.6 };
  const qt = new THREE.Mesh(new THREE.CylinderGeometry(QT.r, QT.r, 0.045, 36), kit.photo(m("#3a2a20", { roughness: 0.35 }), "wood_table_001", 1.4, 1.4, { normal: 0.4, roughness: 0.35 }));
  qt.position.set(QT.x, QT.h, QT.z); qt.castShadow = qt.receiveShadow = true; g.add(qt);
  const qtEdge = new THREE.Mesh(new THREE.TorusGeometry(QT.r, 0.012, 8, 48), m("#1f1712", { roughness: 0.4 })); qtEdge.rotation.x = Math.PI / 2; qtEdge.position.set(QT.x, QT.h, QT.z); g.add(qtEdge);
  box(0.07, QT.h - 0.03, 0.07, "#1c1c1c", QT.x, (QT.h - 0.03) / 2, QT.z, g);
  const qtBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.03, 28), m("#1c1c1c", { metalness: 0.5, roughness: 0.4 })); qtBase.position.set(QT.x, 0.015, QT.z); g.add(qtBase);
  kit.colliders.push({ minX: QT.x - QT.r, maxX: QT.x + QT.r, minZ: QT.z - QT.r, maxZ: QT.z + QT.r, id: "roof:qtable" });
  // a cup of coffee in front of each of you, on a saucer (the person you're talking to sips from theirs now and then)
  const coffeeCup = (ox) => {
    const cg = new THREE.Group(); cg.position.set(QT.x + ox, QT.h + 0.023, QT.z); g.add(cg);
    const porcelain = m("#f4f1ea", { roughness: 0.3 });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.012, 24), porcelain); saucer.position.y = 0.006; saucer.receiveShadow = true; g.add(saucer); saucer.position.add(cg.position);
    const cup = new THREE.Group(); cup.position.copy(cg.position); g.add(cup); g.remove(cg);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.075, 24, 1, true), new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.3, side: THREE.DoubleSide }));
    body.position.y = 0.05; body.castShadow = true; cup.add(body);
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.006, 20), porcelain); bottom.position.y = 0.015; cup.add(bottom);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.039, 24), m("#3b2414", { roughness: 0.15 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.075; cup.add(coffee);
    const crema = new THREE.Mesh(new THREE.RingGeometry(0.026, 0.038, 24), m("#a8754a", { roughness: 0.3 })); crema.rotation.x = -Math.PI / 2; crema.position.y = 0.0755; cup.add(crema);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 12, Math.PI), porcelain); handle.position.set(0, 0.05, -0.045); handle.rotation.set(0, Math.PI / 2, -Math.PI / 2); cup.add(handle);
    return cup;
  };
  const coffeeCups = { player: coffeeCup(-0.34), npc: coffeeCup(0.36) };   // near each chair, within reach
  box(0.04, 1.6, 0.04, "#2a2a2a", X(-10.3), 0.8, 7.4, g);   // floor lamp
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.26, 16, 1, true), new THREE.MeshStandardMaterial({ color: "#f3e2c3", emissive: "#ffcf8a", emissiveIntensity: 0.9, side: THREE.DoubleSide })); lampShade.position.set(X(-10.3), 1.65, 7.4); g.add(lampShade);
  const qLight = new THREE.PointLight("#ffd49a", 2.2, 5, 1.8); qLight.position.set(X(-10.3), 1.6, 7.4); g.add(qLight);

  // a standing table by the food, to eat and chat
  const ftl = box(0.06, 1.05, 0.06, "#71717a", X(3.6), 0.52, -5.6, g);
  const ft = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), m("#e5e7eb")); ft.position.set(X(3.6), 1.06, -5.6); g.add(ft);
  swapIn(g, [ftl, ft], "side_table_tall_01", { fit: "height" });
  kit.colliders.push({ minX: X(3.6) - 0.3, maxX: X(3.6) + 0.3, minZ: -5.9, maxZ: -5.3, id: "roof:ptable" });

  // lounge (south-east) with a fire pit
  const so1 = box(3.2, 0.45, 0.9, "#334155", X(7.5), 0.225, 7.9, g, col("sofa")); kit.photo(so1.material, "velour_velvet", 3, 1, { tint: "#6f84a8", normal: 0.7, roughness: 0.95 });
  const so2 = box(3.2, 0.5, 0.25, "#1e293b", X(7.5), 0.7, 8.25, g);
  const so3 = box(0.9, 0.45, 2.6, "#334155", X(10.6), 0.225, 5.6, g, col("sofa")); kit.photo(so3.material, "velour_velvet", 1, 3, { tint: "#6f84a8", normal: 0.7, roughness: 0.95 });
  const so4 = box(0.25, 0.5, 2.6, "#1e293b", X(10.95), 0.7, 5.6, g);
  swapIn(g, [so1, so2], "sofa_03", { rotY: Math.PI }); swapIn(g, [so3, so4], "sofa_03", { rotY: -Math.PI / 2 });
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.4, 12), m("#57534e")); pit.position.set(X(7.5), 0.2, 5.6); g.add(pit);
  swapIn(g, pit, "stone_fire_pit");
  kit.colliders.push({ minX: X(7.5) - 0.75, maxX: X(7.5) + 0.75, minZ: 5.6 - 0.75, maxZ: 5.6 + 0.75, id: "roof:pit" });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.6, 7), new THREE.MeshStandardMaterial({ color: "#fb923c", emissive: "#f97316", emissiveIntensity: 2, transparent: true, opacity: 0.9 }));
  flame.position.set(X(7.5), 0.65, 5.6); g.add(flame); flame.visible = false;   // replaced by real-looking flames
  const fire = flames(g, X(7.5), 0.3, 5.6, { radius: 0.38 });
  const fireLight = new THREE.PointLight("#ff8a3d", 5, 7, 2); fireLight.position.set(X(7.5), 1.1, 5.6); g.add(fireLight);
  // two more armchairs on the open side of the fire (a bigger lounge you can be invited to)
  // the fire lounge: four full sofas around the fire pit (south and east were already there; west and north added)
  const sofa = (lx, lz, len, faceYaw) => {   // faceYaw: the way people sitting on it face (human convention), multiples of 90 degrees
    const sg = new THREE.Group(); sg.position.set(X(lx), 0, lz); sg.rotation.y = faceYaw; g.add(sg);
    const velvet = kit.photo(m("#334155", { roughness: 0.95 }), "velour_velvet", len, 1, { tint: "#6f84a8", normal: 0.7, roughness: 0.95 });
    const part = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), velvet); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; sg.add(b); };
    part(len, 0.45, 0.88, 0, 0.225, 0); part(len, 0.5, 0.22, 0, 0.7, -0.33); part(0.2, 0.24, 0.88, -len / 2 + 0.1, 0.55, 0); part(0.2, 0.24, 0.88, len / 2 - 0.1, 0.55, 0);
    swapIn(g, [sg], "sofa_03", { rotY: faceYaw });
    const alongX = Math.abs(Math.cos(faceYaw)) > 0.5, hw = (alongX ? len : 0.88) / 2, hd = (alongX ? 0.88 : len) / 2;
    kit.colliders.push({ minX: X(lx) - hw, maxX: X(lx) + hw, minZ: lz - hd, maxZ: lz + hd, id: "roof:sofa" });
    const fx = Math.sin(faceYaw), fz = Math.cos(faceYaw), ax = Math.cos(faceYaw), az = -Math.sin(faceYaw);   // front, and along the sofa
    return [-0.55, 0.55].map((o) => {
      const x = X(lx) + ax * o * (len / 2.6) * 1.3, z = lz + az * o * (len / 2.6) * 1.3;
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, 0.45, z); g.add(hit);
      return { x, z, yaw: faceYaw + Math.PI, hit, eye: 1.12, kind: "sofa", stand: { x: x + fx * 0.85, z: z + fz * 0.85 } };
    });
  };
  const westSeats = sofa(4.6, 5.6, 2.6, Math.PI / 2), northSeats = sofa(7.5, 3.5, 2.6, 0);
  const eastHit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.8), new THREE.MeshBasicMaterial({ visible: false })); eastHit.position.set(X(10.42), 0.45, 4.75); g.add(eastHit);
  const eastSeat = { x: X(10.42), z: 4.75, yaw: Math.PI / 2, hit: eastHit, eye: 1.12, kind: "sofa", stand: { x: X(9.6), z: 4.75 } };   // the free end of the east sofa

  // Christmas tree (north-east) + extra presents
  const xtree = christmasTree(kit, g, X(9.2), -6.4, 1.15);
  kit.colliders.push({ minX: X(9.2) - 1.0, maxX: X(9.2) + 1.0, minZ: -6.4 - 1.0, maxZ: -6.4 + 1.0, id: "roof:tree" });
  presents(kit, g, X(7.6), -7.6);

  // standing cocktail tables for the two chatting pairs
  const pairTables = [[-3, -3.5], [4, -1]];
  pairTables.forEach(([lx, lz]) => {
    const t1 = box(0.06, 1.05, 0.06, "#71717a", X(lx), 0.52, lz, g);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12), m("#e5e7eb")); top.position.set(X(lx), 1.06, lz); g.add(top);
    swapIn(g, [t1, top], "side_table_tall_01", { fit: "height" });
    const glass1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 8), new THREE.MeshStandardMaterial({ color: "#fca5a5", transparent: true, opacity: 0.7 })); glass1.position.set(X(lx - 0.1), 1.14, lz + 0.05); g.add(glass1);
    const glass2 = glass1.clone(); glass2.position.set(X(lx + 0.12), 1.14, lz - 0.06); g.add(glass2);
    kit.colliders.push({ minX: X(lx) - 0.3, maxX: X(lx) + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3, id: "roof:ptable" });
  });

  // patio heaters
  [[-1.2, 3.4], [6.2, -5.4], [-7.5, -6.8]].forEach(([lx, lz]) => {
    const hp = box(0.08, 2.2, 0.08, "#52525b", X(lx), 1.1, lz, g);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.25, 10), m("#71717a", { metalness: 0.6 })); cap.position.set(X(lx), 2.3, lz); g.add(cap);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.35, 8), new THREE.MeshStandardMaterial({ color: "#fdba74", emissive: "#f97316", emissiveIntensity: 1.6 })); glow.position.set(X(lx), 2.0, lz); g.add(glow);
    swapIn(g, [hp, cap], "street_lamp_01", { fit: "height", scale: 1.25 });
    kit.colliders.push({ minX: X(lx) - 0.2, maxX: X(lx) + 0.2, minZ: lz - 0.2, maxZ: lz + 0.2, id: "roof:heater" });
  });

  // string lights overhead between poles
  const poles = [[-11.8, -8.8], [0, -8.8], [11.8, -8.8], [-11.8, 8.8], [11.8, 8.8], [-6, 0.5], [6, 0.5]];
  poles.forEach(([lx, lz]) => box(0.08, 3.6, 0.08, "#27272a", X(lx), 1.8, lz, g, { cast: false }));
  const P = (i) => [X(poles[i][0]), 3.5, poles[i][1]];
  [[0, 5], [5, 1], [1, 6], [6, 2], [3, 5], [5, 6], [6, 4], [0, 1], [1, 2]].forEach(([a, b]) => garland(kit, g, P(a), P(b), { sag: 0.5, leaves: false, warm: true, spacing: 0.45 }));

  // potted plants with tiny lights
  [[-11.3, -8.3], [11.3, 8.3], [-2.6, 8.5], [2.6, 8.5]].forEach(([lx, lz]) => kit.plant(g, X(lx), lz));

  // lights for the evening
  [[-10, -1, "#ffcf8a", 3.5], [-7.2, 5.6, "#ffd59e", 3], [-3, -3.5, "#fff1d6", 3], [4, -1, "#fff1d6", 3], [9.2, -6.2, "#ffd27a", 2.5]].forEach(([lx, lz, c, i]) => {
    const l = new THREE.PointLight(c, i * 1.8, 11, 1.4); l.position.set(X(lx), 2.8, lz); g.add(l);
  });

  // snake plants in modern planters: green, but slim and low, so they never block your view of people
  [[-11.2, 2.4], [11.3, -8.3], [-11.3, -6.0], [5.6, 8.6]].forEach(([lx, lz], i) => {
    snakePlant(kit, g, X(lx), lz, 0.85 + (i % 2) * 0.2);
    kit.colliders.push({ minX: X(lx) - 0.3, maxX: X(lx) + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3, id: "roof:plant" });
  });

  // surroundings: night sky, a New York-style skyline far below, and a Marina Bay Sands-style landmark across the bay (north)
  duskSky(kit, g, RX, 0);
  const skyline = skylineRing(kit, g, RX, 0, { inner: 48, outer: 165, groundY: -100, count: 150, dusk: true, gapAngle: -Math.PI / 2, gapWidth: 0.85 });
  const bay = marinaBay(kit, g, RX - 25, -100, -235, { scale: 1.0, ry: 0.55 });   // far across the bay   // seen three-quarters on, like the classic view across the bay


  return {
    group: g, bartender, chef, hamChef, fireLight, flame,
    spawn: { x: RX, z: 7.9, yaw: 0 },
    carZ: 10.48,                       // centre of the rooftop lift cars (opening faces -z)
    lifts, stools, seats: [...stools, ...seats, quietA, quietB, ...westSeats, ...northSeats, eastSeat],
    loungeSeats: seats,                // the bar-side sofas (two background guests sit on one of them)
    foodStations: [{ x: FX, z: FZ, half: 1.5, kind: "turkey" }, { x: HX, z: FZ, half: 0.9, kind: "ham" }],
    bin: { x: BX - 0.45, z: 1.3 }, machine: { x: BX - 0.8, z: -0.3, face: rvmFace, draw: rvm }, cleanerHome: { x: X(10.3), z: 2.4 },
    // where people put drinks down (top surfaces): bar counter, food counters, low and standing tables
    surfaces: [
      ...[-3.6, -2.4, -1.2, 0, 1.2].map((z) => ({ x: X(-9.95), z, y: 1.15, r: 0.7 })),
      { x: X(1.6), z: -7.2, y: 0.98, r: 1.1 }, { x: X(4.7), z: -7.2, y: 0.98, r: 0.6 }, { x: X(-5.5), z: -4.6, y: 0.38, r: 0.45 },
      ...[[0.5, -2.2], [2.2, 5.4], [3.6, -5.6]].map(([lx, lz]) => ({ x: X(lx), z: lz, y: 1.08, r: 0.3 })),
      { x: X(-3), z: -3.5, y: 1.08, r: 0.5 }, { x: X(4), z: -1, y: 1.08, r: 0.5 }, { x: X(-8.4), z: 6.3, y: 0.54, r: 0.3 },
    ],
    // guest groups: one person alone at the bar, a pair at a standing table, three on the lounge sofas
    slots: {
      solo: [{ x: X(-9.35), z: -1.1, y: 0.3, yaw: -Math.PI / 2 + 0.55, sitting: true, stool: 2 }],   // on a bar stool
      pair: [{ x: X(3.25), z: -1, yaw: Math.PI / 2 }, { x: X(4.75), z: -1, yaw: -Math.PI / 2 }],
      trio: [{ x: X(6.75), z: 7.72, yaw: Math.PI - 0.35, sitting: true }, { x: X(8.15), z: 7.72, yaw: Math.PI + 0.35, sitting: true },
             { x: X(10.42), z: 5.9, yaw: -Math.PI / 2 - 0.2, sitting: true }],
    },
    // places you can invite the person you're talking to ("shall we sit by the fire?"). npc = where they go (human yaw,
    // sitting, y); player = where you end up (your yaw, eye height). Seats used here are marked taken while you're there.
    coffeeCups,
    spots: {
      fire: { label: "the fire", npc: { x: westSeats[1].x, z: westSeats[1].z, yaw: Math.PI / 2, sitting: true }, player: { x: northSeats[0].x, z: northSeats[0].z, yaw: northSeats[0].yaw, eye: 1.12 }, seats: [westSeats[1], northSeats[0]] },
      quiet: { label: "the quiet corner", npc: { x: quietB.x, z: quietB.z, yaw: -Math.PI / 2, sitting: true }, player: { x: quietA.x, z: quietA.z, yaw: quietA.yaw, eye: 1.12 }, seats: [quietA, quietB] },
      bar: { label: "the bar", npc: { x: X(-9.35), z: -2.25, y: 0.3, yaw: -Math.PI / 2 - 0.5, sitting: true }, player: { x: X(-9.35), z: -3.4, yaw: Math.PI / 2 - 0.3, eye: 1.48 }, seats: [stools[0], stools[1]] },
      food: { label: "the food", npc: { x: X(4.15), z: -5.6, yaw: -Math.PI / 2 }, player: { x: X(3.0), z: -5.6, yaw: -Math.PI / 2, eye: 1.62 }, seats: [] },
    },
    update(dt, t) {
      skyline.update(t); bay.update(t);
      fireLight.intensity = 4.2 + Math.sin(t * 9) * 0.6 + Math.sin(t * 23) * 0.3;
      fire.update(dt, t);
    },
  };
}
