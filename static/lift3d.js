/* 3D world — first-person Christmas office lobby, two lifts, and a rooftop party (Three.js).
 *
 * LEFT lift  = Elevator Pitch: someone is inside on their phone; you speak first; the 2-minute
 *              ride is the pitch; at their floor they hold the door (impressed) or leave → report.
 * RIGHT lift = Networking session: rides up to "Skyline Networking Night", a rooftop party where
 *              the other 4 people chat in pairs. Walk up, press E, talk. How long they stay depends
 *              on their personality and interest; ask for a coffee chat and (if they agree) you both
 *              move to the café corner. When they need to go, they say goodbye → report.
 *
 * Everything is drawn from simple shapes; no downloaded models or textures.
 */
import * as THREE from "three";
import { makeHuman } from "./humans3d.js";
import { christmasTree, wreath, garland, hangingBauble, snow, updateDecor } from "./decor3d.js";
import { buildRooftop, RX, ROOF } from "./rooftop3d.js";
import { makeCrowd } from "./crowd3d.js";

const LOBBY = { minX: -9, maxX: 9, minZ: -7, maxZ: 7, h: 4.2 };
const LIFT_A = -1.6, LIFT_B = 1.6;          // lift centre x positions (A = pitch, B = networking)
const CAR = { w: 2.0, d: 2.2, h: 2.6 };     // lift car size
const DOOR_W = 1.2, DOOR_H = 2.3;
const EYE = 1.62, SEATED_EYE = 1.12, PLAYER_R = 0.28, SPEED = 2.6;
const RIDE_S = 120;                          // elevator ride = pitch length
const FLOOR_H = 3.6;
const C = { wall: "#efece6", steel: "#aab2bb", dark: "#1f2937", wood: "#a47148" };
const WALKABLE = ["lobby", "calling", "open", "callingB", "openB", "roam", "lobbyArrive", "roofArrive", "roofOpen", "roofCalling"];
const CZ_B = -7 - 0.3 - 2.2 / 2;               // centre z of the lobby's right-hand lift car

let renderer, scene, camera, clock, started = false;
let hemi, sun, roof = null;
let area = "lobby";                           // lobby | roof
let state = "lobby";
const keys = new Set();
const player = { x: 0, z: 5.5, yaw: 0, pitch: -0.02, bob: 0, eye: EYE }; // yaw 0 = facing -z
const colliders = [];                         // {minX,maxX,minZ,maxZ,id}
let doors = {}, displays = {}, buttons = {}, lobbyGroup, floorGroup, floorSign, lobbySnow;
let npc = null, npcChar = null, receptionist = null, walkers = [];
let focus = null, focusChar = null;            // who you're talking to (lift person or rooftop guest)
let roofPeople = [], crowd = null;
let callT = 0, boardT = 0, arriveT = 0, rideT = 0, openT = 0, curFloor = 12, targetFloor = 32;
let enterAt = 0, hudTimer = null, lastPitchId = null, sayInfo = null, drinkMesh = null, waitress = null, loungeGuests = [], outcome = null;
let textSpeakUntil = 0, lastUserAt = 0, glanceUntil = 0, cafePending = 0, cafeDone = false, hovered = null;
const camLook = new THREE.Vector3();
const look = { yaw: 0, pitch: 0, lastInput: 0 };
let cityGroup = null;
const raycaster = new THREE.Raycaster();
const UI = {};

// ---------------- helpers ----------------
const m = (color, o = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, ...o });
function box(w, h, d, color, x, y, z, parent, o = {}) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), o.material || m(color, o.mat));
  b.position.set(x, y, z); b.castShadow = o.cast ?? true; b.receiveShadow = true;
  (parent || scene).add(b);
  if (o.collide) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, id: o.collide });
  return b;
}
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.canvas = c; t.userData.draw = draw;
  return t;
}
function textPlane(w, h, draw, parent, x, y, z, ry = 0) {
  const tex = canvasTex(Math.round(w * 256), Math.round(h * 256), draw);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  p.position.set(x, y, z); p.rotation.y = ry; (parent || scene).add(p);
  return p;
}
const label = (text, color, weight = 600) => (c, w, h) => { c.fillStyle = color; c.font = `${weight} ${h * 0.55}px Inter, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2); };
function plant(g, x, z) {
  box(0.45, 0.5, 0.45, "#e7e5e4", x, 0.25, z, g, { collide: (area === "roof" || x > 100 ? "roof:" : "") + "plant" });
  const leaf = m("#3f8f4f");
  [[0, 0.95, 0, 0.42], [0.12, 1.25, 0.05, 0.3], [-0.1, 1.2, -0.08, 0.32]].forEach(([dx, y, dz, r]) => {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), leaf); s.position.set(x + dx, y, z + dz); s.castShadow = true; g.add(s);
  });
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const kit = () => ({ box, m, canvasTex, textPlane, plant, mulberry, colliders, scene });
function ding() {
  try {
    const ctx = ding.ctx || (ding.ctx = new (window.AudioContext || window.webkitAudioContext)());
    [[880, 0], [698, 0.28]].forEach(([f, at]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f; o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 1.1);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 1.2);
    });
  } catch {}
}
const visible = () => typeof S !== "undefined" && (S.screen === "lift3d" || (S.screen === "live" && S.view === "3d"));
const firstName = (c) => c.profile.preferred_name || c.profile.full_name.split(" ")[0];

// ---------------- building the world ----------------
function build() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);
  camera.rotation.order = "YXZ";
  clock = new THREE.Clock();

  hemi = new THREE.HemisphereLight("#ffffff", "#b4b8c0", 1.1); scene.add(hemi);
  // soft fill light that travels with your view, so faces you talk to are evenly lit
  const fill = new THREE.PointLight("#fff7ed", 1.2, 6, 1.5); fill.position.set(0, 0.2, 0); camera.add(fill); scene.add(camera);
  sun = new THREE.DirectionalLight("#fff4e0", 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
  scene.add(sun); scene.add(sun.target);

  buildShell();
  lobbyGroup = new THREE.Group(); scene.add(lobbyGroup); buildLobby(lobbyGroup);
  floorGroup = new THREE.Group(); floorGroup.visible = false; scene.add(floorGroup); buildOfficeFloor(floorGroup);
  buildLifts();
  roof = buildRooftop(kit());
  const roofCar = buildPlainCar(scene, "inR"); roofCar.position.set(RX, 0, roof.carZ); roofCar.rotation.y = Math.PI;
  buildRoofExtras();
  // the drink you hold after visiting the bar (attached to your view)
  drinkMesh = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.11, 10), new THREE.MeshStandardMaterial({ color: "#fecaca", transparent: true, opacity: 0.55, roughness: 0.1 }));
  const wine = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.026, 0.06, 10), new THREE.MeshStandardMaterial({ color: "#7f1d1d", emissive: "#3f0d0d" }));
  wine.position.y = -0.02; drinkMesh.add(glass, wine);
  drinkMesh.position.set(0.22, -0.2, -0.42); drinkMesh.visible = false; camera.add(drinkMesh);
  setArea("lobby");
}

function setArea(a) {
  area = a;
  if (drinkMesh && a === "lobby") drinkMesh.visible = false;
  if (a === "lobby") {
    scene.background = new THREE.Color("#cfe3f5"); scene.fog = new THREE.Fog("#cfe3f5", 30, 190);
    hemi.color.set("#ffffff"); hemi.groundColor.set("#b4b8c0"); hemi.intensity = 1.1;
    sun.color.set("#fff4e0"); sun.intensity = 1.6; sun.position.set(6, 9, 10); sun.target.position.set(0, 0, 0);
    renderer.toneMappingExposure = 1.05;
  } else {
    scene.background = new THREE.Color("#2a2140"); scene.fog = new THREE.Fog("#3b2f55", 30, 260);
    hemi.color.set("#c7c9ff"); hemi.groundColor.set("#6b4a3a"); hemi.intensity = 1.0;
    sun.color.set("#ffc29a"); sun.intensity = 1.1; sun.position.set(RX - 14, 8, 5); sun.target.position.set(RX, 0, 0);
    renderer.toneMappingExposure = 1.3;
  }
}

function buildShell() {
  const { minX, maxX, minZ, maxZ, h } = LOBBY, W = maxX - minX, D = maxZ - minZ;
  const floorTex = canvasTex(512, 512, (g, w) => {
    g.fillStyle = "#dcdee2"; g.fillRect(0, 0, w, w);
    g.strokeStyle = "#c4c7cc"; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, w); g.stroke(); g.beginPath(); g.moveTo(0, i * w / 4); g.lineTo(w, i * w / 4); g.stroke(); }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(W / 4, D / 4);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), m("#f8f8f6", { emissive: "#b9b9b4" }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = h; scene.add(ceil);
  for (let x = -6; x <= 6; x += 4) for (let z = -4; z <= 4; z += 4)
    box(1.6, 0.04, 0.5, "#ffffff", x, h - 0.03, z, scene, { cast: false, material: new THREE.MeshBasicMaterial({ color: "#fffdf5" }) });
  box(0.2, h, D, C.wall, minX - 0.1, h / 2, 0, scene, { collide: "wallW" });
  box(0.2, h, D, C.wall, maxX + 0.1, h / 2, 0, scene, { collide: "wallE" });
  // red accent band along the side walls (festive touch)
  box(0.02, 0.22, D, "#b91c1c", minX + 0.01, 1.05, 0, scene, { cast: false });
  box(0.02, 0.22, D, "#b91c1c", maxX - 0.01, 1.05, 0, scene, { cast: false });
  colliders.push({ minX, maxX, minZ: maxZ, maxZ: maxZ + 0.3, id: "glass" });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, h), new THREE.MeshStandardMaterial({ color: "#bcd7ef", transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2 }));
  glass.position.set(0, h / 2, maxZ); glass.rotation.y = Math.PI; scene.add(glass);
  for (let x = minX; x <= maxX; x += 2) box(0.08, h, 0.12, C.dark, x, h / 2, maxZ, scene, { cast: false });
  box(W, 0.1, 0.14, C.dark, 0, 2.6, maxZ, scene, { cast: false });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), m("#e5e7eb")); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.01, maxZ + 15); scene.add(ground); // snowy street
  const rnd = mulberry(7);
  for (let i = 0; i < 18; i++) {
    const b = box(3 + rnd() * 3, 8 + rnd() * 20, 3 + rnd() * 3, ["#8fa3b8", "#a8b6c4", "#7d8ea1"][i % 3], -30 + i * 3.6, 0, maxZ + 18 + rnd() * 8, scene, { cast: false });
    b.position.y = 4;
    const roofSnow = box(b.geometry.parameters.width, 0.25, b.geometry.parameters.depth, "#f8fafc", b.position.x, b.position.y + b.geometry.parameters.height / 2, b.position.z, scene, { cast: false });
    void roofSnow;
  }
  lobbySnow = snow(scene, { minX: -24, maxX: 24, minZ: maxZ + 0.6, maxZ: maxZ + 22, minY: 0, maxY: 11 }, 900);
}

function buildLobby(g) {
  const { maxZ } = LOBBY;
  const K = kit();
  textPlane(4.2, 0.55, label("SKYLINE  TOWER", "#1f2937"), g, 0, 3.45, LOBBY.minZ + 0.02);
  // reception desk (east) + receptionist
  box(0.7, 1.05, 3.2, C.wood, 6.2, 0.525, 0.5, g, { collide: "desk" });
  box(0.9, 0.06, 3.4, "#f3f4f6", 6.2, 1.08, 0.5, g);
  textPlane(2.2, 0.35, label("RECEPTION", "#f8fafc"), g, 5.84, 0.75, 0.5, -Math.PI / 2);
  receptionist = makeHuman({ body: "female", skin: "#c68d63", hair: "#2b1d16", hair_style: "bun", suit: "#0f766e", trousers: "#134e4a", shirt: "#f0fdfa", tie: null, shoes: "#111" });
  receptionist.root.position.set(7.1, 0, 0.5); receptionist.root.rotation.y = -Math.PI / 2; g.add(receptionist.root);
  // waiting area (west)
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), m("#b91c1c")); rug.rotation.x = -Math.PI / 2; rug.position.set(-6, 0.005, 1.5); g.add(rug);
  [[-6, 0.3, 0, 2.4, 0.9], [-7.9, 0.3, 1.5, 0.9, 2.4]].forEach(([x, y, z, w, d]) => {
    box(w, 0.45, d, "#334155", x, 0.225, z, g, { collide: "sofa" });
    box(w > d ? w : 0.25, 0.5, w > d ? 0.25 : d, "#1e293b", w > d ? x : x - 0.33, 0.7, w > d ? z - 0.33 : z, g);
  });
  box(1.2, 0.4, 0.7, C.wood, -6, 0.2, 1.7, g, { collide: "table" });
  [[-8.3, -6.3], [-8.3, 6.2], [8.3, 6.2], [-3.4, -6.3], [3.4, -6.3]].forEach(([x, z]) => plant(g, x, z));
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.4), m("#7f1d1d")); mat.rotation.x = -Math.PI / 2; mat.position.set(0, 0.006, maxZ - 1); g.add(mat);

  // ---- Christmas decorations ----
  christmasTree(K, g, 7.4, -5.2, 1.0);
  colliders.push({ minX: 6.5, maxX: 8.3, minZ: -6.1, maxZ: -4.3, id: "tree" });
  wreath(K, g, LOBBY.minX + 0.02, 2.5, -2.5, Math.PI / 2);
  wreath(K, g, LOBBY.minX + 0.02, 2.5, 3.8, Math.PI / 2);
  wreath(K, g, LOBBY.maxX - 0.02, 2.5, -3.2, -Math.PI / 2);
  wreath(K, g, LOBBY.maxX - 0.02, 2.5, 4.2, -Math.PI / 2);
  garland(K, g, [-8.9, 4.0, LOBBY.minZ + 0.06], [8.9, 4.0, LOBBY.minZ + 0.06], { sag: 0.35 });
  garland(K, g, [-8.9, 4.0, LOBBY.minZ + 0.06], [-8.9, 4.0, 6.9], { sag: 0.3 });
  garland(K, g, [8.9, 4.0, LOBBY.minZ + 0.06], [8.9, 4.0, 6.9], { sag: 0.3 });
  garland(K, g, [5.82, 1.02, -1.0], [5.82, 1.02, 2.0], { sag: 0.12 });
  [[-3, 3.25, 1, "#dc2626"], [-1, 3.45, 3, "#facc15"], [2, 3.3, 0.5, "#2563eb"], [4, 3.45, 3.5, "#dc2626"], [0, 3.35, -2.5, "#e5e7eb"], [-5, 3.4, -3, "#16a34a"]]
    .forEach(([x, y, z, c]) => hangingBauble(K, g, x, y, z, c));
  textPlane(3.2, 0.5, (c, w, h) => { c.fillStyle = "#b91c1c"; c.font = `italic 700 ${h * 0.55}px Georgia, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Season's Greetings", w / 2, h / 2); }, g, LOBBY.minX + 0.03, 3.2, 0.6, Math.PI / 2);

  // background walkers
  const looks = [
    { body: "male", skin: "#e0ac82", hair: "#3b2a1e", suit: "#1e3a8a", trousers: "#1e3a8a", shirt: "#ffffff", tie: "#b91c1c" },
    { body: "female", skin: "#8d5a3b", hair: "#120c08", hair_style: "long", suit: "#9f1239", trousers: "#1f2937", shirt: "#fff7ed", tie: null },
  ];
  const paths = [[[-7, 5.5], [4.6, -1.5], [4.6, 3], [-7, 5.5]], [[7.5, 5.5], [-4.5, 4.5], [-4.5, -4], [7.5, 5.5]]];
  walkers = looks.map((lk, i) => {
    const h = makeHuman(lk); const p = paths[i];
    h.root.position.set(p[0][0], 0, p[0][1]); g.add(h.root);
    return { h, path: p, i: 1, pause: 0 };
  });
}

function buildOfficeFloor(g) {
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), m("#5b6472")); carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.01; g.add(carpet);
  box(18, LOBBY.h, 0.1, "#e5e7eb", 0, LOBBY.h / 2, -2.5, g, { cast: false });
  floorSign = textPlane(5, 1.2, () => {}, g, 0, 2.2, -2.44);
  plant(g, -3.2, -3.2); plant(g, 3.2, -3.2);
  box(2.6, 1.0, 0.8, "#f3f4f6", 0, 0.5, -3.4, g);
}
function setFloorSign(company, floor) {
  const tex = floorSign.material.map, c = tex.userData.canvas, g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = "#111827"; g.font = `700 ${c.height * 0.34}px Inter, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(company || "Level " + floor, c.width / 2, c.height * 0.38);
  g.fillStyle = "#6b7280"; g.font = `500 ${c.height * 0.2}px Inter, sans-serif`;
  g.fillText(`Level ${floor}`, c.width / 2, c.height * 0.75);
  tex.needsUpdate = true;
}

function buildCar(cx, glass) {
  const z = LOBBY.minZ, car = new THREE.Group(); scene.add(car);
  const cz = z - 0.3 - CAR.d / 2, backZ = cz - CAR.d / 2;
  box(CAR.w, 0.05, CAR.d, "#6b5b4b", cx, 0.025, cz, car, { cast: false });
  box(CAR.w, 0.05, CAR.d, "#e5e7eb", cx, CAR.h, cz, car, { cast: false });
  box(0.06, CAR.h, CAR.d, "#c9ced4", cx - CAR.w / 2, CAR.h / 2, cz, car, { collide: "car", mat: { metalness: 0.6, roughness: 0.3 } });
  box(0.06, CAR.h, CAR.d, "#c9ced4", cx + CAR.w / 2, CAR.h / 2, cz, car, { collide: "car", mat: { metalness: 0.6, roughness: 0.3 } });
  if (glass) {
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(CAR.w - 0.12, CAR.h - 0.5),
      new THREE.MeshStandardMaterial({ color: "#cfe8ff", transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1, depthWrite: false }));
    glassPane.position.set(cx, 0.35 + (CAR.h - 0.5) / 2, backZ); car.add(glassPane);
    box(CAR.w, 0.35, 0.06, "#c8ced6", cx, 0.175, backZ, car, { mat: { metalness: 0.5, roughness: 0.3 } });
    box(CAR.w, 0.15, 0.06, "#c8ced6", cx, CAR.h - 0.075, backZ, car, { mat: { metalness: 0.5, roughness: 0.3 } });
    box(0.06, CAR.h, 0.07, "#9ca3af", cx - CAR.w / 2 + 0.03, CAR.h / 2, backZ, car, { mat: { metalness: 0.6 } });
    box(0.06, CAR.h, 0.07, "#9ca3af", cx + CAR.w / 2 - 0.03, CAR.h / 2, backZ, car, { mat: { metalness: 0.6 } });
    box(0.04, CAR.h - 0.5, 0.07, "#9ca3af", cx, 0.35 + (CAR.h - 0.5) / 2, backZ, car, { mat: { metalness: 0.6 } });
    buildCity(backZ);
  } else {
    box(CAR.w, CAR.h, 0.06, "#c8ced6", cx, CAR.h / 2, backZ, car, { mat: { metalness: 0.4, roughness: 0.3 } });
    wreath(kit(), car, cx, 1.6, backZ + 0.05, 0);
  }
  box(CAR.w - 0.2, 0.04, 0.05, "#d4d4d8", cx, 0.95, backZ + 0.06, car, { mat: { metalness: 0.8, roughness: 0.2 } });
  const light = new THREE.PointLight("#fff1d6", 6, 4, 2); light.position.set(cx, CAR.h - 0.15, cz); car.add(light);
  box(0.16, 0.5, 0.03, "#9ca3af", cx + 0.75, 1.25, z - 0.35, car, { mat: { metalness: 0.6 } });
  return { car, cz, backZ };
}

/** A lift car built around its own centre, opening towards local +z. Used for the lobby's right lift and the rooftop lift,
 *  so riding between them looks seamless (you are in an identical car when the doors open). */
function buildPlainCar(parent, displayKey) {
  const g = new THREE.Group(); parent.add(g);
  const hd = CAR.d / 2;
  box(CAR.w, 0.05, CAR.d, "#6b5b4b", 0, 0.025, 0, g, { cast: false });
  box(CAR.w, 0.05, CAR.d, "#e5e7eb", 0, CAR.h, 0, g, { cast: false });
  box(0.06, CAR.h, CAR.d, "#c9ced4", -CAR.w / 2, CAR.h / 2, 0, g, { mat: { metalness: 0.6, roughness: 0.3 } });
  box(0.06, CAR.h, CAR.d, "#c9ced4", CAR.w / 2, CAR.h / 2, 0, g, { mat: { metalness: 0.6, roughness: 0.3 } });
  box(CAR.w, CAR.h, 0.06, "#c8ced6", 0, CAR.h / 2, -hd, g, { mat: { metalness: 0.4, roughness: 0.3 } });
  wreath(kit(), g, 0, 1.6, -hd + 0.05, 0);
  box(CAR.w - 0.2, 0.04, 0.05, "#d4d4d8", 0, 0.95, -hd + 0.06, g, { mat: { metalness: 0.8, roughness: 0.2 } });
  const light = new THREE.PointLight("#fff1d6", 6, 4, 2); light.position.set(0, CAR.h - 0.15, 0); g.add(light);
  box(0.16, 0.5, 0.03, "#9ca3af", 0.75, 1.25, hd - 0.05, g, { mat: { metalness: 0.6 } });
  displays[displayKey] = textPlane(0.36, 0.16, () => {}, g, 0.7, 1.95, hd - 0.03, Math.PI);
  setDisplay(displayKey, displayKey === "inR" ? "R" : "G", "");
  return g;
}

function buildLifts() {
  const z = LOBBY.minZ, h = LOBBY.h;
  const segs = [[LOBBY.minX, LIFT_A - DOOR_W / 2], [LIFT_A + DOOR_W / 2, LIFT_B - DOOR_W / 2], [LIFT_B + DOOR_W / 2, LOBBY.maxX]];
  segs.forEach(([a, b], i) => box(b - a, h, 0.3, i === 1 ? "#d7d3cc" : C.wall, (a + b) / 2, h / 2, z - 0.15, scene, { collide: "north" + i }));
  [LIFT_A, LIFT_B].forEach((cx) => box(DOOR_W, h - DOOR_H, 0.3, C.wall, cx, DOOR_H + (h - DOOR_H) / 2, z - 0.15, scene));
  [LIFT_A, LIFT_B].forEach((cx) => {
    const st = { mat: { metalness: 0.6, roughness: 0.35 } };
    box(0.08, DOOR_H + 0.08, 0.34, C.steel, cx - DOOR_W / 2 - 0.04, DOOR_H / 2, z - 0.15, scene, st);
    box(0.08, DOOR_H + 0.08, 0.34, C.steel, cx + DOOR_W / 2 + 0.04, DOOR_H / 2, z - 0.15, scene, st);
    box(DOOR_W + 0.16, 0.08, 0.34, C.steel, cx, DOOR_H + 0.04, z - 0.15, scene, st);
  });
  for (const [id, cx] of [["A", LIFT_A], ["B", LIFT_B]]) {
    const l = box(DOOR_W / 2, DOOR_H, 0.05, "#b8c0c8", cx - DOOR_W / 4, DOOR_H / 2, z + 0.06, scene, { mat: { metalness: 0.7, roughness: 0.25 } });
    const r = box(DOOR_W / 2, DOOR_H, 0.05, "#b8c0c8", cx + DOOR_W / 4, DOOR_H / 2, z + 0.06, scene, { mat: { metalness: 0.7, roughness: 0.25 } });
    doors[id] = { l, r, cx, open: 0, target: 0 };
    displays[id] = textPlane(0.7, 0.26, () => {}, scene, cx, DOOR_H + 0.35, z + 0.01);
    setDisplay(id, id === "A" ? "12" : "5", "");
    // small label under each display so it's clear which lift does what
    textPlane(0.9, 0.16, label(id === "A" ? "ELEVATOR PITCH" : "NETWORKING · ROOFTOP", "#475569", 700), scene, cx, DOOR_H + 0.12, z + 0.012);
  }
  // call panel between the lifts: LEFT button = elevator pitch, RIGHT button = networking session
  box(0.38, 0.42, 0.04, "#d1d5db", 0, 1.17, z + 0.02, scene, { mat: { metalness: 0.5, roughness: 0.3 } });
  for (const [id, bx] of [["A", -0.09], ["B", 0.09]]) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), new THREE.MeshStandardMaterial({ color: "#e5e7eb", emissive: "#000000" }));
    mesh.position.set(bx, 1.22, z + 0.045); scene.add(mesh);
    textPlane(0.08, 0.08, (c, w) => { c.fillStyle = "#374151"; c.beginPath(); c.moveTo(w / 2, w * 0.2); c.lineTo(w * 0.8, w * 0.75); c.lineTo(w * 0.2, w * 0.75); c.fill(); }, scene, bx, 1.22, z + 0.05);
    textPlane(0.16, 0.05, label(id === "A" ? "PITCH" : "EVENT", "#374151", 700), scene, bx, 1.1, z + 0.045);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.36), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(bx, 1.17, z + 0.06); scene.add(hit);
    buttons[id] = { mesh, hit };
  }
  const carA = buildCar(LIFT_A, true);
  displays.in = textPlane(0.36, 0.16, () => {}, carA.car, LIFT_A + 0.7, 1.95, z - 0.33, Math.PI);
  setDisplay("in", "G", "");
  const carB = buildPlainCar(scene, "inB"); carB.position.set(LIFT_B, 0, CZ_B);
}

function buildCity(backZ) {
  cityGroup = new THREE.Group(); scene.add(cityGroup);
  const rnd = mulberry(42);
  const winTex = (lit) => {
    const t = canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = "#4b5563"; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h; y += 16) for (let x = 6; x < w; x += 14) {
        g.fillStyle = rnd() < lit ? "#fde68a" : (rnd() < 0.5 ? "#7dd3fc" : "#1f2937");
        g.fillRect(x, y, 9, 10);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const texes = [winTex(0.25), winTex(0.4), winTex(0.15)];
  const tints = ["#cbd5e1", "#e2e8f0", "#a5b4c7", "#d6d3d1", "#bfdbfe"];
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshStandardMaterial({ color: "#e5e7eb", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.05, backZ - 100); cityGroup.add(ground);
  const park = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ color: "#d9f99d", roughness: 1 }));
  park.rotation.x = -Math.PI / 2; park.position.set(-25, 0.02, backZ - 45); cityGroup.add(park);
  const river = new THREE.Mesh(new THREE.PlaneGeometry(260, 14), new THREE.MeshStandardMaterial({ color: "#38bdf8", roughness: 0.2, metalness: 0.3 }));
  river.rotation.x = -Math.PI / 2; river.position.set(0, 0.03, backZ - 95); cityGroup.add(river);
  for (let i = 0; i < 70; i++) {
    const x = -70 + rnd() * 140, z = backZ - 14 - rnd() * 110;
    if (Math.abs(z - (backZ - 95)) < 10) continue;
    if (x > -45 && x < -5 && z < backZ - 30 && z > backZ - 60) continue;
    const w = 6 + rnd() * 12, d = 6 + rnd() * 12;
    const near = (backZ - z) < 35;
    const h = near ? 12 + rnd() * 50 : 25 + rnd() * 120;
    const tex = texes[i % 3].clone(); tex.needsUpdate = true; tex.repeat.set(Math.max(1, w / 8), Math.max(1, h / 16));
    const mat = new THREE.MeshStandardMaterial({ color: tints[i % tints.length], map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.12, roughness: 0.6 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, h / 2, z); cityGroup.add(b);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), m("#f8fafc")); cap.position.set(x, h + 0.3, z); cityGroup.add(cap); // snow on the roofs
  }
}

function setDisplay(id, num, arrow) {
  const p = displays[id]; if (!p) return;
  const tex = p.material.map, c = tex.userData.canvas, g = c.getContext("2d");
  g.fillStyle = "#0b0f19"; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#fbbf24"; g.font = `700 ${c.height * 0.7}px ui-monospace, Menlo, monospace`; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(`${arrow ? arrow + " " : ""}${num}`, c.width / 2, c.height / 2 + 2);
  tex.needsUpdate = true;
}

// ---------------- the person in the left lift ----------------
function chooseNpc() {
  const chars = S.characters || [];
  npcChar = chars[Math.floor(Math.random() * chars.length)];
  if (npc) npc.root.removeFromParent();
  npc = makeHuman(npcChar?.look || {}); npc.routeI = 0;
  npc.root.position.set(LIFT_A + 0.5, 0, LOBBY.minZ - 0.3 - CAR.d / 2 - 0.35);
  npc.root.rotation.y = -0.35;
  npc.state.phoneOut = true;
  scene.add(npc.root);
  targetFloor = 18 + Math.floor(Math.random() * 20);
}

// ---------------- the rooftop guests (the other 4) ----------------
function setupRoofPeople(withLiftPerson = false) {
  for (const p of roofPeople) { p.h.root.removeFromParent(); p.bubble?.remove(); }
  crowd?.silence();
  const others = (S.characters || []).filter((c) => c !== npcChar).slice(0, 4);
  const solo = [];
  if (withLiftPerson && npcChar) {   // they brought you up: they wait near the lift
    const h = makeHuman(npcChar.look || {});
    h.root.position.set(RX + 1.5, 0, 7.4); h.root.rotation.y = -Math.PI / 2;
    roof.group.add(h.root);
    solo.push({ c: npcChar, h, home: { x: RX + 1.5, z: 7.4, yaw: -Math.PI / 2 }, solo: true });
  }
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  roofPeople = others.map((c, i) => {
    const spot = roof.pairSpots[Math.floor(i / 2)][i % 2];
    const h = makeHuman(c.look || {});
    h.root.position.set(spot.x, 0, spot.z); h.root.rotation.y = spot.yaw;
    roof.group.add(h.root);
    return { c, h, home: spot };
  });
  const pairs = roofPeople;
  roofPeople = [...pairs, ...solo];
  crowd = makeCrowd({
    people: pairs, container: UI.view, camera,
    getPlayer: () => player,
    canSpeak: () => area === "roof" && S.screen === "lift3d" && state !== "transit",
  });
}

// Rooftop background life: a waitress doing rounds with a tray, two guests relaxing in the lounge.
function buildRoofExtras() {
  waitress = makeHuman({ body: "female", skin: "#d7a17a", hair: "#1c1410", hair_style: "bun", suit: "#111827", trousers: "#111827", shirt: "#f8fafc", tie: "#7f1d1d", shoes: "#111" });
  waitress.state.tray = true;
  waitress.route = [[-6, -1], [-1, -6.4], [5.5, -4], [7.5, 2.2], [1.5, 3.2], [-4.5, 1.8]].map(([x, z]) => [RX + x, z]);
  waitress.i = 0; waitress.pause = 0;
  waitress.root.position.set(RX - 4.5, 0, 1.8); roof.group.add(waitress.root);
  const looks = [
    { body: "male", skin: "#a8714a", hair: "#120c0a", suit: "#7f1d1d", trousers: "#1f2937", shirt: "#f5f5f4", tie: null },
    { body: "female", skin: "#efc9a4", hair: "#6b3f1d", hair_style: "long", suit: "#0f766e", trousers: "#134e4a", shirt: "#fefce8", tie: null },
  ];
  loungeGuests = looks.map((lk, i) => {
    const h = makeHuman(lk); h.state.sitting = true;
    h.root.position.set(RX + 7.0 + i * 1.0, 0, 7.75); h.root.rotation.y = Math.PI + (i ? 0.35 : -0.35);
    roof.group.add(h.root); return h;
  });
  loungeGuests.next = 0;
}

function updateRoofExtras(dt, t) {
  const w = waitress;
  if (w.pause > 0) { w.pause -= dt; w.state.walking = false; }
  else if (w.walkToward(w.route[w.i][0], w.route[w.i][1], dt, 0.9)) { w.i = (w.i + 1) % w.route.length; w.pause = 2 + Math.random() * 2.5; }
  w.state.lookAt = Math.hypot(player.x - w.root.position.x, player.z - w.root.position.z) < 2.5 ? new THREE.Vector3(player.x, player.eye, player.z) : null;
  w.update(dt, t);
  // the two lounge guests take turns talking (silent, just body language)
  const [a, b] = loungeGuests;
  if (t > loungeGuests.next) { loungeGuests.speaker = loungeGuests.speaker === a ? b : a; loungeGuests.next = t + 2.5 + Math.random() * 3; }
  a.state.speaking = loungeGuests.speaker === a; b.state.speaking = loungeGuests.speaker === b;
  a.state.lookAt = b.head.getWorldPosition(new THREE.Vector3()); b.state.lookAt = a.head.getWorldPosition(new THREE.Vector3());
  a.update(dt, t); b.update(dt, t);
}

// ---- a short spoken line with a speech bubble (used for the lift ending and the bartender) ----
function say(human, text, gender = "female", ms = 4500) {
  sayInfo = { human, until: performance.now() + ms };
  UI.say.textContent = text;
  try {
    if (window.speechSynthesis) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
      const re = gender === "male" ? /Daniel|Alex|Aaron|Rishi|Fred|Male/i : /Samantha|Karen|Serena|Moira|Tessa|Female/i;
      u.voice = vs.find((v) => re.test(v.name)) || vs[0] || null; u.rate = 1.03;
      human.state.speaking = true;
      u.onend = u.onerror = () => { human.state.speaking = false; };
      speechSynthesis.speak(u);
    }
  } catch {}
}
function updateSay() {
  if (!sayInfo || performance.now() > sayInfo.until) { UI.say.style.display = "none"; if (sayInfo) sayInfo.human.state.speaking = false; sayInfo = null; return; }
  const v = sayInfo.human.head.getWorldPosition(new THREE.Vector3()); v.y += 0.45; v.project(camera);
  if (v.z > 1) { UI.say.style.display = "none"; return; }
  const r = UI.view.getBoundingClientRect();
  UI.say.style.display = "block";
  UI.say.style.left = `${(v.x * 0.5 + 0.5) * r.width}px`; UI.say.style.top = `${(-v.y * 0.5 + 0.5) * r.height}px`;
}

function nearBar() {
  if (area !== "roof") return false;
  const dx = (RX - 9.75) - player.x;
  if (dx > 0 || dx < -1.6 || player.z < -4.2 || player.z > 2.2) return false;
  return Math.cos(Math.atan2(-dx, 0) - player.yaw) > 0.5 || Math.cos(Math.PI / 2 - player.yaw) > 0.55;
}
function getDrink() {
  roof.bartender.turnToward(Math.atan2(player.x - roof.bartender.root.position.x, player.z - roof.bartender.root.position.z), 1);
  say(roof.bartender, ["Here you go — mulled wine!", "One festive spritz, coming up.", "Cheers! Enjoy the party."][Math.floor(Math.random() * 3)], "male", 3000);
  setTimeout(() => { drinkMesh.visible = true; }, 1100);
}

// ---------------- movement + collisions ----------------
function collides(x, z) {
  if (area === "roof") {
    if (z > ROOF.maxZ - PLAYER_R) {   // the rooftop lift car
      if (Math.abs(x - RX) > CAR.w / 2 - PLAYER_R || z > roof.carZ + CAR.d / 2 - PLAYER_R) return true;
      const doorway = Math.abs(x - RX) < 0.6 - PLAYER_R * 0.6 && roof.liftDoors.open > 0.8;
      return z < 9.9 && !doorway;
    }
    if (x < ROOF.minX + PLAYER_R || x > ROOF.maxX - PLAYER_R || z < ROOF.minZ + PLAYER_R) return true;
    for (const p of roofPeople) if (Math.hypot(x - p.h.root.position.x, z - p.h.root.position.z) < 0.5) return true;
    for (const c of colliders) {
      if (!c.id.startsWith("roof:")) continue;
      if (x > c.minX - PLAYER_R && x < c.maxX + PLAYER_R && z > c.minZ - PLAYER_R && z < c.maxZ + PLAYER_R) return true;
    }
    return false;
  }
  if (x < LOBBY.minX + PLAYER_R || x > LOBBY.maxX - PLAYER_R || z > LOBBY.maxZ - PLAYER_R) return true;
  const inDoor = (id, cx) => Math.abs(x - cx) < DOOR_W / 2 - PLAYER_R * 0.6 && doors[id].open > 0.8;
  if (z < LOBBY.minZ + PLAYER_R && z > LOBBY.minZ - 0.4 && !inDoor("A", LIFT_A) && !inDoor("B", LIFT_B)) return true;
  if (z < LOBBY.minZ - 0.3) { // inside a car
    const cx = x < 0 ? LIFT_A : LIFT_B;
    const backZ = LOBBY.minZ - 0.3 - CAR.d;
    if (Math.abs(x - cx) > CAR.w / 2 - PLAYER_R || z < backZ + PLAYER_R) return true;
    if (cx === LIFT_A && npc && Math.hypot(x - npc.root.position.x, z - npc.root.position.z) < 0.55) return true;
  }
  for (const c of colliders) {
    if (c.id.startsWith("north") || c.id.startsWith("car") || c.id.startsWith("roof:")) continue;
    if (x > c.minX - PLAYER_R && x < c.maxX + PLAYER_R && z > c.minZ - PLAYER_R && z < c.maxZ + PLAYER_R) return true;
  }
  return false;
}

function movePlayer(dt) {
  if (!WALKABLE.includes(state)) return;
  let f = 0, s = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) f += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) f -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) s += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) s -= 1;
  if (f || s) {
    const len = Math.hypot(f, s), sp = SPEED * dt / len;
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    const dx = (-sin * f + cos * s) * sp, dz = (-cos * f - sin * s) * sp;
    if (!collides(player.x + dx, player.z)) player.x += dx;
    if (!collides(player.x, player.z + dz)) player.z += dz;
    player.bob += dt * 9;
  } else player.bob *= 0.9;
  if (state === "open" && player.z < LOBBY.minZ - 0.45 && Math.abs(player.x - LIFT_A) < CAR.w / 2) board();
  if (state === "openB" && player.z < LOBBY.minZ - 0.45 && Math.abs(player.x - LIFT_B) < CAR.w / 2) boardB();
}

// ---------------- what you're aiming at ----------------
function aimAt(objects, maxDist) {
  raycaster.setFromCamera({ x: 0, y: 0 }, camera);
  const hit = raycaster.intersectObjects(objects, false)[0];
  return hit && hit.distance <= maxDist ? hit.object : null;
}

function nearestGuest() {
  let best = null, bestD = Infinity;
  for (const p of roofPeople) {
    const dx = p.h.root.position.x - player.x, dz = p.h.root.position.z - player.z, d = Math.hypot(dx, dz);
    const facing = Math.cos(Math.atan2(-dx, -dz) - player.yaw);
    if (d < 2.4 && facing > 0.55 && d < bestD) { best = p; bestD = d; }
  }
  return best;
}

function interact() {
  if (state === "lobby" && hovered === "A") return callLift("A");
  if (state === "lobby" && hovered === "B") return callLift("B");
  if (state === "roam" && hovered === "down") return callRoofLift();
  if (state === "roam" && nearBar()) return getDrink();
  if (state === "roam") { const g = nearestGuest(); if (g) openRoofPanel(g); }
}

// ---------------- lifts ----------------
function callLift(id) {
  state = id === "A" ? "calling" : "callingB"; callT = 0; curFloor = id === "A" ? 12 : 5;
  buttons[id].mesh.material.color.set("#fde68a"); buttons[id].mesh.material.emissive.set("#f59e0b");
  hint("The lift is on its way…");
}
function openDoors(id) { doors[id].target = 1; }
function closeDoors(id) { doors[id].target = 0; }
function resetButton(id) { buttons[id].mesh.material.color.set("#e5e7eb"); buttons[id].mesh.material.emissive.set("#000000"); }

function board() {
  state = "boarding"; boardT = 0;
  closeDoors("A");
  document.exitPointerLock?.();
  focus = npc; focusChar = npcChar;
  glanceUntil = performance.now() + 3500;   // they look up at you, then back at the phone
  hint("");
}

function boardB() {
  state = "ridingB"; rideT = 0; curFloor = 0;
  closeDoors("B"); hint(""); resetButton("B");
}

function fade(text, mid, total = 1800) {
  const el = UI.fade; el.textContent = text || ""; el.classList.add("on");
  setTimeout(() => { try { mid?.(); } catch (e) { console.warn(e); } }, total * 0.45);
  setTimeout(() => el.classList.remove("on"), total * 0.7);
}

function showTitle(text) {
  UI.title.textContent = text;
  UI.title.classList.remove("show"); void UI.title.offsetWidth; UI.title.classList.add("show");
}

/** Put the player in the rooftop lift car (doors closed), keeping their position/view inside the car. */
function placeInRoofCar(dx = 0, dz = 0.2, yawOffset = Math.PI) {
  setArea("roof");
  player.x = RX - dx; player.z = roof.carZ - dz; player.eye = EYE;
  player.yaw = Math.round((player.yaw + yawOffset) / (Math.PI / 2)) === 0 ? 0 : player.yaw + yawOffset;
  if (yawOffset) player.yaw = 0;   // arriving by lift: you end up facing the doors
  roof.liftDoors.open = 0; roof.liftDoors.target = 0; setDisplay("inR", "R", "");
}

/** Doors open onto the party. */
function openOntoRoof(withLiftPerson) {
  setupRoofPeople(withLiftPerson);
  ding(); roof.liftDoors.target = 1;
  showTitle("Networking Event");
  state = "roofArrive"; openT = 0;
}

// test helper / quick jump: straight into the rooftop lift with the doors opening
function arriveRooftop() { player.yaw = 0; placeInRoofCar(0, 0.2, 0); openOntoRoof(false); }

function callRoofLift() {
  state = "roofCalling"; callT = 0;
  roof.liftButton.material.emissive.set("#f59e0b");
  hint("The lift is on its way…");
}

function arriveLobbyByLift() {
  crowd?.silence();
  const dx = player.x - RX, dz = player.z - roof.carZ;
  setArea("lobby");
  if (outcome || lastPitchId && npc && !npc.root.visible) {   // the pitch person has left the lift: a new person takes their place
    outcome = null; chooseNpc();
    doors.A.open = doors.A.target = 0; setDisplay("A", "12", ""); setDisplay("in", "G", ""); resetButton("A");
  }
  player.x = LIFT_B - dx; player.z = CZ_B - dz; player.yaw = Math.PI;   // facing the lobby doors
  doors.B.open = 0; doors.B.target = 1; ding(); setDisplay("B", "G", ""); setDisplay("inB", "G", "");
  lobbyGroup.visible = true; floorGroup.visible = false;
  state = "lobbyArrive";
}

/** After the elevator pitch: go up to the party (with or without the person you pitched to). */
function enterRoofFromPitch(withLiftPerson) {
  state = "transit"; UI.choice.classList.add("hidden");
  fade(withLiftPerson ? `You follow ${firstName(npcChar)} up to the rooftop…` : "Heading up to the rooftop…", () => {
    doors.A.open = doors.A.target = 0; lobbyGroup.visible = true; floorGroup.visible = false;
    if (cityGroup) cityGroup.position.y = 0;
    player.yaw = 0; placeInRoofCar(0, 0.2, 0);
    openOntoRoof(withLiftPerson);
    if (lastPitchId) showToast();
  }, 2000);
}

function showToast() {
  UI.toast.classList.remove("hidden");
  clearTimeout(showToast.t); showToast.t = setTimeout(() => UI.toast.classList.add("hidden"), 12000);
}

// ---------------- conversation panels ----------------
function showPanel(c, vibe, onStart, closable) {
  const p = c.profile;
  UI.who.textContent = p.full_name;
  UI.whoTitle.textContent = `${p.current_title} · ${p.current_company}`;
  UI.avatar.textContent = initials(p.full_name);
  UI.avatar.style.cssText = `background:${c.color}22;color:${c.color}`;
  UI.vibe.textContent = vibe;
  UI.close.classList.toggle("hidden", !closable);
  UI.start.disabled = false; UI.msg.textContent = "";
  let channel = "text";   // text first for now (voice is one click away once the ElevenLabs key is added)
  const paint = () => {
    UI.channelBtns.forEach((b) => b.classList.toggle("sel", b.dataset.v === channel));
    UI.note.textContent = channel === "voice" ? (S.status.voice_ready ? "Headphones recommended. It's your move." : "Voice needs the ElevenLabs key — use text for now.") : "Type what you'd say (they'll answer out loud). It's your move." + (S.status.mock_mode ? " Offline mode: replies are placeholders until a Claude key is added." : "");
  };
  UI.channelBtns.forEach((b) => (b.onclick = () => { channel = b.dataset.v === "voice" && !S.status.voice_ready ? "text" : b.dataset.v; paint(); }));
  paint();
  UI.start.onclick = async () => {
    UI.start.disabled = true;
    UI.panel.classList.add("hidden");
    try { await onStart(channel); }
    catch (e) { UI.panel.classList.remove("hidden"); UI.msg.textContent = e.message; UI.start.disabled = false; }
  };
  UI.panel.classList.remove("hidden");
}

function showStartPanel() {
  state = "ready";
  showPanel(npcChar, "You recognise them. They glance up from their phone… then back down. You have until their floor — it's your move.", async (channel) => {
    state = "riding"; lastUserAt = performance.now();
    try {
      await startConversation({ profile: npcChar.profile, personality: npcChar.personality, mode: "lift", channel,
        voice_id: voiceFor(npcChar, (S.characters || []).indexOf(npcChar)), origin: "lift3d", npcId: npcChar.id, view: "3d", gender: npcChar.look?.body || npcChar.voice_hint?.gender });
    } catch (e) { state = "ready"; throw e; }
  }, false);
}

function openRoofPanel(guest) {
  state = "roofReady";
  focus = guest.h; focusChar = guest.c; cafeDone = false; cafePending = 0;
  document.exitPointerLock?.();
  showPanel(guest.c, "They stop mid-conversation and turn to you. Nobody will tell you how long they have — read the room.", async (channel) => {
    state = "talking"; lastUserAt = performance.now();
    crowd?.silence();
    try {
      await startConversation({ profile: { ...guest.c.profile, said_tonight: guest.c.ambient_lines || [] }, personality: guest.c.personality, mode: "event", channel,
        voice_id: voiceFor(guest.c, (S.characters || []).indexOf(guest.c)), origin: "lift3d", npcId: guest.c.id, view: "3d", gender: guest.c.look?.body || guest.c.voice_hint?.gender });
    } catch (e) { state = "roofReady"; throw e; }
  }, true);
}

/** Turn/tilt your head. Positive dx = look right, positive dy = look down. */
function applyLook(dx, dy) {
  if (WALKABLE.includes(state) && S.screen === "lift3d") {
    player.yaw -= dx;
    player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - dy));
  } else {  // in a conversation: an offset on top of looking at the person
    look.yaw = Math.max(-2.8, Math.min(2.8, look.yaw - dx));
    look.pitch = Math.max(-0.9, Math.min(0.9, look.pitch - dy));
    look.lastInput = performance.now();
  }
}

function hint(text) { UI.hint.textContent = text; UI.hint.classList.toggle("hidden", !text || phone.open); }
const tips = (text) => (performance.now() - enterAt < 5000 && !document.pointerLockElement ? text : "");

// ---------------- coffee chat: move to the café corner ----------------
function goToCafe() {
  cafeDone = true;
  fade("You head to the café corner together ☕", () => {
    const c = roof.cafe;
    focus.root.position.set(c.npc.x, 0, c.npc.z); focus.root.rotation.y = c.npc.yaw;
    focus.state.sitting = true; focus.state.phoneOut = false; focus.state.walking = false;
    Object.assign(player, { x: c.player.x, z: c.player.z, yaw: c.player.yaw, pitch: 0, eye: SEATED_EYE });
  }, 2200);
}

// ---------------- per-frame update ----------------
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  if (!visible()) { if (phone.open) togglePhone(false); crowd?.silence(); return; }
  movePlayer(dt);
  updateDecor(t);
  const now = performance.now();

  for (const d of [...Object.values(doors), roof.liftDoors]) {
    d.open += Math.sign(d.target - d.open) * Math.min(Math.abs(d.target - d.open), dt * 0.9);
    const off = d.open * (d === roof.liftDoors ? 0.58 : DOOR_W / 2 - 0.02);
    const half = d === roof.liftDoors ? 0.3 : DOOR_W / 4;
    d.l.position.x = d.cx - half - off; d.r.position.x = d.cx + half + off;
  }

  // ---- lobby / lifts ----
  if (state === "lobby") {
    hovered = null;
    const hit = aimAt([buttons.A.hit, buttons.B.hit], 2.6);
    if (hit === buttons.A.hit) hovered = "A"; else if (hit === buttons.B.hit) hovered = "B";
    hint(hovered === "A" ? "E  ·  Elevator pitch" : hovered === "B" ? "E  ·  Networking session" : tips("Swipe with two fingers (or drag) to look · WASD to walk"));
    buttons.A.mesh.material.emissive.set(hovered === "A" ? "#3730a3" : "#000000");
    buttons.B.mesh.material.emissive.set(hovered === "B" ? "#3730a3" : "#000000");
  } else if (state === "calling" || state === "callingB") {
    const id = state === "calling" ? "A" : "B", from = id === "A" ? 12 : 5;
    callT += dt;
    const f = Math.max(0, from - Math.floor(callT / 0.35));
    if (f !== curFloor) { curFloor = f; setDisplay(id, f === 0 ? "G" : f, "▼"); }
    if (f === 0 && callT > from * 0.35 + 0.4) {
      state = id === "A" ? "open" : "openB"; ding(); openDoors(id); setDisplay(id, "G", "▲"); resetButton(id);
      hint(id === "A" ? "Step into the lift" : "Step into the lift — rooftop party");
    }
  } else if (state === "boarding") {
    boardT += dt;
    if (boardT > 1.6) showStartPanel();
  } else if (state === "ridingB") {
    rideT += dt;
    turnToFace(Math.PI, dt);                              // turn round to face the doors, like people do in a lift
    if (rideT > 1.4) { const f = Math.min(40, Math.floor((rideT - 1.4) * 11)); if (f !== curFloor) { curFloor = f; setDisplay("inB", f >= 40 ? "R" : f || "G", "▲"); } }
    camera.position.y += Math.sin(t * 9) * 0.0015;
    if (rideT > 5.4) {
      const dx = player.x - LIFT_B, dz = player.z - CZ_B;
      placeInRoofCar(dx, dz, Math.PI);
      openOntoRoof(false);
    }
  } else if (state === "lobbyArrive") {
    if (player.z > LOBBY.minZ + 0.7 && doors.B.target === 1) { closeDoors("B"); state = "lobby"; }
  } else if (state === "riding" && S.screen === "live" && !S.ended) {
    const el = (Date.now() - S.startedAt) / 1000;
    const f = Math.min(targetFloor, 1 + Math.floor((el / RIDE_S) * (targetFloor - 1)));
    if (f !== curFloor) { curFloor = f; setDisplay("in", f, "▲"); UI.floor.textContent = `▲ ${f}`; }
    UI.floor.classList.remove("hidden");
    if (cityGroup) cityGroup.position.y = -Math.min(1, el / RIDE_S) * (targetFloor - 1) * FLOOR_H;
    if (el >= RIDE_S) arrive();
  } else if (state === "arriving") {
    arriveT += dt;
    if (arriveT > 1.2 && doors.A.target === 0) { ding(); openDoors("A"); lobbyGroup.visible = false; floorGroup.visible = true; setFloorSign(npcChar.profile.current_company, targetFloor); }
    const g = npcChar.look?.body || npcChar.voice_hint?.gender;
    const Z = LOBBY.minZ;
    if (arriveT > 2.2) {
      // decided as they step out, so the final interest from the saved session is in
      if (outcome === null) outcome = (S.interest ?? 5) >= 7 ? "follow" : "leave";
      if (outcome === "follow") {
        // steps out, turns, waves you along: "follow me up to the rooftop"
        const route = [[LIFT_A + 0.5, Z - 0.9], [LIFT_A + 0.45, Z + 0.15], [LIFT_A + 0.95, Z + 0.55]];
        if (npc.routeI < route.length) { npc.state.phoneOut = false; if (npc.walkToward(route[npc.routeI][0], route[npc.routeI][1], dt, 1.0)) npc.routeI++; }
        else {
          npc.turnToward(Math.atan2(player.x - npc.root.position.x, player.z - npc.root.position.z), dt);
          npc.state.lookAt = new THREE.Vector3(player.x, player.eye, player.z); npc.state.wave = true;
          if (!npc.said) { npc.said = true; npc.saidAt = arriveT; say(npc, "You know what — come with me. There's a networking thing up on the rooftop tonight.", g, 5500); }
          if (arriveT - npc.saidAt > 5.5) enterRoofFromPitch(true);
        }
      } else {
        // polite exit into their office; you don't follow
        if (!npc.said) { npc.said = true; say(npc, "Right, this is me. I've got to run — good luck!", g, 3500); }
        const route = [[LIFT_A + 0.5, Z - 0.9], [LIFT_A + 0.45, Z + 0.35], [3.2, -3.1], [3.2, -2.2]];
        if (npc.routeI < route.length) { npc.state.phoneOut = npc.routeI >= 2; if (npc.walkToward(route[npc.routeI][0], route[npc.routeI][1], dt, 1.25)) npc.routeI++; }
        else if (npc.root.visible) { npc.root.visible = false; UI.choice.classList.remove("hidden"); }
      }
    }
  }

  // ---- rooftop ----
  if (area === "roof") {
    roof.update(dt, t);
    updateRoofExtras(dt, t);
    if (state === "roofArrive") {
      openT += dt;
      if (player.z < ROOF.maxZ - 0.25) { roof.liftDoors.target = 0; state = "roam"; }
      else hint(openT > 1 ? "Step out onto the rooftop" : "");
    } else if (state === "roofCalling") {
      callT += dt;
      if (callT > 1.6 && roof.liftDoors.target === 0) { ding(); roof.liftDoors.target = 1; roof.liftButton.material.emissive.set("#000000"); state = "roofOpen"; openT = 0; hint("Step into the lift to go back down"); }
    } else if (state === "roofOpen") {
      openT += dt;
      if (player.z > 9.95) { roof.liftDoors.target = 0; state = "ridingDown"; rideT = 0; hint(""); }
      else if (openT > 10 && player.z < ROOF.maxZ - 1.2) { roof.liftDoors.target = 0; state = "roam"; }
    } else if (state === "ridingDown") {
      rideT += dt;
      turnToFace(0, dt);
      if (rideT > 1.4) { const f = Math.max(0, 40 - Math.floor((rideT - 1.4) * 11)); setDisplay("inR", f === 0 ? "G" : f, "▼"); }
      camera.position.y += Math.sin(t * 9) * 0.0015;
      if (rideT > 5.4) arriveLobbyByLift();
    }
    if (state === "roam") {
      hovered = aimAt([roof.liftButtonHit], 2.4) ? "down" : null;
      roof.liftButton.material.emissive.set(hovered === "down" ? "#3730a3" : "#000000");
      const g = hovered ? null : nearestGuest();
      const bar = !hovered && !g && nearBar();
      hint(hovered ? "E  ·  Back to the lobby" : g ? `E  ·  Talk to ${firstName(g.c)}` : bar ? "E  ·  Get a drink" : tips("Walk up to someone to talk · swipe or drag to look"));
    } else if (state === "talking" && S.screen === "live" && !S.ended) {
      const el = Math.floor((Date.now() - S.startedAt) / 1000);
      UI.floor.textContent = `⏱ ${String(Math.floor(el / 60)).padStart(2, "0")}:${String(el % 60).padStart(2, "0")}`;
      UI.floor.classList.remove("hidden");
      if (cafePending && !cafeDone && now - cafePending > 1400 && !S.aiSpeaking && !window.speechSynthesis?.speaking) goToCafe();
    }
    crowd?.update(dt, { talkingTo: (state === "talking" || state === "roofReady") ? roofPeople.find((p) => p.h === focus) : null, hidden: S.screen !== "lift3d" });
    roof.bartender.update(dt, t);
    for (const p of roofPeople) {
      if (p.solo && p.h !== focus) p.h.state.lookAt = Math.hypot(player.x - p.h.root.position.x, player.z - p.h.root.position.z) < 5 ? new THREE.Vector3(player.x, player.eye, player.z) : null;
      if (p.h !== focus || !(state === "talking" || state === "roofReady")) p.h.update(dt, t);
    }
  }

  // ---- the person you're talking to: Façade-style body language (no facial emotion yet) ----
  const convo = (area === "lobby" && npc && ["boarding", "ready", "riding", "done"].includes(state)) || (area === "roof" && focus && (state === "roofReady" || state === "talking"));
  if (area === "lobby" && npc && state !== "arriving" && !convo) { npc.state.phoneOut = true; npc.state.lookAt = null; npc.state.speaking = false; npc.update(dt, t); }
  if (area === "lobby" && npc && state === "arriving") npc.update(dt, t);
  if (convo) {
    const f = area === "lobby" ? npc : focus;
    const eye = new THREE.Vector3(player.x, player.eye, player.z);
    const talking = S.screen === "live" && S.view === "3d" && !S.ended;
    const speaking = talking && (S.aiSpeaking || now < textSpeakUntil);
    const listening = talking && (S.userSpeaking || now - lastUserAt < 2500);
    f.state.speaking = speaking;
    const bored = (S.interest ?? 4) <= 4 && !speaking && !listening && now - lastUserAt > 6000;
    const engaged = speaking || listening || (talking && (S.interest ?? 4) >= 5);
    if (area === "lobby") {
      f.state.phoneOut = !engaged && (bored || !talking) && now > glanceUntil;
      f.state.lookAt = (engaged || now < glanceUntil || !f.state.phoneOut) ? eye : null;
      if (talking && engaged) f.turnToward(Math.atan2(player.x - f.root.position.x, player.z - f.root.position.z) * 0.6 + -0.35 * 0.4, dt);
    } else if (f.leaving) {
      f.state.sitting = false; f.state.speaking = false; f.state.lookAt = null; f.state.phoneOut = true;
      f.walkToward(RX - 9.2, -4.6, dt, 1.2);  // heads off to the bar
    } else {
      f.state.phoneOut = talking && bored && !f.state.sitting;   // only drifts to the phone once you're actually talking
      f.state.lookAt = f.state.phoneOut ? null : eye;
      if (!f.state.sitting) f.turnToward(Math.atan2(player.x - f.root.position.x, player.z - f.root.position.z), dt);
    }
    f.update(dt, t);
  }

  // ---- lobby life ----
  if (area === "lobby" && lobbyGroup.visible) {
    receptionist.state.lookAt = Math.hypot(player.x - 7, player.z - 0.5) < 4 ? new THREE.Vector3(player.x, EYE, player.z) : null;
    receptionist.update(dt, t);
    for (const w of walkers) {
      if (w.pause > 0) { w.pause -= dt; w.h.state.walking = false; }
      else if (w.h.walkToward(w.path[w.i][0], w.path[w.i][1], dt, 1.15)) { w.i = (w.i + 1) % w.path.length; w.pause = 1 + Math.random() * 2; }
      w.h.update(dt, t);
    }
    lobbySnow.update(dt);
  }

  updateSay();

  // ---- camera ----
  const seated = player.eye < EYE - 0.1;
  camera.position.y = player.eye + (seated ? 0 : Math.sin(player.bob) * 0.035) + (state === "riding" ? Math.sin(t * 7) * 0.002 : 0);
  camera.position.x = player.x; camera.position.z = player.z;
  const faceTarget = convo ? (area === "lobby" ? npc : focus) : null;
  if (faceTarget && !(faceTarget.leaving)) {
    faceTarget.head.getWorldPosition(camLook); camLook.y += 0.05;
    const yaw = Math.atan2(-(camLook.x - player.x), -(camLook.z - player.z));
    const pitch = Math.atan2(camLook.y - player.eye, Math.hypot(camLook.x - player.x, camLook.z - player.z));
    player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * Math.min(1, dt * 2);
    player.pitch += (pitch - player.pitch) * Math.min(1, dt * 2);
  }
  if (now - look.lastInput > 2500) { const k = Math.min(1, dt * 1.5); look.yaw -= look.yaw * k; look.pitch -= look.pitch * k; }
  camera.rotation.set(player.pitch + look.pitch + Math.sin(t * 0.7) * 0.003, player.yaw + look.yaw + Math.sin(t * 0.5) * 0.004, 0);
  renderer.render(scene, camera);
}

function turnToFace(yaw, dt) {
  player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * Math.min(1, dt * 4);
  player.pitch += (-0.02 - player.pitch) * Math.min(1, dt * 4);
}

function arrive() {
  state = "arriving"; arriveT = 0; outcome = null; npc.said = false; npc.routeI = 0;
  setDisplay("in", targetFloor, "");
  hint("");
  lastPitchId = S.session?.session_id || null;
  // the conversation ends here; the report is saved and the 3D view goes full screen for the ending
  if (!S.ended) finish("lift_arrived", { quiet: true });
}

// ---------------- mounting + sizing ----------------
function mount(parent) {
  if (renderer.domElement.parentElement !== parent) { parent.prepend(renderer.domElement); crowd?.moveBubblesTo(parent); }
  resize();
}
function resize() {
  const p = renderer.domElement.parentElement; if (!p) return;
  const w = p.clientWidth, h = p.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
  camera.aspect = w / h; camera.updateProjectionMatrix();
}

/** Full reset to the lobby entrance (Restart button, or after the elevator pitch). */
function reset() {
  setArea("lobby");
  state = "lobby"; Object.assign(player, { x: 0, z: 5.5, yaw: 0, pitch: -0.02, eye: EYE });
  doors.A.open = doors.A.target = 0; doors.B.open = doors.B.target = 0;
  curFloor = 12; setDisplay("A", "12", ""); setDisplay("B", "5", ""); setDisplay("in", "G", ""); setDisplay("inB", "G", "");
  lobbyGroup.visible = true; floorGroup.visible = false;
  if (cityGroup) cityGroup.position.y = 0;
  look.yaw = look.pitch = 0; focus = null; focusChar = null; outcome = null;
  UI.panel.classList.add("hidden"); UI.floor.classList.add("hidden"); UI.choice.classList.add("hidden"); UI.toast.classList.add("hidden");
  roof.liftDoors.open = roof.liftDoors.target = 0;
  togglePhone(false); crowd?.silence();
  chooseNpc();
}

/** Back on the rooftop after a conversation's report. */
function backToRoof() {
  setArea("roof");
  if (focus) {
    const p = roofPeople.find((x) => x.h === focus);
    focus.state.sitting = false; focus.leaving = false; focus.state.speaking = false; focus.state.phoneOut = false;
    if (p) { focus.root.position.set(p.home.x, 0, p.home.z); focus.root.rotation.y = p.home.yaw; }
  }
  if (player.eye < EYE) { player.eye = EYE; player.x = roof.cafe.player.x + 0.6; }
  focus = null; focusChar = null; cafeDone = false; cafePending = 0;
  state = "roam"; UI.panel.classList.add("hidden"); UI.floor.classList.add("hidden");
}

// ---------------- input ----------------
function onKey(e, down) {
  if (S.screen !== "lift3d") return;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  if (down) keys.add(e.code); else keys.delete(e.code);
  if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (down && e.code === "KeyE") interact();
}

// ---------------- the in-game phone: "Who's in the office today" ----------------
const phone = { open: false, built: false, faces: {} };

function renderPortraits() {
  const size = 160;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight("#ffffff", "#c7cbd3", 1.4));
  const key = new THREE.DirectionalLight("#fff7ed", 1.5); key.position.set(0.7, 2.4, 2); sc.add(key);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.05, 10);
  const hp = new THREE.Vector3();
  for (const c of S.characters || []) {
    const h = makeHuman(c.look || {}); sc.add(h.root);
    for (let i = 0; i < 8; i++) h.update(0.1, 0);
    h.root.updateMatrixWorld(true); h.head.getWorldPosition(hp);
    cam.position.set(0.14, hp.y + 0.13, 0.9); cam.lookAt(0, hp.y + 0.08, 0);
    sc.background = new THREE.Color(c.color || "#94a3b8").lerp(new THREE.Color("#ffffff"), 0.72);
    r.render(sc, cam);
    phone.faces[c.id] = r.domElement.toDataURL("image/png");
    sc.remove(h.root);
  }
  r.dispose(); r.forceContextLoss?.();
}

function buildPhoneList() {
  $("phoneList").innerHTML = (S.characters || []).map((c) => {
    const p = c.profile, edu = (p.education || [])[0];
    const face = phone.faces[c.id]
      ? `<img class="pcard-face" src="${phone.faces[c.id]}" alt="${esc(p.full_name)}" />`
      : `<div class="pcard-face">${esc(initials(p.full_name))}</div>`;
    return `<div class="pcard">
      <div class="pcard-top">${face}
        <div><div class="pcard-name">${esc(p.full_name)}</div><div class="pcard-role">${esc(p.current_title)}<br>${esc(p.current_company)}</div></div>
        <span class="pcard-here">● In today</span>
      </div>
      <div class="pcard-row"><span class="ic">🎓</span><span>${edu ? esc([edu.degree, edu.institution].filter(Boolean).join(", ")) : "Not listed"}</span></div>
      <div class="pcard-row"><span class="ic">🎯</span><div class="pcard-tags">${(p.hobbies || []).map((h) => `<span class="pcard-tag">${esc(h)}</span>`).join("") || "Not listed"}</div></div>
    </div>`;
  }).join("");
}

function togglePhone(force) {
  const want = force ?? !phone.open;
  if (want === phone.open || (want && !visible())) return;
  phone.open = want;
  if (want) {
    if (!phone.built) { try { renderPortraits(); } catch (e) { console.warn("portraits:", e); } buildPhoneList(); phone.built = true; }
    if (document.pointerLockElement) document.exitPointerLock();
    $("phoneTime").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    $("phoneList").scrollTop = 0;
  }
  $("phone").classList.toggle("open", want);
  $("phone").setAttribute("aria-hidden", String(!want));
  if (S.screen === "live" && S.session && !S.ended) logEvent(want ? "user_checked_phone" : "user_put_phone_away", "user");
}

// ---------------- public API ----------------
window.Lift3D = {
  enter() {
    if (!started) {
      started = true;
      Object.assign(UI, {
        view: $("lift3dView"), hint: $("l3Hint"), panel: $("l3Panel"), who: $("l3Name"), whoTitle: $("l3Title"), avatar: $("l3Avatar"),
        start: $("l3Start"), msg: $("l3Msg"), note: $("l3Note"), floor: $("l3Floor"), vibe: $("l3Vibe"), close: $("l3Close"), fade: $("fade3d"),
        title: $("title3d"), say: $("say3d"), choice: $("l3Choice"), toast: $("toast3d"), hud: document.querySelector("#lift3d .hud"),
        channelBtns: [...document.querySelectorAll("#l3Channel button")],
      });
      build();
      new ResizeObserver(resize).observe($("lift3dView"));
      new ResizeObserver(resize).observe($("stage3d"));
      const cvs = renderer.domElement;
      cvs.addEventListener("wheel", (e) => {
        if (!visible() || e.ctrlKey) return;
        e.preventDefault();
        const k = e.deltaMode === 1 ? 0.05 : 0.0025;
        applyLook(-e.deltaX * k, -e.deltaY * k);
      }, { passive: false });
      let drag = null;
      cvs.addEventListener("pointerdown", (e) => { if (visible() && document.pointerLockElement !== cvs) drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
      window.addEventListener("pointermove", (e) => {
        if (document.pointerLockElement === cvs) return;
        if (!drag || !(e.buttons & 1)) { drag = null; return; }
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
        applyLook(dx * 0.004, dy * 0.004);
      });
      window.addEventListener("pointerup", () => {
        const wasClick = drag && drag.moved < 4;
        drag = null;
        if (wasClick && S.screen === "lift3d" && WALKABLE.includes(state)) { try { cvs.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
      });
      document.addEventListener("mousemove", (e) => {
        if (document.pointerLockElement !== cvs) return;
        applyLook(e.movementX * 0.0022, e.movementY * 0.0022);
      });
      document.addEventListener("keydown", (e) => onKey(e, true));
      document.addEventListener("keyup", (e) => onKey(e, false));
      $("l3Back").onclick = () => reset();
      $("l3Up").onclick = () => enterRoofFromPitch(false);
      $("l3Report").onclick = () => { state = "done"; UI.choice.classList.add("hidden"); openReport(lastPitchId, { backTo: "lift3d" }); };
      $("toastReport").onclick = () => { UI.toast.classList.add("hidden"); openReport(lastPitchId, { backTo: "lift3d" }); };
      $("phoneBtn").onclick = () => togglePhone();
      $("phoneBtnLive").onclick = () => togglePhone();
      UI.close.onclick = () => { UI.panel.classList.add("hidden"); if (state === "roofReady") { state = "roam"; focus = null; } };
      document.addEventListener("keydown", (e) => {
        if (e.code !== "KeyX" && !(e.code === "Escape" && phone.open)) return;
        if (!visible() || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
        e.preventDefault();
        togglePhone(e.code === "Escape" ? false : undefined);
      });
      reset();
      tick();
    } else if (S.ended && area === "roof" && (state === "talking" || state === "roofReady")) backToRoof();
    else if (state === "done" || (S.ended && area === "lobby" && ["riding", "ready"].includes(state))) reset();
    mount(UI.view);
    // movement tips: visible for 5 seconds, then fade away
    enterAt = performance.now();
    UI.hud.classList.remove("faded"); clearTimeout(hudTimer); hudTimer = setTimeout(() => UI.hud.classList.add("faded"), 5000);
  },
  resume() { if (renderer) mount(UI.view); },
  mountInLive() { if (renderer) { mount($("stage3d")); UI.floor.textContent = area === "roof" ? "⏱ 00:00" : `▲ ${curFloor}`; } },
  leave() { keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); togglePhone(false); crowd?.silence(); },
  togglePhone,
  onCaption(role, text) {
    if (role === "user") lastUserAt = performance.now();
    else if (S.channel === "text" && !document.getElementById("readAloud")?.checked) textSpeakUntil = performance.now() + Math.min(9000, 700 + text.split(/\s+/).length * 330);
  },
  onUserSpeech() { lastUserAt = performance.now(); },
  onCoffeeAccepted() { if (area === "roof" && !cafeDone && !cafePending) cafePending = performance.now(); },
  onLeave() { if (area === "roof" && focus) focus.leaving = true; },
  // test helpers (used for automated checks; harmless in normal use)
  _look: (dx, dy) => applyLook(dx, dy),
  _phone: () => ({ open: phone.open, faces: Object.keys(phone.faces).length }),
  _city: () => cityGroup?.position.y,
  _crowd: () => crowd?.debug(),
  _goRoof: () => arriveRooftop(),
  _debug: () => ({ state, area, hovered, look: { ...look }, player: { ...player }, doorA: doors.A?.open, doorB: doors.B?.open, npc: npcChar?.id, floor: curFloor, target: targetFloor,
    roof: roofPeople.map((p) => p.c.id), focus: focusChar?.id, sitting: focus?.state.sitting,
    phone: npc?.state.phoneOut, speaking: npc?.state.speaking, lookAt: !!npc?.state.lookAt, holdDoor: npc?.state.holdDoor }),
  _teleport: (x, z, yaw = 0, pitch = 0) => { player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; },
  _press: (code, ms = 300) => { keys.add(code); setTimeout(() => keys.delete(code), ms); if (code === "KeyE") interact(); },
};
