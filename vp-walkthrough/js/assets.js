// Shared asset loaders with caching. Paths are relative to the site root (vp-walkthrough/), e.g. 'assets/textures/snow_02'.
// Stations await these inside create(ctx). Everything is cached, so two stations asking for the same file share it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

const cache = new Map();
const once = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

const texLoader = new THREE.TextureLoader();
const rgbe = new RGBELoader();
const draco = new DRACOLoader().setDecoderPath('./vendor/three/addons/libs/draco/gltf/');
const gltfLoader = new GLTFLoader().setDRACOLoader(draco);

export let maxAniso = 8; // main.js may set this from renderer.capabilities.getMaxAnisotropy()
export function setMaxAnisotropy(n) { maxAniso = n; }

/** Load one texture. opts: { srgb=false, repeat:[x,y]|number, wrap=true, aniso } */
export async function loadTexture(path, opts = {}) {
  const base = await once('tex:' + path, () => texLoader.loadAsync(path));
  const t = opts.repeat || opts.srgb !== undefined || opts.offset ? base.clone() : base;
  t.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (opts.wrap !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (opts.repeat) { const r = Array.isArray(opts.repeat) ? opts.repeat : [opts.repeat, opts.repeat]; t.repeat.set(r[0], r[1]); }
  if (opts.offset) t.offset.set(opts.offset[0], opts.offset[1]);
  t.anisotropy = opts.aniso ?? maxAniso;
  t.needsUpdate = true;
  return t;
}

/**
 * PBR set from a folder holding any of: diff/color/albedo, nor_gl/normal, rough/roughness, ao, arm (ao-rough-metal), disp/height, metal.
 * Pass the exact file names via opts.files to avoid guessing, e.g. { map:'diff_2k.jpg', normalMap:'nor_gl_2k.jpg', roughnessMap:'rough_2k.jpg' }.
 * Returns a MeshStandardMaterial. opts: { files, repeat, color, roughness, metalness, normalScale, displacementScale, aoMapIntensity }
 */
export async function loadPBR(folder, opts = {}) {
  const f = opts.files || {};
  const rep = opts.repeat;
  const slots = Object.entries(f);
  const maps = await Promise.all(slots.map(([slot, file]) => loadTexture(`${folder}/${file}`, { srgb: slot === 'map' || slot === 'emissiveMap', repeat: rep })));
  const params = { color: opts.color ?? 0xffffff, roughness: opts.roughness ?? 1, metalness: opts.metalness ?? 0 };
  slots.forEach(([slot], i) => { params[slot] = maps[i]; });
  if (params.roughnessMap && !f.metalnessMap && f.roughnessMap === f.aoMap) params.metalnessMap = undefined;
  const m = new THREE.MeshStandardMaterial(params);
  if (opts.normalScale) m.normalScale.set(opts.normalScale, opts.normalScale);
  if (params.displacementMap) m.displacementScale = opts.displacementScale ?? 0.02;
  if (params.aoMap) m.aoMapIntensity = opts.aoMapIntensity ?? 1;
  m.envMapIntensity = opts.envMapIntensity ?? 0.25;
  return m;
}

/** Equirectangular .hdr as a texture (mapping set). Use with PMREMGenerator for scene.environment. */
export function loadHDR(path) {
  return once('hdr:' + path, async () => { const t = await rgbe.loadAsync(path); t.mapping = THREE.EquirectangularReflectionMapping; return t; });
}

/** glTF/GLB. Returns { scene, animations } where scene is a fresh clone each call (skinned meshes cloned safely). */
export async function loadGLTF(path) {
  const g = await once('gltf:' + path, () => gltfLoader.loadAsync(path));
  return { scene: skeletonClone(g.scene), animations: g.animations, source: g };
}

/** Warm the cache in parallel: preload(['assets/models/x.glb', 'assets/hdri/y.hdr', 'assets/textures/z/diff.jpg']) */
export function preload(paths) {
  return Promise.all(paths.map((p) => (p.endsWith('.glb') || p.endsWith('.gltf') ? loadGLTF(p) : p.endsWith('.hdr') ? loadHDR(p) : loadTexture(p))));
}

/**
 * Deterministic animation: drive a mixer from absolute time (film-safe). Usage:
 *   const anim = playAt(model, clip); ... in update: anim(state.time + offset)
 */
export function playAt(root, clip, { timeScale = 1 } = {}) {
  const mixer = new THREE.AnimationMixer(root);
  const action = mixer.clipAction(clip); action.play();
  return (t) => { mixer.setTime(((t * timeScale) % clip.duration + clip.duration) % clip.duration); };
}
