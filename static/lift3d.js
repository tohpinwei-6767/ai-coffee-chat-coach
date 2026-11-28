/* 3D world — first-person Christmas office lobby, two lifts, and a rooftop party (Three.js).
 *
 * LEFT lift  = Elevator Pitch: someone is inside on their phone; you speak first; the 2-minute
 *              ride is the pitch; at their floor they hold the door (impressed) or leave → report.
 * RIGHT lift = Networking session: a glass express lift up through the clouds to "Skyline Networking Night",
 *              a rooftop party: one guest alone at the bar, a pair at a standing table, three on the sofas.
 *              Walk up to someone, face them and just talk (no E, no chat box; subtitles only). Bar: E for a drink, E to sip, E to put it down; E on a stool to sit. How long they stay depends
 *              on their personality and interest; ask for a coffee chat and (if they agree) you both
 *              move to the café corner. When they need to go, they say goodbye → report.
 *
 * Everything is drawn from simple shapes; no downloaded models or textures.
 */
import * as THREE from "three";
import { makeHuman } from "./humans3d.js";
import { makeAvatar, preloadAvatars } from "./avatar3d.js";
const personFor = (c) => (c?.avatar ? makeAvatar(c.avatar) : makeHuman(c?.look || {}));   // realistic avatar if the character has one
import { christmasTree, wreath, garland, hangingBauble, updateDecor, duskSky, addSway } from "./decor3d.js";
import { makeMusic } from "./music3d.js";
import { photo, setAnisotropy, texturesSettled, texturesProgress } from "./textures3d.js";
import { swapIn, place, modelsSettled, modelsProgress } from "./models3d.js";
import { buildRooftop, RX, ROOF } from "./rooftop3d.js";
import { makeCrowd } from "./crowd3d.js";
import { VoiceLines } from "./voice_lines.js";   // pre-recorded Singaporean voices for every scripted line (Marcus)
import { AudioMix, MIX } from "./audio_mix.js";   // the sound mix: positional ambient speech + ducking (Marcus)

const LOBBY = { minX: -9, maxX: 9, minZ: -7, maxZ: 7, h: 4.2 };
const LIFT_A = -1.9, LIFT_B = 1.9;          // lift centre x positions (A = pitch, B = networking)
const CAR = { w: 2.5, d: 2.5, h: 2.8 };     // lobby lift car size (roomy: the elevator pitch is the first impression)
const ROOF_CAR = { w: 2.0, d: 2.2, h: 2.6 };  // rooftop lift cars (fit the rooftop lift lobby)
const DOOR_W = 1.4, DOOR_H = 2.4;
const EYE = 1.62, SEATED_EYE = 1.12, PLAYER_R = 0.28, SPEED = 2.6;
const RIDE_S = 45;                           // elevator ride = pitch length (a real elevator pitch: 30–45 s)
const FLOOR_H = 3.6;
const C = { wall: "#efece6", steel: "#aab2bb", dark: "#1f2937", wood: "#a47148" };
const WALKABLE = ["lobby", "calling", "open", "callingB", "openB", "roam", "lobbyArrive", "roofArrive", "roofOpen", "roofCalling", "seated", "talking"];
const MAX_PIXEL_RATIO = 1.5;                    // sharp but light enough for a typical laptop (full res on normal screens, capped on Retina)
const RUN = 1.9;                                // double-tap W to run: speed multiplier
const CLOUD = "#a99cc0";                        // the lift "goes through the (dusk) clouds" between lobby and rooftop
const DUSK = { bg: "#14204a", fog: "#2b305e" };  // one evening sky for the whole tower: lobby street, lift windows, rooftop
const HEAR = { full: 2.5, silent: 5 };
// walk-up talking: within ~1.5 m (2.2 m seated) and facing them for a moment starts a chat; walking ~3 m away ends it;
// turning to someone else nearby for 2 s switches to them.
const TALK = { reach: 1.6, reachSeated: 2.9, faceSeated: 0.45, face: 0.72, dwell: 0.7, end: 3.2, endAfter: 1.2, switchAfter: 2 };          // voices: full volume within ~2.5 m, fading out, silent beyond 5 m
const CZ_B = -7 - 0.3 - CAR.d / 2;               // centre z of the lobby's right-hand lift car

let renderer, scene, camera, clock, started = false;
let hemi, sun, roof = null;
let area = "lobby";                           // lobby | roof
let state = "lobby";
const keys = new Set();
const MOVE_KEYS = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
let voiceMove = null;
let voiceRoute = null;
let navigationOutcome = null;
const player = { x: 0, z: 5.5, yaw: 0, pitch: -0.02, bob: 0, eye: EYE }; // yaw 0 = facing -z
const colliders = [];                         // {minX,maxX,minZ,maxZ,id}
let doors = {}, displays = {}, buttons = {}, lobbyGroup, floorGroup, floorSign;
let npc = null, npcChar = null, receptionist = null, walkers = [];
let greeter = null, guide = null, loadDone = false, lastRole = null, hudKey = "";
// start menu + personalised practice: personal = { char, mode: "lift" | "coffee", startedAt }
let personal = null, returnToMenu = false, menuT = 0, nextSipAt = 0;
// emotion tags the voice side puts in replies, e.g. "[happy] That's great!" (shown on the speaker's face, hidden from subtitles)
const EMO_RE = /\[(happy|shocked|angry|neutral|awkward)\]\s*/gi;
const COFFEE_MAX_S = 10 * 60;   // personalised coffee chat: up to 10 minutes (End early any time)
const SET = () => window.Settings || { music: 0.7, voice: 1, look: 1, subs: true };   // the concierge who meets you at the door and walks you to a lift
const GREETER_HOME = { x: 0.6, z: 4.1 };
let focus = null, focusChar = null;            // who you're talking to (lift person or rooftop guest)
let roofPeople = [], crowd = null;
let callT = 0, boardT = 0, arriveT = 0, rideT = 0, openT = 0, curFloor = 12, targetFloor = 32;
let enterAt = 0, hudTimer = null, lastPitchId = null, sayInfo = null, drinkMesh = null, waitress = null, loungeGuests = [], outcome = null;
let textSpeakUntil = 0, lastUserAt = 0, glanceUntil = 0, invite = null, hovered = null;
let seat = null, held = null, drinkAnim = null, putCups = [], roofCar = 0, fogAnim = null, liquid = null, actTimer = null;
let plateMesh = null, food = null, composer = null, intro = null, running = false, lastWDown = 0;
let cupMesh = null, cupLiquid = null;
let litter = [], cleaner = null, rover = null, foodSlices = [], machineMsgUntil = 0;
const music = makeMusic();
let musicOn = (() => { try { return localStorage.getItem("rapport.music") !== "off"; } catch { return true; } })();
const camLook = new THREE.Vector3();
const look = { yaw: 0, pitch: 0, lastInput: 0 };
let cityGroup = null;
const raycaster = new THREE.Raycaster();
const UI = {};

// ---------------- helpers ----------------
const m = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });
function box(w, h, d, color, x, y, z, parent, o = {}) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), o.material || m(color, o.mat));
  b.position.set(x, y, z); b.castShadow = o.cast ?? true; b.receiveShadow = true;
  (parent || scene).add(b);
  if (o.collide) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2, id: o.collide });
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
// text that always fits its sign (shrinks to the width instead of being cut off)
const label = (text, color, weight = 600, family = "Verdana, Tahoma, sans-serif") => (c, w, h) => {
  let size = h * 0.55; c.font = `${weight} ${size}px ${family}`;
  const tw = c.measureText(text).width; if (tw > w * 0.92) { size *= (w * 0.92) / tw; c.font = `${weight} ${size}px ${family}`; }
  c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, w / 2, h / 2);
};
// ---- early-2000s style textures: small, hand-drawn, a bit of grain, crisp when close ----
function speckle(g, w, h, n, colors, size = 1) { for (let i = 0; i < n; i++) { g.fillStyle = colors[i % colors.length]; g.fillRect(Math.random() * w, Math.random() * h, size, size); } }
function retroTex(w, h, draw, rx = 1, ry = 1) {
  const t = canvasTex(w, h, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.magFilter = THREE.NearestFilter; t.anisotropy = 2; return t;
}
const TEX = {};
function makeTextures() {
  TEX.marble = (g, w) => {   // polished two-tone marble tiles
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? "#cfc8bc" : "#e7e2d8"; g.fillRect(x * w / 2, y * w / 2, w / 2, w / 2); }
    speckle(g, w, w, 2600, ["rgba(90,80,70,.10)", "rgba(255,255,255,.25)", "rgba(120,110,100,.08)"], 2);
    g.strokeStyle = "rgba(110,100,90,.18)"; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) { g.beginPath(); let x = Math.random() * w, y = 0; g.moveTo(x, y); while (y < w) { x += (Math.random() - 0.5) * 14; y += 8; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = "#a69e92"; g.lineWidth = 2; g.strokeRect(0, 0, w, w); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, w); g.moveTo(0, w / 2); g.lineTo(w, w / 2); g.stroke();
  };
  TEX.wall = (g, w, h) => {  // plaster above, dark wood wainscot below, chair rail
    g.fillStyle = "#ebe4d6"; g.fillRect(0, 0, w, h); speckle(g, w, h * 0.7, 500, ["rgba(0,0,0,.05)", "rgba(255,255,255,.3)"], 2);
    const y0 = h * 0.72; g.fillStyle = "#5b3a22"; g.fillRect(0, y0, w, h - y0);
    for (let x = 0; x < w; x += w / 4) { g.fillStyle = "#4a2f1b"; g.fillRect(x + 4, y0 + 6, w / 4 - 8, h - y0 - 12); g.fillStyle = "#6b4529"; g.fillRect(x + 6, y0 + 8, w / 4 - 12, 2); }
    speckle(g, w, h - y0, 300, ["rgba(0,0,0,.12)", "rgba(255,220,180,.06)"], 1);
    g.fillStyle = "#7a5233"; g.fillRect(0, y0 - 5, w, 6); g.fillStyle = "#3b2414"; g.fillRect(0, y0, w, 2);
    g.fillStyle = "#3b2414"; g.fillRect(0, h - 6, w, 6);
  };
  TEX.ceiling = (g, w) => { g.fillStyle = "#f2f0ea"; g.fillRect(0, 0, w, w); speckle(g, w, w, 900, ["rgba(0,0,0,.08)", "rgba(0,0,0,.04)"], 1); g.strokeStyle = "#cfcac0"; g.lineWidth = 3; g.strokeRect(0, 0, w, w); };
  TEX.carpet = (g, w) => { g.fillStyle = "#4b4f5c"; g.fillRect(0, 0, w, w); speckle(g, w, w, 2500, ["#555a68", "#40434e", "#5d4f4a"], 1); };
  TEX.steel = (g, w, h) => { g.fillStyle = "#b3bac2"; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "40,45,50"},${Math.random() * 0.12})`; g.fillRect(0, y, w, 1); } };
  TEX.woodPanel = (g, w, h) => { g.fillStyle = "#7a4e2d"; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 3) { g.fillStyle = `rgba(40,20,8,${Math.random() * 0.25})`; g.fillRect(x, 0, 2, h); } g.fillStyle = "#4a2d17"; g.fillRect(w / 2 - 1, 0, 2, h); g.fillRect(0, h * 0.5, w, 2); };
}
const texMat = (key, w, h, rx, ry, o = {}) => new THREE.MeshStandardMaterial({ map: retroTex(w, h, TEX[key], rx, ry), roughness: 0.75, ...o });
let steelMat = null;
const metal = () => steelMat || (steelMat = texMat("steel", 64, 64, 1, 1, { color: "#9aa2ab", metalness: 0.35, roughness: 0.45 }));
let plantN = 0;
function plant(g, x, z) {
  const pot = box(0.45, 0.5, 0.45, "#e7e5e4", x, 0.25, z, g, { collide: (area === "roof" || x > 100 ? "roof:" : "") + "plant" });
  const leaf = m("#3f8f4f");
  const bush = new THREE.Group(); bush.position.set(x, 0.5, z); g.add(bush);   // pivots at the pot so it can sway
  [[0, 0.95, 0, 0.42], [0.12, 1.25, 0.05, 0.3], [-0.1, 1.2, -0.08, 0.32]].forEach(([dx, y, dz, r]) => {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), leaf); s.position.set(dx, y - 0.5, dz); s.castShadow = true; bush.add(s);
  });
  if (x > 100) addSway(bush, 0.07, 1.3);   // outdoors on the roof: moves in the breeze (indoor plants stay still)
  swapIn(g, [pot, bush], ["potted_plant_02", "potted_plant_04", "potted_plant_01"][plantN++ % 3], { fit: "height" });   // a real potted plant
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const kit = () => ({ box, m, canvasTex, textPlane, plant, mulberry, colliders, scene, metal, photo });
function ding() {
  if (window.Sfx?.play("lift_ding", 0.6)) return;   // ElevenLabs-generated chime if present, else the synth one below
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
/** A conversation is running with someone in the 3D world. */
const inChat = () => typeof S !== "undefined" && !!S.session && !S.ended && S.view === "3d" && (S.screen === "live" || S.inWorld);
const firstName = (c) => c.profile.preferred_name || c.profile.full_name.split(" ")[0];

// ---------------- building the world ----------------
function build() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.domElement.classList.add("real3d");      // light colour grade (see style.css)
  setAnisotropy(renderer.capabilities.getMaxAnisotropy());
  makeTextures();
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  sun?.shadow?.mapSize?.set(2048, 2048);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 1, 0.05, 700);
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
  duskSky(kit(), scene, 0, 0);
  lobbyGroup = new THREE.Group(); scene.add(lobbyGroup); buildLobby(lobbyGroup);
  floorGroup = new THREE.Group(); floorGroup.visible = false; scene.add(floorGroup); buildOfficeFloor(floorGroup);
  buildLifts();
  roof = buildRooftop(kit());
  roof.lifts.forEach((L, i) => { L.doors.roof = true; const car = buildLiftCar(scene, "inR" + i, ROOF_CAR); car.position.set(L.cx, 0, roof.carZ); car.rotation.y = Math.PI; });
  roof.group.traverse((o) => { if (o.geometry?.parameters?.radius === 300) roof.dome = o; });
  buildRoofExtras();
  // the drink you hold after visiting the bar (attached to your view)
  drinkMesh = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.11, 10), new THREE.MeshStandardMaterial({ color: "#fecaca", transparent: true, opacity: 0.55, roughness: 0.1 }));
  const wine = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.026, 0.06, 10), new THREE.MeshStandardMaterial({ color: "#7f1d1d", emissive: "#3f0d0d" }));
  wine.geometry.translate(0, 0.03, 0); wine.position.y = -0.05; drinkMesh.add(glass, wine); liquid = wine;   // liquid scales from the bottom
  drinkMesh.position.set(0.22, -0.2, -0.42); drinkMesh.visible = false; camera.add(drinkMesh);
  // plate of turkey you can hold (from the carvery)
  plateMesh = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.012, 16), new THREE.MeshStandardMaterial({ color: "#bdb7ab", roughness: 0.7 }));
  food = new THREE.Group(); food.position.y = 0.008;
  [[-0.03, 0.02, 0.3], [0.01, -0.02, -0.2], [0.04, 0.03, 0.6]].forEach(([x, z, r]) => { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.045), new THREE.MeshStandardMaterial({ color: "#d9a066" })); sl.position.set(x, 0.01, z); sl.rotation.y = r; food.add(sl); foodSlices.push(sl); });
  [[0.05, -0.04], [-0.05, -0.03], [0.0, 0.05]].forEach(([x, z]) => { const pt = new THREE.Mesh(new THREE.IcosahedronGeometry(0.018, 0), new THREE.MeshStandardMaterial({ color: "#e6b450" })); pt.position.set(x, 0.018, z); food.add(pt); });
  plateMesh.add(plate, food);
  // café cup (ceramic, with a handle); the drink inside changes colour with what you ordered
  cupMesh = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.09, 18, 1, true), new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.35, side: THREE.DoubleSide }));
  const cupBase = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.006, 18), cup.material); cupBase.position.y = -0.044;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12, Math.PI), cup.material); handle.position.set(0.045, 0, 0); handle.rotation.z = -Math.PI / 2;
  cupLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.033, 0.075, 18), new THREE.MeshStandardMaterial({ color: "#8db35e", roughness: 0.3 }));
  cupLiquid.geometry.translate(0, 0.0375, 0); cupLiquid.position.y = -0.042;
  cupMesh.add(cup, cupBase, handle, cupLiquid); cupMesh.visible = false; camera.add(cupMesh); plateMesh.rotation.x = 0.35; plateMesh.position.set(0.16, -0.25, -0.42); plateMesh.visible = false; camera.add(plateMesh);
  setArea("lobby");
  setupBloom();
  setTimeout(() => preloadAvatars(), 300);   // fetch and parse all the people early, in the background
}

/** Soft glow on bright things (sky, lights, windows) like mid-2000s PC games. Skipped quietly if the add-ons don't load. */
async function setupBloom() {
  // soft reflections on metal, glass, marble and polished wood (a generated room light-probe, no download)
  try {
    const { RoomEnvironment } = await import("https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/environments/RoomEnvironment.js");
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.35;
  } catch (e) { console.info("Reflections off:", e.message); }
  try {
    const base = "https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/postprocessing/";
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all(
      ["EffectComposer.js", "RenderPass.js", "UnrealBloomPass.js", "OutputPass.js"].map((f) => import(base + f)));
    const c = new EffectComposer(renderer);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.18, 0.4, 0.92));
    c.addPass(new OutputPass());
    composer = c; resize();
  } catch (e) { console.info("Bloom off:", e.message); }
}

function setArea(a) {
  area = a;
  if (drinkMesh && a === "lobby") { drinkMesh.visible = false; plateMesh.visible = false; cupMesh.visible = false; held = null; drinkAnim = null; }
  fogAnim = null; if (roof?.dome) { roof.dome.material.fog = false; roof.dome.material.needsUpdate = true; }
  if (a === "lobby") {   // evening: warm lights inside, dusk outside (same sky as the rooftop)
    scene.background = new THREE.Color(DUSK.bg); scene.fog = new THREE.Fog(DUSK.fog, 40, 240);
    hemi.color.set("#fff3e0"); hemi.groundColor.set("#8a7a70"); hemi.intensity = 1.05;
    sun.color.set("#ffc79a"); sun.intensity = 1.25; sun.position.set(6, 9, 10); sun.target.position.set(0, 0, 0);
    renderer.toneMappingExposure = 1.1;
  } else {
    scene.background = new THREE.Color(DUSK.bg); scene.fog = new THREE.Fog(DUSK.fog, 60, 360);   // thin haze, so the bay stays clear
    hemi.color.set("#c7c9ff"); hemi.groundColor.set("#6b4a3a"); hemi.intensity = 1.0;
    sun.color.set("#ffc29a"); sun.intensity = 1.1; sun.position.set(RX - 14, 8, 5); sun.target.position.set(RX, 0, 0);
    renderer.toneMappingExposure = 1.3;
  }
}

function buildShell() {
  const { minX, maxX, minZ, maxZ, h } = LOBBY, W = maxX - minX, D = maxZ - minZ;
  // the same warm timber deck as the rooftop, so the tower feels like one building
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), photo(m("#6b4630", { roughness: 0.8 }), "wood_floor_deck", W / 2.9, D / 2.9, { normal: 0.8, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), texMat("ceiling", 64, 64, W / 1.2, D / 1.2, { emissive: "#8f8c84", emissiveMap: null }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = h; scene.add(ceil);
  for (let x = -6; x <= 6; x += 4) for (let z = -4; z <= 4; z += 4)
    box(1.6, 0.04, 0.5, "#ffffff", x, h - 0.03, z, scene, { cast: false, material: new THREE.MeshBasicMaterial({ color: "#fffdf5" }) });
  box(0.2, h, D, C.wall, minX - 0.1, h / 2, 0, scene, { collide: "wallW", material: photo(texMat("wall", 256, 256, D / 4, 1), "beige_wall_001", D / 3, h / 3, { normal: 0.5, roughness: 0.9 }) });
  box(0.2, h, D, C.wall, maxX + 0.1, h / 2, 0, scene, { collide: "wallE", material: photo(texMat("wall", 256, 256, D / 4, 1), "beige_wall_001", D / 3, h / 3, { normal: 0.5, roughness: 0.9 }) });
  // dark wood panelling along the lower walls, with a rail on top
  [[minX + 0.02, 1], [maxX - 0.02, -1]].forEach(([wx, sd]) => {
    box(0.04, 1.1, D, "#5b3a22", wx, 0.55, 0, scene, { cast: false, material: photo(m("#5b3a22", { roughness: 0.5 }), "dark_wooden_planks", D / 2.5, 0.5, { normal: 0.6, roughness: 0.45, rotate: Math.PI / 2 }) });
    box(0.06, 0.06, D, "#7a5233", wx + sd * 0.02, 1.12, 0, scene, { cast: false, mat: { roughness: 0.4 } });
  });
  colliders.push({ minX, maxX, minZ: maxZ, maxZ: maxZ + 0.3, id: "glass" });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, h), new THREE.MeshStandardMaterial({ color: "#bcd7ef", transparent: true, opacity: 0.3, roughness: 0.5, metalness: 0.0 }));
  glass.position.set(0, h / 2, maxZ); glass.rotation.y = Math.PI; scene.add(glass);
  for (let x = minX; x <= maxX; x += 2) box(0.08, h, 0.12, C.dark, x, h / 2, maxZ, scene, { cast: false });
  box(W, 0.1, 0.14, C.dark, 0, 2.6, maxZ, scene, { cast: false });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 30), photo(m("#2c2f3a"), "asphalt_02", 20, 8, { normal: 0.6, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.01, maxZ + 15); scene.add(ground); // street
  const rnd = mulberry(7);
  for (let i = 0; i < 18; i++) {
    const b = box(3 + rnd() * 3, 8 + rnd() * 20, 3 + rnd() * 3, ["#3a3f55", "#454a63", "#30344a"][i % 3], -30 + i * 3.6, 0, maxZ + 18 + rnd() * 8, scene, { cast: false, mat: { emissive: "#2a1f3a", emissiveIntensity: 0.6 } });
    b.position.y = 4;
  }
}

function buildLobby(g) {
  const { maxZ } = LOBBY;
  const K = kit();
  textPlane(4.2, 0.55, label("SKYLINE  TOWER", "#2a1d12", 700, "Georgia, 'Times New Roman', serif"), g, 0, 3.45, LOBBY.minZ + 0.02);
  // reception desk (east) + receptionist
  box(0.7, 1.05, 3.2, C.wood, 6.2, 0.525, 0.5, g, { collide: "desk" });
  box(0.9, 0.06, 3.4, "#f3f4f6", 6.2, 1.08, 0.5, g);
  // on the desk: a laptop facing the receptionist, papers, a folder, a pen, a desk phone
  const lap = new THREE.Group(); lap.position.set(6.4, 1.115, 0.05); lap.rotation.y = Math.PI / 2; g.add(lap);
  const alu = m("#9aa0a6", { metalness: 0.7, roughness: 0.35 });
  const lb = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.016, 0.24), alu); lb.castShadow = true; lap.add(lb);
  const kb = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.1), m("#2b2d31", { roughness: 0.6 })); kb.rotation.x = -Math.PI / 2; kb.position.set(0, 0.009, 0.02); lap.add(kb);
  const lid = new THREE.Group(); lid.position.set(0, 0.008, -0.12); lid.rotation.x = -0.32; lap.add(lid);
  const ls = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.01), alu); ls.position.y = 0.11; lid.add(ls);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.19), new THREE.MeshStandardMaterial({ color: "#1e3a5f", emissive: "#5b8bd0", emissiveIntensity: 0.7, roughness: 0.2 })); scr.position.set(0, 0.11, 0.0056); lid.add(scr);
  [0, 0.004, 0.008].forEach((dy, i) => { const pp = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.003, 0.297), m("#f7f5f0", { roughness: 0.9 })); pp.position.set(6.1, 1.112 + dy, 0.95 + i * 0.01); pp.rotation.y = 0.12 * (i - 1); g.add(pp); });
  const folder = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.012, 0.31), m("#1f4e8c", { roughness: 0.6 })); folder.position.set(6.35, 1.117, 1.35); folder.rotation.y = -0.2; g.add(folder);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), m("#111", { metalness: 0.5 })); pen.rotation.set(0, 0.6, Math.PI / 2); pen.position.set(6.0, 1.116, 1.15); g.add(pen);
  const dphone = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.2), m("#2a2a2a", { roughness: 0.5 })); dphone.position.set(6.4, 1.135, -0.6); g.add(dphone);
  swapIn(g, lap, "classic_laptop", { rotY: Math.PI / 2, fit: "width" });   // a real laptop, facing the receptionist
  place(g, "office_notepads", { x: 6.05, y: 1.11, z: 1.6, width: 0.3, rotY: 0.3 });
  textPlane(2.2, 0.35, label("RECEPTION", "#f8fafc"), g, 5.84, 0.75, 0.5, -Math.PI / 2);
  receptionist = makeAvatar("business_female_03");
  receptionist.root.position.set(7.1, 0, 0.5); receptionist.root.rotation.y = -Math.PI / 2; g.add(receptionist.root);
  // the concierge: meets you just inside the door and walks you to the lift
  greeter = makeAvatar("female_adult_09");
  greeter.root.position.set(GREETER_HOME.x, 0, GREETER_HOME.z); greeter.root.rotation.y = 0; g.add(greeter.root);
  // waiting area (west)
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), m("#b91c1c")); rug.rotation.x = -Math.PI / 2; rug.position.set(-6, 0.005, 1.5); g.add(rug);
  [[-6, 0.3, 0, 2.4, 0.9], [-7.9, 0.3, 1.5, 0.9, 2.4]].forEach(([x, y, z, w, d]) => {
    const sofa = box(w, 0.45, d, "#334155", x, 0.225, z, g, { collide: "sofa" }); photo(sofa.material, "velour_velvet", w, d, { tint: "#7d93b5", normal: 0.7, roughness: 0.95 });
    const back = box(w > d ? w : 0.25, 0.5, w > d ? 0.25 : d, "#1e293b", w > d ? x : x - 0.33, 0.7, w > d ? z - 0.33 : z, g);
    swapIn(g, [sofa, back], "sofa_02", { rotY: w > d ? 0 : Math.PI / 2 });
  });
  swapIn(g, box(1.9, 0.45, 1.05, C.wood, -6, 0.225, 1.75, g, { collide: "table" }), "modern_coffee_table_01");   // a proper, full-size coffee table
  [[-8.3, -6.3], [-8.3, 6.2], [8.3, 6.2], [-3.4, -6.3], [3.4, -6.3]].forEach(([x, z]) => plant(g, x, z));
  // red carpet from the entrance all the way to the lifts, with a cross-run in front of both lift doors and gold edging
  const carpetMat = (w, d) => photo(m("#8b1a1a", { roughness: 0.95 }), "velour_velvet", w / 1.5, d / 1.5, { tint: "#c0392b", normal: 0.5, roughness: 0.95 });
  const runner = (w, d, x, z) => {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), carpetMat(w, d)); c.rotation.x = -Math.PI / 2; c.position.set(x, 0.008, z); c.receiveShadow = true; g.add(c);
    [[-1, 0], [1, 0]].forEach(([sx]) => box(0.05, 0.012, d, "#c9a54a", x + sx * (w / 2 - 0.03), 0.012, z, g, { cast: false, mat: { metalness: 0.7, roughness: 0.35 } }));
  };
  runner(1.8, maxZ - 0.3 - (LOBBY.minZ + 1.6), 0, ((maxZ - 0.3) + (LOBBY.minZ + 1.6)) / 2);   // entrance -> lifts
  runner(5.2, 1.5, 0, LOBBY.minZ + 0.85);                                                       // across both lift doors

  // ---- Christmas decorations ----
  const ltree = christmasTree(K, g, 7.4, -5.2, 1.0);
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
    const h = makeAvatar(["business_male_03", "business_female_01"][i]); const p = paths[i];
    h.root.position.set(p[0][0], 0, p[0][1]); g.add(h.root);
    return { h, path: p, i: 1, pause: 0 };
  });
}

function buildOfficeFloor(g) {
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), texMat("carpet", 64, 64, 18, 14)); carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.01; g.add(carpet);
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

/** The elevator-pitch lift (the first thing judges see): marble floor, wood and brushed-steel walls, handrails,
 *  recessed downlights, a proper button panel and a glass back wall with the city view. */
function buildCar(cx, glass) {
  const z = LOBBY.minZ, car = new THREE.Group(); scene.add(car);
  const cz = z - 0.3 - CAR.d / 2, backZ = cz - CAR.d / 2, W = CAR.w, H = CAR.h, D = CAR.d;
  const steel = () => metal();
  // floor: polished marble with a dark stone border
  box(W, 0.05, D, "#e8e4dc", cx, 0.025, cz, car, { cast: false, material: photo(m("#e8e4dc", { roughness: 0.18 }), "marble_01", 2, 2, { normal: 0.25, roughness: 0.15 }) });
  for (const [w, d, x, zz] of [[W, 0.1, cx, cz + D / 2 - 0.05], [W, 0.1, cx, cz - D / 2 + 0.05], [0.1, D, cx - W / 2 + 0.05, cz], [0.1, D, cx + W / 2 - 0.05, cz]])
    box(w, 0.052, d, "#2b2622", x, 0.026, zz, car, { cast: false, mat: { roughness: 0.2 } });
  // ceiling: dark panel with a lighter recessed centre and four warm downlights
  box(W, 0.05, D, "#2a2d33", cx, H, cz, car, { cast: false, mat: { roughness: 0.6 } });
  box(W - 0.5, 0.02, D - 0.5, "#f1ede4", cx, H - 0.035, cz, car, { cast: false, mat: { roughness: 0.4 } });
  for (const [ox, oz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const dl = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), new THREE.MeshBasicMaterial({ color: "#fff3d6" }));
    dl.rotation.x = Math.PI / 2; dl.position.set(cx + ox, H - 0.047, cz + oz); car.add(dl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.075, 20), new THREE.MeshStandardMaterial({ color: "#c9ccd1", metalness: 0.8, roughness: 0.3 }));
    ring.rotation.x = Math.PI / 2; ring.position.set(cx + ox, H - 0.048, cz + oz); car.add(ring);
  }
  // side walls: walnut panels framed in brushed steel, with a steel kick plate
  for (const sx of [-1, 1]) {
    const x = cx + sx * W / 2;
    box(0.06, H, D, "#c9ced4", x, H / 2, cz, car, { collide: "car", material: photo(texMat("woodPanel", 64, 128, 2, 1), "wood_table_001", 1.5, 2, { normal: 0.5, roughness: 0.35 }) });
    box(0.07, 0.14, D, "#b8bec6", x - sx * 0.005, 0.07, cz, car, { material: steel() });                    // kick plate
    for (const zz of [cz - D / 2 + 0.04, cz, cz + D / 2 - 0.04]) box(0.07, H, 0.05, "#b8bec6", x - sx * 0.005, H / 2, zz, car, { material: steel() });   // pilasters
    box(0.07, 0.04, D, "#b8bec6", x - sx * 0.005, 2.2, cz, car, { material: steel() });                      // frieze band
    // handrail on brackets
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, D - 0.5, 14), steel()); rail.rotation.x = Math.PI / 2;
    rail.position.set(x - sx * 0.1, 0.95, cz); rail.castShadow = true; car.add(rail);
    for (const zz of [cz - D / 2 + 0.35, cz + D / 2 - 0.35]) box(0.08, 0.025, 0.025, "#b8bec6", x - sx * 0.06, 0.95, zz, car, { material: steel() });
  }
  if (glass) {
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.12, H - 0.5),
      new THREE.MeshStandardMaterial({ color: "#cfe8ff", transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false }));
    glassPane.position.set(cx, 0.35 + (H - 0.5) / 2, backZ); car.add(glassPane);
    box(W, 0.35, 0.06, "#c8ced6", cx, 0.175, backZ, car, { material: steel() });
    box(W, 0.15, 0.06, "#c8ced6", cx, H - 0.075, backZ, car, { material: steel() });
    box(0.06, H, 0.07, "#9ca3af", cx - W / 2 + 0.03, H / 2, backZ, car, { mat: { metalness: 0.6 } });
    box(0.06, H, 0.07, "#9ca3af", cx + W / 2 - 0.03, H / 2, backZ, car, { mat: { metalness: 0.6 } });
    box(0.04, H - 0.5, 0.07, "#9ca3af", cx, 0.35 + (H - 0.5) / 2, backZ, car, { mat: { metalness: 0.6 } });
    buildCity(backZ);
  } else {
    box(W, H, 0.06, "#c8ced6", cx, H / 2, backZ, car, { mat: { metalness: 0.4, roughness: 0.3 } });
    wreath(kit(), car, cx, 1.6, backZ + 0.05, 0);
  }
  const backRail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, W - 0.4, 14), steel()); backRail.rotation.z = Math.PI / 2;
  backRail.position.set(cx, 0.95, backZ + 0.1); car.add(backRail);
  // front wall inside, around the doors: brushed steel returns
  const fz = z - 0.32, side = (W - DOOR_W) / 2;
  for (const sx of [-1, 1]) box(side, H, 0.04, "#b8bec6", cx + sx * (DOOR_W / 2 + side / 2), H / 2, fz, car, { material: steel() });
  box(W, H - DOOR_H, 0.04, "#b8bec6", cx, DOOR_H + (H - DOOR_H) / 2, fz, car, { material: steel() });
  // button panel: brushed plate, two columns of round buttons (a few lit), door open/close, alarm
  const px = cx + W / 2 - 0.42, pz = fz - 0.025;
  box(0.24, 0.8, 0.02, "#c4c9cf", px, 1.3, pz, car, { material: steel() });
  const btnMat = new THREE.MeshStandardMaterial({ color: "#d9dde2", metalness: 0.85, roughness: 0.25 });
  const litMat = new THREE.MeshStandardMaterial({ color: "#fde68a", emissive: "#f59e0b", emissiveIntensity: 0.9, metalness: 0.4, roughness: 0.3 });
  for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 16), (r === 1 && c === 0) ? litMat : btnMat);
    b.rotation.x = Math.PI / 2; b.position.set(px - 0.05 + c * 0.1, 1.55 - r * 0.075, pz - 0.012); car.add(b);
  }
  for (const [i, col] of [[0, "#16a34a"], [1, "#d1d5db"], [2, "#dc2626"]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 16), new THREE.MeshStandardMaterial({ color: col, metalness: 0.5, roughness: 0.3 }));
    b.rotation.x = Math.PI / 2; b.position.set(px - 0.07 + i * 0.07, 1.0, pz - 0.012); car.add(b);
  }
  // lighting: warm main light plus a soft fill so faces look good
  const light = new THREE.PointLight("#fff1d6", 7, 4.5, 2); light.position.set(cx, H - 0.2, cz); car.add(light);
  const fill = new THREE.PointLight("#ffe9c7", 2, 3, 2); fill.position.set(cx, 1.4, cz + D / 2 - 0.3); car.add(fill);
  return { car, cz, backZ };
}

/** A lift car built around its own centre, opening towards local +z, with a glass back wall (city view) — the same look as
 *  the elevator-pitch lift. Used for the lobby's right lift and both rooftop lifts, so riding between them looks seamless. */
function buildLiftCar(parent, displayKey, CAR = ROOF_CAR) {
  const g = new THREE.Group(); parent.add(g);
  const hd = CAR.d / 2;
  box(CAR.w, 0.05, CAR.d, "#6b5b4b", 0, 0.025, 0, g, { cast: false, material: texMat("carpet", 64, 64, 2, 2) });
  box(CAR.w, 0.05, CAR.d, "#e5e7eb", 0, CAR.h, 0, g, { cast: false });
  box(0.06, CAR.h, CAR.d, "#c9ced4", -CAR.w / 2, CAR.h / 2, 0, g, { material: photo(texMat("woodPanel", 64, 128, 2, 1), "wood_table_001", 1.5, 2, { normal: 0.5, roughness: 0.4 }) });
  box(0.06, CAR.h, CAR.d, "#c9ced4", CAR.w / 2, CAR.h / 2, 0, g, { material: photo(texMat("woodPanel", 64, 128, 2, 1), "wood_table_001", 1.5, 2, { normal: 0.5, roughness: 0.4 }) });
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(CAR.w - 0.12, CAR.h - 0.5),
    new THREE.MeshStandardMaterial({ color: "#cfe8ff", transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.1, depthWrite: false }));
  glassPane.position.set(0, 0.35 + (CAR.h - 0.5) / 2, -hd); g.add(glassPane);
  box(CAR.w, 0.35, 0.06, "#c8ced6", 0, 0.175, -hd, g, { material: metal() });
  box(CAR.w, 0.15, 0.06, "#c8ced6", 0, CAR.h - 0.075, -hd, g, { material: metal() });
  box(0.06, CAR.h, 0.07, "#9ca3af", -CAR.w / 2 + 0.03, CAR.h / 2, -hd, g, { mat: { metalness: 0.6 } });
  box(0.06, CAR.h, 0.07, "#9ca3af", CAR.w / 2 - 0.03, CAR.h / 2, -hd, g, { mat: { metalness: 0.6 } });
  box(0.04, CAR.h - 0.5, 0.07, "#9ca3af", 0, 0.35 + (CAR.h - 0.5) / 2, -hd, g, { mat: { metalness: 0.6 } });
  box(CAR.w - 0.2, 0.04, 0.05, "#d4d4d8", 0, 0.95, -hd + 0.06, g, { mat: { metalness: 0.8, roughness: 0.2 } });
  const light = new THREE.PointLight("#fff1d6", 6, 4, 2); light.position.set(0, CAR.h - 0.15, 0); g.add(light);
  box(0.16, 0.5, 0.03, "#9ca3af", CAR.w / 2 - 0.25, 1.25, hd - 0.05, g, { mat: { metalness: 0.6 } });
  displays[displayKey] = textPlane(0.36, 0.16, () => {}, g, CAR.w / 2 - 0.3, 1.95, hd - 0.03, Math.PI);
  setDisplay(displayKey, displayKey.startsWith("inR") ? "R" : "G", "");
  return g;
}

function buildLifts() {
  const z = LOBBY.minZ, h = LOBBY.h;
  const segs = [[LOBBY.minX, LIFT_A - DOOR_W / 2], [LIFT_A + DOOR_W / 2, LIFT_B - DOOR_W / 2], [LIFT_B + DOOR_W / 2, LOBBY.maxX]];
  segs.forEach(([a, b], i) => {
    box(b - a, h, 0.3, C.wall, (a + b) / 2, h / 2, z - 0.15, scene, { collide: "north" + i, material: photo(texMat("wall", 256, 256, (b - a) / 4, 1), "beige_wall_001", (b - a) / 3, h / 3, { normal: 0.5, roughness: 0.9 }) });
    box(b - a, 1.1, 0.04, "#5b3a22", (a + b) / 2, 0.55, z + 0.02, scene, { cast: false, material: photo(m("#5b3a22", { roughness: 0.5 }), "dark_wooden_planks", (b - a) / 2.5, 0.5, { normal: 0.6, roughness: 0.45 }) });
    box(b - a, 0.06, 0.06, "#7a5233", (a + b) / 2, 1.12, z + 0.04, scene, { cast: false, mat: { roughness: 0.4 } });
  });
  [LIFT_A, LIFT_B].forEach((cx) => box(DOOR_W, h - DOOR_H, 0.3, "#ebe4d6", cx, DOOR_H + (h - DOOR_H) / 2, z - 0.15, scene));
  [LIFT_A, LIFT_B].forEach((cx) => {
    const st = { mat: { metalness: 0.3, roughness: 0.55 } };   // brushed frame, no mirror glare
    box(0.08, DOOR_H + 0.08, 0.34, C.steel, cx - DOOR_W / 2 - 0.04, DOOR_H / 2, z - 0.15, scene, st);
    box(0.08, DOOR_H + 0.08, 0.34, C.steel, cx + DOOR_W / 2 + 0.04, DOOR_H / 2, z - 0.15, scene, st);
    box(DOOR_W + 0.16, 0.08, 0.34, C.steel, cx, DOOR_H + 0.04, z - 0.15, scene, st);
  });
  for (const [id, cx] of [["A", LIFT_A], ["B", LIFT_B]]) {
    // two panels in the middle of the wall: they part in the centre and slide away inside the wall, like real lift doors
    const l = box(DOOR_W / 2 + 0.01, DOOR_H, 0.04, "#b8c0c8", cx - DOOR_W / 4, DOOR_H / 2, z - 0.15, scene, { material: metal() });
    const r = box(DOOR_W / 2 + 0.01, DOOR_H, 0.04, "#b8c0c8", cx + DOOR_W / 4, DOOR_H / 2, z - 0.15, scene, { material: metal() });
    doors[id] = { l, r, cx, open: 0, target: 0 };
    displays[id] = textPlane(0.7, 0.26, () => {}, scene, cx, DOOR_H + 0.35, z + 0.01);
    setDisplay(id, id === "A" ? "12" : "5", "");
    // small label under each display so it's clear which lift does what
    textPlane(1.3, 0.16, label(id === "A" ? "ELEVATOR PITCH" : "NETWORKING · ROOFTOP", "#3b2a1a", 700), scene, cx, DOOR_H + 0.12, z + 0.012);
  }
  // call panel between the lifts: LEFT button = elevator pitch, RIGHT button = networking session
  box(0.38, 0.42, 0.04, "#d1d5db", 0, 1.17, z + 0.1, scene, { mat: { metalness: 0.4, roughness: 0.35 } });   // stands proud of the wood panelling
  for (const [id, bx] of [["A", -0.09], ["B", 0.09]]) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), new THREE.MeshStandardMaterial({ color: "#e5e7eb", emissive: "#000000" }));
    mesh.position.set(bx, 1.22, z + 0.125); scene.add(mesh);
    textPlane(0.08, 0.08, (c, w) => { c.fillStyle = "#374151"; c.beginPath(); c.moveTo(w / 2, w * 0.2); c.lineTo(w * 0.8, w * 0.75); c.lineTo(w * 0.2, w * 0.75); c.fill(); }, scene, bx, 1.22, z + 0.13);
    textPlane(0.16, 0.05, label(id === "A" ? "PITCH" : "EVENT", "#374151", 700), scene, bx, 1.1, z + 0.125);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.36), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(bx, 1.17, z + 0.14); scene.add(hit);
    buttons[id] = { mesh, hit };
  }
  const carA = buildCar(LIFT_A, true);
  displays.in = textPlane(0.4, 0.18, () => {}, carA.car, LIFT_A + CAR.w / 2 - 0.42, 2.12, z - 0.33, Math.PI);
  setDisplay("in", "G", "");
  const carB = buildLiftCar(scene, "inB", CAR); carB.position.set(LIFT_B, 0, CZ_B);
}

function buildCity(backZ) {
  cityGroup = new THREE.Group(); scene.add(cityGroup);
  const rnd = mulberry(42);
  const winTex = (lit) => {
    const t = canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = "#1e2233"; g.fillRect(0, 0, w, h);
      for (let y = 6; y < h; y += 16) for (let x = 6; x < w; x += 14) {
        g.fillStyle = rnd() < lit ? (rnd() < 0.8 ? "#fde68a" : "#fff7d6") : (rnd() < 0.3 ? "#3b4a6b" : "#11131c");
        g.fillRect(x, y, 9, 10);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const texes = [winTex(0.25), winTex(0.4), winTex(0.15)];
  const tints = ["#8b93a8", "#a0a6b8", "#7c8499", "#9a8f9c", "#8794b0"];
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshStandardMaterial({ color: "#3a3d4a", roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.05, backZ - 100); cityGroup.add(ground);
  const park = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ color: "#5f6b5a", roughness: 1 }));
  park.rotation.x = -Math.PI / 2; park.position.set(-25, 0.02, backZ - 45); cityGroup.add(park);
  const river = new THREE.Mesh(new THREE.PlaneGeometry(260, 14), new THREE.MeshStandardMaterial({ color: "#2b3567", roughness: 0.15, metalness: 0.4 }));
  river.rotation.x = -Math.PI / 2; river.position.set(0, 0.03, backZ - 95); cityGroup.add(river);
  for (let i = 0; i < 70; i++) {
    const x = -70 + rnd() * 140, z = backZ - 14 - rnd() * 110;
    if (Math.abs(z - (backZ - 95)) < 10) continue;
    if (x > -45 && x < -5 && z < backZ - 30 && z > backZ - 60) continue;
    const w = 6 + rnd() * 12, d = 6 + rnd() * 12;
    const near = (backZ - z) < 35;
    const h = near ? 12 + rnd() * 50 : 25 + rnd() * 120;
    const tex = texes[i % 3].clone(); tex.needsUpdate = true; tex.repeat.set(Math.max(1, w / 8), Math.max(1, h / 16));
    const mat = new THREE.MeshStandardMaterial({ color: tints[i % tints.length], map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.75, roughness: 0.6 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, h / 2, z); cityGroup.add(b);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), m("#4b5260")); cap.position.set(x, h + 0.3, z); cityGroup.add(cap); // roof parapet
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
function chooseNpc(forced = null) {
  const chars = S.characters || [];
  npcChar = forced || chars[Math.floor(Math.random() * chars.length)];
  if (npc) npc.root.removeFromParent();
  npc = personFor(npcChar); npc.routeI = 0;
  npc.root.position.set(LIFT_A + 0.6, 0, LOBBY.minZ - 0.3 - CAR.d / 2 - 0.4);
  npc.root.rotation.y = -0.35;
  npc.state.phoneOut = true;
  scene.add(npc.root);
  targetFloor = 18 + Math.floor(Math.random() * 20);
}

// ---------------- the rooftop guests: one alone at the bar, a pair at a standing table, three on the sofas ----------------
function setupRoofPeople(withLiftPerson = false, coffeeWith = null) {
  for (const p of roofPeople) { p.h.root.removeFromParent(); p.bubble?.remove(); }
  crowd?.silence();
  const leftForOffice = outcome === "leave" || (lastPitchId && npc && !npc.root.visible && !withLiftPerson);
  let pool = (S.characters || []).filter((c) => !(leftForOffice && c === npcChar))
    .filter((c) => !coffeeWith || c.avatar !== coffeeWith.avatar);   // no look-alike of your coffee partner at the party
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const take = (c) => { pool = pool.filter((x) => x !== c); return c; };
  const place = (c, spot, group) => {
    const h = personFor(c);
    h.root.position.set(spot.x, spot.y || 0, spot.z); h.root.rotation.y = spot.yaw; h.state.sitting = !!spot.sitting;
    roof.group.add(h.root);
    return { c, h, home: spot, group };
  };
  const S_ = roof.slots, people = [];
  roof.stools.forEach((st) => (st.taken = false));
  // the person you pitched to (if they brought you up) is the one at the bar
  const soloChar = withLiftPerson && npcChar ? take(npcChar) : null;
  S_.trio.forEach((spot) => { if (pool.length) people.push(place(take(pool[0]), spot, "trio")); });
  S_.pair.forEach((spot) => { if (pool.length) people.push(place(take(pool[0]), spot, "pair")); });
  const solo = pool.length ? take(pool[0]) : null;
  if (solo) { people.push(place(solo, S_.solo[0], "solo")); roof.stools[S_.solo[0].stool].taken = true; }
  if (coffeeWith) {   // personalised coffee chat: they're already seated at the table in the quiet corner
    const q = roof.spots.quiet;
    const host = place(coffeeWith, { ...q.npc }, "host");
    q.seats.forEach((st) => (st.taken = true));
    people.push(host);
  }
  if (soloChar) {   // they walk out of the lift with you, head to the fire pit and sit; the seat beside them is yours
    const fire = roof.spots.fire, L = roof.lifts[roofCar] || roof.lifts[0];
    const host = place(soloChar, { ...fire.npc }, "host");
    host.h.root.position.set(L.cx + 0.55, 0, roof.carZ - 0.2); host.h.root.rotation.y = Math.PI; host.h.state.sitting = false;
    host.leading = true; host.leadAt = 0; fire.seats[0].taken = true; fire.seats[1].taken = false;
    people.push(host);
  }
  roofPeople = people;
  people.forEach((p) => (p.h.state.mood = "pleasant"));
  crowd = makeCrowd({
    groups: ["trio", "pair"].map((g) => people.filter((p) => p.group === g)).filter((g) => g.length >= 2),
    container: UI.view, camera, hear: HEAR,
    getPlayer: () => player,
    canSpeak: () => false,   // background guests chat silently (body language only): the only background sound is the music
  });
}

// Rooftop background life: a waitress doing rounds with a tray, two guests relaxing in the lounge.
function buildRoofExtras() {
  waitress = makeAvatar("business_male_06");   // waiter: crisp white shirt, black trousers, carrying a tray of drinks
  waitress.state.tray = true;
  waitress.route = [[-6, -1], [-1, -6.4], [5.5, -4], [7.5, 2.2], [1.5, 3.2], [-4.5, 1.8]].map(([x, z]) => [RX + x, z]);
  waitress.i = 0; waitress.pause = 0;
  waitress.root.position.set(RX - 4.5, 0, 1.8); roof.group.add(waitress.root);
  const looks = [
    { body: "male", skin: "#a8714a", hair: "#120c0a", suit: "#7f1d1d", trousers: "#1f2937", shirt: "#f5f5f4", tie: null },
    { body: "female", skin: "#efc9a4", hair: "#6b3f1d", hair_style: "long", suit: "#0f766e", trousers: "#134e4a", shirt: "#fefce8", tie: null },
  ];
  // two other guests (not part of the game) chatting quietly on the sofa by the bar
  loungeGuests = looks.map((lk, i) => {
    const h = makeAvatar(["business_male_03", "female_adult_15"][i]); h.state.sitting = true;
    const st = roof.loungeSeats[i]; st.taken = true;   // on the bar-side sofa, facing the low table
    h.root.position.set(st.x, 0, st.z); h.root.rotation.y = 0;
    roof.group.add(h.root); return h;
  });
  loungeGuests.next = 0;
  loungeGuests.forEach((h) => (h.state.mood = "pleasant"));
  waitress.state.mood = "pleasant"; roof.bartender.state.mood = "pleasant"; roof.chef.state.mood = "happy";
  // one more guest wandering about with a drink in hand (not part of the game)
  rover = makeAvatar("business_male_03");
  rover.route = [[2.5, 1.5], [-2.5, 0.8], [-4.2, -2.0], [1.5, -4.8], [6.0, -0.5], [5.0, 3.6]].map(([x, z]) => [RX + x, z]);
  rover.i = 0; rover.pause = 0; rover.state.mood = "pleasant";
  rover.root.position.set(RX + 2.5, 0, 1.5); roof.group.add(rover.root);
  // the cleaner: picks up anything you drop or leave on a table, and takes it to the bin
  cleaner = makeAvatar("medical_female_01");   // a plain white work uniform: housekeeping staff
  // her kit: a wet-floor sign and a dustpan she sets down while she cleans up
  cleaner.props = { sign: new THREE.Group(), pan: new THREE.Group() };
  Object.values(cleaner.props).forEach((p) => { p.visible = false; roof.group.add(p); });
  place(cleaner.props.sign, "WetFloorSign_01", { height: 0.62 }); place(cleaner.props.pan, "dustpan", { width: 0.32 });
  cleaner.mode = "home"; cleaner.task = null; cleaner.t = 0;
  cleaner.root.position.set(roof.cleanerHome.x, 0, roof.cleanerHome.z); cleaner.root.rotation.y = -Math.PI / 2; roof.group.add(cleaner.root);
}

function updateCleaner(dt, t) {
  const c = cleaner, now = performance.now(), pos = c.root.position;
  if (c.mode === "home" || c.mode === "idle") {
    const ready = litter.filter((l) => now > l.readyAt && !l.taken);
    if (ready.length) {
      ready.sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z));
      c.task = ready[0]; c.task.taken = true; c.mode = "go";
      const dx = pos.x - c.task.x, dz = pos.z - c.task.z, d = Math.hypot(dx, dz) || 1;
      c.goal = { x: c.task.x + (dx / d) * 0.55, z: c.task.z + (dz / d) * 0.55 };
    } else if (c.mode === "home" && goTo(c, roof.cleanerHome.x, roof.cleanerHome.z, dt, 1.0)) { c.mode = "idle"; c.state.walking = false; }
  } else if (c.mode === "go") {
    if (goTo(c, c.goal.x, c.goal.z, dt, 1.25)) {
      c.mode = "clean"; c.t = 0; c.turnToward(Math.atan2(c.task.x - pos.x, c.task.z - pos.z), 1);
      if (c.task.floor) {   // sign next to the mess, dustpan beside it
        const dx = c.task.x - pos.x, dz = c.task.z - pos.z, d = Math.hypot(dx, dz) || 1;
        c.props.sign.position.set(c.task.x + (dz / d) * 0.7, 0, c.task.z - (dx / d) * 0.7); c.props.sign.rotation.y = Math.atan2(dx, dz); c.props.sign.visible = true;
        c.props.pan.position.set(c.task.x - (dx / d) * 0.25, 0, c.task.z - (dz / d) * 0.25); c.props.pan.rotation.y = Math.atan2(dx, dz); c.props.pan.visible = true;
      }
    }
  } else if (c.mode === "clean") {
    c.t += dt; c.state.sweep = true;
    if (c.task.floor) c.task.obj.scale.multiplyScalar(1 - Math.min(0.5, dt * 0.6));   // swept up bit by bit
    if (c.t > 2.2) { c.state.sweep = false; c.props.sign.visible = false; c.props.pan.visible = false; c.task.obj.removeFromParent(); litter = litter.filter((l) => l !== c.task); putCups = putCups.filter((p) => p.cup !== c.task.obj); c.mode = "bin"; }
  } else if (c.mode === "bin") {
    if (goTo(c, roof.bin.x, roof.bin.z, dt, 1.2)) { c.mode = "dump"; c.t = 0; }
  } else if (c.mode === "dump") {
    c.t += dt; c.turnToward(Math.PI / 2, dt);
    if (c.t > 0.8) { c.task = null; c.mode = "home"; }
  }
  c.update(dt, t);
}

function updateRoofExtras(dt, t) {
  const w = waitress;
  if (w.pause > 0) { w.pause -= dt; w.state.walking = false; }
  else if (goTo(w, w.route[w.i][0], w.route[w.i][1], dt, 0.9)) { w.i = (w.i + 1) % w.route.length; w.pause = 2 + Math.random() * 2.5; }
  w.state.lookAt = Math.hypot(player.x - w.root.position.x, player.z - w.root.position.z) < 2.5 ? new THREE.Vector3(player.x, player.eye, player.z) : null;
  w.update(dt, t);
  const r = rover;
  if (r.pause > 0) { r.pause -= dt; r.state.walking = false; r.state.phoneOut = r.pause > 2; }
  else if (goTo(r, r.route[r.i][0], r.route[r.i][1], dt, 0.8)) { r.i = (r.i + 1) % r.route.length; r.pause = 3 + Math.random() * 4; }
  r.update(dt, t);
  updateCleaner(dt, t);
  // the two café guests take turns talking (silent, just body language)
  const [a, b] = loungeGuests;
  if (t > loungeGuests.next) { loungeGuests.speaker = loungeGuests.speaker === a ? b : a; loungeGuests.next = t + 2.5 + Math.random() * 3; }
  a.state.speaking = loungeGuests.speaker === a; b.state.speaking = loungeGuests.speaker === b;
  a.state.lookAt = b.head.getWorldPosition(new THREE.Vector3()); b.state.lookAt = a.head.getWorldPosition(new THREE.Vector3());
  a.update(dt, t); b.update(dt, t);
}

// ---------------- route-finding on the rooftop ----------------
// A grid over the deck marks every table, sofa, counter, wall and railing (inflated by a body's width). People plan a path
// with A* and walk it, so nobody walks through glass or furniture.
let navGrid = null;
const NAV_CELL = 0.35, NAV_PAD = 0.33;
function buildNav() {
  const bounds = area === "roof" ? ROOF : LOBBY;
  const x0 = bounds.minX, z0 = bounds.minZ, w = Math.ceil((bounds.maxX - x0) / NAV_CELL), h = Math.ceil((bounds.maxZ - z0) / NAV_CELL);
  const blocked = new Uint8Array(w * h);
  const roofCols = colliders.filter((c) => area === "roof" ? c.id.startsWith("roof:") : !c.id.startsWith("roof:"));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + 0.5) * NAV_CELL, z = z0 + (j + 0.5) * NAV_CELL;
    const edge = x < bounds.minX + NAV_PAD || x > bounds.maxX - NAV_PAD || z < bounds.minZ + NAV_PAD || z > bounds.maxZ - NAV_PAD;
    blocked[j * w + i] = edge || roofCols.some((c) => x > c.minX - NAV_PAD && x < c.maxX + NAV_PAD && z > c.minZ - NAV_PAD && z < c.maxZ + NAV_PAD) ? 1 : 0;
  }
  navGrid = { x0, z0, w, h, blocked, area };
}
function navCell(x, z) { const g = navGrid; return [Math.max(0, Math.min(g.w - 1, Math.floor((x - g.x0) / NAV_CELL))), Math.max(0, Math.min(g.h - 1, Math.floor((z - g.z0) / NAV_CELL)))]; }
const navFree = (i, j) => i >= 0 && j >= 0 && i < navGrid.w && j < navGrid.h && !navGrid.blocked[j * navGrid.w + i];
function nearestFree(i, j) {
  if (navFree(i, j)) return [i, j];
  for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && navFree(i + di, j + dj)) return [i + di, j + dj];
  return [i, j];
}
function lineFree(ax, az, bx, bz) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.15);
  for (let k = 1; k < n; k++) { const [i, j] = navCell(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (!navFree(i, j)) return false; }
  return true;
}
function navPath(ax, az, bx, bz, strict = false) {
  if (!navGrid || navGrid.area !== area) buildNav();
  const g = navGrid, [si, sj] = nearestFree(...navCell(ax, az)), [ti, tj] = nearestFree(...navCell(bx, bz));
  const key = (i, j) => j * g.w + i, cost = new Float32Array(g.w * g.h).fill(Infinity), from = new Int32Array(g.w * g.h).fill(-1);
  const open = [[0, si, sj]]; cost[key(si, sj)] = 0;
  const hdist = (i, j) => Math.hypot(i - ti, j - tj);
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, i, j] = open.splice(bi, 1)[0];
    if (i === ti && j === tj) break;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const ni = i + di, nj = j + dj;
      if (!navFree(ni, nj) || (di && dj && (!navFree(i + di, j) || !navFree(i, j + dj)))) continue;
      const c = cost[key(i, j)] + (di && dj ? 1.414 : 1);
      if (c < cost[key(ni, nj)]) { cost[key(ni, nj)] = c; from[key(ni, nj)] = key(i, j); open.push([c + hdist(ni, nj), ni, nj]); }
    }
  }
  if (from[key(ti, tj)] === -1 && !(si === ti && sj === tj)) return strict ? [] : [[bx, bz]];
  const cells = []; for (let k = key(ti, tj); k !== -1; k = from[k]) cells.unshift([g.x0 + ((k % g.w) + 0.5) * NAV_CELL, g.z0 + (Math.floor(k / g.w) + 0.5) * NAV_CELL]);
  cells[cells.length - 1] = navFree(...navCell(bx, bz)) ? [bx, bz] : cells[cells.length - 1];
  const out = []; let cur = [ax, az];   // smooth: skip corners we can see past
  for (let k = 0; k < cells.length; k++) { if (k === cells.length - 1 || !lineFree(cur[0], cur[1], cells[k + 1][0], cells[k + 1][1])) { out.push(cells[k]); cur = cells[k]; } }
  return out.length ? out : [[bx, bz]];
}
/** Walk a person toward (x, z) along a planned route (rooftop); returns true on arrival. */
function goTo(h, x, z, dt, speed) {
  if (area !== "roof") return h.walkToward(x, z, dt, speed);
  if (!h._nav || h._nav.gx !== x || h._nav.gz !== z) h._nav = { gx: x, gz: z, i: 0, path: navPath(h.root.position.x, h.root.position.z, x, z) };
  const n = h._nav, [px, pz] = n.path[n.i];
  if (h.walkToward(px, pz, dt, speed)) { n.i++; if (n.i >= n.path.length) { h._nav = null; return true; } }
  return false;
}

// ---- a short spoken line with a speech bubble (used for the lift ending and the bartender) ----
// Spoken by that person's pre-recorded Singaporean ElevenLabs voice (static/voice_lines.js). No clip = subtitle only,
// never the browser's robotic voice. `gender` is no longer used for the voice (kept so callers don't change).
let sayAudio = null, musicDucked = false;
function say(human, text, gender = "female", ms = 4500) {
  sayInfo = { human, until: performance.now() + ms };
  subtitle("ai", text, nameOf(human), ms);
  try {
    if (sayAudio) { sayAudio.pause(); sayAudio = null; }
    const d = Math.hypot(human.root.getWorldPosition(new THREE.Vector3()).x - player.x, human.root.getWorldPosition(new THREE.Vector3()).z - player.z);
    const partner = human === focus || human === npc || chatGroup.some((p) => p.h === human);   // your partner is never ducked
    const volume = volumeAt(d) * SET().voice * (partner ? 1 : AudioMix.staffGain()); if (volume <= 0.02) return;
    const a = VoiceLines.play(speakerOf(human), text, { volume });
    if (!a) return;
    sayAudio = a; human.state.speaking = true;
    a.onended = a.onerror = () => { human.state.speaking = false; if (sayAudio === a) sayAudio = null; };
  } catch {}
}
/** Whose voice a scripted line uses (static/voice_lines/manifest.json speakers). */
function speakerOf(h) {
  if (h === greeter) return "concierge";
  if (h === receptionist) return "receptionist";
  if (h === waitress) return "waiter";
  if (h === roof?.bartender) return "bartender";
  if (h === roof?.chef) return "chef";
  if (h === roof?.hamChef) return "ham_chef";
  if (h === npc) return VoiceLines.speakerFor(npcChar);
  const p = roofPeople.find((x) => x.h === h);
  return p ? VoiceLines.speakerFor(p.c) : null;
}
/** Voices fade with distance: full volume within ~2 m, silent beyond ~4.5 m (subtitles still show). */
function volumeAt(d) { return d <= HEAR.full ? 1 : Math.max(0, 1 - (d - HEAR.full) / (HEAR.silent - HEAR.full)); }
/** Who's saying a scripted line (for the subtitle). */
function nameOf(h) {
  if (h === greeter) return "Concierge";
  if (h === receptionist) return "Receptionist";
  if (h === npc) return npcChar ? firstName(npcChar) : "";
  const p = roofPeople.find((x) => x.h === h); if (p) return firstName(p.c);
  if (h === roof?.bartender) return "Bartender";
  if (h === waitress) return "Waiter";
  return "";
}
function updateSay() {
  UI.say.style.display = "none";   // scripted lines show as subtitles now
  if (!sayInfo || performance.now() > sayInfo.until) { if (sayInfo) sayInfo.human.state.speaking = false; sayInfo = null; return; }
  return;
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
const heldMesh = () => (held?.type === "plate" ? plateMesh : held?.type === "cup" ? cupMesh : drinkMesh);
const REST = { drink: [0.22, -0.2, -0.42, 0], plate: [0.16, -0.25, -0.42, 0.35], cup: [0.2, -0.21, -0.4, 0] };
const heldName = () => (held?.type === "plate" ? "plate" : held?.type === "cup" ? "cup" : "glass");
const content = () => (held?.type === "plate" ? food : held?.type === "cup" ? cupLiquid : liquid);
function giveItem(type, fromHuman, lines, gender) {
  fromHuman.turnToward(Math.atan2(player.x - fromHuman.root.position.x, player.z - fromHuman.root.position.z), 1);
  say(fromHuman, lines[Math.floor(Math.random() * lines.length)], gender, 3000);
  held = { type, level: 1, drank: false, pending: true };
  setTimeout(() => {
    if (!held) return; held.pending = false;
    const hm = heldMesh(), r = REST[type];
    hm.position.set(r[0], r[1], r[2]); hm.rotation.set(r[3], 0, 0); hm.visible = true;
    if (type === "plate") food.scale.setScalar(1); else content().scale.y = 1;
    actTip(type === "plate" ? "E · Eat" : "E · Drink");
  }, 1100);
}
function getDrink() { giveItem("drink", roof.bartender, ["Here you go — mulled wine!", "One festive spritz, coming up.", "Cheers! Enjoy the party."], "male"); }
function getFood(kind) {
  foodSlices.forEach((sl) => sl.material.color.set(kind === "ham" ? "#e8998d" : "#d9a066"));
  giveItem("plate", kind === "ham" ? roof.hamChef : roof.chef, kind === "ham" ? ["A slice of glazed ham — Merry Christmas!", "Honey glaze, cloves, the works. Enjoy!", "Ham's the crowd favourite tonight."]
    : ["Fresh off the bird — enjoy!", "There you go. Gravy's on the side.", "Merry Christmas — tuck in!"], kind === "ham" ? "female" : "male");
}
/** The food station you're standing at and facing (turkey or ham), if any. */
function nearFood() {
  if (area !== "roof" || held) return null;
  return roof.foodStations.find((f) => { const dx = player.x - f.x, dz = player.z - f.z; return Math.abs(dx) < f.half + 0.3 && dz > 0.4 && dz < 1.9 && Math.cos(player.yaw) > 0.45; }) || null;
}
function nearWaitress() {
  if (area !== "roof" || held || !waitress) return false;
  const dx = waitress.root.position.x - player.x, dz = waitress.root.position.z - player.z, d = Math.hypot(dx, dz);
  return d < 1.9 && Math.cos(Math.atan2(-dx, -dz) - player.yaw) > 0.5;
}
function takeFromTray() {
  waitress.pause = Math.max(waitress.pause, 3.5); waitress.state.walking = false;
  giveItem("drink", waitress, ["Mulled wine? Here you go.", "Something festive for you!", "Please, help yourself."], "male");   // a waiter (male avatar)
}
function nearMachine() {
  if (area !== "roof") return false;
  const m = roof.machine, dx = m.x - player.x, dz = m.z - player.z;
  return Math.hypot(dx, dz) < 1.4 && Math.cos(Math.atan2(-dx, -dz) - player.yaw) > 0.5;
}
function recycle() {
  const hm = heldMesh(); hm.visible = false; held = null; drinkAnim = null;
  setMachineScreen("THANK YOU!", "+1 POINT");
  beep(); actTip("Recycled. Every bit helps!");
}
function setMachineScreen(a, b) {
  const tex = roof.machine.face.material.map, c = tex.userData.canvas, g = c.getContext("2d");
  g.clearRect(0, 0, c.width, c.height); roof.machine.draw(g, c.width, c.height);
  if (a) { g.fillStyle = "#0b1f17"; g.fillRect(c.width * 0.15, c.height * 0.28, c.width * 0.7, c.height * 0.2); g.fillStyle = "#fde047"; g.font = `700 ${c.height * 0.06}px ui-monospace, monospace`; g.textAlign = "center"; g.fillText(a, c.width / 2, c.height * 0.36); g.fillText(b, c.width / 2, c.height * 0.43); }
  tex.needsUpdate = true; machineMsgUntil = a ? performance.now() + 3500 : 0;
}
function beep() { try { const ctx = ding.ctx || (ding.ctx = new (window.AudioContext || window.webkitAudioContext)()); [[1320, 0], [1760, 0.12]].forEach(([f, at]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, ctx.currentTime + at); g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.15); o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.2); }); } catch {} }
function crash() {   // glass / plate breaking: a short burst of bright noise
  if (window.Sfx?.play("glass_break", 0.5)) return;
  try {
    const ctx = ding.ctx || (ding.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const len = ctx.sampleRate * 0.5, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * (Math.random() < 0.02 ? 3 : 1);
    const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; hp.type = "highpass"; hp.frequency.value = 2500; g.gain.value = 0.35;
    src.connect(hp).connect(g).connect(ctx.destination); src.start();
  } catch {}
}
/** Breaks on the floor: shards + a little spill. Nearby people look up, surprised; the cleaner comes over. */
function shatter(c) {
  const p = c.cup.position.clone(); c.cup.removeFromParent();
  const g = new THREE.Group(); g.position.set(p.x, 0, p.z); scene.add(g);
  const plate = c.plate;
  const shardMat = plate ? new THREE.MeshStandardMaterial({ color: "#bdb7ab", roughness: 0.6, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: "#e0f2fe", transparent: true, opacity: 0.6, roughness: 0.1, side: THREE.DoubleSide });
  for (let i = 0; i < 11; i++) {
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.015 + Math.random() * 0.025, 3), shardMat);
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.32;
    sh.position.set(Math.cos(a) * r, 0.004, Math.sin(a) * r); sh.rotation.set(-Math.PI / 2, 0, Math.random() * 6); g.add(sh);
  }
  const spill = new THREE.Mesh(new THREE.CircleGeometry(plate ? 0.1 : 0.14, 14), new THREE.MeshStandardMaterial({ color: plate ? "#d9a066" : "#5b1414", roughness: 0.2, transparent: true, opacity: 0.85 }));
  spill.rotation.x = -Math.PI / 2; spill.position.y = 0.003; spill.scale.set(1, 0.7, 1); g.add(spill);
  crash();
  const now = performance.now();
  [...roofPeople.map((x) => x.h), waitress, rover, roof.bartender, roof.chef, roof.hamChef, ...loungeGuests].forEach((h) => {
    if (h && Math.hypot(h.root.position.x - p.x, h.root.position.z - p.z) < 6) h.state.surpriseUntil = now + 1600 + Math.random() * 600;
  });
  litter.push({ obj: g, x: p.x, z: p.z, floor: true, readyAt: now + 1200 });
  c.cup = g;
}
/** A quick sip / bite: up to your mouth, the wine level drops or the food gets smaller, back down. */
function drink() {
  if (!held || held.pending || drinkAnim) return;
  drinkAnim = { t: 0, from: held.level, to: Math.max(0.15, held.level - 0.35) };
}
function updateDrink(dt) {
  if (!drinkAnim) return;
  const a = drinkAnim, hm = heldMesh(), r = REST[held.type], plate = held.type === "plate";
  a.t += dt / (plate ? 1.3 : 1.5);
  const up = a.t < 0.3 ? a.t / 0.3 : a.t < 0.7 ? 1 : Math.max(0, 1 - (a.t - 0.7) / 0.3);
  const e = up * up * (3 - 2 * up);
  if (plate) { hm.position.set(r[0] - 0.12 * e, r[1] + 0.1 * e, r[2] + 0.12 * e); hm.rotation.x = r[3] + 0.35 * e; }
  else { hm.position.set(r[0] - 0.2 * e, r[1] + 0.13 * e, r[2] + 0.2 * e); hm.rotation.x = 1.15 * e; }
  if (a.t > 0.3 && a.t < 0.7) held.level = a.from + (a.to - a.from) * ((a.t - 0.3) / 0.4);
  if (plate) food.scale.setScalar(0.35 + 0.65 * held.level); else content().scale.y = held.level;
  if (a.t >= 1) {
    drinkAnim = null; held.level = a.to; held.drank = true;
    actTip(`E · Put the ${heldName()} down` + (seat ? " · walk to stand up" : ""));
  }
}
/** Put it down: on the nearest table, counter or bar if you're beside one, otherwise it drops to the floor. */
function putDown() {
  if (!held || drinkAnim) return;
  const hm = heldMesh(), plate = held.type === "plate";
  const fx = player.x - Math.sin(player.yaw) * 0.55, fz = player.z - Math.cos(player.yaw) * 0.55;
  let best = null, bestD = 1.1;
  for (const sf of roof.surfaces) { const d = Math.hypot(sf.x - fx, sf.z - fz) - sf.r; if (d < bestD) { best = sf; bestD = d; } }
  const cup = new THREE.Group();
  hm.children.forEach((c) => cup.add(c.clone()));
  hm.getWorldPosition(cup.position); scene.add(cup);
  const h = plate ? 0.008 : 0.055;
  let tx = fx, tz = fz, ty = h, tip = false;
  if (best) {   // a spot on that surface, as close to you as it allows
    const dx = fx - best.x, dz = fz - best.z, d = Math.hypot(dx, dz), r = best.r * 0.75;
    if (d > r) { tx = best.x + (dx / d) * r; tz = best.z + (dz / d) * r; }
    ty = best.y + h;
  }
  const pc = { cup, vy: 0, tx, ty, tz, tip, done: false, floor: !best, plate: plate || held.type === "cup" };
  putCups.push(pc);
  if (best) litter.push({ obj: cup, x: tx, z: tz, floor: false, readyAt: performance.now() + 20000 });   // left on a table: cleared away later
  if (putCups.length > 14) { const old = putCups.shift(); old.cup.removeFromParent(); litter = litter.filter((l) => l.obj !== old.cup); }
  hm.visible = false; held = null;
  actTip(best ? "" : "Smash! Someone will sweep that up.");
}
function updateCups(dt) {
  for (const c of putCups) {
    if (c.done) continue;
    const p = c.cup.position;
    p.x += (c.tx - p.x) * Math.min(1, dt * 10); p.z += (c.tz - p.z) * Math.min(1, dt * 10);
    c.vy -= 9.8 * dt; p.y += c.vy * dt;
    if (c.tip) c.cup.rotation.z = Math.min(Math.PI / 2, c.cup.rotation.z + dt * 6);
    else c.cup.rotation.x *= 0.8;
    if (p.y <= c.ty) { p.y = c.ty; c.done = true; if (c.floor) shatter(c); }
  }
}
// You can sit while roaming or mid-conversation (the chat carries on). The seat someone saved for you ("take the seat
// next to me") works from anywhere close by, aimed or not, and glows until you sit.
function aimedStool() {
  if (area !== "roof" || seat || !(state === "roam" || (state === "talking" && inChat()))) return null;
  if (savedSeat && !savedSeat.seat.taken && Math.hypot(savedSeat.seat.x - player.x, savedSeat.seat.z - player.z) < 1.8) return savedSeat.seat;
  const free = roof.seats.filter((x) => !x.taken); const hit = aimAt(free.map((x) => x.hit), 2.2); return free.find((x) => x.hit === hit) || null;
}
function sitOn(stool) {
  seat = stool; if (state !== "talking") state = "seated";
  Object.assign(player, { x: stool.x, z: stool.z, yaw: stool.yaw, pitch: -0.05, eye: stool.eye || 1.48 });
  clearSavedSeat();
  actTip(held ? "E · " + (held.type === "plate" ? "Eat" : "Drink") + " · walk to stand up" : stool.kind === "stool" ? "E · Get a drink · walk to stand up" : "E · Stand up");
}
let savedSeat = null;   // { seat, ring }
function saveSeatFor(st) {
  clearSavedSeat();
  if (!st || st.taken) return;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 32), new THREE.MeshBasicMaterial({ color: "#fcd34d", transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(st.x, 0.5, st.z); scene.add(ring);
  savedSeat = { seat: st, ring };
}
function clearSavedSeat() { if (savedSeat) { scene.remove(savedSeat.ring); savedSeat.ring.geometry.dispose(); savedSeat = null; } }
function standUp() {
  if (!seat) return;
  // step out to the seat's stand-up spot; if that's blocked (a fire pit, a table), the nearest free spot around the seat
  const tryAt = [[seat.stand?.x ?? seat.x + 0.6, seat.stand?.z ?? seat.z]];
  for (let r = 0.7; r <= 1.6; r += 0.3) for (let a = 0; a < 16; a++) tryAt.push([seat.x + Math.cos(a * Math.PI / 8) * r, seat.z + Math.sin(a * Math.PI / 8) * r]);
  const free = tryAt.find(([x, z]) => !collides(x, z)) || tryAt[0];
  Object.assign(player, { x: free[0], z: free[1], eye: EYE });
  seat = null; if (state !== "talking") state = "roam";   // standing up mid-conversation keeps the conversation
}

// ---------------- movement + collisions ----------------
function collides(x, z) {
  if (area === "roof") {
    if (z > ROOF.maxZ - PLAYER_R) {   // the two rooftop lift cars
      const L = roof.lifts.reduce((a, b) => (Math.abs(x - a.cx) < Math.abs(x - b.cx) ? a : b));
      if (Math.abs(x - L.cx) > ROOF_CAR.w / 2 - PLAYER_R || z > roof.carZ + ROOF_CAR.d / 2 - PLAYER_R) return true;
      const doorway = Math.abs(x - L.cx) < 0.6 - PLAYER_R * 0.6 && L.doors.open > 0.8;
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

function sceneDestinations() {
  if (area === "lobby") return [
    { id: "reception", label: "reception desk and receptionist", kind: "place", x: 6.2, z: 0.5 },
    ...["A", "B"].map((id) => ({ id: `lift:${id}`, label: id === "A" ? "elevator pitch lift entrance" : "networking rooftop lift entrance",
      kind: "place", x: buttons[id].mesh.getWorldPosition(new THREE.Vector3()).x, z: LOBBY.minZ + 0.6 })),
  ];
  const people = roofPeople.filter((p) => !p.away && !p.h.leaving && !p.walkOff && !p.leading && p.h.root.visible);
  const individual = people.map((p) => ({ id: `person:${p.c.id}`, label: p.c.profile.full_name, kind: "person", count: 1,
    x: p.h.root.position.x, z: p.h.root.position.z }));
  const groups = [...new Set(people.map((p) => p.group))].map((g) => {
    const members = people.filter((p) => p.group === g);
    return { id: `group:${g}`, label: `${members.length} people talking: ${members.map((p) => firstName(p.c)).join(", ")}`,
      kind: "group", count: members.length, x: members.reduce((s, p) => s + p.h.root.position.x, 0) / members.length,
      z: members.reduce((s, p) => s + p.h.root.position.z, 0) / members.length,
      members: members.map((p) => ({ x: p.h.root.position.x, z: p.h.root.position.z })) };
  }).filter((g) => g.count >= 2);
  const places = Object.entries(roof.spots).map(([id, spot]) => ({ id: `place:${id}`, label: spot.label, kind: "place", x: spot.npc.x, z: spot.npc.z }));
  // Food is anchored to its actual counter, rather than an invitation's standing spot.
  const foodTarget = places.find((p) => p.id === "place:food");
  if (foodTarget && roof.foodStations[0]) Object.assign(foodTarget, { x: roof.foodStations[0].x, z: roof.foodStations[0].z, label: "food counter and chef" });
  return [...groups, ...individual, ...places];
}

function inNavigationView(target) {
  camera.updateMatrixWorld();
  const point = new THREE.Vector3(target.x, 1.25, target.z);
  const clip = point.clone().project(camera);
  if (clip.z < -1 || clip.z > 1 || Math.abs(clip.x) > 1 || Math.abs(clip.y) > 1) return null;
  const origin = new THREE.Vector3(player.x, player.eye, player.z), delta = point.clone().sub(origin);
  const distance = delta.length(), ray = new THREE.Ray(origin, delta.normalize());
  const hit = new THREE.Vector3();
  for (const c of colliders) {
    if ((area === "roof") !== c.id.startsWith("roof:")) continue;
    const bounds = new THREE.Box3(new THREE.Vector3(c.minX, c.minY ?? 0, c.minZ), new THREE.Vector3(c.maxX, c.maxY ?? 0, c.maxZ));
    if (ray.intersectBox(bounds, hit) && hit.distanceTo(origin) < distance - 0.5) return null;
  }
  return { id: target.id, label: target.label, kind: target.kind, count: target.count || 0,
    screen_x: +clip.x.toFixed(3), distance: +distance.toFixed(2) };
}

function navigationTargets() {
  return sceneDestinations().map(inNavigationView).filter(Boolean);
}

function navigateTo(id) {
  cancelVoiceMovement();
  const target = sceneDestinations().find((t) => t.id === id);
  if (navigationContext().reason || !target || !inNavigationView(target)) return { ok: false, message: "That destination is no longer in view. Look toward it and try again." };
  let best = null;
  for (const anchor of target.members || [target]) for (let k = 0; k < 16; k++) {
    const angle = k * Math.PI / 8, radius = target.kind === "place" ? 1.5 : 1.25;
    const x = anchor.x + Math.cos(angle) * radius, z = anchor.z + Math.sin(angle) * radius;
    if (collides(x, z)) continue;
    const path = navPath(player.x, player.z, x, z, true);
    if (!path.length || Math.hypot(path.at(-1)[0] - x, path.at(-1)[1] - z) > 0.1) continue;
    let last = [player.x, player.z], length = 0;
    for (const point of path) { length += Math.hypot(point[0] - last[0], point[1] - last[1]); last = point; }
    if (!best || length < best.length) best = { path, length };
  }
  if (!best) return { ok: false, message: "I can't find a clear walking route there. Try another destination." };
  voiceRoute = { id, x: target.x, z: target.z, path: best.path, index: 0, stuck: 0, elapsed: 0 };
  navigationOutcome = { id, status: "moving" };
  return { ok: true, targetId: id, message: `Walking toward ${target.label}. Press M or use WASD to cancel.` };
}

function cancelVoiceMovement() {
  if (voiceRoute) navigationOutcome = { id: voiceRoute.id, status: "cancelled" };
  voiceMove = null; voiceRoute = null;
}

function updateVoiceRoute(dt) {
  if (!voiceRoute) return;
  if (navigationContext().reason) { cancelVoiceMovement(); return; }
  if (state === "roofArrive" && roof.lifts[roofCar].doors.open < 0.85) return;
  const r = voiceRoute, target = sceneDestinations().find((t) => t.id === r.id);
  if (!target || Math.hypot(target.x - r.x, target.z - r.z) > 1) {
    cancelVoiceMovement(); window.VoiceNav?.status("The destination moved. Look toward it and ask again."); return;
  }
  const goal = r.path[r.index], dx = goal[0] - player.x, dz = goal[1] - player.z, distance = Math.hypot(dx, dz);
  if (distance < 0.08) {
    if (++r.index >= r.path.length) {
      turnToFace(Math.atan2(-(target.x - player.x), -(target.z - player.z)), 1);
      cancelVoiceMovement(); navigationOutcome = { id: target.id, status: "arrived" };
      window.VoiceNav?.status(`Arrived near ${target.label}`);
    }
    return;
  }
  const step = Math.min(distance, SPEED * dt), oldX = player.x, oldZ = player.z;
  if (!collides(player.x + dx / distance * step, player.z)) player.x += dx / distance * step;
  if (!collides(player.x, player.z + dz / distance * step)) player.z += dz / distance * step;
  turnToFace(Math.atan2(-dx, -dz), dt); player.bob += dt * 9;
  r.elapsed += dt;
  r.stuck = Math.hypot(player.x - oldX, player.z - oldZ) < 0.005 ? r.stuck + dt : 0;
  if (r.stuck > 0.8 || r.elapsed > 40) { cancelVoiceMovement(); window.VoiceNav?.status("The route is blocked. Try another destination or use WASD."); }
}

function navigationContext() {
  let reason = "";
  if (S.screen !== "lift3d" || document.body.classList.contains("menu-open")) reason = "Open the lobby or rooftop to navigate";
  else if (!S.ended || S.conv || chatStarting) reason = "Paused during conversation — WASD available";
  else if (MOVE_KEYS.some((key) => keys.has(key))) reason = "Voice paused while keyboard movement is active";
  else if (typing || phone.open || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
    || [UI.panel, $("helpPanel"), $("load3d")].some((el) => el && !el.classList.contains("hidden"))) reason = "Paused while a panel is open";
  else if (!WALKABLE.includes(state) || guide?.lead || invite?.stage === "walk" || intro) reason = "Paused during lift travel or guided movement";
  else if (seat) reason = "Stand up to use voice navigation";
  const showIndicator = S.screen === "lift3d" && area === "roof" && (state === "roofArrive" || player.z < ROOF.maxZ)
    && ["roofArrive", "roam", "talking", "seated", "roofCalling", "roofOpen"].includes(state)
    && !document.body.classList.contains("menu-open");
  // Stepping out of the arriving rooftop lift is part of the same navigation journey.
  const navigationState = state === "roofArrive" ? "roam" : state;
  return { key: `${S.screen}:${area}:${navigationState}:${!!reason}`, reason, showIndicator };
}

function voiceCommand(action) {
  if (action === "stop") { cancelVoiceMovement(); return true; }
  if (navigationContext().reason || MOVE_KEYS.some((key) => keys.has(key))) return false;
  voiceRoute = null;
  const moves = { forward: [1, 0], back: [-1, 0], left: [0, -1], right: [0, 1] };
  const turns = { turnLeft: Math.PI / 4, turnRight: -Math.PI / 4, turnAround: Math.PI };
  if (moves[action]) voiceMove = { f: moves[action][0], s: moves[action][1], remaining: 1 / SPEED };
  else if (turns[action]) voiceMove = { turn: turns[action], remaining: 0.4 };
  else return false;
  return true;
}

function movePlayer(dt) {
  if (!WALKABLE.includes(state) || invite?.stage === "walk" || typing || guide?.lead) return;
  if (state === "seated" || (state === "talking" && seat)) {   // seated you can look around but not walk: E stands you up
    if (seat.kind === "stool" && ["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].some((k) => keys.has(k))) standUp();   // a bar stool: E gets a drink, so walking gets you up
    return;
  }
  let f = 0, s = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) f += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) f -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) s += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) s -= 1;
  if (f || s) voiceMove = null; // physical movement always wins
  else if (voiceMove) {
    if (navigationContext().reason) voiceMove = null;
    else {
      const step = Math.min(dt, voiceMove.remaining);
      if (voiceMove.turn) player.yaw += voiceMove.turn * step / 0.4;
      else { f = voiceMove.f; s = voiceMove.s; dt = step; }
      voiceMove.remaining -= step;
      if (voiceMove.remaining < 0.0001) voiceMove = null;
    }
  }
  if (f || s) {
    const len = Math.hypot(f, s), sp = SPEED * (running && f > 0 ? RUN : 1) * dt / len;
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    const dx = (-sin * f + cos * s) * sp, dz = (-cos * f - sin * s) * sp;
    if (!collides(player.x + dx, player.z)) player.x += dx;
    if (!collides(player.x, player.z + dz)) player.z += dz;
    player.bob += dt * (running && f > 0 ? 13 : 9);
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

// ---- the receptionist explains how to play ----
function nearReception() {
  if (area !== "lobby") return false;
  const dx = 7.1 - player.x, dz = 0.5 - player.z;
  return player.x > 4.2 && player.x < 5.9 && Math.abs(dz) < 1.7 && Math.cos(Math.atan2(-dx, -dz) - player.yaw) > 0.5;
}
function askReceptionist() {
  receptionist.state.mood = "happy";
  say(receptionist, "Welcome to Skyline Tower! Here's how it all works.", "female", 2500);
  document.exitPointerLock?.();
  $("helpPanel").classList.remove("hidden");
  $("helpClose").onclick = () => $("helpPanel").classList.add("hidden");
}

function interact() {
  if (area === "roof" && state === "talking" && inChat() && !typing) {   // mid-conversation: sit down / stand up, the chat carries on
    if (seat) return seat.kind === "stool" ? null : standUp();
    const st = aimedStool(); if (st) return sitOn(st);
    return;
  }
  if (state === "lobby" && !hovered && nearReception()) return askReceptionist();
  if (state === "lobby" && hovered === "A") return callLift("A");
  if (state === "lobby" && hovered === "B") return callLift("B");
  if (state === "roam" && hovered?.startsWith("down")) return callRoofLift(+hovered.slice(4));
  if (state === "roam" || state === "seated") {
    if (held && !held.pending && nearMachine() && state === "roam") return recycle();
    if (held && !held.pending) return held.drank ? putDown() : drink();
    if (held) return;
    if (nearWaitress()) return takeFromTray();
    if (nearBar() && (state === "roam" || seat?.kind === "stool")) return getDrink();   // works from a bar stool too
    if (state === "seated") return standUp();
    const st = aimedStool(); if (st) return sitOn(st);
    const fs = nearFood(); if (fs) return getFood(fs.kind);
  }
}

// ---------------- lifts ----------------
function callLift(id) {
  state = id === "A" ? "calling" : "callingB"; callT = 0; curFloor = id === "A" ? 12 : 5;
  buttons[id].mesh.material.color.set("#fde68a"); buttons[id].mesh.material.emissive.set("#f59e0b");
  hint("The lift is on its way…");
}
function openDoors(id) { doors[id].target = 1; window.Sfx?.play("lift_doors", 0.35); }
function closeDoors(id) { doors[id].target = 0; }
function resetButton(id) { buttons[id].mesh.material.color.set("#e5e7eb"); buttons[id].mesh.material.emissive.set("#000000"); }

function board() {
  state = "boarding"; boardT = 0;
  closeDoors("A");
  focus = npc; focusChar = npcChar;
  glanceUntil = performance.now() + 3500;   // they look up at you, then back at the phone
  hint("");
}

function boardB() {
  state = "ridingB"; rideT = 0; curFloor = 0;
  closeDoors("B"); hint(""); resetButton("B");
  prepareRoof(false);   // build the party now, while the lift rides up, so the doors open without a stutter
}

// ---------------- no lag at the rooftop doors ----------------
// The heavy work (creating the guests, compiling shaders, uploading textures) happens during the ride, out of sight:
// the guests are set up as soon as you board, then the rooftop is drawn once in each direction into a tiny hidden image.
let roofPrepared = null, warmQueue = [];
function prepareRoof(withLiftPerson) {
  setupRoofPeople(withLiftPerson); roofPrepared = { withLiftPerson };
  warmQueue = [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.8, -0.8].map((yaw) => ({ yaw }));
  try { renderer.compileAsync?.(scene, camera).catch(() => {}); } catch {}
}
let warmRT = null, warmCam = null;
function warmStep() {   // one hidden render per frame, so the ride itself stays smooth
  const w = warmQueue.shift(); if (!w) return;
  warmRT ||= new THREE.WebGLRenderTarget(192, 128); warmCam ||= new THREE.PerspectiveCamera(80, 1.5, 0.05, 700);
  warmCam.position.set(RX, 1.6, 6.5); warmCam.rotation.set(-0.08, w.yaw, 0, "YXZ"); warmCam.updateMatrixWorld();
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(warmRT); renderer.render(scene, warmCam); renderer.setRenderTarget(prev);
}

function fade(text, mid, total = 1800) {
  const el = UI.fade; el.textContent = text || ""; el.classList.add("on");
  setTimeout(() => { try { mid?.(); } catch (e) { console.warn(e); } }, total * 0.45);
  setTimeout(() => el.classList.remove("on"), total * 0.7);
}

function showTitle(text) {
  UI.title.textContent = text;
  UI.title.classList.remove("show"); void UI.title.offsetWidth; UI.title.classList.add("show");
  clearTimeout(showTitle.t); showTitle.t = setTimeout(() => UI.title.classList.remove("show"), 3800);   // don't replay when the screen is shown again
}

/** Put the player in the rooftop lift car (doors closed), keeping their position/view inside the car. */
function placeInRoofCar(dx = 0, dz = 0.2, yawOffset = Math.PI, car = 0) {
  setArea("roof"); roofCar = car;
  const L = roof.lifts[car];
  player.x = L.cx - dx; player.z = roof.carZ - dz; player.eye = EYE;
  player.yaw = Math.round((player.yaw + yawOffset) / (Math.PI / 2)) === 0 ? 0 : player.yaw + yawOffset;
  if (yawOffset) player.yaw = 0;   // arriving by lift: you end up facing the doors
  L.doors.open = 0; L.doors.target = 0; setDisplay("inR" + car, "R", "");
  cloudsIn();   // arrive in the clouds, which clear as the doors open
}

/** Doors open onto the party. */
function openOntoRoof(withLiftPerson) {
  if (!roofPrepared || roofPrepared.withLiftPerson !== withLiftPerson) setupRoofPeople(withLiftPerson);
  roofPrepared = null;
  ding(); roof.lifts[roofCar].doors.target = 1;
  showTitle("Networking Event");
  setTimeout(() => actTip("Walk up to someone, face them and just start talking"), 3200);
  state = "roofArrive"; openT = 0;
  window.VoiceNav?.onRoofArrival();
}

// test helper / quick jump: straight into the rooftop lift with the doors opening
function arriveRooftop() { player.yaw = 0; placeInRoofCar(0, 0.2, 0); openOntoRoof(false); }

function callRoofLift(car = 0) {
  state = "roofCalling"; callT = 0; roofCar = car;
  roof.lifts[car].button.material.emissive.set("#f59e0b");
  hint("The lift is on its way…");
}

function arriveLobbyByLift() {
  crowd?.silence();
  const dx = player.x - roof.lifts[roofCar].cx, dz = player.z - roof.carZ;
  setArea("lobby"); cloudsIn();
  if (outcome || lastPitchId && npc && !npc.root.visible) {   // the pitch person has left the lift: a new person takes their place
    outcome = null; chooseNpc();
    doors.A.open = doors.A.target = 0; setDisplay("A", "12", ""); setDisplay("in", "G", ""); resetButton("A");
  }
  player.x = LIFT_B - dx; player.z = CZ_B - dz; player.yaw = Math.PI;   // facing the lobby doors
  if (cityGroup) cityGroup.position.y = 0;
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

/** Thick cloud right now, clearing over ~1.8 s to the area's normal sky (the express lift passes through the clouds). */
function cloudsIn() {
  const normal = { fog: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far, bg: scene.background.clone() };
  scene.fog.color.set(CLOUD); scene.fog.near = 1.8; scene.fog.far = 4.5; scene.background.set(CLOUD);
  if (area === "roof" && roof.dome) { roof.dome.material.fog = true; roof.dome.material.needsUpdate = true; }
  fogAnim = { t: 0, dur: 1.9, delay: 0.5, from: { fog: new THREE.Color(CLOUD), near: 1.8, far: 4.5, bg: new THREE.Color(CLOUD) }, to: normal };
}
/** Fade into cloud over the last part of a ride. k: 0 → 1. */
function cloudsOut(k) {
  if (!cloudsOut.base || cloudsOut.base.area !== area) cloudsOut.base = { area, fog: scene.fog.color.clone(), near: scene.fog.near, far: scene.fog.far, bg: scene.background.clone() };
  const b = cloudsOut.base, c = new THREE.Color(CLOUD);
  scene.fog.color.copy(b.fog).lerp(c, k); scene.background.copy(b.bg).lerp(c, k);
  scene.fog.near = b.near + (1.8 - b.near) * k; scene.fog.far = b.far + (4.5 - b.far) * k;
  if (area === "roof" && roof.dome && k > 0 && !roof.dome.material.fog) { roof.dome.material.fog = true; roof.dome.material.needsUpdate = true; }
}
function updateFog(dt) {
  if (!fogAnim) return;
  const a = fogAnim; a.t += dt;
  const k = Math.min(1, Math.max(0, (a.t - a.delay) / a.dur)), e = k * k * (3 - 2 * k);
  scene.fog.color.copy(a.from.fog).lerp(a.to.fog, e); scene.background.copy(a.from.bg).lerp(a.to.bg, e);
  scene.fog.near = a.from.near + (a.to.near - a.from.near) * e; scene.fog.far = a.from.far + (a.to.far - a.from.far) * e;
  if (k >= 1) { fogAnim = null; cloudsOut.base = null; if (roof.dome?.material.fog) { roof.dome.material.fog = false; roof.dome.material.needsUpdate = true; } }
}
/** A short tip at the bottom of the screen after you do something (what you can do next); gone after 3 seconds. */
function actTip(text, ms = 3000) {
  if (!UI.act) return;
  UI.act.textContent = text || ""; UI.act.classList.toggle("show", !!text);
  clearTimeout(actTimer); actTimer = setTimeout(() => UI.act.classList.remove("show"), ms);
}

function showToast(text = "Your elevator pitch report is saved.") {
  UI.toast.firstChild.textContent = text + " ";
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
    UI.note.textContent = channel === "voice" ? (S.status.voice_ready ? "Headphones recommended. It's your move." : "Voice needs the ElevenLabs key. Use text for now.") : "Type what you'd say (they'll answer out loud). It's your move." + (S.status.mock_mode ? " Offline mode: replies are placeholders until a Claude or OpenAI key is added." : "");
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

/** Elevator pitch: once the doors close and you're beside them, the conversation starts by itself (voice if set up). */
let liftClock = 0;   // Date.now() when THIS pitch's conversation started (0 = not started yet)
async function startPitch() {
  state = "riding"; lastUserAt = performance.now(); liftClock = 0;
  const channel = S.status?.voice_ready ? "voice" : "text";
  window.VoiceProximity?.onPlayerNear?.(npcChar.id);
  try {
    await startConversation({ profile: npcChar.profile, personality: npcChar.personality, mode: "lift", channel,
      voice_id: voiceFor(npcChar, (S.characters || []).indexOf(npcChar)), origin: "lift3d", npcId: npcChar.id, view: "3d", gender: npcChar.look?.body || npcChar.voice_hint?.gender, inWorld: true });
    liftClock = S.startedAt || Date.now();
    actTip(channel === "voice" ? "They glance up from their phone… You have until their floor." : "Voice isn't set up: press Enter to type what you'd say", 4500);
  } catch (e) { showStartPanel(); UI.msg.textContent = e.message; }   // fallback: the old start panel
}
function showStartPanel() {
  state = "ready";
  showPanel(npcChar, "You recognise them. They glance up from their phone… then back down. You have until their floor — it's your move.", async (channel) => {
    state = "riding"; lastUserAt = performance.now(); liftClock = 0;
    try {
      await startConversation({ profile: npcChar.profile, personality: npcChar.personality, mode: "lift", channel,
        voice_id: voiceFor(npcChar, (S.characters || []).indexOf(npcChar)), origin: "lift3d", npcId: npcChar.id, view: "3d", gender: npcChar.look?.body || npcChar.voice_hint?.gender, inWorld: true });
      liftClock = S.startedAt || Date.now();
    } catch (e) { state = "ready"; throw e; }
  }, false);
}

/** Other guests on the roof this person knows (only facts from the character data). */
function peopleHere(c) {
  return (c.connections || []).map((k) => {
    const o = roofPeople.find((p) => p.c.id === k.id)?.c; if (!o) return null;
    return { id: o.id, name: o.profile.full_name, title: o.profile.current_title, company: o.profile.current_company, relation: k.relation };
  }).filter(Boolean);
}

// ---------------- walk-up talking (no E, no chat box) ----------------
// Stand within ~1.5 m of someone and face them: they turn to you and the conversation starts (voice when set up).
// Walk ~3 m away to end it; turn to someone else nearby for 2 s to switch to them. Each chat is saved like before.
let approach = null, chatStarting = false, awayT = 0, switchT = 0, pendingSwitch = null, typing = false, lastVol = -1;
// group chat: walk up to a pair or trio and you talk to all of them; the one you faced leads
let chatGroup = [], groupSpeaker = null, groupSeq = 0;

/** The guest you'd be talking to right now: close by and the one you're facing most directly. */
function talkCandidate(exclude = null) {
  const fwd = camera.getWorldDirection(new THREE.Vector3()); fwd.y = 0; fwd.normalize();
  const reach = seat ? TALK.reachSeated : TALK.reach;
  let best = null, bestS = Infinity;
  for (const p of roofPeople) {
    if (p === exclude || p.away || p.cool || p.h.leaving || p.walkOff || p.leading) continue;
    const dx = p.h.root.position.x - player.x, dz = p.h.root.position.z - player.z, d = Math.hypot(dx, dz);
    if (d > reach || d < 0.01) continue;
    const facing = (fwd.x * dx + fwd.z * dz) / d;
    if (facing < (seat ? TALK.faceSeated : TALK.face)) continue;   // seated you can't turn your body, only your head
    const score = d * (2 - facing);
    if (score < bestS) { best = p; bestS = score; }
  }
  return best;
}
/** How directly you're facing someone (1 = straight at them). */
function facingOf(h) {
  const fwd = camera.getWorldDirection(new THREE.Vector3()); fwd.y = 0; fwd.normalize();
  const dx = h.root.position.x - player.x, dz = h.root.position.z - player.z, d = Math.hypot(dx, dz) || 1;
  return (fwd.x * dx + fwd.z * dz) / d;
}

/** Each frame while roaming: start a chat once you've stood facing someone for a moment. */
function updateApproach(dt) {
  for (const p of roofPeople) if (p.cool && Math.hypot(p.h.root.position.x - player.x, p.h.root.position.z - player.z) > TALK.end + 0.5) p.cool = false;
  if (phone.open || held?.pending || drinkAnim || (typeof S !== "undefined" && S.session && !S.ended) || !$("helpPanel")?.classList.contains("hidden")) { approach = null; return; }
  const c = talkCandidate();
  if (!c) { approach = null; return; }
  if (approach?.p !== c) approach = { p: c, t: 0 };
  approach.t += dt;
  c.h.state.lookAt = new THREE.Vector3(player.x, player.eye, player.z); c.h.state.phoneOut = false;   // they notice you
  if (approach.t >= TALK.dwell) { approach = null; beginChat(c); }
}

/** Everyone you're talking to: the person you faced plus the rest of their little group (pair or trio) who are close by. */
function groupFor(guest) {
  if (!guest.group || guest.group === "solo" || guest.group === "host") return [guest];
  const near = roofPeople.filter((p) => p !== guest && p.group === guest.group && !p.away && !p.h.leaving && !p.walkOff && !p.leading
    && Math.hypot(p.h.root.position.x - guest.h.root.position.x, p.h.root.position.z - guest.h.root.position.z) < TALK.end + 1.2);
  return [guest, ...near];
}
async function beginChat(guest, introBy = null, mode = "event") {
  chatGroup = introBy ? [guest] : groupFor(guest); groupSpeaker = null; groupSeq++;
  state = "talking"; focus = guest.h; focusChar = guest.c; invite = null; lastUserAt = performance.now();
  awayT = 0; switchT = 0; lastVol = -1; chatStarting = true;
  crowd?.silence();
  window.VoiceProximity?.onPlayerNear?.(guest.c.id, chatGroup.map((p) => p.c.id));
  const channel = S.status?.voice_ready ? "voice" : "text";
  const profile = { ...guest.c.profile, said_tonight: guest.c.ambient_lines || [], people_here: peopleHere(guest.c) };
  if (introBy) profile.introduced_by = { name: introBy.name, relation: introBy.relation };
  if (chatGroup.length > 1) {   // hand-off for the voice side: who else is in this conversation (see the group chat contract)
    profile.conversation_group = chatGroup.slice(1).map((p) => ({ id: p.c.id, name: p.c.profile.full_name, first_name: firstName(p.c),
      title: p.c.profile.current_title, company: p.c.profile.current_company, personality: p.c.personality, said_tonight: p.c.ambient_lines || [] }));
  }
  try {
    await startConversation({ profile, personality: guest.c.personality, mode, channel,
      voice_id: voiceFor(guest.c, (S.characters || []).indexOf(guest.c)), origin: "lift3d", npcId: guest.c.id, view: "3d", gender: guest.c.look?.body || guest.c.voice_hint?.gender, inWorld: true });
    if (channel === "text") actTip("Voice isn't set up: press Enter to type what you'd say", 4000);
  } catch (e) {
    actTip(e.message, 6000); guest.cool = true;
    if (state === "talking") { focus = null; focusChar = null; state = seat ? "seated" : "roam"; }
  } finally { chatStarting = false; }
}

/** Each frame during a chat: end it when you walk away, switch when you turn to someone else. */
function updateChatDistance(dt) {
  if (chatStarting || !inChat() || !focus || invite?.stage === "walk" || intro) return;
  const members = chatGroup.length ? chatGroup.map((p) => p.h) : [focus];
  const d = Math.min(...members.map((h) => Math.hypot(h.root.position.x - player.x, h.root.position.z - player.z)));
  // their voice fades with distance, like the crowd's
  const vol = Math.round(volumeAt(Math.max(0, d - 0.8)) * 20) / 20;
  if (vol !== lastVol) { lastVol = vol; try { S.conv?.setVolume?.({ volume: vol * SET().voice }); } catch {} }
  if (focus.leaving) return;
  awayT = d > TALK.end ? awayT + dt : 0;
  if (awayT > TALK.endAfter) return endChat("walked_away");
  const other = talkCandidate(roofPeople.find((p) => p.h === focus));
  if (other && chatGroup.includes(other)) { switchT = 0; return; }   // turning to someone in your group is just part of the chat
  switchT = other && facingOf(other.h) > 0.8 && facingOf(focus) < 0.35 ? switchT + dt : 0;
  if (switchT > TALK.switchAfter && !personal) { pendingSwitch = other; endChat("turned_to_someone_else"); }
}
function endChat(reason) {
  awayT = 0; switchT = 0;
  const p = roofPeople.find((x) => x.h === focus); if (p) p.cool = true;
  chatGroup.forEach((x) => (x.cool = true));
  if (S.session && !S.ended) finish(reason, { quiet: true });
}

/** Called by app.js once a 3D chat is saved. */
function onChatEnded(sessionId, reason, error) {
  lastPitchId = sessionId || lastPitchId;
  window.VoiceProximity?.onPlayerLeave?.(focusChar?.id || npcChar?.id);
  closeTyping();
  // The voice call can end before the ride does (the mode's 42 s hard stop, a 30 s silence, a dropped hotspot): the
  // ride then has no chat to finish on, so arrive now instead of freezing at the last floor with the doors shut.
  if (area === "lobby" && state === "riding") { arrive(); return; }
  if (area !== "roof" || state !== "talking") return;   // introductions handle themselves
  const p = roofPeople.find((x) => x.h === focus), name = focusChar ? firstName(focusChar) : "them";
  if (p) {
    p.cool = true; focus.state.speaking = false; focus.state.phoneOut = false;
    if (focus.leaving) { focus.leaving = false; p.walkOff = performance.now(); }   // they carry on to the bar, then wander back later
    else if (Math.hypot(focus.root.position.x - p.home.x, focus.root.position.z - p.home.z) > 0.3) p.returning = true;
  }
  if (invite?.sp) invite.sp.seats.forEach((st) => { if (st !== seat) st.taken = false; });
  chatGroup.forEach((x) => { x.cool = true; x.h.state.speaking = false; }); chatGroup = []; groupSpeaker = null; groupSeq++;
  focus = null; focusChar = null; invite = null; intro = null;
  state = seat ? "seated" : "roam"; UI.floor.classList.add("hidden");
  if (personal?.mode === "coffee") {   // personalised coffee chat: straight to the report, then back to the menu
    personal = null; UI.coffeeEnd.classList.add("hidden"); UI.floor.classList.add("hidden");
    returnToMenu = true;
    if (sessionId && !error) { openReport(sessionId, { backTo: "lift3d" }); return; }
  }
  showToast(error ? `Couldn't save your chat with ${name}: ${error}` : `Your chat with ${name} is saved.`);
  if (pendingSwitch) { const g = pendingSwitch; pendingSwitch = null; g.cool = false; beginChat(g); }
}

// ---- text fallback (only when voice isn't set up): Enter opens a small type line; what you type shows as your subtitle ----
function openTyping() {
  if (typing || !inChat() || S.channel !== "text") return;
  typing = true; keys.clear(); document.exitPointerLock?.();
  UI.type.classList.remove("hidden"); UI.typeIn.value = ""; UI.typeIn.focus();
}
function closeTyping() { if (!typing) return; typing = false; UI.type?.classList.add("hidden"); UI.typeIn?.blur(); }
function sendTyped() {
  const text = UI.typeIn.value.trim(); closeTyping();
  if (!text || !inChat()) return;
  $("textInput").value = text; $("textForm").requestSubmit();
}

// ---- subtitles: small lines under the view, only for your conversation; each fades after a while ----
/** Split a group reply into speakers: "<Sarah>Hi!</Sarah> <Priya>Welcome.</Priya>" -> [{ who, text }]. Plain text = the lead. */
function splitSpeakers(text) {
  const out = [], re = /<([A-Za-z][\w ]{0,30})>([\s\S]*?)<\/\1>/g; let m, last = 0;
  while ((m = re.exec(text))) { const pre = text.slice(last, m.index).trim(); if (pre) out.push({ who: null, text: pre }); out.push({ who: m[1].trim(), text: m[2].trim() }); last = re.lastIndex; }
  const rest = text.slice(last).trim(); if (rest) out.push({ who: null, text: rest });
  return out;
}
function memberNamed(name) {
  if (!name) return null; const n = name.toLowerCase();
  return chatGroup.find((p) => firstName(p.c).toLowerCase() === n || p.c.id === n || p.c.profile.full_name.toLowerCase() === n) || null;
}
/** Face for a line: the last emotion tag in it goes on the speaker (a group member by name, else whoever you're talking to). */
function applyEmotion(text, who = null) {
  const tags = [...String(text).matchAll(EMO_RE)];
  if (!tags.length) return;
  const emo = tags[tags.length - 1][1].toLowerCase();
  const h = (who && (memberNamed(who)?.h || roofPeople.find((p) => firstName(p.c).toLowerCase() === String(who).toLowerCase())?.h))
    || (area === "roof" ? focus : npc);
  h?.setEmotion?.(emo, 8000);
}
function subtitle(role, text, who = null, holdMs = 0) {
  const groupLine = role !== "user" && who == null && chatGroup.length > 1 && /<[A-Za-z][\w ]{0,30}>/.test(text);
  if (role !== "user" && !groupLine) { applyEmotion(text, who); text = String(text).replace(EMO_RE, ""); }   // group lines: per speaker, below
  if (role !== "user" && who == null && chatGroup.length > 1 && /<[A-Za-z][\w ]{0,30}>/.test(text)) {
    // The whole group reply arrives as one message while the voice reads it over several seconds, so each speaker's
    // mouth, face and caption are scheduled at the point in the audio where their lines start (about 340 ms a word).
    const seq = ++groupSeq; let at = 0;
    for (const seg of splitSpeakers(text)) {
      const m = memberNamed(seg.who) || chatGroup[0];
      setTimeout(() => { if (seq !== groupSeq) return; groupSpeaker = m; applyEmotion(seg.text, firstName(m.c)); subtitle(role, seg.text, firstName(m.c), holdMs); }, at);
      at += 400 + String(seg.text).replace(EMO_RE, "").split(/\s+/).filter(Boolean).length * 340;
    }
    return;
  }
  if (role !== "user" && who == null) { groupSeq++; groupSpeaker = null; }   // a plain line: the lead is the one talking
  if (!UI.subs || SET().subs === false) return;
  const c = area === "roof" ? focusChar : npcChar;
  const clean = String(text).replace(/\[([a-z][a-z ]{0,20})\]/gi, "($1)").trim();
  if (!clean) return;
  const el = document.createElement("div");
  el.className = "sub3d " + (role === "user" ? "me" : "them");
  const name = role === "user" ? "You" : who != null ? who : c ? firstName(c) : "Them";
  el.innerHTML = name ? `<b>${esc(name)}:</b> ${esc(clean)}` : esc(clean);
  UI.subs.appendChild(el);
  while (UI.subs.children.length > 2) UI.subs.firstChild.remove();
  const ms = Math.max(holdMs, Math.min(10000, 2600 + clean.split(/\s+/).length * 380));
  setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 700); }, ms);
}

// ---------------- introductions: "could you introduce me to Germaine?" ----------------
// Whether they agree is decided in code on the server (manager._intro_decision). If they do, the conversation is saved,
// they walk you over, introduce you, and you start a new conversation with that person (who starts a little warmer).
function startIntroWalk() {
  const A = roofPeople.find((p) => p.h === focus), B = roofPeople.find((p) => p.c.id === intro?.to);
  if (!A || !B || A === B) { intro = null; return; }
  const rel = (A.c.connections || []).find((k) => k.id === B.c.id)?.relation || "";
  A.away = true; A.h.state.sitting = false; A.h.root.position.y = 0; A.h.state.phoneOut = false; A.h.state.speaking = false;
  if (seat) { seat = null; player.eye = EYE; }
  const bx = B.h.root.position.x, bz = B.h.root.position.z;
  let vx = A.h.root.position.x - bx, vz = A.h.root.position.z - bz; const d = Math.hypot(vx, vz) || 1; vx /= d; vz /= d;
  const rot = (a) => [vx * Math.cos(a) - vz * Math.sin(a), vx * Math.sin(a) + vz * Math.cos(a)];
  const [gx, gz] = rot(0.55), [px, pz] = rot(-0.45);
  Object.assign(intro, { stage: "walk", A, B, rel, t: 0, guide: { x: bx + gx * 1.0, z: bz + gz * 1.0 }, spot: { x: bx + px * 1.45, z: bz + pz * 1.45 } });
  lastPitchId = S.session?.session_id || lastPitchId;
  state = "introWalk"; focus = null; focusChar = null; hint("");
  Promise.resolve(finish("introduced", { quiet: true })).then(() => showToast(`Your chat with ${firstName(A.c)} is saved.`));
}
function updateIntro(dt) {
  const { A, B } = intro; intro.t += dt;
  const bHead = B.h.head.getWorldPosition(new THREE.Vector3());
  if (intro.stage === "walk") {
    const aDone = goTo(A.h, intro.guide.x, intro.guide.z, dt, 1.35);
    let pDone = false;
    if (intro.t > 0.6) {   // you follow a step behind
      const dx = intro.spot.x - player.x, dz = intro.spot.z - player.z, dd = Math.hypot(dx, dz);
      if (dd > 0.05) { const st = Math.min(dd, 1.4 * dt); player.x += (dx / dd) * st; player.z += (dz / dd) * st; player.bob += dt * 9; turnToFace(Math.atan2(-dx, -dz), dt * 0.8); }
      else pDone = true;
    }
    A.h.state.lookAt = null;
    if (aDone && pDone) {
      intro.stage = "say"; intro.t = 0;
      say(A.h, `${firstName(B.c)}, have you two met? We've just been chatting and I think you two should talk.`, A.c.look?.body || A.c.voice_hint?.gender, 4200);
    }
  } else {
    A.h.turnToward(Math.atan2(bHead.x - A.h.root.position.x, bHead.z - A.h.root.position.z), dt);
    A.h.state.lookAt = bHead; B.h.state.lookAt = new THREE.Vector3(player.x, player.eye, player.z);
    turnToFace(Math.atan2(-(bHead.x - player.x), -(bHead.z - player.z)), dt);
    if (intro.t > 4.4) {
      const by = { name: A.c.profile.full_name, first: firstName(A.c), relation: intro.rel };
      A.returning = true; intro = null;
      beginChat(B, by);
    }
  }
}

/** Turn/tilt your head. Positive dx = look right, positive dy = look down. */
function applyLook(dx, dy) {
  dx *= SET().look; dy *= SET().look;
  if (state === "menu") return;
  if (WALKABLE.includes(state) && S.screen === "lift3d") {
    player.yaw -= dx;
    player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - dy));
  } else {  // in a conversation: an offset on top of looking at the person
    look.yaw = Math.max(-2.8, Math.min(2.8, look.yaw - dx));
    look.pitch = Math.max(-0.9, Math.min(0.9, look.pitch - dy));
    look.lastInput = performance.now();
  }
}

function hint(text) { UI.hint.textContent = text; UI.hint.classList.toggle("hidden", !text || phone.open || !$("helpPanel")?.classList.contains("hidden")); }
const tips = (text) => (performance.now() - enterAt < 5000 && !document.pointerLockElement ? text : "");

// ---------------- invites: "shall we sit by the fire?" ----------------
// Whether they say yes is decided in code on the server (manager._invite_decision). On a yes you walk there together
// (route-finding), sit or stand at that spot, and the conversation carries on. Afterwards you stay put; they go back.
function startInviteWalk() {
  const sp = roof.spots[invite.place]; if (!sp || !focus) { invite = null; return; }
  sp.seats.forEach((st) => (st.taken = true));
  if (seat) { seat = null; }
  player.eye = EYE;
  const f = focus; f.state.sitting = false; f.root.position.y = 0; f.state.phoneOut = false;
  invite.stage = "walk"; invite.sp = sp; invite.ppath = navPath(player.x, player.z, sp.player.x, sp.player.z); invite.pi = 0;
  actTip(`Heading to ${sp.label} together`);
}
function updateInviteWalk(dt) {
  const sp = invite.sp, f = focus;
  const fDone = goTo(f, sp.npc.x, sp.npc.z, dt, 1.1);
  let pDone = invite.pi >= invite.ppath.length;
  if (!pDone) {   // you walk alongside
    const [px, pz] = invite.ppath[invite.pi], dx = px - player.x, dz = pz - player.z, d = Math.hypot(dx, dz);
    if (d < 0.05) invite.pi++; else { const stp = Math.min(d, 1.15 * dt); player.x += (dx / d) * stp; player.z += (dz / d) * stp; player.bob += dt * 9; }
  }
  if (fDone && pDone) {
    f.root.position.set(sp.npc.x, sp.npc.y || 0, sp.npc.z); f.root.rotation.y = sp.npc.yaw; f.state.sitting = !!sp.npc.sitting; f.state.walking = false;
    Object.assign(player, { x: sp.player.x, z: sp.player.z, yaw: sp.player.yaw, eye: sp.player.eye, pitch: 0 });
    seat = sp.seats.find((st) => Math.hypot(st.x - sp.player.x, st.z - sp.player.z) < 0.3) || null;
    invite.stage = "there";
  }
}

// ---------------- the concierge: greets you, asks where you're going, walks you to the lift ----------------
function startGreeter() {
  if (!greeter || area !== "lobby" || state !== "lobby") return;
  Object.assign(player, { x: 0, z: 5.6, yaw: 0, pitch: -0.05, eye: EYE });
  greeter.root.position.set(GREETER_HOME.x, 0, GREETER_HOME.z); greeter.root.rotation.y = Math.atan2(player.x - GREETER_HOME.x, player.z - GREETER_HOME.z);
  state = "guided"; guide = { stage: "greet", t: 0 };
  greeter.state.wave = true; greeter.state.mood = "happy";
  say(greeter, "Good evening, welcome to Skyline Tower! Are you here to practise an elevator pitch, or for tonight's rooftop networking party?", "female", 7000);
}
function showGuideChoice() {
  guide.stage = "ask"; greeter.state.wave = false;
  UI.guide.classList.remove("hidden");
}
function chooseLift(id) {
  if (!guide || guide.stage !== "ask") return;
  UI.guide.classList.add("hidden");
  guide = { stage: "walk", target: id, t: 0, lead: true };
  say(greeter, id === "A" ? "Great choice. Follow me, I'll call the lift for you." : "Lovely, the party's up on the rooftop. Follow me.", "female", 3500);
}
/** Moves the player toward (x, z) at a walking pace; true when there. */
function stepPlayer(x, z, dt, speed = 1.45) {
  const dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz);
  if (d < 0.05) return true;
  const st = Math.min(d, speed * dt); player.x += (dx / d) * st; player.z += (dz / d) * st; player.bob += dt * 9;
  return false;
}
function updateGuide(dt) {
  if (!guide) {   // idle at the door: glances at you when you're near
    greeter.state.lookAt = Math.hypot(player.x - greeter.root.position.x, player.z - greeter.root.position.z) < 3.5 ? new THREE.Vector3(player.x, player.eye, player.z) : null;
    return;
  }
  guide.t += dt;
  const eye = new THREE.Vector3(player.x, player.eye, player.z);
  const cx = guide.target === "B" ? LIFT_B : LIFT_A, panel = { x: guide.target === "B" ? 0.35 : -0.35, z: LOBBY.minZ + 0.55 };
  if (guide.stage === "greet") {
    greeter.state.lookAt = eye; greeter.state.speaking = guide.t < 6;
    if (guide.t > 1.4 && UI.guide.classList.contains("hidden")) showGuideChoice();
  } else if (guide.stage === "ask") {
    greeter.state.lookAt = eye;
  } else if (guide.stage === "walk") {   // they walk briskly to the call panel; you follow a step behind
    greeter.state.lookAt = null;
    const done = guide.t > 0.6 && greeter.walkToward(panel.x, panel.z, dt, 1.5);
    const gx = greeter.root.position.x, gz = greeter.root.position.z;
    if (guide.t > 1.0) stepPlayer(gx * 0.5 + cx * 0.5, Math.max(gz + 1.5, LOBBY.minZ + 1.8), dt, 1.5);
    turnToFace(Math.atan2(-(gx - player.x), -(gz - player.z)), dt);
    if (done) { guide.stage = "press"; guide.t = 0; greeter.state.walking = false; }
  } else if (guide.stage === "press") {   // presses the button for you
    greeter.turnToward(Math.PI, dt * 2);
    turnToFace(Math.atan2(-(cx - player.x), -(LOBBY.minZ - player.z)), dt);
    if (guide.t > 0.7 && !guide.called) { guide.called = true; state = "lobby"; callLift(guide.target); }
    if (guide.called && guide.t > 1.2) { guide.stage = "aside"; guide.t = 0; }
  } else if (guide.stage === "aside") {   // steps aside and waits for the doors with you
    const sx = guide.target === "B" ? LIFT_B + 1.25 : LIFT_A - 1.25, sz = LOBBY.minZ + 0.9;
    if (greeter.walkToward(sx, sz, dt, 1.2)) { greeter.state.walking = false; greeter.turnToward(Math.atan2(player.x - sx, player.z - sz), dt); greeter.state.lookAt = eye; }
    stepPlayer(cx, LOBBY.minZ + 1.4, dt, 1.2);
    turnToFace(Math.atan2(-(cx - player.x), -(LOBBY.minZ - player.z)), dt);
    if ((state === "open" && guide.target === "A") || (state === "openB" && guide.target === "B")) {
      guide.stage = "enter"; guide.t = 0;
      say(greeter, guide.target === "A" ? "In you go, and good luck! You've got until their floor." : "Enjoy the party!", "female", 3000);
    }
  } else if (guide.stage === "enter") {   // you step into the lift
    greeter.state.lookAt = eye;
    if (guide.t > 0.8 && stepPlayer(cx + (guide.target === "A" ? -0.3 : 0), LOBBY.minZ - 1.1, dt, 1.2)) {
      if (state === "open") board(); else if (state === "openB") boardB();   // you're in: the doors close behind you
    }
    turnToFace(Math.atan2(-(cx - player.x), -(LOBBY.minZ - 2 - player.z)), dt);
    if (state === "boarding" || state === "ridingB" || state === "riding") { guide = { stage: "home", t: 0 }; }
  } else if (guide.stage === "home") {   // back to the door for the next guest
    greeter.state.lookAt = null;
    if (guide.t > 2 && greeter.walkToward(GREETER_HOME.x, GREETER_HOME.z, dt, 1.2)) { greeter.state.walking = false; greeter.root.rotation.y = 0; guide = null; }
  }
}

// ---------------- loading screen: everything loads and warms up here, so nothing stutters later ----------------
const TIPS = [
  "Press X before you walk over. Their hobbies on your phone make the easiest opener.",
  "Lead with your name and one line about what you do. Keep it short and human.",
  "In the lift you only have about 45 seconds. Who you are, what you do, and one clear ask.",
  "Ask open questions like \"What got you into that?\" and then really listen.",
  "Mention something they said earlier. It shows you were paying attention.",
  "Read the room. If they keep glancing at their phone, wrap up politely.",
  "Share what you are looking for. People can only help if they know what you want.",
  "Going well? Invite them to the fire pit, the bar or the food.",
  "Ask who else you should meet tonight. A warm introduction beats a cold approach.",
  "Before you leave, ask for a coffee chat next week and agree on a time.",
  "End warmly. Thank them and say how you will follow up.",
];
const LOAD_LINES = ["Setting up the rooftop", "Seating the guests", "Pouring the mulled wine", "Lighting the fire pit", "Switching on the city lights", "Polishing the lift"];
async function runLoading() {
  const bar = $("load3dBar"), btn = $("load3dGo");
  let shown = 0, tipI = Math.floor(Math.random() * TIPS.length), lineI = 0;
  const showTip = () => {
    const el = $("load3dTip"); el.classList.remove("in"); void el.offsetWidth;
    el.textContent = TIPS[tipI % TIPS.length]; el.classList.add("in");
    $("load3dTipN").textContent = `${(tipI % TIPS.length) + 1} of ${TIPS.length}`; tipI++;
  };
  showTip();
  const tipTimer = setInterval(() => { if ($("load3d").classList.contains("hidden")) clearInterval(tipTimer); else showTip(); }, 10000);
  const lineTimer = setInterval(() => { if (loadDone) return clearInterval(lineTimer); $("load3dStatus").textContent = LOAD_LINES[++lineI % LOAD_LINES.length]; }, 2200);
  const setPct = (v) => { shown = Math.max(shown, Math.min(100, Math.round(v))); bar.style.width = shown + "%"; };
  const t0 = performance.now();
  let avatarsDone = 0; const avatarsTotal = 1;
  const timer = setInterval(() => {
    const m = modelsProgress(), tx = texturesProgress();
    const files = (m.done + tx.done + avatarsDone) / Math.max(1, m.total + tx.total + avatarsTotal);
    setPct(Math.min(85, files * 85, (performance.now() - t0) / 120));
  }, 150);
  const settle = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 30000))]);
  await settle(preloadAvatars().then(() => { avatarsDone = 1; }));
  await settle(Promise.allSettled([modelsSettled(), texturesSettled()]));
  await settle(Promise.allSettled([modelsSettled(), texturesSettled()]));   // models can ask for more textures once loaded
  clearInterval(timer); setPct(88);
  // build the rooftop party now and draw every corner once off-screen, so shaders and textures are ready
  try { prepareRoof(false); } catch (e) { console.warn(e); }
  try { await renderer.compileAsync?.(scene, camera); } catch {}
  const views = [[0, 1.6, 5.5, 0], [0, 1.6, -3, Math.PI], [LIFT_A, 1.6, LOBBY.minZ - 1.3, Math.PI], [LIFT_A, 1.6, LOBBY.minZ - 1.3, 0],
    ...[0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.8, -0.8].map((yaw) => [RX, 1.6, 6.5, yaw]), [RX, 1.6, 0, 0], [RX, 1.6, 0, Math.PI]];
  const rt = new THREE.WebGLRenderTarget(320, 200), cam = new THREE.PerspectiveCamera(75, 1.6, 0.05, 700);
  for (let i = 0; i < views.length; i++) {
    const [x, y, z, yaw] = views[i];
    cam.position.set(x, y, z); cam.rotation.set(-0.05, yaw, 0, "YXZ"); cam.updateMatrixWorld();
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev);
    setPct(88 + (i + 1) / views.length * 12);
    await new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 150); });   // keeps going in a hidden tab too
  }
  rt.dispose(); warmQueue = [];
  setPct(100); loadDone = true;
  btn.disabled = false; btn.textContent = "Enter Skyline Tower";
  $("load3dStatus").textContent = "Everyone has arrived";
  btn.textContent = "Continue";
  btn.onclick = () => { $("load3d").classList.add("done"); setTimeout(() => $("load3d").classList.add("hidden"), 450); showMenu(); };
  setTimeout(() => { if (!$("load3d").classList.contains("hidden")) btn.click(); }, 900);   // straight on to the menu
}

// ---------------- start menu: a slow drone shot over the rooftop party behind the menu ----------------
function showMenu() {
  if (!loadDone || !renderer) return;
  if (inChat() && S.inWorld) finish("left_for_menu", { quiet: true });
  personal = null; returnToMenu = false; guide = null; approach = null; closeTyping(); togglePhone(false);
  UI.guide?.classList.add("hidden"); UI.panel.classList.add("hidden"); UI.choice.classList.add("hidden"); UI.floor.classList.add("hidden"); UI.coffeeEnd.classList.add("hidden");
  UI.toast.classList.add("hidden"); hint("");
  if (area !== "roof") setArea("roof");
  if (!roofPeople.length || roofPeople.some((p) => p.group === "host")) setupRoofPeople(false);
  clearSavedSeat();
  focus = null; focusChar = null; seat = null; held = null; state = "menu"; menuT = 0;
  if (document.pointerLockElement) document.exitPointerLock();
  document.body.classList.add("menu-open");
  window.Menu?.open();
}
function menuCamera(dt) {
  menuT += dt;
  const a = 0.6 + menuT * 0.035;   // one slow circle every three minutes
  player.x = RX + Math.cos(a) * 7.5; player.z = 1.2 + Math.sin(a) * 5.2; player.eye = 2.35;
  const tx = RX + Math.cos(a + 2.2) * 3, tz = Math.sin(a + 2.2) * 3 - 2;   // look across the party toward the skyline
  const yaw = Math.atan2(-(tx - player.x), -(tz - player.z));
  player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * Math.min(1, dt * 1.5);
  player.pitch += (-0.06 - player.pitch) * Math.min(1, dt * 1.5);
}
function startFreePlay() {
  window.Menu?.close();
  fade("", () => reset({ greet: true }), 1200);
}

/** Personalised practice. char = a character built from their profile; mode = "lift" (45 s pitch) or "coffee" (10 min). */
function startPersonal(char, mode) {
  window.Menu?.close();
  personal = { char, mode, startedAt: 0 };
  if (mode === "lift") {
    fade(`Elevator pitch with ${firstName(char)}`, () => {
      reset({ greet: false, npc: char });
      // you're already in the lift, beside them, as the doors close
      Object.assign(player, { x: LIFT_A - 0.35, z: LOBBY.minZ - 1.05, yaw: 0.25, pitch: -0.04, eye: EYE });
      board();
    }, 2200);
  } else {
    fade(`Coffee chat with ${firstName(char)}`, () => {
      reset({ greet: false });
      setArea("roof"); setupRoofPeople(false, char); roofPrepared = null;
      const q = roof.spots.quiet, guest = roofPeople.find((p) => p.c === char);
      seat = q.seats[0]; state = "seated";
      Object.assign(player, { x: q.player.x, z: q.player.z, yaw: q.player.yaw, pitch: -0.08, eye: q.player.eye });
      if (guest) {
        UI.coffeeEnd.classList.remove("hidden");
        nextSipAt = performance.now() + 14000;
        beginChat(guest, null, "coffee").then(() => { if (personal) personal.startedAt = Date.now(); });
      }
    }, 2200);
  }
}
function updateCoffeeTimer() {
  if (!personal?.startedAt) return;
  const el = Math.floor((Date.now() - personal.startedAt) / 1000), left = COFFEE_MAX_S - el;
  const key = String(el);
  if (UI.floor.dataset.k !== key) {
    UI.floor.dataset.k = key;
    const mm = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
    UI.floor.innerHTML = `<span class="lf-k">Coffee chat</span><span class="lf-row"><b>${mm(el)}</b><span class="lf-of">of ${mm(COFFEE_MAX_S)}</span></span><i style="width:${Math.min(100, (el / COFFEE_MAX_S) * 100).toFixed(1)}%"></i>`;
    UI.floor.classList.remove("hidden");
  }
  if (left <= 0) endChat("time_limit");
}
function endCoffee() { if (personal?.mode === "coffee" && inChat()) endChat("user_ended"); }

// ---------------- voice status + who you're talking to ----------------
function updateTalkHud() {
  const live = inChat();
  const c = live ? (area === "roof" ? focusChar : npcChar) : null;
  let s = "off", label = "";
  if (live) {
    const name = c ? firstName(c) : "They";
    const now = performance.now();
    if (S.channel === "text") { s = "text"; label = typing ? "Typing" : "Typing mode. Press Enter to speak"; }
    else if (S.muted) { s = "muted"; label = "Microphone muted"; }
    else if (S.aiSpeaking || window.speechSynthesis?.speaking) { s = "them"; label = `${name} is speaking`; }
    else if (S.userSpeaking) { s = "you"; label = "You are speaking"; }
    else if (lastRole === "user" && now - lastUserAt < 6000) { s = "think"; label = `${name} is thinking`; }
    else { s = "listen"; label = "Microphone on. Listening"; }
    if (S.channel === "text" && (S.aiSpeaking || window.speechSynthesis?.speaking)) { s = "them"; label = `${name} is speaking`; }
  }
  const key = s + "|" + label + "|" + (c?.id || "") + "|" + chatGroup.length;
  if (key === hudKey) return;
  hudKey = key;
  UI.voice.classList.toggle("hidden", s === "off"); UI.voice.dataset.s = s; UI.voiceLabel.textContent = label;
  UI.plate.classList.toggle("hidden", !c);
  if (c && chatGroup.length > 1) { UI.plateName.textContent = chatGroup.map((p) => p.c.profile.full_name).join(", "); UI.plateRole.textContent = `Group conversation with ${chatGroup.length} people`; }
  else if (c) { UI.plateName.textContent = c.profile.full_name; UI.plateRole.textContent = [c.profile.current_title, c.profile.current_company].filter(Boolean).join(", "); }
}

// ---------------- per-frame update ----------------
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  window.VoiceNav?.sync();
  updateVoiceRoute(dt);
  if (!visible()) { if (phone.open) togglePhone(false); crowd?.silence(); music.setVolume(0); window.Sfx?.ambience(null); return; }
  AudioMix.update(inChat() || window.VoiceNav?.isAnnouncing());   // in a conversation or a voice-nav announcement: ambient speech, SFX and music duck
  window.Sfx?.ambience(null);   // no crowd or lobby murmur loops (Pin Wei): the only background sound is the music
  // café music: normal in the lobby, very soft at the rooftop party, softer still while you're talking to someone
  music.setTrack?.(state === "menu" ? "menu" : area === "lobby" ? "lobby" : "synth");
  music.setVolume(!musicOn ? 0 : SET().music * MIX.music * AudioMix.duckTarget() * (state === "menu" ? 0.9 : area === "lobby" ? 1 : state === "roofReady" ? 0.07 : 0.16),
    AudioMix.isTalking() !== musicDucked ? (musicDucked = AudioMix.isTalking(), MIX.fadeMs / 1000) : 1.5);
  movePlayer(dt);
  updateDecor(t); updateFog(dt); updateDrink(dt); updateCups(dt);
  const now = performance.now();

  for (const d of [...Object.values(doors), ...roof.lifts.map((l) => l.doors)]) {
    d.open += Math.sign(d.target - d.open) * Math.min(Math.abs(d.target - d.open), dt * 0.9);
    const off = d.open * (d.roof ? 0.58 : DOOR_W / 2 - 0.02);
    const half = d.roof ? 0.3 : DOOR_W / 4;
    d.l.position.x = d.cx - half - off; d.r.position.x = d.cx + half + off;
  }

  // ---- lobby / lifts ----
  if (state === "guided") hint("");
  if (state === "lobby") {
    hovered = null;
    const hit = aimAt([buttons.A.hit, buttons.B.hit], 2.6);
    if (hit === buttons.A.hit) hovered = "A"; else if (hit === buttons.B.hit) hovered = "B";
    hint(hovered === "A" ? "E  ·  Elevator pitch" : hovered === "B" ? "E  ·  Networking session" : nearReception() ? "E  ·  Ask the receptionist how it works" : tips("Swipe with two fingers (or drag) to look · WASD to walk"));
    buttons.A.mesh.material.emissive.set(hovered === "A" ? "#3730a3" : "#000000");
    buttons.B.mesh.material.emissive.set(hovered === "B" ? "#3730a3" : "#000000");
  } else if (state === "calling" || state === "callingB") {
    const id = state === "calling" ? "A" : "B", from = id === "A" ? 12 : 5;
    callT += dt;
    const f = Math.max(0, from - Math.floor(callT / 0.35));
    if (f !== curFloor) { curFloor = f; setDisplay(id, f === 0 ? "G" : f, "▼"); }
    if (f === 0 && callT > from * 0.35 + 0.4) {
      state = id === "A" ? "open" : "openB"; ding(); openDoors(id); setDisplay(id, "G", "▲"); resetButton(id);
      hint(id === "A" ? "Step into the lift" : "Step into the lift to the rooftop party");
    }
  } else if (state === "boarding") {
    boardT += dt;
    if (boardT > 1.6) startPitch();
  } else if (state === "ridingB") {
    rideT += dt;
    if (rideT > 0.6) warmStep();
    turnToFace(rideT < 3.9 ? 0 : Math.PI, dt * (rideT < 3.9 ? 0.6 : 1));   // watch the city drop away through the glass, then face the doors
    if (rideT > 1.4) { const f = Math.min(40, Math.floor((rideT - 1.4) * 11)); if (f !== curFloor) { curFloor = f; setDisplay("inB", f >= 40 ? "R" : f || "G", "▲"); } }
    const k = Math.min(1, Math.max(0, (rideT - 1.0) / 4.4)), e = k * k * (3 - 2 * k);
    if (cityGroup) cityGroup.position.y = -e * 39 * FLOOR_H;
    cloudsOut(Math.min(1, Math.max(0, (rideT - 4.0) / 1.3)));
    camera.position.y += Math.sin(t * 9) * 0.0015;
    if (rideT > 5.4) {
      const cl = (v, r) => Math.max(-r, Math.min(r, v));
      const dx = cl(player.x - LIFT_B, ROOF_CAR.w / 2 - 0.35), dz = cl(player.z - CZ_B, ROOF_CAR.d / 2 - 0.35);
      placeInRoofCar(dx, dz, Math.PI, 1);
      openOntoRoof(false);
    }
  } else if (state === "lobbyArrive") {
    if (player.z > LOBBY.minZ + 0.7 && doors.B.target === 1) { closeDoors("B"); state = "lobby"; }
  } else if (state === "riding" && liftClock) {   // runs on THIS pitch's clock to 0:00, even if the call has dropped
    const el = (Date.now() - liftClock) / 1000;
    const f = Math.min(targetFloor, 1 + Math.floor((el / RIDE_S) * (targetFloor - 1)));
    if (f !== curFloor) { curFloor = f; setDisplay("in", f, "▲"); }
    const left = Math.max(0, Math.ceil(RIDE_S - el));
    const key = `${f}|${left}`;
    if (UI.floor.dataset.k !== key) {
      UI.floor.dataset.k = key;
      UI.floor.innerHTML = `<span class="lf-k">Elevator pitch</span><span class="lf-row"><b>Level ${f}</b><span class="lf-of">of ${targetFloor}</span><span class="lf-t${left <= 10 ? " low" : ""}">${left > 0 ? "0:" + String(left).padStart(2, "0") : "Arriving"}</span></span><i style="width:${Math.min(100, (el / RIDE_S) * 100).toFixed(1)}%"></i>`;
    }
    UI.floor.classList.remove("hidden");
    if (cityGroup) cityGroup.position.y = -Math.min(1, el / RIDE_S) * (targetFloor - 1) * FLOOR_H;
    if (el >= RIDE_S) liftArrived();
  } else if (state === "liftWait") {   // 0:00 but someone is mid-sentence: let them finish, however long it takes
    const busy = aiAudible() || S.userSpeaking || (now - lastUserAt < 400);
    if (busy) quietSince = 0; else if (!quietSince) quietSince = now;
    if (S.ended) arrive();
    else if ((quietSince && now - quietSince > 900) || now - byeAt > 10000) sendLiftBye();   // a stuck "speaking" flag cannot hold the lift
  } else if (state === "liftBye") {   // 0:00: they say their goodbye (live voice), then the call ends and the doors open
    if (aiAudible()) { byeHeard = true; byeQuiet = 0; } else if (!byeQuiet) byeQuiet = now;
    const waited = now - byeAt;
    // end the call only after their goodbye has fully played (1.5 s of silence), or if no reply comes at all
    if (S.ended || (byeHeard && byeQuiet && now - byeQuiet > 1500) || (!byeHeard && waited > 8000) || waited > 20000) arrive();   // 20 s is the most a goodbye gets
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
          npc.state.lookAt = new THREE.Vector3(player.x, player.eye, player.z); npc.state.wave = true; npc.state.mood = "happy";
          if (!npc.said) { npc.said = true; npc.saidAt = arriveT; say(npc, "You know what, come with me. There's a networking party up on the rooftop tonight.", g, 5500); }
          if (arriveT - npc.saidAt > 5.5) enterRoofFromPitch(true);
        }
      } else {
        // polite exit into their office; you don't follow
        if (!npc.said) { npc.said = true; say(npc, "Right, this is me. I've got to run. Good luck!", g, 3500); }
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
      if (player.z < ROOF.maxZ - 0.25) { roof.lifts[roofCar].doors.target = 0; state = "roam"; }
      else hint(openT > 1 ? "Step out onto the rooftop" : "");
    } else if (state === "roofCalling") {
      callT += dt;
      const L = roof.lifts[roofCar];
      if (callT > 1.6 && L.doors.target === 0) { ding(); L.doors.target = 1; L.button.material.emissive.set("#000000"); state = "roofOpen"; openT = 0; hint("Step into the lift to go back down"); }
    } else if (state === "roofOpen") {
      openT += dt;
      const L = roof.lifts[roofCar];
      if (player.z > 9.95 && Math.abs(player.x - L.cx) < CAR.w / 2) { L.doors.target = 0; state = "ridingDown"; rideT = 0; hint(""); held = null; drinkMesh.visible = false; plateMesh.visible = false; cupMesh.visible = false; }
      else if (openT > 10 && player.z < ROOF.maxZ - 1.2) { L.doors.target = 0; state = "roam"; }
    } else if (state === "ridingDown") {
      rideT += dt;
      turnToFace(rideT < 3.6 ? Math.PI : 0, dt * (rideT < 3.6 ? 0.6 : 1));   // skyline through the glass, then face the doors
      if (rideT > 1.4) { const f = Math.max(0, 40 - Math.floor((rideT - 1.4) * 11)); setDisplay("inR" + roofCar, f === 0 ? "G" : f, "▼"); }
      cloudsOut(Math.min(1, Math.max(0, (rideT - 3.6) / 1.6)));
      camera.position.y += Math.sin(t * 9) * 0.0015;
      if (rideT > 5.4) arriveLobbyByLift();
    }
    if (state === "roam" || state === "seated") {
      const hit = state === "roam" ? aimAt(roof.lifts.map((l) => l.hit), 2.4) : null;
      hovered = hit ? "down" + roof.lifts.findIndex((l) => l.hit === hit) : null;
      roof.lifts.forEach((l, i) => { if (state !== "roofCalling" || i !== roofCar) l.button.material.emissive.set(hovered === "down" + i ? "#3730a3" : "#000000"); });
      const busy = !!hovered;
      const glass = !busy && held && !held.pending && !drinkAnim;
      const thing = heldName();
      const tray = !busy && !held && nearWaitress();
      const bar = !busy && !held && !tray && nearBar() && (state === "roam" || seat?.kind === "stool");
      const stool = !busy && !glass && !bar && !tray && aimedStool();
      const carvery = !busy && !held && !stool && !tray && nearFood();
      const machine = !busy && state === "roam" && nearMachine();
      if (machineMsgUntil && performance.now() > machineMsgUntil) setMachineScreen(null);
      hint(hovered ? "E  ·  Back to the lobby" : machine && glass ? `E  ·  Recycle the ${thing}` : glass ? (held.drank ? `E  ·  Put the ${thing} down` : thing === "plate" ? "E  ·  Eat" : "E  ·  Drink")
        : tray ? "E  ·  Take a drink from the tray" : bar ? "E  ·  Get a drink" : stool ? (stool.kind === "stool" ? "E  ·  Sit at the bar" : "E  ·  Sit") : carvery ? `E  ·  Get some ${carvery.kind}`
        : machine ? "♻  Bottle return machine" : state === "seated" ? "E  ·  Stand up" : tips("Walk up to someone and just talk · swipe or drag to look"));
      updateApproach(dt);
    } else if (state === "talking" && inChat()) {
      hint(area !== "roof" ? "" : seat ? (seat.kind === "stool" ? "" : "E  ·  Stand up") : aimedStool() ? "E  ·  Sit" : "");
      if (personal?.mode === "coffee") {
        updateCoffeeTimer();
        if (focus && roof.coffeeCups && now > nextSipAt && !S.aiSpeaking && !S.userSpeaking && performance.now() - lastUserAt > 2500) {
          focus.sip?.(roof.coffeeCups.npc); nextSipAt = now + 25000 + Math.random() * 20000;
        }
      }
      updateChatDistance(dt);
      if (invite?.stage === "pending" && now - invite.at > 1400 && !S.aiSpeaking && !window.speechSynthesis?.speaking) startInviteWalk();
      if (invite?.stage === "walk") updateInviteWalk(dt);
      if (intro?.stage === "pending" && now - intro.at > 1400 && !S.aiSpeaking && !window.speechSynthesis?.speaking) startIntroWalk();
    }
    if (state === "introWalk" && intro?.A) updateIntro(dt);
    crowd?.update(dt, { talkingTo: (state === "talking" || state === "roofReady") ? roofPeople.find((p) => p.h === focus) : null, hidden: S.screen !== "lift3d" });
    roof.bartender.update(dt, t); roof.chef.update(dt, t); roof.hamChef.update(dt, t);
    for (const p of roofPeople) {
      if (p.returning && goTo(p.h, p.home.x, p.home.z, dt, 1.0)) {   // back to where they were after an introduction
        p.returning = false; p.away = false; p.h.root.position.y = p.home.y || 0; p.h.root.rotation.y = p.home.yaw; p.h.state.sitting = !!p.home.sitting;
      }
      if (p.leading && (state !== "roofArrive" || openT > 1.0)) {   // the person you pitched to leads you to the fire pit
        if (!p.leadAt) { p.leadAt = performance.now(); say(p.h, `Come on, let's grab a seat by the fire.`, p.c.look?.body || p.c.voice_hint?.gender, 3500); }
        if (goTo(p.h, p.home.x, p.home.z, dt, 1.05)) {
          p.leading = false; p.h.root.position.set(p.home.x, p.home.y || 0, p.home.z); p.h.root.rotation.y = p.home.yaw; p.h.state.sitting = !!p.home.sitting; p.h.state.walking = false;
          say(p.h, "Here, take the seat next to me.", p.c.look?.body || p.c.voice_hint?.gender, 3500);
          saveSeatFor(roof.spots.fire.seats.find((st) => !st.taken));   // the glowing seat beside them
          actTip(`Walk to the glowing seat next to ${firstName(p.c)} and press E to sit, then just keep talking`, 6000);
        }
      }
      if (p.walkOff && p.h !== focus) {
        goTo(p.h, RX - 8.6, -4.6, dt, 1.2);
        if (performance.now() - p.walkOff > 15000) { p.walkOff = 0; p.returning = true; }
      }
      if (p.group === "solo" && p.h !== focus && !p.away) {   // on their own at the bar: checks their phone now and then, looks up when you come close
        const near = Math.hypot(player.x - p.h.root.position.x, player.z - p.h.root.position.z) < 3.2;
        p.h.state.lookAt = near ? new THREE.Vector3(player.x, player.eye, player.z) : null;
        p.h.state.phoneOut = !near && Math.sin(t * 0.21 + 1.3) > 0.2;
      }
      if (p.h !== focus || !(state === "talking" || state === "roofReady")) p.h.update(dt, t);
    }
  }

  // ---- the person you're talking to: Façade-style body language (no facial emotion yet) ----
  const convo = (area === "lobby" && npc && ["boarding", "ready", "riding", "liftWait", "liftBye", "done"].includes(state)) || (area === "roof" && focus && (state === "roofReady" || state === "talking"));
  if (area === "lobby" && npc && state !== "arriving" && !convo) { npc.state.phoneOut = true; npc.state.lookAt = null; npc.state.speaking = false; npc.update(dt, t); }
  if (area === "lobby" && npc && state === "arriving") npc.update(dt, t);
  if (convo) {
    const f = area === "lobby" ? npc : focus;
    const eye = new THREE.Vector3(player.x, player.eye, player.z);
    const talking = inChat();
    const speaking = talking && (S.aiSpeaking || now < textSpeakUntil);
    const listening = talking && (S.userSpeaking || now - lastUserAt < 2500);
    f.state.speaking = speaking && (!groupSpeaker || groupSpeaker.h === f);
    for (const p of chatGroup) if (p.h !== f) {   // the rest of the group: face you, and talk when it's their line
      p.h.state.speaking = speaking && groupSpeaker === p;
      p.h.state.phoneOut = false;
      if (!p.h.state.sitting) p.h.turnToward(Math.atan2(player.x - p.h.root.position.x, player.z - p.h.root.position.z), dt);
    }
    const iv = S.interest ?? 5;   // their face follows how the conversation is going
    f.state.mood = iv >= 8 ? "happy" : iv >= 6 ? "pleasant" : iv >= 4 ? "neutral" : iv >= 3 ? "bored" : "annoyed";
    const bored = (S.interest ?? 4) <= 4 && !speaking && !listening && now - lastUserAt > 6000;
    const engaged = speaking || listening || (talking && (S.interest ?? 4) >= 5);
    if (area === "lobby") {
      f.state.phoneOut = !engaged && (bored || !talking) && now > glanceUntil;
      f.state.lookAt = (engaged || now < glanceUntil || !f.state.phoneOut) ? eye : null;
      if (talking && engaged) f.turnToward(Math.atan2(player.x - f.root.position.x, player.z - f.root.position.z) * 0.6 + -0.35 * 0.4, dt);
    } else if (invite?.stage === "walk") {
      f.state.speaking = speaking; f.state.lookAt = null;   // walking over together (route-finding moves them)
    } else if (f.leaving) {
      f.state.sitting = false; f.state.speaking = false; f.state.lookAt = null; f.state.phoneOut = true; f.root.position.y = 0;
      goTo(f, RX - 8.6, -4.6, dt, 1.2);  // heads off to the bar
    } else {
      f.state.phoneOut = talking && bored && !f.state.sitting;   // only drifts to the phone once you're actually talking
      f.state.lookAt = f.state.phoneOut ? null : eye;
      if (!f.state.sitting) f.turnToward(Math.atan2(player.x - f.root.position.x, player.z - f.root.position.z), dt);
    }
    f.update(dt, t);
  }

  // ---- lobby life ----
  if (area === "lobby" && lobbyGroup.visible) {
    updateGuide(dt);
    greeter.update(dt, t);
    receptionist.state.lookAt = Math.hypot(player.x - 7, player.z - 0.5) < 4 ? new THREE.Vector3(player.x, EYE, player.z) : null;
    receptionist.update(dt, t);
    for (const w of walkers) {
      if (w.pause > 0) { w.pause -= dt; w.h.state.walking = false; }
      else if (w.h.walkToward(w.path[w.i][0], w.path[w.i][1], dt, 1.15)) { w.i = (w.i + 1) % w.path.length; w.pause = 1 + Math.random() * 2; }
      w.h.update(dt, t);
    }
  }

  updateSay();
  updateTalkHud();

  // ---- camera ----
  const seated = player.eye < EYE - 0.1;
  camera.position.y = player.eye + (seated ? 0 : Math.sin(player.bob) * 0.035) + (state === "riding" ? Math.sin(t * 7) * 0.002 : 0);
  camera.position.x = player.x; camera.position.z = player.z;
  if (state === "menu") menuCamera(dt);
  const faceTarget = convo && area === "lobby" ? npc : (area === "lobby" && guide && (guide.stage === "greet" || guide.stage === "ask")) ? greeter : null;
  if (faceTarget && !(faceTarget.leaving)) {
    faceTarget.head.getWorldPosition(camLook); camLook.y += 0.05;
    const yaw = Math.atan2(-(camLook.x - player.x), -(camLook.z - player.z));
    const pitch = Math.atan2(camLook.y - player.eye, Math.hypot(camLook.x - player.x, camLook.z - player.z));
    player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * Math.min(1, dt * 2);
    player.pitch += (pitch - player.pitch) * Math.min(1, dt * 2);
  }
  if (now - look.lastInput > 2500) { const k = Math.min(1, dt * 1.5); look.yaw -= look.yaw * k; look.pitch -= look.pitch * k; }
  camera.rotation.set(player.pitch + look.pitch + Math.sin(t * 0.7) * 0.003, player.yaw + look.yaw + Math.sin(t * 0.5) * 0.004, 0);
  if (composer) composer.render(); else renderer.render(scene, camera);
}

function turnToFace(yaw, dt) {
  player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * Math.min(1, dt * 4);
  player.pitch += (-0.02 - player.pitch) * Math.min(1, dt * 4);
}

/** The prompt that makes the person speak at exactly 0:00 (filtered out of subtitles and the transcript). */
const LIFT_BYE_MARK = "(The lift has stopped at your floor";
let byeAt = 0, byeHeard = false, liveBye = false, quietSince = 0, byeQuiet = 0;
/** True while the AI's voice is actually coming out of the speakers (the service can say "listening" while audio still plays). */
function aiAudible() {
  let vol = 0; try { vol = S.conv?.getOutputVolume?.() || 0; } catch {}
  return S.aiSpeaking || vol > 0.015;
}
function liftArrived() {
  liveBye = false;
  if (S.channel === "voice" && !S.ended && S.conv && typeof S.conv.sendUserMessage === "function") {
    state = "liftWait"; quietSince = 0; byeAt = performance.now();   // wait for a quiet moment, then the closing line; never more than 10 s
    return;
  }
  arrive();
}
function sendLiftBye() {
  liveBye = false;
  if (S.channel === "voice" && !S.ended && S.conv && typeof S.conv.sendUserMessage === "function") {
    const good = (S.interest ?? 5) >= 7;
    try {
      S.conv.sendUserMessage(`${LIFT_BYE_MARK} and the doors are opening. Reply in one or two short sentences, no question. If they just said something, first react to it briefly, then `
        + (good ? "say this is your floor and invite them to come up to the rooftop networking party tonight.)" : "a polite goodbye, like: Thanks, this is my floor. Good luck.)"));
      liveBye = true; state = "liftBye"; byeAt = performance.now(); byeHeard = false; byeQuiet = 0;
      UI.floor.classList.add("hidden"); setDisplay("in", targetFloor, "");
      return;
    } catch {}
  }
  arrive();
}
function arrive() {
  if (personal?.mode === "lift") personal = null;   // the personalised pitch ends like any pitch (rooftop invite or their office)
  state = "arriving"; arriveT = 0; outcome = null; npc.routeI = 0;
  npc.said = liveBye; npc.saidAt = liveBye ? -1 : 0;   // they already said their line live: no recorded line on top
  setDisplay("in", targetFloor, "");
  hint(""); UI.floor.classList.add("hidden");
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.setSize(w, h, false); renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  camera.aspect = w / h; camera.updateProjectionMatrix();
}

/** Full reset to the lobby entrance (Restart button, or after the elevator pitch). */
function reset({ greet = true, npc: forcedNpc = null } = {}) {
  if (inChat() && S.inWorld) finish("restart", { quiet: true });
  document.body.classList.remove("menu-open"); UI.coffeeEnd?.classList.add("hidden");
  approach = null; pendingSwitch = null; closeTyping();
  setArea("lobby");
  state = "lobby"; Object.assign(player, { x: 0, z: 5.5, yaw: 0, pitch: -0.02, eye: EYE });
  doors.A.open = doors.A.target = 0; doors.B.open = doors.B.target = 0;
  curFloor = 12; setDisplay("A", "12", ""); setDisplay("B", "5", ""); setDisplay("in", "G", ""); setDisplay("inB", "G", "");
  lobbyGroup.visible = true; floorGroup.visible = false;
  if (cityGroup) cityGroup.position.y = 0;
  look.yaw = look.pitch = 0; focus = null; focusChar = null; outcome = null;
  UI.panel.classList.add("hidden"); UI.floor.classList.add("hidden"); UI.choice.classList.add("hidden"); UI.toast.classList.add("hidden");
  roof.lifts.forEach((l) => { l.doors.open = l.doors.target = 0; });
  seat = null; held = null; drinkAnim = null; intro = null; if (drinkMesh) { drinkMesh.visible = false; plateMesh.visible = false; cupMesh.visible = false; }
  putCups.forEach((c) => c.cup.removeFromParent()); putCups = [];
  litter.forEach((l) => l.obj.removeFromParent()); litter = [];
  if (cleaner) { cleaner.mode = "home"; cleaner.task = null; cleaner.state.sweep = false; }
  togglePhone(false); crowd?.silence();
  chooseNpc(forcedNpc);
  if (greeter) { greeter.root.position.set(GREETER_HOME.x, 0, GREETER_HOME.z); greeter.root.rotation.y = 0; greeter.state.walking = false; greeter.state.wave = false; }
  guide = null; UI.guide?.classList.add("hidden");
  if (loadDone && greet) setTimeout(startGreeter, 400);
}

/** Back on the rooftop after a conversation's report. */
function backToRoof() {
  setArea("roof");
  if (focus) {
    const p = roofPeople.find((x) => x.h === focus);
    focus.leaving = false; focus.state.speaking = false; focus.state.phoneOut = false; focus.state.mood = (S.interest ?? 5) >= 6 ? "pleasant" : "neutral";
    focus.state.sitting = !!p?.home.sitting;
    if (p) { focus.root.position.set(p.home.x, p.home.y || 0, p.home.z); focus.root.rotation.y = p.home.yaw; }
  }
  if (invite?.sp) invite.sp.seats.forEach((st) => { if (st !== seat) st.taken = false; });   // they head back; their seat frees up
  if (seat) Object.assign(player, { x: seat.x, z: seat.z, eye: seat.eye || 1.48 });
  else player.eye = EYE;
  focus = null; focusChar = null; invite = null;
  state = seat ? "seated" : "roam"; UI.panel.classList.add("hidden"); UI.floor.classList.add("hidden");
}

// ---------------- input ----------------
function clearMovementInput() {
  keys.clear(); running = false; cancelVoiceMovement();
}

function onKey(e, down) {
  // Releases must be handled even after focus/screen changes; otherwise a key stays held.
  if (!down) {
    keys.delete(e.code);
    if (e.code === "KeyW" || e.code === "ArrowUp") running = false;
    return;
  }
  if (S.screen !== "lift3d") return;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  if (down && MOVE_KEYS.includes(e.code)) window.VoiceNav?.keyboard();
  if (down) keys.add(e.code); else keys.delete(e.code);
  if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  if (down && e.code === "KeyE") interact();
  if (down && e.code === "Enter") openTyping();
  // double-tap W to run; let go of W and you're back to walking
  if (e.code === "KeyW" || e.code === "ArrowUp") {
    if (down && !e.repeat) { const now = performance.now(); running = now - lastWDown < 320; lastWDown = now; }
    if (!down) running = false;
  }
}

// ---------------- the in-game phone: "Who's in the office today" ----------------
const phone = { open: false, built: false, faces: {} };

/** Contact photos for the phone: each person (realistic avatar if they have one) rendered head-and-shoulders. */
async function renderPortraits() {
  const size = 200;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(size, size, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight("#ffffff", "#c7cbd3", 1.3));
  const key = new THREE.DirectionalLight("#fff7ed", 1.6); key.position.set(0.8, 2.4, 2); sc.add(key);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 10);
  const hp = new THREE.Vector3();
  for (const c of S.characters || []) {
    const h = personFor(c);
    if (h.ready) await h.ready;
    sc.add(h.root);
    for (let i = 0; i < 8; i++) h.update(0.1, i * 0.1);
    h.root.updateMatrixWorld(true); h.head.getWorldPosition(hp);
    const fy = hp.y + (h.isAvatar ? 0.07 : 0.08);
    cam.position.set(0.12, fy + 0.03, h.isAvatar ? 0.75 : 0.9); cam.lookAt(0, fy, 0);
    sc.background = new THREE.Color(c.color || "#94a3b8").lerp(new THREE.Color("#ffffff"), 0.72);
    r.render(sc, cam);
    phone.faces[c.id] = r.domElement.toDataURL("image/png");
    sc.remove(h.root);
  }
  r.dispose(); r.forceContextLoss?.();
}

const TOPIC_COLOURS = { Finance: "linear-gradient(135deg,#0f2b4a,#1f6f8b)", Environment: "linear-gradient(135deg,#14532d,#4d7c0f)", Food: "linear-gradient(135deg,#7c2d12,#d97706)" };
function buildPhoneList() {
  const q = ($("phoneSearch")?.value || "").trim().toLowerCase();
  const people = (S.characters || []).filter((c) => !q || JSON.stringify(c.profile).toLowerCase().includes(q));
  $("phoneList").innerHTML = people.map((c) => {
    const p = c.profile, edu = (p.education || [])[0], prev = (p.previous_roles || [])[0];
    const face = phone.faces[c.id]
      ? `<img class="ph-face" src="${phone.faces[c.id]}" alt="${esc(p.full_name)}" />`
      : `<div class="ph-face">${esc(initials(p.full_name))}</div>`;
    const field = (label, value) => value ? `<div class="ph-field"><div class="ph-label">${label}</div><div class="ph-value">${value}</div></div>` : "";
    return `<div class="ph-card">
      <div class="ph-person">${face}<div><div class="ph-name">${esc(p.full_name)}</div><div class="ph-role">${esc(p.current_title)}, ${esc(p.current_company)}</div></div></div>
      ${field("Studied", edu ? esc([edu.degree, edu.institution].filter(Boolean).join(" at ")) : "")}
      ${field("Before this", prev ? esc(`${prev.title} at ${prev.company}`) : "")}
      ${field("Outside work", (p.hobbies || []).map((h) => esc(h)).join("<br>"))}
    </div>`;
  }).join("") || `<div class="ph-empty">No one matches that.</div>`;
}
async function buildNews() {
  if (!phone.news) { try { phone.news = (await (await fetch("/api/news")).json()).items || []; } catch { phone.news = []; } }
  $("newsList").innerHTML = phone.news.map((n) => `<article class="ph-news">
      <div class="thumb" style="background:${TOPIC_COLOURS[n.topic] || "linear-gradient(135deg,#334155,#64748b)"}">${esc(n.topic)}</div>
      <div class="body"><div class="meta">${esc(n.source)}, ${esc(n.time)}</div><div class="head">${esc(n.headline)}</div><div class="sum">${esc(n.summary)}</div></div>
    </article>`).join("") || `<div class="ph-empty">News isn't loading right now.</div>`;
}
function phoneTab(tab) {
  document.querySelectorAll(".ph-tabs button").forEach((b) => b.classList.toggle("sel", b.dataset.tab === tab));
  $("phContacts").classList.toggle("hidden", tab !== "contacts");
  $("phNews").classList.toggle("hidden", tab !== "news");
  if (tab === "news") buildNews();
}

function togglePhone(force) {
  const want = force ?? !phone.open;
  if (want === phone.open || (want && !visible())) return;
  phone.open = want;
  if (want) {
    if (!phone.built) {
      buildPhoneList(); phone.built = true;   // initials first; photos fill in once the people have loaded
      renderPortraits().then(buildPhoneList).catch((e) => console.warn("portraits:", e));
      $("phoneSearch").oninput = buildPhoneList;
      document.querySelectorAll(".ph-tabs button").forEach((b) => (b.onclick = () => phoneTab(b.dataset.tab)));
    }
    if (document.pointerLockElement) document.exitPointerLock();
    $("phoneTime").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    $("phoneList").scrollTop = 0; $("newsList").scrollTop = 0;
  }
  $("phone").classList.toggle("open", want);
  $("phone").setAttribute("aria-hidden", String(!want));
  if (inChat()) logEvent(want ? "user_checked_phone" : "user_put_phone_away", "user");
}

// ---------------- public API ----------------
window.Lift3D = {
  onInterrupted() { groupSeq++; },   // drop group lines still scheduled to show after the user cut in
  enter() {
    document.body.classList.add("in-game");
    if (!started) {
      started = true;
      Object.assign(UI, {
        view: $("lift3dView"), hint: $("l3Hint"), panel: $("l3Panel"), who: $("l3Name"), whoTitle: $("l3Title"), avatar: $("l3Avatar"),
        start: $("l3Start"), msg: $("l3Msg"), note: $("l3Note"), floor: $("l3Floor"), vibe: $("l3Vibe"), close: $("l3Close"), fade: $("fade3d"),
        title: $("title3d"), say: $("say3d"), choice: $("l3Choice"), toast: $("toast3d"), hud: document.querySelector("#lift3d .hud"), act: $("act3d"), subs: $("subs3d"), type: $("type3d"), typeIn: $("type3dIn"),
        channelBtns: [...document.querySelectorAll("#l3Channel button")],
      });
      Object.assign(UI, { coffeeEnd: $("coffeeEnd"), guide: $("guide3d"), voice: $("voice3d"), voiceLabel: $("voiceLabel"), plate: $("plate3d"), plateName: $("plateName"), plateRole: $("plateRole") });
      build();
      $("guideA").onclick = () => chooseLift("A"); $("guideB").onclick = () => chooseLift("B");
      document.addEventListener("keydown", (e) => { if (guide?.stage === "ask" && visible()) { if (e.key === "1") chooseLift("A"); if (e.key === "2") chooseLift("B"); } });
      $("load3d").classList.remove("hidden");
      runLoading();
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
      window.addEventListener("blur", clearMovementInput);
      document.addEventListener("visibilitychange", () => { if (document.hidden) clearMovementInput(); });
      document.addEventListener("focusin", (e) => {
        if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable) {
          clearMovementInput(); window.VoiceNav?.keyboard();
        }
      });
      $("l3Back").onclick = () => showMenu();
      UI.coffeeEnd.onclick = () => endCoffee();
      UI.typeIn.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); sendTyped(); }
        else if (e.key === "Escape") { e.preventDefault(); closeTyping(); }
      });
      const paintMusic = () => { $("l3Music").textContent = musicOn ? "Music on" : "Music off"; };
      paintMusic();
      $("l3Music").onclick = () => { musicOn = !musicOn; paintMusic(); try { localStorage.setItem("rapport.music", musicOn ? "on" : "off"); } catch {} if (musicOn) music.start(); };
      // browsers only allow sound after you click or press a key
      const wake = () => { if (musicOn) music.start(); };
      window.addEventListener("pointerdown", wake); window.addEventListener("keydown", wake);
      $("l3Up").onclick = () => enterRoofFromPitch(false);
      $("l3Report").onclick = () => { state = "done"; UI.choice.classList.add("hidden"); openReport(lastPitchId, { backTo: "lift3d" }); };
      $("toastReport").onclick = () => { UI.toast.classList.add("hidden"); openReport(lastPitchId, { backTo: "lift3d" }); };
      $("phoneBtn").onclick = () => togglePhone();
      $("phoneBtnLive").onclick = () => togglePhone();
      UI.close.onclick = () => { UI.panel.classList.add("hidden"); if (state === "roofReady") { state = seat ? "seated" : "roam"; focus = null; } };
      document.addEventListener("keydown", (e) => {
        if (e.code !== "KeyX" && !(e.code === "Escape" && phone.open)) return;
        if (!visible() || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
        e.preventDefault();
        togglePhone(e.code === "Escape" ? false : undefined);
      });
      reset();
      tick();
    } else if (returnToMenu || (S.ended && state === "menu")) { showMenu(); }
    else if (S.ended && area === "roof" && (state === "talking" || state === "roofReady")) backToRoof();
    else if (state === "done" || (S.ended && area === "lobby" && ["riding", "ready"].includes(state))) reset();
    mount(UI.view);
    // movement tips: visible for 5 seconds, then fade away
    enterAt = performance.now();
    UI.hud.classList.remove("faded"); clearTimeout(hudTimer); hudTimer = setTimeout(() => UI.hud.classList.add("faded"), 5000);
  },
  resume() { if (renderer) mount(UI.view); },
  showMenu, startFreePlay, startPersonal, endCoffee,
  /** Voice side / tests: put an emotion (happy, shocked, angry, neutral, awkward) on someone's face. who = id or first name. */
  setEmotion(who, emotion, ms = 8000) {
    const w = String(who || "").toLowerCase();
    const h = roofPeople.find((p) => p.c.id === w || firstName(p.c).toLowerCase() === w)?.h || (npcChar && (npcChar.id === w || firstName(npcChar).toLowerCase() === w) ? npc : null) || focus || npc;
    h?.setEmotion?.(String(emotion).toLowerCase(), ms);
  },
  get loaded() { return loadDone; },
  mountInLive() { if (renderer) { mount($("stage3d")); UI.floor.textContent = area === "roof" ? "⏱ 00:00" : `▲ ${curFloor}`; } },
  leave() { window.VoiceNav?.leave(); voiceMove = null; document.body.classList.remove("in-game"); if (inChat() && S.inWorld && !returnToMenu) finish("left_the_party", { quiet: true }); closeTyping(); keys.clear(); if (document.pointerLockElement) document.exitPointerLock(); togglePhone(false); crowd?.silence(); },
  navigationContext,
  navigationTargets,
  navigateTo,
  navigationTarget: () => voiceRoute?.id || null,
  navigationOutcome: () => navigationOutcome && { ...navigationOutcome },
  voiceCommand,
  cancelVoiceMovement,
  togglePhone,
  onCaption(role, text) {
    subtitle(role, text); lastRole = role;
    if (role === "user") lastUserAt = performance.now();
    else if (S.channel === "text" && !document.getElementById("readAloud")?.checked) textSpeakUntil = performance.now() + Math.min(9000, 700 + text.split(/\s+/).length * 330);
  },
  onUserSpeech() { lastUserAt = performance.now(); },
  onCoffeeAccepted() { actTip("☕ Coffee next week: they said yes!", 4000); },
  onInviteAccepted(place) { if (area === "roof" && state === "talking" && !invite && roof.spots[place]) invite = { place, at: performance.now(), stage: "pending" }; },
  onIntroAccepted(to) { if (area === "roof" && !intro && state === "talking") intro = { to, at: performance.now(), stage: "pending" }; },
  onLeave() { if (area === "roof" && focus) focus.leaving = true; },
  onChatEnded,
  // test helpers (used for automated checks; harmless in normal use)
  _look: (dx, dy) => applyLook(dx, dy),
  _phone: () => ({ open: phone.open, faces: Object.keys(phone.faces).length }),
  _city: () => cityGroup?.position.y,
  _crowd: () => crowd?.debug(),
  _goRoof: () => arriveRooftop(),
  _intro: () => intro && { stage: intro.stage, to: intro.to },
  _introSkip: () => { if (intro?.A) { intro.A.h.root.position.set(intro.guide.x, 0, intro.guide.z); player.x = intro.spot.x; player.z = intro.spot.z; } },
  _waitress: (freeze = false) => { if (freeze) { waitress.pause = 999; waitress.state.walking = false; } return { x: waitress.root.position.x, z: waitress.root.position.z, yaw: waitress.root.rotation.y }; },
  _litter: () => ({ cups: putCups.map((c) => ({ done: c.done, floor: c.floor, y: +c.cup.position.y.toFixed(3), ty: c.ty })), n: litter.length, cleaner: cleaner?.mode, items: litter.map((l) => ({ floor: l.floor, taken: !!l.taken })) }),
  _people: () => roofPeople.map((p) => ({ id: p.c.id, x: +p.h.root.position.x.toFixed(2), z: +p.h.root.position.z.toFixed(2), group: p.group, knows: (p.c.connections || []).map((k) => k.id) })),
  _held: () => held && { ...held },
  _seat: () => ({ seat: seat && { x: +seat.x.toFixed(2), z: +seat.z.toFixed(2), kind: seat.kind }, saved: savedSeat && { x: +savedSeat.seat.x.toFixed(2), z: +savedSeat.seat.z.toFixed(2) }, eye: player.eye, state }),
  _saveFireSeat: () => saveSeatFor(roof.spots.fire.seats.find((st) => !st.taken)),
  _sip: () => focus?.sip?.(roof.coffeeCups?.npc),
  _debug: () => ({ state, area, running, hovered, voiceRoute: voiceRoute && { ...voiceRoute }, voiceMovement: voiceMove && { ...voiceMove }, look: { ...look }, player: { ...player }, doorA: doors.A?.open, doorB: doors.B?.open, npc: npcChar?.id, floor: curFloor, target: targetFloor,
    roof: roofPeople.map((p) => p.c.id), focus: focusChar?.id, sitting: focus?.state.sitting,
    phone: npc?.state.phoneOut, speaking: npc?.state.speaking, lookAt: !!npc?.state.lookAt, holdDoor: npc?.state.holdDoor }),
  _teleport: (x, z, yaw = 0, pitch = 0) => { if (guide && state === "guided") { guide = null; state = "lobby"; UI.guide.classList.add("hidden"); } player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; },
  _press: (code, ms = 300) => { keys.add(code); setTimeout(() => keys.delete(code), ms); if (code === "KeyE") interact(); },
};
