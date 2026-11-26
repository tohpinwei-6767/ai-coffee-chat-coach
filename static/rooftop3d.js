/* "Skyline Networking Night" — the rooftop Christmas party (reached by the right-hand lift).
 *
 * Built far away from the lobby (at x = RX) in the same 3D scene. Layout mirrors the
 * 2D event: bar (west), café corner (south-west), lounge (south-east), standing tables,
 * two lifts back down, a Christmas tree, string lights, swaying palms and a night skyline with a bay-front landmark.
 * It's a warm tropical night (Singapore at Christmas): no snow, just a breeze.
 */
import * as THREE from "three";
import { makeHuman } from "./humans3d.js";
import { christmasTree, garland, skylineRing, duskSky, presents, wreath, marinaBay, pottedPalm } from "./decor3d.js";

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

  // bar (west)
  kit.photo(box(0.9, 1.1, 6, "#3f2a1d", X(-10.2), 0.55, -1, g, col("bar")).material, "dark_wooden_planks", 1, 3, { tint: "#a08070", normal: 0.6, roughness: 0.5 });
  kit.photo(box(1.1, 0.06, 6.2, "#d6d3d1", X(-10.2), 1.12, -1, g).material, "marble_tiles", 0.5, 3, { normal: 0.2, roughness: 0.15 });
  box(0.4, 2.2, 6.4, "#27272a", X(-11.9), 1.1, -1, g, col("barback"));
  for (let i = 0; i < 18; i++) {
    const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.3, 6), m(["#16a34a", "#b45309", "#1d4ed8", "#be123c", "#e5e7eb"][i % 5], { metalness: 0.2, roughness: 0.2 }));
    bt.position.set(X(-11.6), 1.4 + (i % 2) * 0.45, -3.8 + (i / 18) * 5.8); g.add(bt);
  }
  const stools = [];
  for (let i = 0; i < 4; i++) {
    const z = -3.4 + i * 1.15;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.07, 14), m("#7f1d1d", { roughness: 0.5 })); seat.position.set(X(-9.35), 0.76, z); g.add(seat);
    box(0.05, 0.75, 0.05, "#9ca3af", X(-9.35), 0.37, z, g, { mat: { metalness: 0.7 } });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 14), m("#9ca3af", { metalness: 0.7 })); ring.rotation.x = Math.PI / 2; ring.position.set(X(-9.35), 0.3, z); g.add(ring);
    kit.colliders.push({ minX: X(-9.35) - 0.12, maxX: X(-9.35) + 0.12, minZ: z - 0.12, maxZ: z + 0.12, id: "roof:stool" });
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.9, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(X(-9.35), 0.45, z); g.add(hit);
    stools.push({ x: X(-9.35), z, yaw: Math.PI / 2, hit, seat, eye: 1.48, kind: "stool", stand: { x: X(-8.75), z } });
  }
  textPlane(1.6, 0.4, (c, w, h) => { c.fillStyle = "#fef3c7"; c.font = `700 ${h * 0.55}px Inter, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("BAR", w / 2, h / 2); }, g, X(-11.68), 2.5, -1, Math.PI / 2);
  garland(kit, g, [X(-11.65), 2.3, -4.2], [X(-11.65), 2.3, 2.2], { sag: 0.25 });
  const bartender = makeHuman({ body: "male", skin: "#c68d63", hair: "#1c1410", suit: "#111827", trousers: "#111827", shirt: "#f8fafc", tie: "#991b1b" });
  bartender.root.position.set(X(-11.1), 0, -0.5); bartender.root.rotation.y = Math.PI / 2; g.add(bartender.root);

  // food counter (north): a chef carving a roast turkey
  const FX = X(1.6), FZ = -7.4;
  kit.photo(box(3.0, 0.92, 0.8, "#5a3a24", FX, 0.46, FZ, g, col("food")).material, "wood_table_001", 2, 1, { tint: "#8a6a55", normal: 0.5, roughness: 0.5 });
  box(3.2, 0.06, 0.95, "#e7e2d8", FX, 0.95, FZ, g);
  textPlane(1.8, 0.32, (c, w, h) => { c.fillStyle = "#fde68a"; c.font = `700 ${h * 0.55}px Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("CARVERY", w / 2, h / 2); }, g, FX, 0.6, FZ + 0.41, 0);
  box(0.9, 0.04, 0.5, "#8b5a2b", FX, 1.0, FZ, g);                                                  // carving board
  const turkey = new THREE.Group(); turkey.position.set(FX, 1.1, FZ); g.add(turkey);
  const bird = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), m("#a0522d", { roughness: 0.45 })); bird.scale.set(1.25, 0.7, 0.95); turkey.add(bird);
  [-1, 1].forEach((sd) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.18, 8), m("#8b4513", { roughness: 0.45 })); leg.position.set(0.2, 0.02, sd * 0.09); leg.rotation.z = -1.1; turkey.add(leg);
    const bone = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), m("#f5f5dc")); bone.position.set(0.29, 0.07, sd * 0.09); turkey.add(bone);
  });
  for (let i = 0; i < 4; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.015, 0.08), m("#d9a066")); sl.position.set(FX - 0.32 + i * 0.03, 1.03 + i * 0.012, FZ + 0.12); sl.rotation.y = 0.3; g.add(sl); }
  for (let i = 0; i < 6; i++) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.015, 16), m("#f8fafc", { roughness: 0.3 })); pl.position.set(FX + 1.15, 0.99 + i * 0.016, FZ - 0.05); g.add(pl); }
  const dish = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.35), m("#9ca3af", { metalness: 0.6 })); dish.position.set(FX - 1.0, 1.01, FZ); g.add(dish);
  for (let i = 0; i < 12; i++) { const pt = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), m("#e6b450")); pt.position.set(FX - 1.18 + (i % 4) * 0.12, 1.06, FZ - 0.1 + Math.floor(i / 4) * 0.1); g.add(pt); }
  const lamp = new THREE.PointLight("#ffb46b", 3.2, 4, 1.6); lamp.position.set(FX, 1.9, FZ); g.add(lamp);
  box(0.04, 0.95, 0.04, "#52525b", FX - 1.4, 1.42, FZ - 0.3, g); box(0.04, 0.95, 0.04, "#52525b", FX + 1.4, 1.42, FZ - 0.3, g);
  box(2.9, 0.06, 0.4, "#3f3f46", FX, 1.9, FZ - 0.1, g);
  const chef = makeHuman({ body: "male", skin: "#d7a17a", hair: "#2b1d16", suit: "#dcd8cf", trousers: "#1f2937", shirt: "#e7e3da", tie: null, shoes: "#111", hat: "chef" });
  chef.root.position.set(FX + 0.1, 0, FZ - 0.75); chef.state.carve = true; g.add(chef.root);

  // glazed ham station, next to the turkey
  const HX = X(4.7);
  kit.photo(box(1.7, 0.92, 0.8, "#5a3a24", HX, 0.46, FZ, g, col("food")).material, "wood_table_001", 1.2, 1, { tint: "#8a6a55", normal: 0.5, roughness: 0.5 });
  box(1.85, 0.06, 0.95, "#e7e2d8", HX, 0.95, FZ, g);
  textPlane(1.5, 0.3, (c, w, h) => { c.fillStyle = "#fde68a"; c.font = `700 ${h * 0.5}px Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("GLAZED HAM", w / 2, h / 2); }, g, HX, 0.6, FZ + 0.41, 0);
  box(0.8, 0.04, 0.5, "#8b5a2b", HX, 1.0, FZ, g);
  const hamTex = canvasTex(128, 128, (c, w) => {   // honey glaze with a criss-cross score and cloves
    c.fillStyle = "#b5532e"; c.fillRect(0, 0, w, w);
    c.strokeStyle = "#7a2e16"; c.lineWidth = 3;
    for (let i = -w; i < w * 2; i += 18) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + w, w); c.stroke(); c.beginPath(); c.moveTo(i + w, 0); c.lineTo(i, w); c.stroke(); }
    c.fillStyle = "#3b1d10"; for (let y = 9; y < w; y += 18) for (let x = 0; x < w; x += 18) c.fillRect(x - 2, y - 2, 4, 4);
  });
  const ham = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), new THREE.MeshStandardMaterial({ map: hamTex, roughness: 0.35 }));
  ham.scale.set(1.2, 0.85, 0.95); ham.position.set(HX, 1.15, FZ); g.add(ham);
  const hamCut = new THREE.Mesh(new THREE.CircleGeometry(0.17, 18), m("#e8998d", { roughness: 0.6 })); hamCut.position.set(HX + 0.262, 1.15, FZ); hamCut.rotation.y = Math.PI / 2; hamCut.scale.set(0.95, 0.85, 1); g.add(hamCut);
  const hamBone = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.12, 8), m("#efe6d2")); hamBone.position.set(HX - 0.3, 1.18, FZ); hamBone.rotation.z = Math.PI / 2; g.add(hamBone);
  for (let i = 0; i < 4; i++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.012, 0.09), m("#e8998d")); sl.position.set(HX + 0.25 + i * 0.025, 1.03 + i * 0.012, FZ + 0.16); sl.rotation.y = -0.4; g.add(sl); }
  const lamp2 = new THREE.PointLight("#ffb46b", 2.4, 3.5, 1.6); lamp2.position.set(HX, 1.9, FZ); g.add(lamp2);
  // a second chef carving the ham
  const hamChef = makeHuman({ body: "female", skin: "#c68d63", hair: "#1c1410", hair_style: "bun", suit: "#dcd8cf", trousers: "#1f2937", shirt: "#e7e3da", tie: null, shoes: "#111", hat: "chef" });
  hamChef.root.position.set(HX + 0.05, 0, FZ - 0.75); hamChef.state.carve = true; hamChef.state.mood = "pleasant"; g.add(hamChef.root);

  // a second lounge: two sofas facing each other over a low table (you can sit here)
  const LX = X(-5.5), LZ = -4.6, seats = [];
  [[-1, LZ - 1.0, Math.PI], [1, LZ + 1.0, 0]].forEach(([sd, z, playerYaw]) => {
    kit.photo(box(2.2, 0.45, 0.8, "#6b2a2a", LX, 0.225, z, g, col("sofa")).material, "velour_velvet", 2, 1, { tint: "#b04848", normal: 0.7, roughness: 0.95 });
    box(2.2, 0.5, 0.22, "#4a1d1d", LX, 0.7, z + sd * 0.38, g);   // backrest on the far side from the table
    box(0.2, 0.62, 0.8, "#4a1d1d", LX - 1.1, 0.31, z, g); box(0.2, 0.62, 0.8, "#4a1d1d", LX + 1.1, 0.31, z, g);
    [-0.5, 0.5].forEach((dx) => {
      const hit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(LX + dx, 0.4, z); g.add(hit);
      seats.push({ x: LX + dx, z: z - sd * 0.05, yaw: playerYaw, hit, eye: 1.12, kind: "sofa", stand: { x: LX + dx * 3.3, z } });   // step out past the sofa's arm
    });
  });
  box(1.2, 0.38, 0.6, "#3f2a1d", LX, 0.19, LZ, g, col("table"));
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), new THREE.MeshStandardMaterial({ color: "#fef3c7", emissive: "#fbbf24", emissiveIntensity: 1.2 })); candle.position.set(LX, 0.43, LZ); g.add(candle);
  const cl = new THREE.PointLight("#ffcf8a", 1.4, 3, 2); cl.position.set(LX, 0.7, LZ); g.add(cl);

  // empty standing bar tables dotted around
  const barTables = [[0.5, -2.2], [-6.4, 2.0], [7.6, -2.6], [2.2, 5.4]];
  barTables.forEach(([lx, lz], i) => {
    box(0.06, 1.05, 0.06, "#71717a", X(lx), 0.52, lz, g);
    box(0.4, 0.03, 0.4, "#52525b", X(lx), 0.015, lz, g, { cast: false });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16), m("#e5e7eb")); top.position.set(X(lx), 1.06, lz); g.add(top);
    if (i % 2 === 0) { const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 8), new THREE.MeshStandardMaterial({ color: "#fca5a5", transparent: true, opacity: 0.6 })); gl.position.set(X(lx + 0.08), 1.14, lz); g.add(gl); }
    kit.colliders.push({ minX: X(lx) - 0.3, maxX: X(lx) + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3, id: "roof:ptable" });
  });

  // recycling corner (east): a bin and a bottle-return machine, like the ones around Singapore
  const BX = X(11.4);
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.85, 14), m("#1f5f3a", { roughness: 0.5 })); bin.position.set(BX, 0.425, 1.3); g.add(bin);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14), m("#174a2d")); lid.position.set(BX, 0.87, 1.3); g.add(lid);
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

  // ---- the café (south-west): a glass pavilion with a sliding door, a barista counter and three tables ----
  // Footprint x -12.6..-3.7, z 3.3..9.6 (the roof's railings close it on the west and south). The coffee chat happens at table 1.
  const CX0 = -12.55, CX1 = -3.7, CZ0 = 3.3, CZ1 = 9.55, DOOR = { x0: -5.5, x1: -4.3 };
  const floorMat = kit.photo(m("#cbb8a0", { roughness: 0.6 }), "laminate_floor_02", 4, 3, { normal: 0.5, roughness: 0.55 });
  const cafeFloor = new THREE.Mesh(new THREE.PlaneGeometry(CX1 - CX0, CZ1 - CZ0), floorMat); cafeFloor.rotation.x = -Math.PI / 2;
  cafeFloor.position.set(X((CX0 + CX1) / 2), 0.012, (CZ0 + CZ1) / 2); cafeFloor.receiveShadow = true; g.add(cafeFloor);
  const paneMat = new THREE.MeshStandardMaterial({ color: "#cfe6f2", transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false });
  const frame = { mat: { color: "#1c1f24", metalness: 0.6, roughness: 0.4 } };
  const glassWall = (ax, az, bx, bz) => {   // a glass wall between two points with black mullions, a collider along it
    const len = Math.hypot(bx - ax, bz - az), alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.03, 2.7, alongX ? 0.03 : len), paneMat);
    pane.position.set(X((ax + bx) / 2), 1.37, (az + bz) / 2); g.add(pane);
    const n = Math.max(1, Math.round(len / 1.4));
    for (let i = 0; i <= n; i++) { const t = i / n; box(0.05, 2.75, 0.05, "#1c1f24", X(ax + (bx - ax) * t), 1.375, az + (bz - az) * t, g, frame); }
    box(alongX ? len : 0.06, 0.06, alongX ? 0.06 : len, "#1c1f24", X((ax + bx) / 2), 2.73, (az + bz) / 2, g, frame);
    box(alongX ? len : 0.06, 0.08, alongX ? 0.06 : len, "#1c1f24", X((ax + bx) / 2), 0.04, (az + bz) / 2, g, frame);
    kit.colliders.push({ minX: X(Math.min(ax, bx)) - 0.04, maxX: X(Math.max(ax, bx)) + 0.04, minZ: Math.min(az, bz) - 0.04, maxZ: Math.max(az, bz) + 0.04, id: "roof:cafewall" });
  };
  glassWall(CX0, CZ0, DOOR.x0, CZ0); glassWall(DOOR.x1, CZ0, CX1, CZ0); glassWall(CX1, CZ0, CX1, CZ1);
  box(DOOR.x1 - DOOR.x0 + 0.1, 0.32, 0.08, "#1c1f24", X((DOOR.x0 + DOOR.x1) / 2), 2.6, CZ0, g, frame);    // door header
  // sliding glass door (opens when you walk up to it — handled in lift3d.js)
  const doorMat = new THREE.MeshStandardMaterial({ color: "#d6ecf5", transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.4, 0.03), doorMat), doorR = doorL.clone();
  [doorL, doorR].forEach((d) => { d.position.set(0, 1.22, CZ0 + 0.04); g.add(d); const edge = new THREE.Mesh(new THREE.BoxGeometry(0.64, 2.42, 0.02), new THREE.MeshStandardMaterial({ color: "#1c1f24", wireframe: true })); d.add(edge); });
  const cafeDoor = { l: doorL, r: doorR, cx: X((DOOR.x0 + DOOR.x1) / 2), half: 0.3, open: 0, target: 0, z: CZ0, x0: X(DOOR.x0), x1: X(DOOR.x1) };
  doorL.position.x = cafeDoor.cx - cafeDoor.half; doorR.position.x = cafeDoor.cx + cafeDoor.half;   // start closed, in place
  // a light glass canopy over the whole café
  const roofPane = new THREE.Mesh(new THREE.BoxGeometry(CX1 - CX0, 0.03, CZ1 - CZ0), paneMat); roofPane.position.set(X((CX0 + CX1) / 2), 2.78, (CZ0 + CZ1) / 2); g.add(roofPane);
  for (let x = CX0; x <= CX1 + 0.01; x += (CX1 - CX0) / 6) box(0.05, 0.06, CZ1 - CZ0, "#1c1f24", X(x), 2.79, (CZ0 + CZ1) / 2, g, frame);
  // café sign above the door
  textPlane(1.8, 0.34, (c, w, h) => { c.fillStyle = "#14171c"; c.fillRect(0, 0, w, h); c.fillStyle = "#f3e2c3"; c.font = `600 ${h * 0.5}px Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Rooftop Café", w / 2, h / 2); }, g, X((DOOR.x0 + DOOR.x1) / 2 - 0.6), 3.0, CZ0 - 0.02, Math.PI);
  // warm pendant lights inside
  [[-10.5, 5.2], [-7.5, 5.2], [-5.3, 7.4], [-9.6, 7.6]].forEach(([lx, lz]) => {
    box(0.01, 0.6, 0.01, "#111", X(lx), 2.45, lz, g, { cast: false });
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.2, 14, 1, true), m("#2a2a2a", { side: THREE.DoubleSide })); shade.position.set(X(lx), 2.1, lz); g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: "#fff3d6", emissive: "#ffd89a", emissiveIntensity: 2 })); bulb.position.set(X(lx), 2.03, lz); g.add(bulb);
  });
  const cafeLight = new THREE.PointLight("#ffd9a3", 4, 9, 1.6); cafeLight.position.set(X(-8), 2.4, 6.2); g.add(cafeLight);

  // barista counter along the west side, with an espresso machine, matcha bowls and cups
  const BCX = -11.2, BCZ = 5.3;
  kit.photo(box(0.75, 1.0, 2.6, "#3a2a20", X(BCX), 0.5, BCZ, g, col("cafecounter")).material, "wood_table_001", 1, 2, { tint: "#8a6a55", normal: 0.5, roughness: 0.5 });
  kit.photo(box(0.9, 0.05, 2.75, "#e7e2d8", X(BCX), 1.02, BCZ, g).material, "marble_01", 0.5, 1.5, { normal: 0.2, roughness: 0.2 });
  box(0.45, 0.42, 0.55, "#b9bfc6", X(BCX - 0.12), 1.26, BCZ - 0.7, g, { mat: { metalness: 0.8, roughness: 0.25 } });            // espresso machine
  box(0.46, 0.05, 0.56, "#2b2b2b", X(BCX - 0.12), 1.49, BCZ - 0.7, g, { mat: { metalness: 0.5 } });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 4), new THREE.MeshBasicMaterial({ color: "#ff3b3b" })); led.position.set(X(BCX + 0.11), 1.36, BCZ - 0.55); g.add(led);
  [[0.1, -0.05], [0.05, 0.25], [0.12, 0.55]].forEach(([dx, dz], i) => {   // matcha bowls and cups
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), m(i ? "#efe9dd" : "#6b8f4e", { side: THREE.DoubleSide })); bowl.rotation.x = Math.PI; bowl.position.set(X(BCX + dx), 1.11, BCZ + dz); g.add(bowl);
  });
  const menu = textPlane(1.4, 0.9, (c, w, h) => {
    c.fillStyle = "#1b1d1f"; c.fillRect(0, 0, w, h); c.fillStyle = "#f3e2c3"; c.textAlign = "left";
    c.font = `600 ${h * 0.12}px Georgia, serif`; c.fillText("Menu", w * 0.08, h * 0.18);
    c.font = `${h * 0.085}px Georgia, serif`;
    [["Matcha latte", "6.50"], ["Flat white", "5.50"], ["Kopi C", "3.20"], ["Iced lemon tea", "4.00"]].forEach(([n, p], i) => { c.fillText(n, w * 0.08, h * (0.36 + i * 0.15)); c.textAlign = "right"; c.fillText(p, w * 0.92, h * (0.36 + i * 0.15)); c.textAlign = "left"; });
  }, g, X(-12.5), 1.9, BCZ, Math.PI / 2);
  void menu;
  const barista = makeHuman({ body: "female", skin: "#e8b98f", hair: "#2b1d16", hair_style: "bob", suit: "#24362a", trousers: "#1f2937", shirt: "#f5f5f4", tie: null, shoes: "#111" });
  barista.root.position.set(X(BCX - 0.7), 0, BCZ + 0.2); barista.root.rotation.y = Math.PI / 2; barista.state.mood = "pleasant"; g.add(barista.root);
  const cafeTable = (lx, lz) => {
    box(0.08, 0.72, 0.08, "#3f3f46", X(lx), 0.36, lz, g);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 14), m("#fef3c7")); top.position.set(X(lx), 0.74, lz); g.add(top);
    kit.colliders.push({ minX: X(lx) - 0.45, maxX: X(lx) + 0.45, minZ: lz - 0.45, maxZ: lz + 0.45, id: "roof:table" });
    [-0.85, 0.85].forEach((dx) => {
      box(0.42, 0.06, 0.42, "#78350f", X(lx + dx), 0.45, lz, g);
      box(0.05, 0.5, 0.42, "#78350f", X(lx + dx + Math.sign(dx) * 0.2), 0.7, lz, g);
      [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([a, b]) => box(0.03, 0.45, 0.03, "#451a03", X(lx + dx + a), 0.22, lz + b, g, { cast: false }));
    });
    [[-0.16, 0.05], [0.16, -0.05]].forEach(([a, b]) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.09, 10), m("#f8fafc")); cup.position.set(X(lx + a), 0.81, lz + b); g.add(cup);
    });
  };
  cafeTable(-7.5, 5.2); cafeTable(-5.3, 7.4); cafeTable(-9.6, 7.6);
  const cafeSeats = [[-10.45, -Math.PI / 2, -11.0], [-8.75, Math.PI / 2, -8.2]].map(([lx, yaw, sx]) => {
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(X(lx), 0.45, 7.6); g.add(hit);
    return { x: X(lx), z: 7.6, yaw, hit, eye: 1.15, kind: "chair", stand: { x: X(sx), z: 7.6 + 0.6 } };
  });


  // lounge (south-east) with a fire pit
  kit.photo(box(3.2, 0.45, 0.9, "#334155", X(7.5), 0.225, 7.9, g, col("sofa")).material, "velour_velvet", 3, 1, { tint: "#6f84a8", normal: 0.7, roughness: 0.95 });
  box(3.2, 0.5, 0.25, "#1e293b", X(7.5), 0.7, 8.25, g);
  kit.photo(box(0.9, 0.45, 2.6, "#334155", X(10.6), 0.225, 5.6, g, col("sofa")).material, "velour_velvet", 1, 3, { tint: "#6f84a8", normal: 0.7, roughness: 0.95 });
  box(0.25, 0.5, 2.6, "#1e293b", X(10.95), 0.7, 5.6, g);
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.4, 12), m("#57534e")); pit.position.set(X(7.5), 0.2, 5.6); g.add(pit);
  kit.colliders.push({ minX: X(7.5) - 0.75, maxX: X(7.5) + 0.75, minZ: 5.6 - 0.75, maxZ: 5.6 + 0.75, id: "roof:pit" });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.6, 7), new THREE.MeshStandardMaterial({ color: "#fb923c", emissive: "#f97316", emissiveIntensity: 2, transparent: true, opacity: 0.9 }));
  flame.position.set(X(7.5), 0.65, 5.6); g.add(flame);
  const fireLight = new THREE.PointLight("#ff8a3d", 5, 7, 2); fireLight.position.set(X(7.5), 1.1, 5.6); g.add(fireLight);

  // Christmas tree (north-east) + extra presents
  christmasTree(kit, g, X(9.2), -6.4, 1.15);
  kit.colliders.push({ minX: X(9.2) - 1.0, maxX: X(9.2) + 1.0, minZ: -6.4 - 1.0, maxZ: -6.4 + 1.0, id: "roof:tree" });
  presents(kit, g, X(7.6), -7.6);

  // standing cocktail tables for the two chatting pairs
  const pairTables = [[-3, -3.5], [4, -1]];
  pairTables.forEach(([lx, lz]) => {
    box(0.06, 1.05, 0.06, "#71717a", X(lx), 0.52, lz, g);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12), m("#e5e7eb")); top.position.set(X(lx), 1.06, lz); g.add(top);
    const glass1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.12, 8), new THREE.MeshStandardMaterial({ color: "#fca5a5", transparent: true, opacity: 0.7 })); glass1.position.set(X(lx - 0.1), 1.14, lz + 0.05); g.add(glass1);
    const glass2 = glass1.clone(); glass2.position.set(X(lx + 0.12), 1.14, lz - 0.06); g.add(glass2);
    kit.colliders.push({ minX: X(lx) - 0.3, maxX: X(lx) + 0.3, minZ: lz - 0.3, maxZ: lz + 0.3, id: "roof:ptable" });
  });

  // patio heaters
  [[-1.2, 3.4], [6.2, -5.4], [-7.5, -6.8]].forEach(([lx, lz]) => {
    box(0.08, 2.2, 0.08, "#52525b", X(lx), 1.1, lz, g);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.25, 10), m("#71717a", { metalness: 0.6 })); cap.position.set(X(lx), 2.3, lz); g.add(cap);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.35, 8), new THREE.MeshStandardMaterial({ color: "#fdba74", emissive: "#f97316", emissiveIntensity: 1.6 })); glow.position.set(X(lx), 2.0, lz); g.add(glow);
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

  // a few potted palms swaying in the warm breeze
  [[-11.2, 2.4], [11.3, -8.3], [-11.3, -6.0], [5.6, 8.6]].forEach(([lx, lz]) => {
    pottedPalm(kit, g, X(lx), lz, 2.2 + Math.abs(lx) % 0.6);
    kit.colliders.push({ minX: X(lx) - 0.35, maxX: X(lx) + 0.35, minZ: lz - 0.35, maxZ: lz + 0.35, id: "roof:palm" });
  });

  // surroundings: night sky, a New York-style skyline far below, and a Marina Bay Sands-style landmark across the bay (north)
  duskSky(kit, g, RX, 0);
  const skyline = skylineRing(kit, g, RX, 0, { inner: 48, outer: 165, groundY: -100, count: 150, dusk: true, gapAngle: -Math.PI / 2, gapWidth: 0.85 });
  const bay = marinaBay(kit, g, RX - 25, -100, -235, { scale: 1.0, ry: 0.55 });   // far across the bay   // seen three-quarters on, like the classic view across the bay


  return {
    group: g, bartender, chef, hamChef, barista, cafeDoor, baristaSpot: { x: X(BCX + 0.85), z: BCZ, half: 1.3 }, fireLight, flame,
    spawn: { x: RX, z: 7.9, yaw: 0 },
    carZ: 10.48,                       // centre of the rooftop lift cars (opening faces -z)
    lifts, stools, seats: [...stools, ...seats, ...cafeSeats],
    foodStations: [{ x: FX, z: FZ, half: 1.5, kind: "turkey" }, { x: HX, z: FZ, half: 0.9, kind: "ham" }],
    bin: { x: BX - 0.45, z: 1.3 }, machine: { x: BX - 0.8, z: -0.3, face: rvmFace, draw: rvm }, cleanerHome: { x: X(10.3), z: 2.4 },
    // where people put drinks down (top surfaces): bar counter, standing tables, café tables
    surfaces: [
      ...[-3.6, -2.4, -1.2, 0, 1.2].map((z) => ({ x: X(-9.95), z, y: 1.15, r: 0.7 })),
      { x: X(1.6), z: -7.2, y: 0.98, r: 1.1 }, { x: X(4.7), z: -7.2, y: 0.98, r: 0.6 }, { x: X(-5.5), z: -4.6, y: 0.38, r: 0.45 },
      ...[[0.5, -2.2], [-6.4, 2.0], [7.6, -2.6], [2.2, 5.4]].map(([lx, lz]) => ({ x: X(lx), z: lz, y: 1.08, r: 0.3 })),
      { x: X(-3), z: -3.5, y: 1.08, r: 0.5 }, { x: X(4), z: -1, y: 1.08, r: 0.5 },
      { x: X(-11.2), z: 5.3, y: 1.05, r: 0.5 }, { x: X(-7.5), z: 5.2, y: 0.765, r: 0.6 }, { x: X(-5.3), z: 7.4, y: 0.765, r: 0.6 }, { x: X(-9.6), z: 7.6, y: 0.765, r: 0.6 },
    ],
    // guest groups: one person alone at the bar, a pair at a standing table, three on the lounge sofas
    slots: {
      solo: [{ x: X(-9.35), z: -1.1, y: 0.3, yaw: -Math.PI / 2 + 0.55, sitting: true, stool: 2 }],   // on a bar stool
      pair: [{ x: X(3.25), z: -1, yaw: Math.PI / 2 }, { x: X(4.75), z: -1, yaw: -Math.PI / 2 }],
      trio: [{ x: X(6.75), z: 7.72, yaw: Math.PI - 0.35, sitting: true }, { x: X(8.15), z: 7.72, yaw: Math.PI + 0.35, sitting: true },
             { x: X(10.42), z: 5.9, yaw: -Math.PI / 2 - 0.2, sitting: true }],
    },
    cafe: { npc: { x: X(-8.35), z: 5.2, yaw: Math.PI / 2 }, player: { x: X(-6.65), z: 5.2, yaw: Math.PI / 2 } },
    update(dt, t) {
      skyline.update(t); bay.update(t);
      fireLight.intensity = 4.2 + Math.sin(t * 9) * 0.6 + Math.sin(t * 23) * 0.3;
      flame.scale.y = 1 + Math.sin(t * 11) * 0.08;
    },
  };
}
