/* Realistic furniture, plants, food and props from Poly Haven (polyhaven.com, CC0 / public domain — free to use, no
 * credit required). Loaded at runtime from Poly Haven's CDN (glTF, 1k textures) and shared between copies.
 *
 * swapIn(): each piece of furniture is first built from simple blocks (so the game works offline and collisions are
 * known); when the real model arrives it is scaled to the same footprint, put in the same place, and the blocks hide.
 * place(): adds a decorative model that has no block version (cakes, frames, lamps...).
 */
import * as THREE from "three";

let GLTF = null;
const gltfMod = () => (GLTF ||= import("https://cdn.jsdelivr.net/npm/three@0.186.1/examples/jsm/loaders/GLTFLoader.js"));
const cache = new Map();
/** Resolves once every model requested so far has loaded (or failed): used by the loading screen. */
export const modelsSettled = () => Promise.allSettled([...cache.values()]);
export const modelsProgress = () => ({ total: cache.size, done: [...cache.values()].filter((p) => p.settled).length });
/** Poly Haven keeps a model's textures at their own addresses: read the model's file list and point the loader at them. */
function load(id) {
  if (!cache.has(id)) cache.set(id, (async () => {
    const [{ GLTFLoader }, files] = await Promise.all([gltfMod(), fetch(`https://api.polyhaven.com/files/${id}`).then((r) => r.json())]);
    const g = files.gltf["1k"].gltf, inc = g.include || {};
    const mgr = new THREE.LoadingManager();
    mgr.setURLModifier((u) => { const hit = Object.keys(inc).find((k) => u.endsWith(k)); return hit ? inc[hit].url : u; });
    return (await new GLTFLoader(mgr).loadAsync(g.url)).scene;
  })());
  const pr = cache.get(id); if (!("settled" in pr)) { pr.settled = false; pr.then(() => (pr.settled = true), () => (pr.settled = true)); }
  return cache.get(id);
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
function prep(m) {
  m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) o.material.envMapIntensity = 0.8; } });
  return m;
}

/**
 * Replace block-built object(s) with a real model, fitted to their footprint.
 * fallbacks: mesh / group or an array of them (world-aligned; the parent sits at the scene origin).
 * opts.rotY: model turn in radians; opts.fit: "footprint" (default) | "width" | "depth" | "height"; opts.scale: extra factor.
 */
export function swapIn(parent, fallbacks, id, { rotY = 0, fit = "footprint", scale = 1, yOffset = 0 } = {}) {
  const list = [].concat(fallbacks).filter(Boolean);
  if (!list.length) return;
  const box = new THREE.Box3();
  list.forEach((o) => { o.updateMatrixWorld(true); box.expandByObject(o); });
  load(id).then((tpl) => {
    const m = prep(tpl.clone(true)); m.rotation.y = rotY; m.updateMatrixWorld(true);
    const ms = new THREE.Box3().setFromObject(m).getSize(v1), fs = box.getSize(v2);
    let s = fit === "height" ? fs.y / ms.y : fit === "width" ? fs.x / ms.x : fit === "depth" ? fs.z / ms.z : Math.min(fs.x / ms.x, fs.z / ms.z);
    m.scale.setScalar(s * scale); m.updateMatrixWorld(true);
    const nb = new THREE.Box3().setFromObject(m), c = box.getCenter(v3), nc = nb.getCenter(v4);
    m.position.x += c.x - nc.x; m.position.z += c.z - nc.z; m.position.y += box.min.y - nb.min.y + yOffset;
    parent.add(m);
    list.forEach((o) => (o.visible = false));
  }).catch((e) => console.info("model kept as blocks:", id, e.message));
}

/** Add a decorative model at (x, y, z), scaled so its height (or width) matches. */
export function place(parent, id, { x = 0, y = 0, z = 0, rotY = 0, height = null, width = null } = {}) {
  return load(id).then((tpl) => {
    const m = prep(tpl.clone(true)); m.rotation.y = rotY; m.updateMatrixWorld(true);
    const ms = new THREE.Box3().setFromObject(m).getSize(v1);
    const s = height ? height / ms.y : width ? width / Math.max(ms.x, ms.z) : 1;
    m.scale.setScalar(s); m.updateMatrixWorld(true);
    const nb = new THREE.Box3().setFromObject(m), nc = nb.getCenter(v4);
    m.position.set(m.position.x + x - nc.x, m.position.y + y - nb.min.y, m.position.z + z - nc.z);
    parent.add(m);
    return m;
  }).catch((e) => console.info("decor skipped:", id, e.message));
}
