/* Photo-real surface textures from Poly Haven (polyhaven.com, CC0 / public domain — free to use, no credit required).
 *
 * Loaded at runtime from Poly Haven's CDN (1k JPGs: colour + normal map). Until a texture arrives — or if there's no
 * internet — the surface keeps the simple drawn texture/colour it was built with, so the game always works offline.
 */
import * as THREE from "three";

const BASE = "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/";
const loader = new THREE.TextureLoader(); loader.setCrossOrigin("anonymous");
const cache = new Map();   // url -> Promise<Texture>
/** Resolves once every texture requested so far has loaded (or failed): used by the loading screen. */
export const texturesSettled = () => Promise.allSettled([...cache.values()]);
export const texturesProgress = () => ({ total: cache.size, done: [...cache.values()].filter((p) => p.settled).length });
let maxAniso = 4;
export function setAnisotropy(n) { maxAniso = Math.min(8, n || 4); }

function load(url, srgb) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((res, rej) => loader.load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      res(t);
    }, undefined, rej)));
    const pr = cache.get(url); pr.settled = false; pr.then(() => (pr.settled = true), () => (pr.settled = true));
  }
  return cache.get(url);
}

/**
 * Give a material a Poly Haven surface.
 * id: Poly Haven asset id (e.g. "wood_floor_deck"); rx/ry: how many times it repeats across the surface.
 * tint: multiplies the photo colour (default white = as photographed). normal: strength of the surface relief.
 */
export function photo(mat, id, rx = 1, ry = 1, { tint = "#ffffff", normal = 0.8, roughness = null, rotate = 0, diffuse = true } = {}) {
  if (!mat) return mat;
  const set = (t, key) => { const c = t.clone(); c.repeat.set(rx, ry); c.rotation = rotate; c.needsUpdate = true; mat[key] = c; mat.needsUpdate = true; };
  if (diffuse) load(`${BASE}${id}/${id}_diff_1k.jpg`, true).then((t) => { set(t, "map"); mat.color.set(tint); }).catch(() => {});
  if (normal) load(`${BASE}${id}/${id}_nor_gl_1k.jpg`, false).then((t) => { set(t, "normalMap"); mat.normalScale = new THREE.Vector2(normal, normal); }).catch(() => {});
  if (roughness !== null) mat.roughness = roughness;
  mat.flatShading = false;
  return mat;
}
