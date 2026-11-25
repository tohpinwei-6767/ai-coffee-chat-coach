/* "Skyline Networking Night" — the rooftop Christmas party (reached by the right-hand lift).
 *
 * Built far away from the lobby (at x = RX) in the same 3D scene. Layout mirrors the
 * 2D event: bar (west), café corner (south-west), lounge (south-east), standing tables
 * for two chatting pairs, a Christmas tree, string lights, snow and a dusk skyline.
 */
import * as THREE from "three";
import { makeHuman } from "./humans3d.js";
import { christmasTree, garland, snow, skylineRing, duskSky, presents, wreath } from "./decor3d.js";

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
  });
  deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping; deckTex.repeat.set(12, 9);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.85 }));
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

  // lift kiosk on the south side: a hollow shell around a real lift car (the car itself is built in lift3d.js),
  // door facing into the party (north). Car interior: x RX±1.0, z 9.38 → 11.58.
  const dark = "#1f2937";
  box(1.1, 3.1, 2.5, dark, X(-1.6), 1.55, 10.55, g, col("kiosk"));
  box(1.1, 3.1, 2.5, dark, X(1.6), 1.55, 10.55, g, col("kiosk"));
  box(4.2, 3.1, 0.3, dark, RX, 1.55, 11.75, g, col("kiosk"));
  box(4.2, 0.45, 2.6, dark, RX, 2.85, 10.55, g, { cast: false });
  box(2.1, 0.8, 0.12, dark, RX, 2.7, 9.36, g, { cast: false });                          // lintel over the door
  box(0.37, 2.3, 0.12, dark, X(-0.865), 1.15, 9.36, g, col("kiosk"));                    // wall either side of the door
  box(0.37, 2.3, 0.12, dark, X(0.865), 1.15, 9.36, g, col("kiosk"));
  const st = { mat: { metalness: 0.6, roughness: 0.3 } };
  box(0.06, 2.36, 0.14, "#9ca3af", X(-0.66), 1.18, 9.34, g, st); box(0.06, 2.36, 0.14, "#9ca3af", X(0.66), 1.18, 9.34, g, st);
  box(1.38, 0.06, 0.14, "#9ca3af", RX, 2.33, 9.34, g, st);
  const dl = box(0.6, 2.3, 0.05, "#b8c0c8", X(-0.3), 1.15, 9.27, g, { mat: { metalness: 0.7, roughness: 0.25 } });
  const dr = box(0.6, 2.3, 0.05, "#b8c0c8", X(0.3), 1.15, 9.27, g, { mat: { metalness: 0.7, roughness: 0.25 } });
  box(0.16, 0.26, 0.03, "#d1d5db", X(1.0), 1.2, 9.28, g, { mat: { metalness: 0.5 } });
  const btn = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), new THREE.MeshStandardMaterial({ color: "#e5e7eb", emissive: "#000000" }));
  btn.position.set(X(1.0), 1.2, 9.26); btn.rotation.y = Math.PI; g.add(btn);
  const btnHit = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), new THREE.MeshBasicMaterial({ visible: false })); btnHit.position.set(X(1.0), 1.2, 9.25); btnHit.rotation.y = Math.PI; g.add(btnHit);
  textPlane(3.6, 0.5, (c, w, h) => { c.fillStyle = "#fde68a"; c.font = `700 ${h * 0.5}px Inter, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("SKYLINE NETWORKING NIGHT", w / 2, h / 2); }, g, RX, 2.75, 9.29, Math.PI);
  wreath(kit, g, X(-1.5), 2.0, 9.28, Math.PI);

  // bar (west)
  box(0.9, 1.1, 6, "#3f2a1d", X(-10.2), 0.55, -1, g, col("bar"));
  box(1.1, 0.06, 6.2, "#d6d3d1", X(-10.2), 1.12, -1, g);
  box(0.4, 2.2, 6.4, "#27272a", X(-11.9), 1.1, -1, g, col("barback"));
  for (let i = 0; i < 18; i++) {
    const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.3, 6), m(["#16a34a", "#b45309", "#1d4ed8", "#be123c", "#e5e7eb"][i % 5], { metalness: 0.2, roughness: 0.2 }));
    bt.position.set(X(-11.6), 1.4 + (i % 2) * 0.45, -3.8 + (i / 18) * 5.8); g.add(bt);
  }
  for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10), m("#111827")); st.position.set(X(-9.3), 0.75, -3 + i * 1.4); g.add(st); box(0.05, 0.75, 0.05, "#9ca3af", X(-9.3), 0.37, -3 + i * 1.4, g); }
  textPlane(1.6, 0.4, (c, w, h) => { c.fillStyle = "#fef3c7"; c.font = `700 ${h * 0.55}px Inter, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("BAR", w / 2, h / 2); }, g, X(-11.68), 2.5, -1, Math.PI / 2);
  garland(kit, g, [X(-11.65), 2.3, -4.2], [X(-11.65), 2.3, 2.2], { sag: 0.25 });
  const bartender = makeHuman({ body: "male", skin: "#c68d63", hair: "#1c1410", suit: "#111827", trousers: "#111827", shirt: "#f8fafc", tie: "#991b1b" });
  bartender.root.position.set(X(-11.1), 0, -0.5); bartender.root.rotation.y = Math.PI / 2; g.add(bartender.root);

  // café corner (south-west) — the coffee chat happens at table 1
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 4.5), m("#7c2d12")); rug.rotation.x = -Math.PI / 2; rug.position.set(X(-7.2), 0.01, 5.8); g.add(rug);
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
  textPlane(2.2, 0.4, (c, w, h) => { c.fillStyle = "#fde68a"; c.font = `600 ${h * 0.5}px Inter, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("☕  CAFÉ CORNER", w / 2, h / 2); }, g, X(-7.2), 0.03, 3.4, 0).rotation.x = -Math.PI / 2;

  // lounge (south-east) with a fire pit
  box(3.2, 0.45, 0.9, "#334155", X(7.5), 0.225, 7.9, g, col("sofa"));
  box(3.2, 0.5, 0.25, "#1e293b", X(7.5), 0.7, 8.25, g);
  box(0.9, 0.45, 2.6, "#334155", X(10.6), 0.225, 5.6, g, col("sofa"));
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

  // surroundings: dusk sky, city skyline far below, snow
  duskSky(kit, g, RX, 0);
  skylineRing(kit, g, RX, 0, { inner: 48, outer: 165, groundY: -100, count: 150, dusk: true });
  const snowfall = snow(g, { minX: RX - 14, maxX: RX + 14, minZ: -11, maxZ: 11, minY: 0, maxY: 8 }, 1100);

  return {
    group: g, bartender, snowfall, fireLight, flame,
    spawn: { x: RX, z: 7.9, yaw: 0 },
    carZ: 10.48,                       // centre of the rooftop lift car (opening faces -z)
    liftDoors: { l: dl, r: dr, cx: RX, open: 0, target: 0 },
    liftButton: btn, liftButtonHit: btnHit,
    pairSpots: [
      [{ x: X(-3.75), z: -3.5, yaw: Math.PI / 2 }, { x: X(-2.25), z: -3.5, yaw: -Math.PI / 2 }],
      [{ x: X(3.25), z: -1, yaw: Math.PI / 2 }, { x: X(4.75), z: -1, yaw: -Math.PI / 2 }],
    ],
    cafe: { npc: { x: X(-8.35), z: 5.2, yaw: Math.PI / 2 }, player: { x: X(-6.65), z: 5.2, yaw: Math.PI / 2 } },
    update(dt, t) {
      snowfall.update(dt);
      fireLight.intensity = 4.2 + Math.sin(t * 9) * 0.6 + Math.sin(t * 23) * 0.3;
      flame.scale.y = 1 + Math.sin(t * 11) * 0.08;
    },
  };
}
