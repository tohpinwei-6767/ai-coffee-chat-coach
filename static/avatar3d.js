/* Realistic people from the Microsoft Rocketbox Avatar Library (MIT licence, see avatars/LICENSE-Rocketbox.txt).
 *
 * makeAvatar(id) returns the same interface as makeHuman() in humans3d.js — { root, state, update, walkToward,
 * turnToward, head } — so the rest of the game doesn't care which kind of person it is. The model loads in the
 * background (FBX, textures resized to 1024 px); until it arrives the person is simply not drawn.
 *
 * Body: skeletal animation clips (idle, talking gestures, walking, sitting) cross-faded from the same state flags
 * the code-built people use. Face: the avatar's ARKit-style blendshapes drive moods (smile, frown, brows), blinking,
 * a surprised look, and mouth movement while speaking. Head: turns toward whoever they're looking at.
 */
import * as THREE from "three";

const CDN = "https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/loaders/FBXLoader.js";
let loaderPromise = null;
function fbxLoader() {
  if (!loaderPromise) loaderPromise = import(CDN).then(({ FBXLoader }) => {
    const mgr = new THREE.LoadingManager();
    mgr.setURLModifier((u) => (/\.tga$/i.test(u) ? "data:image/gif;base64,R0lGODlhAQABAAAAACw=" : u));   // skip the FBX's own (huge) TGA textures; we use our resized JPGs
    return new FBXLoader(mgr);
  });
  return loaderPromise;
}

const texLoader = new THREE.TextureLoader();
const texCache = new Map();
function tex(url, srgb) {
  if (!texCache.has(url)) { const t = texLoader.load(url); t.flipY = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(url, t); }
  return texCache.get(url);
}

// The people we use (folders in avatars/). full = facial blendshapes + 1024 px textures with normal maps (people you talk to);
// otherwise a lighter version for staff and background guests. opacity = has a hair/eyelash cut-out texture.
// Everyone at the party is in business formal (suits and blazers); no casual wear.
export const AVATARS = {
  business_male_01: { full: 1, opacity: 1 }, business_male_02: { full: 1, opacity: 1 }, business_male_05: { full: 1 },
  business_female_01: { full: 1, opacity: 1 }, business_female_02: { full: 1, opacity: 1 }, business_female_04: { full: 1, opacity: 1 },
  business_male_06: {}, business_male_04: {}, chef_female_01: {},
  female_adult_09: { opacity: 1 }, female_adult_15: { opacity: 1 },
  business_female_03: { opacity: 1 }, business_male_03: { opacity: 1 }, medical_female_01: { opacity: 1 },
};
// shared animation clips in avatars/anims/ (m_ for men, f_ for women); which clip plays for which state
const CLIPS = { idle: "idle_neutral_01", talk: "gestic_talk_neutral_01", walk: "walk_neutral_01", sit: "sit_chair_idle_neutral_01", phone: "cell_phone_textmessage" };
const isFemale = (id) => /female/.test(id);
const assetCache = new Map();   // id -> Promise<{ model (template), clips }>

/** Download and parse every avatar (and the shared animations) in the background, so nobody pops in late. */
export function preloadAvatars(ids = Object.keys(AVATARS)) { return Promise.allSettled(ids.map((id) => loadAvatar(id))); }

function loadAvatar(id) {
  if (!assetCache.has(id)) {
    const base = `/avatars/${id}/`, sex = isFemale(id) ? "f" : "m";
    assetCache.set(id, (async () => {
      const L = await fbxLoader();
      const [model, clips] = await Promise.all([L.loadAsync(base + "model.fbx"), loadClips(sex)]);
      const extras = []; model.traverse((o) => { if (o.isLight || o.isCamera) extras.push(o); });
      extras.forEach((o) => o.removeFromParent());   // the FBX files carry their own ambient light; the scene does the lighting
      return { model, clips };
    })());
  }
  return assetCache.get(id);
}

const clipCache = {};
function loadClips(sex) {   // one shared set of animations per sex, loaded once
  if (!clipCache[sex]) clipCache[sex] = (async () => {
    const L = await fbxLoader(), clips = {};
    await Promise.all(Object.entries(CLIPS).map(async ([k, file]) => {
      const a = await L.loadAsync(`/avatars/anims/${sex}_${file}.fbx`);
      const clip = a.animations[0]; clip.name = k;
      if (k === "walk") stripRootDrift(clip);      // we move people ourselves; keep the bob, drop the forward travel
      clips[k] = clip;
    }));
    return clips;
  })();
  return clipCache[sex];
}

/** Remove the root bone's steady travel (root motion) but keep its bob and sway. */
function stripRootDrift(clip) {
  const tr = clip.tracks.find((t) => t.name === "Bip01.position");
  if (!tr) return;
  const v = tr.values, n = tr.times.length, T = tr.times[n - 1] || 1;
  for (let ax = 0; ax < 3; ax++) {
    const d = v[(n - 1) * 3 + ax] - v[ax];
    if (Math.abs(d) < 5) continue;                       // only axes that really travel (units are cm)
    for (let i = 0; i < n; i++) v[i * 3 + ax] -= d * (tr.times[i] / T);
  }
}

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// mood -> blendshape weights (names are matched by their suffix)
const MOODS = {
  happy: { MouthSmileLeft: 0.75, MouthSmileRight: 0.75, CheekSquintLeft: 0.35, CheekSquintRight: 0.35, BrowInnerUp: 0.1 },
  pleasant: { MouthSmileLeft: 0.38, MouthSmileRight: 0.38, CheekSquintLeft: 0.12, CheekSquintRight: 0.12 },
  neutral: {},
  bored: { EyeBlinkLeft: 0.35, EyeBlinkRight: 0.35, MouthFrownLeft: 0.2, MouthFrownRight: 0.2, BrowInnerUp: 0.25 },
  annoyed: { BrowDownLeft: 0.7, BrowDownRight: 0.7, MouthFrownLeft: 0.45, MouthFrownRight: 0.45, MouthPressLeft: 0.3, MouthPressRight: 0.3 },
  surprised: { BrowInnerUp: 0.8, BrowOuterUpLeft: 0.7, BrowOuterUpRight: 0.7, EyeWideLeft: 0.7, EyeWideRight: 0.7, JawOpen: 0.25 },
};
// The five emotions the voice side can call for with a tag like [happy] in a reply. Built from the avatars' standard
// 52 facial blendshapes (ARKit naming): a held expression that overrides the interest-based mood for a few seconds.
export const EMOTIONS = {
  happy: { MouthSmileLeft: 0.85, MouthSmileRight: 0.85, CheekSquintLeft: 0.45, CheekSquintRight: 0.45, EyeSquintLeft: 0.2, EyeSquintRight: 0.2, BrowInnerUp: 0.12 },
  shocked: { BrowInnerUp: 1, BrowOuterUpLeft: 0.9, BrowOuterUpRight: 0.9, EyeWideLeft: 1, EyeWideRight: 1, JawOpen: 0.45, MouthStretchLeft: 0.2, MouthStretchRight: 0.2 },
  angry: { BrowDownLeft: 1, BrowDownRight: 1, EyeSquintLeft: 0.55, EyeSquintRight: 0.55, NoseSneerLeft: 0.7, NoseSneerRight: 0.7,
    MouthPressLeft: 0.55, MouthPressRight: 0.55, MouthFrownLeft: 0.6, MouthFrownRight: 0.6, MouthLowerDownLeft: 0.15, MouthLowerDownRight: 0.15, JawForward: 0.15 },
  neutral: {},
  awkward: { MouthSmileLeft: 0.38, MouthPressLeft: 0.3, MouthPressRight: 0.35, BrowInnerUp: 0.5, EyeLookDownLeft: 0.3, EyeLookDownRight: 0.3, MouthRollLower: 0.2 },
};
const FACE_KEYS = [...new Set([...Object.values(MOODS), ...Object.values(EMOTIONS)].flatMap((o) => Object.keys(o)).filter((k) => !/^(EyeBlink|JawOpen)/.test(k)))];

export function makeAvatar(id) {
  const cfg = AVATARS[id] || {};
  const root = new THREE.Group();
  const head = new THREE.Object3D(); head.position.y = 1.62; root.add(head);   // stand-in until the head bone exists
  const st = {
    walking: false, walkSpeed: 1.3, speaking: false, phoneOut: false, holdDoor: false, sitting: false, tray: false, wave: false,
    carve: false, sweep: false, whisk: false, mood: "neutral", surpriseUntil: 0, lookAt: null,
  };
  let mixer = null, actions = {}, current = null, headBone = null, neck = null, faces = [], ready = false, arm = null, trayMesh = null, rarm = null, sip = null, phoneMesh = null;
  let blinkAt = 2 + Math.random() * 3, headYaw = 0, headPitch = 0;
  let resolveReady; const readyP = new Promise((r) => (resolveReady = r));
  const api = { root, state: st, head, update, walkToward, turnToward, isAvatar: true, ready: readyP,
    /** Show one of EMOTIONS on the face for `ms` (then back to their mood). "neutral" clears it. */
    setEmotion(name, ms = 7000) { if (!EMOTIONS[name]) return; st.emotion = name === "neutral" ? null : name; st.emotionUntil = performance.now() + ms; },
    /** Pick a cup up from the table, sip, put it back (seated coffee chat). cup: an Object3D in the scene. */
    sip(cup) { if (!rarm || sip || !cup) return false; sip = { cup, t: 0, home: cup.position.clone(), homeRot: cup.rotation.clone() }; return true; },
  };

  loadAvatar(id).then(({ model: tpl, clips }) => {
    const model = cloneSkinned(tpl);
    model.scale.setScalar(0.01);                                   // centimetres -> metres
    const t = (n, srgb) => tex(`/avatars/${id}/${n}`, srgb);
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const mats = (Array.isArray(o.material) ? o.material : [o.material]).map((mt) => {
        const n = (mt.name || "").toLowerCase();
        if (n.includes("opacity")) return cfg.opacity ? new THREE.MeshStandardMaterial({ map: t(n.includes("glasses") ? "glasses_opacity.png" : "opacity.png", true), transparent: true, alphaTest: 0.35, roughness: 0.6, side: THREE.DoubleSide })
          : new THREE.MeshBasicMaterial({ visible: false });
        const part = n.includes("head") ? "head" : "body";
        return new THREE.MeshStandardMaterial({ map: t(`${part}_color.jpg`, true), normalMap: cfg.full ? t(`${part}_normal.jpg`, false) : null, roughness: part === "head" ? 0.55 : 0.8, metalness: 0 });
      });
      o.material = Array.isArray(o.material) ? mats : mats[0];
      if (o.morphTargetDictionary) faces.push(o);
    });
    model.traverse((o) => { if (o.isBone && o.name === "Bip01_Head") headBone = o; if (o.isBone && o.name === "Bip01_Neck") neck = o; });
    const bone = (n) => { let b = null; model.traverse((o) => { if (!b && o.isBone && o.name === n) b = o; }); return b; };
    const up = bone("Bip01_L_UpperArm"), fore = bone("Bip01_L_Forearm"), hand = bone("Bip01_L_Hand");
    if (up && fore && hand) arm = { up, fore, hand };
    const rup = bone("Bip01_R_UpperArm"), rfore = bone("Bip01_R_Forearm"), rhand = bone("Bip01_R_Hand");
    if (rup && rfore && rhand) rarm = { up: rup, fore: rfore, hand: rhand };
    root.add(model);
    mixer = new THREE.AnimationMixer(model);
    for (const [k, clip] of Object.entries(clips)) actions[k] = mixer.clipAction(clip);
    actions.idle.play(); current = "idle";
    if (headBone) { root.remove(head); }
    ready = true; resolveReady(api);
  }).catch((e) => { console.warn("avatar failed to load:", id, e); resolveReady(null); });

  // the game reads `head` for speech bubbles and gaze: point it at the real head bone once loaded
  Object.defineProperty(api, "head", { get: () => headBone || head });

  function play(name) {
    if (!actions[name] || current === name) return;
    const next = actions[name], prev = actions[current];
    next.reset().play(); if (prev) next.crossFadeFrom(prev, 0.35, false);
    current = name;
  }

  /** Bend an arm bone so it points along a world direction (keeps the animation's twist). */
  function aim(b, child, dir) {
    b.updateWorldMatrix(true, false);
    const cur = b.getWorldQuaternion(new THREE.Quaternion());
    const axis = child.position.clone().normalize().applyQuaternion(cur);
    const want = new THREE.Quaternion().setFromUnitVectors(axis, dir).multiply(cur);
    const parentQ = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    b.quaternion.copy(parentQ.multiply(want)); b.updateWorldMatrix(false, true);
  }
  /** Two-bone reach: put the right hand at a world point (elbow bends down and out). */
  function reachRight(target) {
    const { up, fore, hand } = rarm;
    up.updateWorldMatrix(true, true);
    const S0 = up.getWorldPosition(new THREE.Vector3()), E0 = fore.getWorldPosition(new THREE.Vector3()), H0 = hand.getWorldPosition(new THREE.Vector3());
    const L1 = S0.distanceTo(E0), L2 = E0.distanceTo(H0);
    const toT = target.clone().sub(S0); let d = toT.length(); const u = toT.normalize();
    d = Math.min(d, (L1 + L2) * 0.995);
    const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const y = root.rotation.y, right = new THREE.Vector3(-Math.cos(y), 0, Math.sin(y));
    const pole = new THREE.Vector3(0, -1, 0).addScaledVector(right, 0.6);
    const n = pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
    const upDir = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, Math.sin(a)).normalize();
    aim(up, fore, upDir);
    const E = fore.getWorldPosition(new THREE.Vector3());
    aim(fore, hand, target.clone().sub(E).normalize());
  }
  function updateSip(dt) {
    sip.t += dt;
    const t = sip.t, cup = sip.cup, par = cup.parent;
    const cupW = par.localToWorld(sip.home.clone()).add(new THREE.Vector3(0, 0.05, 0));
    const mouth = (headBone || head).getWorldPosition(new THREE.Vector3());
    const y = root.rotation.y, fwd = new THREE.Vector3(Math.sin(y), 0, Math.cos(y));
    const wristAtMouth = mouth.clone().addScaledVector(fwd, 0.26).add(new THREE.Vector3(0, -0.2, 0));   // the wrist sits in front of and below the chin
    const ease = (k) => k * k * (3 - 2 * k), lerpV = (a, b, k) => a.clone().lerp(b, ease(clamp(k, 0, 1)));
    let target, holding = false, tilt = 0;
    if (t < 0.8) target = lerpV(rarm.hand.getWorldPosition(new THREE.Vector3()), cupW, t / 0.8);          // reach for the cup
    else if (t < 1.7) { target = lerpV(cupW, wristAtMouth, (t - 0.8) / 0.9); holding = true; }            // lift it
    else if (t < 2.9) { target = wristAtMouth; holding = true; tilt = 0.45 * Math.sin(Math.min(1, (t - 1.7) / 0.5) * Math.PI / 2); }   // sip
    else if (t < 3.8) { target = lerpV(wristAtMouth, cupW, (t - 2.9) / 0.9); holding = true; }            // put it down
    else { cup.position.copy(sip.home); cup.rotation.copy(sip.homeRot); sip = null; return; }
    reachRight(target);
    if (holding) {
      const hp = rarm.hand.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, 0.07).add(new THREE.Vector3(0, -0.02, 0));   // in the palm, not the wrist
      cup.position.copy(par.worldToLocal(hp)); cup.rotation.set(sip.homeRot.x, sip.homeRot.y, sip.homeRot.z + tilt);
    }
  }
  /** A smartphone in their hand while they check it: built in code (dark glass, thin metal frame, lit screen). */
  function makePhone() {
    const g = new THREE.Group();
    const W = 0.071, H = 0.148, D = 0.0078;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), new THREE.MeshStandardMaterial({ color: "#2b2d31", metalness: 0.85, roughness: 0.3 }));
    g.add(frame);
    const c = document.createElement("canvas"); c.width = 128; c.height = 256; const x = c.getContext("2d");
    const grd = x.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, "#1d2a44"); grd.addColorStop(1, "#0f1626"); x.fillStyle = grd; x.fillRect(0, 0, 128, 256);
    x.fillStyle = "rgba(255,255,255,.85)"; x.fillRect(46, 10, 36, 6);   // the island
    [[14, 40, 80, "#2f3b55"], [34, 70, 80, "#3b82f6"], [14, 100, 70, "#2f3b55"], [44, 130, 70, "#3b82f6"], [14, 160, 90, "#2f3b55"]].forEach(([bx, by, bw, col]) => {
      x.fillStyle = col; x.beginPath(); x.roundRect?.(bx, by, bw, 22, 9); x.fill();
    });
    x.fillStyle = "#1f2937"; x.fillRect(10, 222, 108, 22);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.006, H - 0.006), new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.7, roughness: 0.15 }));
    screen.position.z = D / 2 + 0.0004; g.add(screen);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.002), new THREE.MeshStandardMaterial({ color: "#111", metalness: 0.6, roughness: 0.3 }));
    cam.position.set(-0.017, 0.05, -D / 2 - 0.001); g.add(cam);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.add(g);
    return g;
  }
  function holdPhone() {
    phoneMesh ||= makePhone();
    phoneMesh.visible = true;
    const r = rarm.hand.getWorldPosition(new THREE.Vector3());
    const l = arm ? arm.hand.getWorldPosition(new THREE.Vector3()) : r;
    const p = r.distanceTo(l) < 0.22 ? r.clone().lerp(l, 0.35) : r.clone();   // two-handed hold: between the hands, nearer the right
    const y = root.rotation.y, fwd = new THREE.Vector3(Math.sin(y), 0, Math.cos(y));
    p.addScaledVector(fwd, 0.035).add(new THREE.Vector3(0, 0.03, 0));      // in front of the palm, not inside it
    const eye = (headBone || head).getWorldPosition(new THREE.Vector3());
    phoneMesh.position.copy(root.worldToLocal(p.clone()));
    phoneMesh.up.set(0, 1, 0);
    const toEye = eye.clone().sub(p);
    phoneMesh.lookAt(p.clone().add(toEye.normalize()));   // the screen faces their eyes
    phoneMesh.rotateX(-0.25);
  }
  /** A waiter's carry: upper arm down by the side, forearm forward, a round tray of drinks level on the hand. */
  function holdTray() {
    const y = root.rotation.y, fwd = new THREE.Vector3(Math.sin(y), 0, Math.cos(y)), left = new THREE.Vector3(Math.cos(y), 0, -Math.sin(y)), upv = new THREE.Vector3(0, 1, 0);
    aim(arm.up, arm.fore, upv.clone().multiplyScalar(-1).addScaledVector(fwd, 0.18).addScaledVector(left, 0.12).normalize());
    aim(arm.fore, arm.hand, fwd.clone().addScaledVector(upv, 0.12).addScaledVector(left, -0.2).normalize());
    if (!trayMesh) {
      trayMesh = new THREE.Group();
      const metal = new THREE.MeshStandardMaterial({ color: "#c9cdd2", metalness: 0.9, roughness: 0.25 });
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.012, 32), metal); trayMesh.add(plate);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.008, 6, 32), metal); lip.rotation.x = Math.PI / 2; lip.position.y = 0.008; trayMesh.add(lip);
      const glass = new THREE.MeshStandardMaterial({ color: "#e8f1f8", transparent: true, opacity: 0.35, roughness: 0.05 });
      const wine = new THREE.MeshStandardMaterial({ color: "#6d1220", roughness: 0.3 }), fizz = new THREE.MeshStandardMaterial({ color: "#e6cf8a", roughness: 0.3 });
      [[-0.08, -0.05, wine], [0.06, -0.07, fizz], [0.0, 0.08, wine], [0.1, 0.06, fizz]].forEach(([gx, gz, drink]) => {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.08, 6), glass); stem.position.set(gx, 0.046, gz);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.02, 0.07, 14, 1, true), glass); bowl.position.set(gx, 0.12, gz);
        const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.035, 14), drink); liq.position.set(gx, 0.105, gz);
        trayMesh.add(stem, bowl, liq);
      });
      trayMesh.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      root.add(trayMesh);
    }
    trayMesh.visible = true;
    const p = arm.hand.getWorldPosition(new THREE.Vector3()); p.y += 0.05;
    root.worldToLocal(p); trayMesh.position.copy(p); trayMesh.position.x -= 0.02;
  }

  function setMorph(name, w) {
    for (const f of faces) {
      const d = f.morphTargetDictionary;
      const key = f._keys?.[name] ?? (f._keys = f._keys || {}, f._keys[name] = Object.keys(d).find((k) => k.endsWith("_" + name)) ?? null);
      if (key != null) { const i = d[key]; f.morphTargetInfluences[i] = lerp(f.morphTargetInfluences[i], w, 0.25); }
    }
  }

  const tmp = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  function update(dt, time) {
    if (!ready) return;
    // body: pick the clip from the state flags
    play(st.sitting ? "sit" : st.walking ? "walk" : st.speaking ? "talk" : st.phoneOut ? "phone" : "idle");
    if (actions.walk) actions.walk.timeScale = st.walking ? clamp(st.walkSpeed / 1.2, 0.6, 1.8) : 1;
    mixer.update(dt);

    // head turns toward the point of interest (applied on top of the animation, like a real neck)
    let wantYaw = 0, wantPitch = 0;
    if (st.lookAt && headBone) {
      headBone.getWorldPosition(tmp);
      const dx = st.lookAt.x - tmp.x, dz = st.lookAt.z - tmp.z;
      let yaw = Math.atan2(dx, dz) - root.rotation.y; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      wantYaw = clamp(yaw, -1.0, 1.0);
      wantPitch = clamp(-Math.atan2(st.lookAt.y - tmp.y, Math.hypot(dx, dz)), -0.35, 0.4);
    }
    const k = 1 - Math.pow(0.002, dt);
    headYaw = lerp(headYaw, wantYaw, k); headPitch = lerp(headPitch, wantPitch, k);
    if (headBone && (Math.abs(headYaw) > 0.01 || Math.abs(headPitch) > 0.01)) {
      const parentQ = headBone.parent.getWorldQuaternion(new THREE.Quaternion());
      const worldQ = headBone.getWorldQuaternion(new THREE.Quaternion());
      const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(up, root.rotation.y);
      q.setFromAxisAngle(up, headYaw * 0.8).multiply(new THREE.Quaternion().setFromAxisAngle(right, headPitch * 0.7));
      headBone.quaternion.copy(parentQ.invert().multiply(q.multiply(worldQ)));
    }

    if (st.tray && arm) holdTray(); else if (trayMesh) trayMesh.visible = false;
    if (sip) updateSip(dt);
    if (current === "phone" && st.phoneOut && rarm) holdPhone(); else if (phoneMesh) phoneMesh.visible = false;

    // face: mood, blinking, surprise, and the mouth moving while they talk
    const nowMs = performance.now();
    if (st.emotion && nowMs > st.emotionUntil) st.emotion = null;
    const mood = st.emotion ? EMOTIONS[st.emotion] : MOODS[nowMs < st.surpriseUntil ? "surprised" : st.mood] || MOODS.neutral;
    for (const name of FACE_KEYS) setMorph(name, mood[name] || 0);
    blinkAt -= dt;
    const blink = blinkAt < 0 ? 1 : (mood.EyeBlinkLeft || 0);
    if (blinkAt < -0.14) blinkAt = 2.5 + Math.random() * 3.5;
    setMorph("EyeBlinkLeft", blink); setMorph("EyeBlinkRight", blink);
    const t = time * 1;
    const talk = st.speaking ? clamp(0.25 + 0.3 * Math.sin(t * 13) + 0.2 * Math.sin(t * 21 + 1), 0, 0.7) : 0;
    setMorph("JawOpen", Math.max(talk, mood.JawOpen || 0));
    setMorph("MouthFunnel", st.speaking ? clamp(0.2 * Math.sin(t * 9 + 2), 0, 0.3) : 0);
  }

  function walkToward(x, z, dt, speed = 1.3) {
    const dx = x - root.position.x, dz = z - root.position.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { st.walking = false; return true; }
    st.walking = true; st.walkSpeed = speed;
    const step = Math.min(d, speed * dt);
    root.position.x += (dx / d) * step; root.position.z += (dz / d) * step;
    const want = Math.atan2(dx, dz);
    root.rotation.y += Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y)) * Math.min(1, dt * 8);
    return false;
  }
  function turnToward(yaw, dt) {
    root.rotation.y += Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y)) * Math.min(1, dt * 4);
  }
  return api;
}

/** Clone a skinned model so several people can share one download (like SkeletonUtils.clone). */
function cloneSkinned(source) {
  const sourceLookup = new Map(), cloneLookup = new Map();
  const clone = source.clone(true);
  (function walk(a, b) { sourceLookup.set(b, a); cloneLookup.set(a, b); for (let i = 0; i < a.children.length; i++) walk(a.children[i], b.children[i]); })(source, clone);
  clone.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const src = sourceLookup.get(node), srcSkel = src.skeleton;
    node.skeleton = srcSkel.clone();
    node.bindMatrix.copy(src.bindMatrix);
    node.skeleton.bones = srcSkel.bones.map((b) => cloneLookup.get(b));
    node.bind(node.skeleton, node.bindMatrix);
  });
  return clone;
}
