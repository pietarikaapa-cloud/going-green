// Stage 3: AI backdrops, sets and crowds.
// A narrow shopping street at night in light rain, "generated" on the LED wall (diffusion reveal),
// with an image-based crowd walking the pavements.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadTexture, loadGLTF } from '../js/assets.js';
import { makePuffs, makeLitter } from './fx/particles.js';
import { makeCrowd } from '../js/people.js';

// sourced CC0 scans and models (Poly Haven), see assets/CREDITS.md
const TX = (id, kind, repeat) => loadTexture(`assets/textures/${id}/${id}_${kind}_1k.jpg`, { srgb: kind === 'diff', repeat }).catch(() => null);
const GL = (id) => loadGLTF(`assets/models/${id}/${id}_1k.gltf`).catch(() => null);
// first mesh of a model with its node transform baked in (for instancing)
function meshOf(g) {
  if (!g) return null;
  let m = null; g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (o.isMesh && !m) m = o; });
  if (!m) return null;
  return { geometry: m.geometry.clone().applyMatrix4(m.matrixWorld), material: m.material };
}

// film1-alt: the largest mesh of a model, node transforms baked in, recentred to x/z = 0 and its base at y = 0
// (back face at z = 0 when back = true, for things mounted on a wall)
function baseMeshOf(g, back = false) {
  if (!g) return null;
  let m = null, nv = -1; g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position.count > nv) { m = o; nv = o.geometry.attributes.position.count; } });
  if (!m) return null;
  const geo = m.geometry.clone().applyMatrix4(m.matrixWorld); geo.computeBoundingBox();
  const b = geo.boundingBox; geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, back ? -b.min.z : -(b.min.z + b.max.z) / 2);
  return { geometry: geo, material: m.material };
}
// every mesh of a model merged per material, recentred like baseMeshOf
function allMeshesOf(g) {
  if (!g) return null;
  g.scene.updateMatrixWorld(true);
  const byMat = new Map();
  g.scene.traverse((o) => { if (o.isMesh) { const k = o.material.uuid; if (!byMat.has(k)) byMat.set(k, { material: o.material, geos: [] });
    const ge = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const a of Object.keys(ge.attributes)) if (!['position', 'normal', 'uv'].includes(a)) ge.deleteAttribute(a); byMat.get(k).geos.push(ge); } });
  const parts = [...byMat.values()].map((v) => ({ material: v.material, geometry: mergeGeometries(v.geos) }));
  const bb = new THREE.Box3(); parts.forEach((q) => { q.geometry.computeBoundingBox(); bb.union(q.geometry.boundingBox); });
  parts.forEach((q) => q.geometry.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2));
  return { parts, size: bb.getSize(new THREE.Vector3()) };
}

const FILM_SEED = 1042;

export const meta = {
  id: 'ai-crowd', number: 3,
  title: 'AI Crowd Street',
  subtitle: 'A rainy shopping street at night, made with AI tools',
  summary: 'A narrow shopping street at night in light rain: wet asphalt, shop signs, a noodle stall and a steady flow of people on the pavements. On a real stage the street and its passers-by would be generated with AI tools from a written prompt and played on the LED wall. The stall, its cook, two actors in coats and the strip of pavement in front would be physical.',
  benefits: [
    'The street is generated and played on the LED wall instead of being built, lit and struck as a night exterior.',
    'A generated crowd can stand in for background extras who would otherwise travel, be costumed and be catered for over several nights.',
    'The scene can be changed by editing the prompt and generating again: a different season, a busier night, another city.',
    'Not free: generating images and crowds runs on data-centre GPUs that use power, and digital crowds raise job and consent questions for background actors.',
  ],
  tools: ['LED volume', 'Real-time engine (render nodes)', 'AI image/backdrop generation model', 'AI crowd generation and animation', 'Camera tracking'],
  walkLimitZ: -3,
  hotspots: [
    { id: 'crowd', label: 'Passers-by', kind: 'ai', pos: [1.2, 1.7, -9.7],
      text: 'On a real stage these people would come from AI crowd tools, animated in real time. Background actors would not have to travel or be costumed, but their jobs and consent to use their likeness have to be handled.' },
    { id: 'towers', label: 'Street and shopfronts', kind: 'ai', pos: [-5.8, 5.4, -8.2],
      text: 'On a real stage the buildings, shop windows and rain would come from a written prompt instead of being built or found on location. Generating them uses GPU time in a data centre.' },
    { id: 'neon', label: 'Shop signs', kind: 'virtual', pos: [-7.6, 4.2, -6.6],
      text: 'The signs exist only in the scene on the LED wall. A pink lamp on the stage matches the nearest one, so the actors look lit by it.' },
    { id: 'standins', label: 'Actors in coats', kind: 'physical', pos: [-2.1, 1.95, -5.8],
      text: 'Real people (here, stand-ins) on the stage floor. The wall lights them with the street\'s colours, so little extra lighting is needed.' },
    { id: 'kerb', label: 'Noodle stall and pavement', kind: 'physical', pos: [-7.4, 2.6, -4.6],
      text: 'A real stall, cook and strip of pavement in front of the wall. The kerb lines up with the virtual kerb, hiding the seam between the floor and the LED wall.' },
    { id: 'village', label: 'Video village monitor', kind: 'tech', pos: [-3.5, 1.75, 6.15], filmT: [3.3, 12.6],
      text: 'On a real stage this monitor would show the prompt and the generation progress. The crew could change a word and generate again instead of rebuilding a set.' },
    { id: 'wall', label: 'LED volume', kind: 'tech', pos: [3.5, 6.2, -8.6],
      text: 'LED modules show the generated street and cast its light on the set. The wall and its render computers draw power while they run.' },
  ],
  film: {
    duration: 26,
    shots: [
      { t: 0, pos: [0.4, 1.72, 8.6], look: [0, 2.4, -8] },
      { t: 6.5, pos: [-1.75, 1.58, 7.75], look: [-3.9, 1.1, 4.0] },
      { t: 13, pos: [0.2, 1.6, 2.4], look: [-0.6, 1.9, -9] },
      { t: 19.5, pos: [-3.4, 1.4, -1.6], look: [-7.6, 1.5, -6.4] },
      { t: 26, pos: [1.2, 1.3, -2.4], look: [-1.0, 1.75, -10] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 2.2, v: 0 }, { t: 11, v: 1 }],
    captions: [
      { t: 1.2, d: 5.6, text: 'A rainy shopping street at night. On a real stage it could be generated from a written prompt and played on the wall.' },
      { t: 7, d: 5.8, text: 'The monitor stands in for the prompt screen: change a word, generate again, and the street changes with it.' },
      { t: 13, d: 5.6, text: 'The passers-by could be generated too, so fewer background extras would travel to set each night.' },
      { t: 18.8, d: 6.2, text: 'That generation runs on data-centre power, and digital crowds raise questions of work and consent for extras.' },
    ],
  },
};

// ---------------------------------------------------------------- helpers
const WALL_R = 10.97;             // stage floor dressing follows the LED wall arc (radius 11 centred z = 1)
const arcY = (x) => Math.sqrt(Math.max(0, WALL_R * WALL_R - x * x)) - 1; // shape-space y (= -z) of the wall base

function hash1(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// sets uv = (x, -z) / tile on a geometry already in final XZ position
function uvFromXZ(g, tile) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / tile; uv[i * 2 + 1] = -p.getZ(i) / tile; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// floor patch bounded by a front edge (z = -front, optional jag) and the wall arc
function arcPatchShape(x0, x1, front, jag = 0, rnd = Math.random) {
  const pts = [];
  const lim = Math.sqrt(WALL_R * WALL_R - (front + 1 + 0.05) ** 2);
  const a = Math.max(x0, -lim), b = Math.min(x1, lim);
  const n = Math.max(2, Math.round((b - a) / 0.35));
  for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; pts.push(new THREE.Vector2(x, front + (i > 0 && i < n ? (rnd() - 0.5) * jag : 0))); }
  for (let i = n; i >= 0; i--) { const x = a + (b - a) * i / n; pts.push(new THREE.Vector2(x, arcY(x) - 0.01)); }
  return new THREE.Shape(pts);
}

function rockGeometry(rnd, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const sx = 0.7 + rnd() * 0.6, sy = 0.45 + rnd() * 0.4, sz = 0.7 + rnd() * 0.6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.82 + 0.3 * hash1(Math.round(x * 50) * 7 + Math.round(y * 50) * 13 + Math.round(z * 50) * 29);
    p.setXYZ(i, x * sx * n, Math.max(y * sy * n, -0.15), z * sz * n);
  }
  g.computeVertexNormals();
  return g;
}

function setColor(g, c) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const strip = (g, keep = ['position', 'normal']) => { for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };

// ---------------------------------------------------------------- textures
function asphaltTextures(kit, seed) {
  const R = kit.rng(seed);
  const S = 1024;
  const map = kit.canvasTexture(S, S, (c, w, h) => {
    c.fillStyle = '#3a3835'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { const v = 35 + R() * 50; c.fillStyle = `rgba(${v},${v - 2},${v - 5},${0.25 + R() * 0.4})`; c.fillRect(R() * w, R() * h, 1 + R() * 2.5, 1 + R() * 2.5); }
    for (let i = 0; i < 40; i++) { // oil stains and patches
      const x = R() * w, y = R() * h, r = 20 + R() * 90;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(12,11,10,${0.25 + R() * 0.3})`); g.addColorStop(1, 'rgba(12,11,10,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(${48 + R() * 10},${46 + R() * 10},${44},0.6)`; c.fillRect(R() * w, R() * h, 80 + R() * 200, 60 + R() * 160); }
    c.strokeStyle = 'rgba(8,8,8,0.8)'; // cracks
    for (let i = 0; i < 34; i++) {
      c.lineWidth = 1 + R() * 2.2; c.beginPath(); let x = R() * w, y = R() * h; c.moveTo(x, y);
      for (let k = 0; k < 14; k++) { x += (R() - 0.5) * 44; y += (R() - 0.5) * 44; c.lineTo(x, y); }
      c.stroke();
    }
    // faded dashed centre line at u = 0 (x = 0) -> drawn on both edges so it wraps
    for (let y = 0; y < h; y += 256) {
      c.fillStyle = 'rgba(176,160,112,0.38)';
      c.fillRect(0, y + 30, 9, 130); c.fillRect(w - 9, y + 30, 9, 130);
      c.fillStyle = 'rgba(40,38,35,0.6)'; c.fillRect(0, y + 60 + R() * 60, 9, 18);
    }
  });
  const rough = kit.canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = 'rgb(225,225,225)'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { const v = 180 + R() * 70; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(R() * w, R() * h, 2, 2); }
    for (let i = 0; i < 16; i++) { // puddles: smooth (wet) blobs
      const x = R() * w, y = R() * h, r = 14 + R() * 48;
      c.fillStyle = 'rgb(18,18,18)'; c.beginPath();
      for (let k = 0; k <= 14; k++) { const a = k / 14 * Math.PI * 2; const rr = r * (0.6 + R() * 0.5); c.lineTo(x + Math.cos(a) * rr * 1.5, y + Math.sin(a) * rr); }
      c.fill();
    }
  });
  rough.colorSpace = THREE.NoColorSpace;
  for (const t of [map, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return { map, rough };
}

function pavingTexture(kit, seed) {
  const R = kit.rng(seed);
  const t = kit.canvasTexture(512, 512, (c, w, h) => {
    const n = 10; const s = w / n; // 0.6 m slabs on a 6 m tile
    c.fillStyle = '#1b1a18'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 70 + R() * 30; c.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
      c.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3);
      if (R() < 0.12) { c.fillStyle = 'rgba(15,14,12,0.85)'; c.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3); } // missing slab
      for (let k = 0; k < 40; k++) { const q = 40 + R() * 50; c.fillStyle = `rgba(${q},${q},${q - 4},0.4)`; c.fillRect(x * s + R() * s, y * s + R() * s, 2, 2); }
      if (R() < 0.3) { c.strokeStyle = 'rgba(10,10,10,0.7)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x * s + R() * s, y * s); c.lineTo(x * s + R() * s, y * s + s); c.stroke(); }
    }
    for (let i = 0; i < 18; i++) { const x = R() * w, y = R() * h, r = 20 + R() * 60; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(10,9,8,0.45)'); g.addColorStop(1, 'rgba(10,9,8,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 16 x 16 cells of 3 m x 3.4 m per tile: weathered brutalist concrete with dead windows, a few lit
const FAC_U = 48, FAC_V = 54.4;
function facadeTextures(kit, seed) {
  const R = kit.rng(seed);
  const S = 1024, N = 16, cw = S / N;
  const lit = [];
  const map = kit.canvasTexture(S, S, (c, w, h) => {
    c.fillStyle = '#77736b'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 30000; i++) { const v = 90 + R() * 60; c.fillStyle = `rgba(${v},${v - 3},${v - 9},0.18)`; c.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3); }
    for (let y = 0; y < h; y += 8) { c.fillStyle = `rgba(40,38,34,${0.04 + R() * 0.05})`; c.fillRect(0, y, w, 1); } // board marks
    for (let row = 0; row < N; row++) for (let col = 0; col < N; col++) {
      const x = col * cw, y = row * cw;
      const ground = row === N - 1; // canvas bottom row = ground floor
      if (ground) {
        c.fillStyle = '#2c2b29'; c.fillRect(x + 3, y + 14, cw - 6, cw - 14);
        if (R() < 0.7) { for (let k = y + 16; k < y + cw; k += 3) { c.fillStyle = `rgba(${90 + R() * 30},${88 + R() * 20},${80},0.5)`; c.fillRect(x + 4, k, cw - 8, 1.4); } } // shutters
        if (R() < 0.5) { c.strokeStyle = `hsla(${R() * 360},40%,45%,0.6)`; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 8, y + 40 + R() * 10); for (let k = 0; k < 5; k++) c.lineTo(x + 10 + R() * 44, y + 26 + R() * 30); c.stroke(); }
        continue;
      }
      const k = R();
      let col2 = `rgb(${18 + R() * 12},${20 + R() * 12},${23 + R() * 12})`;
      if (k < 0.1) col2 = '#050505';                         // broken, black hole
      else if (k < 0.18) col2 = `rgb(${70 + R() * 20},${58 + R() * 14},${44})`; // boarded up
      c.fillStyle = col2; c.fillRect(x + 9, y + 12, cw - 18, cw - 24);
      c.fillStyle = 'rgba(160,170,175,0.06)'; c.fillRect(x + 9, y + 12, (cw - 18) * 0.45, cw - 24);
      c.fillStyle = 'rgba(55,52,48,0.9)'; c.fillRect(x + 7, y + cw - 13, cw - 14, 3); // sill
      // rain streaks under the window
      const sg = c.createLinearGradient(0, y + cw - 10, 0, y + cw + 26);
      sg.addColorStop(0, `rgba(30,28,24,${0.25 + R() * 0.35})`); sg.addColorStop(1, 'rgba(30,28,24,0)');
      c.fillStyle = sg; c.fillRect(x + 12 + R() * 10, y + cw - 10, 8 + R() * 22, 36);
      if (k > 0.18 && R() < 0.075) lit.push([x, y, R()]);
    }
    for (let i = 0; i < 26; i++) { const x = R() * w, y = R() * h; const g = c.createLinearGradient(0, y, 0, y + 200); g.addColorStop(0, 'rgba(25,24,20,0.35)'); g.addColorStop(1, 'rgba(25,24,20,0)'); c.fillStyle = g; c.fillRect(x, y, 20 + R() * 60, 200); }
  });
  const emissive = kit.canvasTexture(S, S, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    for (const [x, y, q] of lit) {
      let col = q < 0.6 ? [255, 150 + q * 60, 70] : q < 0.85 ? [170, 230, 140] : [110, 140, 255];
      const b = 0.35 + hash1(x * 3 + y) * 0.65;
      c.fillStyle = `rgb(${col[0] * b | 0},${col[1] * b | 0},${col[2] * b | 0})`;
      c.fillRect(x + 10, y + 13, cw - 20, cw - 26);
      if (hash1(x + y * 7) < 0.5) { c.fillStyle = 'rgba(0,0,0,0.7)'; c.fillRect(x + 10, y + 13, (cw - 20) * (0.3 + hash1(y) * 0.4), cw - 26); } // curtain
    }
  });
  for (const t of [map, emissive]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  return { map, emissive };
}

function neonTexture(kit, text, color, { vertical = false, dead = [], flick = [] } = {}, layer = 'steady') {
  const chars = [...text];
  const W = vertical ? 160 : 120 * chars.length + 80, H = vertical ? 130 * chars.length + 60 : 190;
  return kit.canvasTexture(W, H, (c, w, h) => {
    if (layer === 'steady') {
      c.fillStyle = '#0d0d0e'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#26231f'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
    } else { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }
    c.font = '700 112px "Schibsted Grotesk", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    chars.forEach((ch, i) => {
      const x = vertical ? w / 2 : 80 / 2 + 120 * i + 60, y = vertical ? 30 + 130 * i + 65 : h / 2 + 4;
      const isDead = dead.includes(i), isFlick = flick.includes(i);
      if (layer === 'steady') {
        if (isDead || isFlick) { c.strokeStyle = '#3a3532'; c.lineWidth = 5; c.strokeText(ch, x, y); return; }
      } else if (!isFlick) return;
      c.shadowColor = color; c.shadowBlur = 26; c.strokeStyle = color; c.lineWidth = 9; c.strokeText(ch, x, y);
      c.shadowBlur = 0; c.strokeStyle = '#fff8e8'; c.lineWidth = 3; c.strokeText(ch, x, y);
    });
  });
}

function softDot(kit, inner = 'rgba(255,255,255,1)') {
  return kit.canvasTexture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner); g.addColorStop(0.35, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
}

// ---------------------------------------------------------------- shaders
const skyVert = `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const skyFrag = `
  uniform vec3 uTop, uMid, uHor, uGlow, uSun; uniform float uTime; varying vec3 vDir;
  float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hh(i),hh(i+vec2(1,0)),f.x), mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x), f.y); }
  float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*vn(p); p*=2.03; a*=0.5; } return v; }
  void main(){
    vec3 d = normalize(vDir); float h = d.y;
    vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.2, h));
    c = mix(c, uTop, smoothstep(0.18, 0.75, h));
    float sd = max(dot(d, uSun), 0.0);
    c += uGlow * (pow(sd, 5.0) * 0.55 + pow(sd, 40.0) * 0.9 + pow(sd, 400.0) * 1.5);
    float az = atan(d.x, -d.z);
    float n = fbm(vec2(az * 4.0 + uTime * 0.004, h * 9.0));
    float band = fbm(vec2(az * 1.5 - uTime * 0.002, h * 22.0 + 3.0));
    c *= 0.78 + 0.42 * n;
    c = mix(c, c * vec3(1.08, 1.0, 0.82), band * smoothstep(0.02, 0.3, h));
    c = mix(c, uHor * 0.85, smoothstep(0.02, -0.08, h));
    gl_FragColor = vec4(c, 1.0);
  }`;

const rainVert = `
  attribute vec4 aSeed; attribute float aEnd;
  uniform float uTime, uTop, uNear, uFar; uniform vec2 uWind; varying float vA;
  void main() {
    float sp = 7.5 + aSeed.w * 3.0; float f = fract(aSeed.z + uTime * sp / uTop);
    vec3 p = vec3(aSeed.x + uWind.x * f, uTop - f * uTop, aSeed.y + uWind.y * f);
    float len = 0.22 + aSeed.w * 0.3;
    p += normalize(vec3(-uWind.x * 0.08, 1.0, -uWind.y * 0.08)) * len * aEnd;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    float dist = length(cameraPosition - wp.xyz);
    vA = (0.45 + 0.55 * aSeed.w) * smoothstep(uNear * 0.4, uNear, dist) * (1.0 - smoothstep(uFar * 0.5, uFar, dist)) * mix(0.25, 1.0, aEnd);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const rainFrag = `
  uniform vec3 uColor; uniform float uAlpha; varying float vA;
  void main() { gl_FragColor = vec4(uColor * vA * uAlpha, 1.0); }`;

// ---------------------------------------------------------------- create
export async function create(ctx) {
  const { kit, group, quality } = ctx;
  const HIGH = quality !== 'low';
  const R = ctx.rng(7301);
  const [asD, asN, conN, bagG, boxG] = await Promise.all([
    TX('asphalt_02', 'diff', [4, 4]), TX('asphalt_02', 'nor_gl', [4, 4]), TX('dirty_concrete', 'nor_gl', [16, 18]),
    GL('trashbag'), GL('cardboard_box_01'),
  ]);
  const bagM = meshOf(bagG), boxM = meshOf(boxG);
  // film1-alt: more CC0 Poly Haven models (hidden_alley collection and others), see assets/CREDITS.md
  const [facKit, shutG, carG, acG, canG, ubG, mhG] = HIGH ? await Promise.all([
    GL('modular_urban_apartments_facade'), GL('rollershutter_door'), GL('covered_car'), GL('exterior_aircon_unit'),
    GL('metal_trash_can'), GL('utility_box_01'), GL('water_manhole_cover'),
  ]) : [];

  const vol = kit.makeLEDVolume({ revealMode: 'diffusion' });
  // the black rubber kick would draw a line through the floor-to-wall blend; our floor dressing replaces it
  vol.group.children.forEach((o) => { if (o.isMesh && o.material === kit.mat.rubber) o.visible = false; });
  const W = vol.world;

  // ---------- palette: a wet night, sodium and neon under low cloud ----------
  const FOG = new THREE.Color(0x1b1d26);
  W.background = FOG.clone();
  W.fog = new THREE.FogExp2(FOG.getHex(), 0.0105);

  // environment for the wet road: the night sky with the city's glow on the cloud base, prefiltered once
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x07080c) }, uMid: { value: new THREE.Color(0x1c1a24) }, uHor: { value: new THREE.Color(0x3a2c2e) },
      uGlow: { value: new THREE.Color(0x4a2a30) }, uSun: { value: new THREE.Vector3(0.1, 0.05, -1).normalize() }, uTime: { value: 0 },
    },
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  W.add(sky);
  try {
    const envScene = new THREE.Scene(); const sky2 = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat); envScene.add(sky2);
    const pm = new THREE.PMREMGenerator(ctx.renderer);
    W.environment = pm.fromScene(envScene, 0, 0.1, 200).texture;
    pm.dispose();
  } catch (e) { /* no env, the road stays dull */ }

  W.add(new THREE.HemisphereLight(0x4a5470, 0x100e14, 0.45));
  const moonish = new THREE.DirectionalLight(0x8090b8, 0.22); moonish.position.set(40, 60, -80); W.add(moonish);
  const stallL = new THREE.PointLight(0xffb070, 26, 14, 2); stallL.position.set(-7.4, 2.6, -18); W.add(stallL);
  const neonL = new THREE.PointLight(0xff4f9a, 26, 14, 2); neonL.position.set(-8.2, 4.0, -13.5); W.add(neonL);
  const cyanL = new THREE.PointLight(0x46e0ff, 20, 14, 2); cyanL.position.set(8.2, 4.5, -24); W.add(cyanL);

  // ---------- ground: a narrow road, wet, with pavements ----------
  const asphalt = asphaltTextures(kit, 501);
  const roadMat = new THREE.MeshStandardMaterial({ map: asD || asphalt.map, normalMap: asN, roughnessMap: asphalt.rough, roughness: 0.42, metalness: 0.1, color: asD ? 0x5e5a56 : 0x7a7470, envMapIntensity: 1.6 });
  const roadGeo = new THREE.PlaneGeometry(14, 220, 1, 1); roadGeo.rotateX(-Math.PI / 2); roadGeo.translate(0, 0, -100);
  const roadMesh = new THREE.Mesh(uvFromXZ(roadGeo, 12), roadMat); W.add(roadMesh);
  // wet-road mirror: the street, its signs and people reflected in the asphalt (one small extra render per frame)
  const wetRefl = kit.planarReflection(W, { planeY: ctx.origin.y, width: 480, height: 270 });
  wetRefl.patch(roadMat, { strength: 1.25, rough0: 0.12, rough1: 0.7, streak: 0.15, distort: 0.05 });
  const pave = pavingTexture(kit, 77);
  const paveMat = new THREE.MeshStandardMaterial({ map: pave, roughness: 0.5, roughnessMap: kit.noiseTexture(256, 5), color: 0x8a8478, envMapIntensity: 1.2 });
  const conN2 = conN && conN.clone(); if (conN2) { conN2.repeat.set(2, 2); conN2.needsUpdate = true; paveMat.normalMap = conN2; }
  const FRONT = 9.6; // shop fronts: pavements run from the kerb at 6 m to here
  const swGeos = [];
  for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(FRONT - 6 + 0.4, 0.12, 220); g.translate(s * (6 + (FRONT - 6 + 0.4) / 2), 0.06, -100); swGeos.push(uvFromXZ(g, 6)); }
  const paveMesh = new THREE.Mesh(mergeGeometries(swGeos), paveMat); W.add(paveMesh);
  wetRefl.patch(paveMat, { strength: 0.7, rough0: 0.15, rough1: 0.5, streak: 0.1, distort: 0.06 });
  wetRefl.hide(roadMesh, paveMesh);

  // ---------- buildings: one merged geometry, five to nine floors, closed off by a block at the far end ----------
  const fac = facadeTextures(kit, 9090);
  const bMat = new THREE.MeshStandardMaterial({ map: fac.map, emissiveMap: fac.emissive, emissive: 0xffffff, emissiveIntensity: 1.0, vertexColors: true, roughness: 0.85, metalness: 0, envMapIntensity: 0.5, normalMap: conN });
  bMat.normalScale.set(1.2, 1.2);
  const bGeos = [], pGeos = [], fGeos = [];
  const roofUV = [2 / 1024, 1 - 3 / 1024];
  function box(cx, cy, cz, w, h, d, uOff, tint, plain = false, far = cz < -150) {
    const g = strip(new THREE.BoxGeometry(w, h, d));
    g.translate(cx, cy, cz);
    const p = g.attributes.position, n = g.attributes.normal;
    const uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (plain || Math.abs(n.getY(i)) > 0.5) { uv[i * 2] = roofUV[0]; uv[i * 2 + 1] = roofUV[1] - 0.002 * (i % 3); }
      else { uv[i * 2] = (Math.abs(n.getX(i)) > 0.5 ? z : x) / FAC_U + uOff; uv[i * 2 + 1] = y / FAC_V; }
      const soot = plain ? 1 : 0.6 + 0.4 * Math.min(1, y / 20);
      col[i * 3] = tint.r * soot; col[i * 3 + 1] = tint.g * soot; col[i * 3 + 2] = tint.b * soot;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (plain ? pGeos : far ? fGeos : bGeos).push(g);
  }
  const tintOf = () => { const v = 0.62 + R() * 0.3; return new THREE.Color(v * (0.96 + R() * 0.06), v * (0.96 + R() * 0.05), v * (0.98 + R() * 0.06)); };
  const fl = (n) => Math.round(n / 3.4) * 3.4; // heights in whole floors
  const units = []; // ground-floor shop units: { s, z0, z1, kind }
  const END = -138;  // the street ends at a cross block
  const KIT_Z = -84;  // film1-alt: buildings nearer than this get modelled facades from the CC0 kit
  const kitFacades = [];
  for (const s of [-1, 1]) {
    let z = -4;
    while (z > END) {
      const d = Math.min(8 + R() * 14, z - END);
      let h = fl(17 + R() * 14 + (R() < 0.2 ? 10 : 0));
      const wdt = 14 + R() * 10;
      const tint = tintOf(), uo = Math.floor(R() * 16) / 16;
      const cz = z - d / 2;
      const kitB = !!facKit && z - d / 2 > KIT_Z;
      if (kitB) { const nf = Math.max(3, Math.floor((h - 3.4 - 0.75) / 3)); h = 3.4 + nf * 3 + 0.5; kitFacades.push({ s, z, d, h, nf, tint }); }
      box(s * (FRONT + wdt / 2), h / 2, cz, wdt, h, d, uo, tint);
      if (R() < 0.6) { const every = R() < 0.5 ? 1 : 2; if (!kitB) for (let y = 3.4 * 2; y < h - 2; y += 3.4 * every) box(s * (FRONT - 0.3), y - 0.5, cz, 0.6, 0.18, d - 0.4, 0, tint.clone().multiplyScalar(0.8), true); }
      if (R() < 0.6) box(s * (FRONT + wdt * (0.2 + R() * 0.5)), h + 1.2, cz + (R() - 0.5) * d * 0.4, 2 + R() * 2, 2.4, 2 + R() * 2, 0, tint, true); // plant rooms
      // shop units along the ground floor
      let u = z - 0.3;
      while (u > z - d + 1.5) { const uw = Math.min(4.5 + R() * 3, u - (z - d + 0.3)); units.push({ s, z0: u, z1: u - uw, kind: Math.floor(R() * 5) }); u -= uw + 0.3; }
      z -= d;
    }
  }
  // the block that closes the street, and a few taller buildings beyond in the haze
  box(0, 15.3, END - 9, 60, 30.6, 18, 0.4, tintOf());
  units.push({ s: 0, z0: -6, z1: 6, kind: 1 });
  for (let i = 0; i < 9; i++) { const x = (R() - 0.5) * 160, zz = END - 40 - R() * 90; const h = fl(40 + R() * 60); box(x, h / 2, zz, 20 + R() * 20, h, 20 + R() * 20, R(), tintOf(), false, true); }
  // awnings over about half the shops
  const awnCols = [0x6a1e24, 0x1d3f4a, 0x2a2a30, 0x5a4220, 0x1f2a4a];
  for (const un of units) if (un.s && R() < 0.5) {
    const zc = (un.z0 + un.z1) / 2, w = un.z0 - un.z1 - 0.2;
    box(un.s * (FRONT - 0.7), 3.25, zc, 1.4, 0.1, w, 0, new THREE.Color(awnCols[Math.floor(R() * awnCols.length)]), true);
  }
  W.add(new THREE.Mesh(mergeGeometries(bGeos), bMat));
  W.add(new THREE.Mesh(mergeGeometries(fGeos), new THREE.MeshStandardMaterial({ map: fac.map, emissiveMap: fac.emissive, emissive: 0xffffff, emissiveIntensity: 0.6, vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 })));
  W.add(new THREE.Mesh(mergeGeometries(pGeos), new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8, roughnessMap: kit.noiseTexture(128, 17), envMapIntensity: 0.4 })));

  // ---------- film1-alt: modelled facades (CC0 modular kit, Poly Haven) on the nearer buildings ----------
  // 3 m x 3 m wall modules with real window reveals, frames and glass, a fascia over the shops and a crown cornice,
  // placed just in front of the box buildings (whose painted windows they hide). About a third of the windows are lit.
  const kitHide = [];
  if (facKit && kitFacades.length) {
    const KR = kit.rng(5150);
    facKit.scene.updateMatrixWorld(true);
    const partsOf = (name) => { const o = facKit.scene.getObjectByName(name); const out = []; if (!o) return out;
      o.traverse((m) => { if (m.isMesh) out.push({ geometry: m.geometry, material: m.material }); }); return out; };
    const inst = new Map(); const add = (name, m, c) => { if (!inst.has(name)) inst.set(name, []); inst.get(name).push([m.clone(), c]); };
    const TYPES = ['centered_large', 'centered_small', 'centered_double', 'offset_small'];
    const PAL = [[0.62, 0.62, 0.66], [0.85, 0.8, 0.72], [0.55, 0.6, 0.68], [0.8, 0.66, 0.52], [0.48, 0.46, 0.46], [0.75, 0.72, 0.7]].map((c) => new THREE.Color(...c));
    const LIT = [[1.0, 0.7, 0.4], [0.95, 0.82, 0.62], [0.55, 0.7, 1.0], [1.0, 0.58, 0.3], [0.85, 0.8, 0.7], [0.9, 0.5, 0.35]].map((c) => new THREE.Color(...c));
    const acSpots = [];
    const Mt = new THREE.Matrix4(), Rt = new THREE.Matrix4(), St = new THREE.Matrix4(), Pv = new THREE.Vector3();
    for (const b of kitFacades) {
      const n = Math.max(1, Math.round(b.d / 3.1)), k = b.d / (3 * n);
      const t1 = TYPES[Math.floor(KR() * TYPES.length)], t2 = KR() < 0.55 ? t1 : TYPES[Math.floor(KR() * TYPES.length)];
      const col = PAL[Math.floor(KR() * PAL.length)];
      const xF = b.s * (FRONT - 0.26);
      Rt.makeRotationY(b.s < 0 ? Math.PI / 2 : -Math.PI / 2);
      const mod = (bay, y) => { const pz = b.s < 0 ? b.z - b.d + bay * 3 * k : b.z - bay * 3 * k; St.makeScale(k, 1, 1); Mt.makeTranslation(xF, y, pz); return new THREE.Matrix4().multiplyMatrices(Mt, Rt).multiply(St); };
      for (let bay = 0; bay < n; bay++) {
        add('base_standard_01', mod(bay, 3.12), col);
        add('crown_standard_standard_01', mod(bay, 3.4 + b.nf * 3), col);
        const ty = bay % 2 ? t2 : t1;
        for (let f = 0; f < b.nf; f++) {
          const y = 3.4 + f * 3, m = mod(bay, y);
          if (f > 0) add('cornice_standard_standard_01', m, col);
          if (KR() < 0.07) { add('wall_standard_standard_01', m, col); continue; }
          add(`wall_window_${ty}_01`, m, col); add(`window_${ty}_01`, m, col);
          const lit = KR() < 0.32;
          add(`window_${ty}_01|${lit ? 'lit' : 'dark'}`, m, lit ? LIT[Math.floor(KR() * LIT.length)].clone().multiplyScalar(0.55 + KR() * 0.4) : col);
          if (ty === 'offset_small' && KR() < 0.4) { Pv.set(-2.2, 0.45, 0).applyMatrix4(m); acSpots.push([Pv.clone(), b.s]); }
        }
      }
    }
    const glassDark = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.05, metalness: 0.0, envMapIntensity: 2.2 });
    const glassLit = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tuned = new Map();
    // light from the shop windows below washes up the lower floors (a cheap bounce term in place of real GI)
    const spill = (c) => { c.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 fw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n fw = instanceMatrix * fw;\n#endif\n vWY = (modelMatrix * fw).y; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (vec3(0.30, 0.20, 0.22) * exp(-max(vWY - 3.2, 0.0) / 2.4) + vec3(0.025, 0.026, 0.034));');
    }; c.customProgramCacheKey = () => 'film1alt-spill'; return c; };
    const tune = (mt) => { if (tuned.has(mt)) return tuned.get(mt); const c = mt.clone(); c.color.setScalar(/plaster/.test(mt.name) ? 0.5 : 0.55); c.roughness = 0.85; c.envMapIntensity = 0.45; spill(c); tuned.set(mt, c); return c; };
    for (const [key, list] of inst) {
      const [name, mode] = key.split('|');
      for (const part of partsOf(name)) {
        const isGlass = /glass/.test(part.material.name);
        if (!!mode !== isGlass) continue;
        const im = new THREE.InstancedMesh(part.geometry, mode === 'lit' ? glassLit : mode === 'dark' ? glassDark : tune(part.material), list.length);
        list.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); });
        im.frustumCulled = false; W.add(im);
        if (mode !== 'lit') kitHide.push(im);
      }
    }
    const ac = baseMeshOf(acG, true);
    if (ac && acSpots.length) {
      const im = new THREE.InstancedMesh(ac.geometry, tune(ac.material), acSpots.length);
      acSpots.forEach(([p, s], i) => { Rt.makeRotationY(s < 0 ? Math.PI / 2 : -Math.PI / 2); Mt.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(Mt, Rt)); im.setColorAt(i, new THREE.Color(0.8, 0.8, 0.8)); });
      W.add(im); kitHide.push(im);
    }
    wetRefl.hide(...kitHide);
  }

  // shop windows: lit interiors of five kinds (noodle bar, convenience store, shutter down, bar, pharmacy)
  const shopTex = kit.canvasTexture(1280, 256, (c) => {
    const r = kit.rng(31);
    const kinds = [
      ['#2a170c', '#ffb46a', '#e88a40'], ['#18202a', '#e8f4ff', '#b8d8ee'], null, ['#1a0c18', '#ff6ab0', '#8a3070'], ['#0c1e18', '#c8ffe8', '#7ad8b0'],
    ];
    kinds.forEach((k, i) => {
      const x0 = i * 256;
      if (!k) { // roller shutter, down
        c.fillStyle = '#3a3a3c'; c.fillRect(x0, 0, 256, 256);
        for (let y = 0; y < 256; y += 6) { c.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.15})`; c.fillRect(x0, y, 256, 2); }
        c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x0, 0, 4, 256); c.fillRect(x0 + 252, 0, 4, 256);
        return;
      }
      const g = c.createLinearGradient(0, 30, 0, 256); g.addColorStop(0, k[1]); g.addColorStop(1, k[0]);
      c.fillStyle = g; c.fillRect(x0, 0, 256, 256);
      for (let s = 0; s < 4; s++) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(x0 + 18, 80 + s * 40, 220, 5); for (let j = 0; j < 14; j++) { c.fillStyle = `rgba(${40 + r() * 80},${30 + r() * 60},${30 + r() * 60},0.55)`; c.fillRect(x0 + 20 + j * 15, 60 + s * 40, 10, 18); } }
      if (i === 0 || i === 3) for (let j = 0; j < 3; j++) { c.fillStyle = 'rgba(10,6,6,0.75)'; c.beginPath(); c.ellipse(x0 + 60 + j * 70, 210, 22, 46, 0, 0, Math.PI * 2); c.fill(); c.fillRect(x0 + 52 + j * 70, 150, 16, 30); }
      c.fillStyle = k[2]; c.fillRect(x0, 0, 256, 30); c.fillStyle = 'rgba(0,0,0,0.55)'; for (let j = 0; j < 6; j++) c.fillRect(x0 + 20 + j * 38, 10, 24, 10);
      if (!facKit) { c.fillStyle = '#121214'; c.fillRect(x0, 30, 256, 6); c.fillRect(x0, 0, 8, 256); c.fillRect(x0 + 248, 0, 8, 256); c.fillRect(x0 + 124, 36, 8, 220);
        c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(x0 + 10, 40, 100, 210); }
    });
  });
  // film1-alt: a more detailed interior back wall per kind (2560 x 512: five 512 px slices), drawn procedurally
  const interiorTex = facKit ? kit.canvasTexture(2560, 512, (c) => {
    const r = kit.rng(77);
    const K = [['#3a2214', '#c98a52', '#ffcf8a'], ['#2a3036', '#c8d6e0', '#f4fbff'], ['#222', '#444', '#666'], ['#2a1024', '#a04878', '#ff9ad0'], ['#14302a', '#a8dcc8', '#eafff6']];
    const prod = ['#d8402a', '#f0c030', '#2a70c8', '#e8e8e0', '#38a050', '#c84a8a', '#202428', '#f07a20', '#7a4ac8', '#a0d0e8'];
    K.forEach((k, i) => {
      const x0 = i * 512, sz = 512;
      const g = c.createLinearGradient(0, 0, 0, sz); g.addColorStop(0, k[1]); g.addColorStop(1, k[0]);
      c.fillStyle = g; c.fillRect(x0, 0, sz, sz);
      if (i === 1 || i === 4) { // shop shelving full of goods, a lit price rail on each shelf
        for (let row = 0; row < 6; row++) {
          const yb = 470 - row * 68; let x = x0 + 6;
          while (x < x0 + sz - 10) {
            const w = 8 + r() * 22, h = 24 + r() * 34, col = prod[Math.floor(r() * prod.length)];
            if (r() < 0.06) { x += w; continue; }
            c.fillStyle = col; c.fillRect(x, yb - h, w - 2, h);
            c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x, yb - h, w - 2, 3);
            c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x + w - 5, yb - h, 3, h);
            if (r() < 0.5) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x + 2, yb - h * 0.6, w - 6, 4); }
            x += w;
          }
          c.fillStyle = '#d8dde0'; c.fillRect(x0, yb, sz, 6); c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(x0, yb + 6, sz, 8);
        }
        for (let u = 0; u < 4; u++) { c.fillStyle = 'rgba(30,32,36,0.9)'; c.fillRect(x0 + u * 170, 60, 6, 440); }
      } else if (i === 0 || i === 3) { // bar or noodle counter: bottles and bowls on shelves, a menu board, lamps
        for (let row = 0; row < 3; row++) {
          const yb = 300 - row * 70; let x = x0 + 10;
          while (x < x0 + sz - 12) { const w = 6 + r() * 8, h = 26 + r() * 30;
            c.fillStyle = `hsla(${r() * 60 + (i === 3 ? 280 : 10)},60%,${30 + r() * 40}%,0.95)`; c.fillRect(x, yb - h, w, h); c.fillRect(x + w * 0.3, yb - h - 10, w * 0.4, 10);
            c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(x + 1, yb - h + 3, 2, h - 6); x += w + 3 + r() * 5; }
          c.fillStyle = '#2a1a10'; c.fillRect(x0, yb, sz, 7);
        }
        c.fillStyle = k[2]; c.fillRect(x0 + 40, 30, 430, 60); c.fillStyle = 'rgba(40,20,10,0.8)';
        for (let j = 0; j < 7; j++) { c.fillRect(x0 + 55 + j * 60, 42, 44, 8); c.fillRect(x0 + 55 + j * 60, 60, 30, 6); c.fillRect(x0 + 55 + j * 60, 74, 38, 6); }
        c.fillStyle = '#1c120c'; c.fillRect(x0, 330, sz, 182); // back counter
        c.fillStyle = 'rgba(255,200,140,0.4)'; c.fillRect(x0, 330, sz, 5);
        for (let j = 0; j < 4; j++) { const cx = x0 + 70 + j * 120; const lg = c.createRadialGradient(cx, 120, 2, cx, 120, 40); lg.addColorStop(0, 'rgba(255,235,200,1)'); lg.addColorStop(1, 'rgba(255,200,140,0)'); c.fillStyle = lg; c.fillRect(cx - 40, 80, 80, 80); }
        for (let j = 0; j < 3; j++) { c.fillStyle = 'rgba(12,8,8,0.92)'; c.beginPath(); c.ellipse(x0 + 110 + j * 150, 420, 42, 80, 0, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(x0 + 110 + j * 150, 320, 26, 0, Math.PI * 2); c.fill(); }
      }
    });
  }) : null;
  const shopPos = [], shopUV = [], shopIdx = [], shopLoc = [], shopT = [], shopN = [], shopW = [], shopSl = [];
  const shutters = [];
  for (const un of units) {
    const u0 = un.kind / 5 + 0.002, u1 = (un.kind + 1) / 5 - 0.002;
    let a, b, nIn;
    if (un.s) { const x = un.s * (FRONT - 0.02); a = [x, 0.12, un.z0 - 0.15]; b = [x, 0.12, un.z1 + 0.15]; if (un.s < 0) [a, b] = [b, a]; nIn = [un.s, 0, 0]; }
    else { a = [un.z1, 0.1, END - 0.02]; b = [un.z0, 0.1, END - 0.02]; nIn = [0, 0, -1]; }
    if (facKit && un.kind === 2 && un.s) shutters.push(un);
    const n = shopPos.length / 3, H = 3.0;
    const w = Math.hypot(b[0] - a[0], b[2] - a[2]), T = [(b[0] - a[0]) / w, 0, (b[2] - a[2]) / w];
    shopPos.push(...a, ...b, b[0], b[1] + H, b[2], a[0], a[1] + H, a[2]);
    shopUV.push(u0, 0, u1, 0, u1, 1, u0, 1);
    shopLoc.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let k = 0; k < 4; k++) { shopT.push(...T); shopN.push(...nIn); shopW.push(w); shopSl.push(u0, u1); }
    shopIdx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const shopG = new THREE.BufferGeometry();
  shopG.setAttribute('position', new THREE.Float32BufferAttribute(shopPos, 3)); shopG.setAttribute('uv', new THREE.Float32BufferAttribute(shopUV, 2)); shopG.setIndex(shopIdx);
  if (!facKit) { const sm = new THREE.MeshBasicMaterial({ map: shopTex, side: THREE.DoubleSide }); sm.color.setScalar(0.72); W.add(new THREE.Mesh(shopG, sm)); }
  else {
    // film1-alt: shop windows as rooms behind glass (interior mapping): the view ray is traced into a 3.2 m deep box
    // (back wall, side walls, floor and a lit ceiling) behind each pane, so the shelves keep their depth and parallax
    shopG.setAttribute('aLoc', new THREE.Float32BufferAttribute(shopLoc, 2)); shopG.setAttribute('aT', new THREE.Float32BufferAttribute(shopT, 3));
    shopG.setAttribute('aN', new THREE.Float32BufferAttribute(shopN, 3)); shopG.setAttribute('aW', new THREE.Float32BufferAttribute(shopW, 1));
    shopG.setAttribute('aSl', new THREE.Float32BufferAttribute(shopSl, 2));
    const sm = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
      uniforms: { tShop: { value: interiorTex }, uFogCol: { value: FOG.clone() }, uFogD: { value: 0.0105 }, uDim: { value: 0.8 } },
      vertexShader: `attribute vec2 aLoc, aSl; attribute vec3 aT, aN; attribute float aW;
        varying vec2 vLoc, vSl; varying vec3 vT, vN, vWP; varying float vW;
        void main() { vLoc = aLoc; vSl = aSl; vT = mat3(modelMatrix) * aT; vN = mat3(modelMatrix) * aN; vW = aW;
          vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform sampler2D tShop; uniform vec3 uFogCol; uniform float uFogD, uDim;
        varying vec2 vLoc, vSl; varying vec3 vT, vN, vWP; varying float vW;
        void main() {
          vec3 V = normalize(vWP - cameraPosition); vec3 T = normalize(vT), N = normalize(vN);
          vec3 d = vec3(dot(V, T), V.y, max(dot(V, N), 0.02));
          float H = 3.0, D = 3.2, w = vW;
          vec3 p = vec3(vLoc.x * w, vLoc.y * H, 0.0);
          float tb = D / d.z;
          float tx = d.x > 0.0 ? (w - p.x) / max(d.x, 1e-4) : p.x / max(-d.x, 1e-4);
          float ty = d.y > 0.0 ? (H - p.y) / max(d.y, 1e-4) : p.y / max(-d.y, 1e-4);
          float t = min(tb, min(tx, ty)); vec3 h = p + d * t;
          vec3 base = texture2D(tShop, vec2(mix(vSl.x, vSl.y, 0.5), 0.96)).rgb;
          float kind = floor(vSl.x * 5.0 + 0.01);
          vec3 c;
          if (t == tb) c = texture2D(tShop, vec2(mix(vSl.x, vSl.y, h.x / w), h.y / H)).rgb * 0.8;
          else if (t == tx) c = texture2D(tShop, vec2(mix(vSl.x, vSl.y, 0.1 + 0.8 * h.z / D), h.y / H)).rgb * 0.5;
          else if (d.y < 0.0) { vec2 q = floor(vec2(h.x, h.z) / 0.45); c = base * (0.16 + 0.06 * mod(q.x + q.y, 2.0)); }
          else { float strip = smoothstep(0.1, 0.03, abs(fract(h.z / 1.1) - 0.5)) * step(0.3, h.x) * step(h.x, w - 0.3); c = base * (0.18 + 1.8 * strip); }
          // a free-standing shelf (shops) or a counter (bars) part-way into the room
          float zg = (kind == 1.0 || kind == 4.0) ? 1.5 : 1.0, hg = (kind == 1.0 || kind == 4.0) ? 1.45 : 1.05;
          float tg = zg / d.z; vec3 g = p + d * tg;
          if (tg < t && g.y < hg && g.x > 0.35 && g.x < w - 0.35) {
            if (kind == 1.0 || kind == 4.0) { c = texture2D(tShop, vec2(mix(vSl.x, vSl.y, fract(g.x / 2.2)), 0.08 + g.y / H * 0.95)).rgb * 0.75; }
            else { c = vec3(0.07, 0.045, 0.03) * (0.7 + 0.3 * fract(g.x * 3.1)) + base * 0.5 * smoothstep(hg - 0.06, hg, g.y); }
            h = g;
          }
          c *= mix(1.0, 0.7, h.z / D) * mix(0.75, 1.05, h.y / H);
          float fr = pow(1.0 - abs(dot(V, N)), 4.0);
          c = mix(c, vec3(0.09, 0.085, 0.12), fr * 0.65);
          c += vec3(0.035) * smoothstep(0.25, 0.0, abs(vLoc.x * 0.8 - vLoc.y * 0.5 - 0.15));
          float fx = min(vLoc.x, 1.0 - vLoc.x) * w, fy = (1.0 - vLoc.y) * H;
          float frame = step(fx, 0.07) + step(abs(vLoc.x - 0.5) * w, 0.03) + step(abs(fy - 0.42), 0.03) + step(vLoc.y * H, 0.2);
          c = mix(c, vec3(0.012), clamp(frame, 0.0, 1.0));
          c *= uDim;
          float fd = length(vWP - cameraPosition); c = mix(c, uFogCol, 1.0 - exp(-uFogD * uFogD * fd * fd));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    W.add(new THREE.Mesh(shopG, sm));
    // closed shops get a real roller shutter (CC0 scan) instead of a painted one
    const sh = allMeshesOf(shutG);
    if (sh && shutters.length) {
      const RS = kit.rng(808);
      sh.parts.forEach((q) => {
        // the model has a clean and a graffiti shutter side by side; keep the half each part belongs to
        const im = new THREE.InstancedMesh(q.geometry, q.material.clone(), shutters.length);
        im.material.color.setScalar(0.42); im.material.envMapIntensity = 0.6;
        im.count = 0; im.frustumCulled = false; W.add(im); q.im = im;
      });
      for (const un of shutters) {
        const w = un.z0 - un.z1 - 0.3, zc = (un.z0 + un.z1) / 2;
        const q = sh.parts[Math.floor(RS() * sh.parts.length)];
        const g = q.geometry; g.computeBoundingBox(); const bb = g.boundingBox;
        const sx = w / (bb.max.x - bb.min.x), sy = 3.0 / (bb.max.y - bb.min.y);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(un.s * (FRONT - 0.17), 0.12, zc), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, un.s < 0 ? Math.PI / 2 : -Math.PI / 2, 0)), new THREE.Vector3(sx, sy, 1));
        m.multiply(new THREE.Matrix4().makeTranslation(-(bb.min.x + bb.max.x) / 2, 0, 0));
        q.im.setMatrixAt(q.im.count++, m);
      }
      sh.parts.forEach((q) => { q.im.instanceMatrix.needsUpdate = true; });
    }
  }

  // ---------- street furniture: lamp posts, parked cars, bins, steam, overhead wires ----------
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.5, metalness: 0.7, envMapIntensity: 0.6 });
  const poleGeos = [], lampPos = [], glowCol = [];
  const refl = []; // [x, z, width, length, alongX, r, g, b, strength]: streaks of light on the wet ground
  for (const s of [-1, 1]) for (let z = -16 - (s > 0 ? 11 : 0); z > END + 4; z -= 22) {
    const p = new THREE.CylinderGeometry(0.06, 0.09, 7, 6); p.translate(s * 6.3, 3.5, z); poleGeos.push(strip(p));
    const arm = new THREE.BoxGeometry(1.4, 0.08, 0.1); arm.translate(s * 5.65, 6.9, z); poleGeos.push(strip(arm));
    const head = new THREE.BoxGeometry(0.6, 0.12, 0.26); head.translate(s * 5.0, 6.84, z); poleGeos.push(strip(head));
    lampPos.push(s * 5.0, 6.7, z); glowCol.push(0.95, 0.72, 0.45);
    refl.push([s * 4.4, z + 3.6, 0.9, 8.5, false, 0.95, 0.7, 0.45, 0.5]);
  }
  W.add(new THREE.Mesh(mergeGeometries(poleGeos), metalMat));

  // light cones through the mist under each street lamp, and the warm pool they leave on the wet ground
  // (the look Cycles gave in a path-traced test, faked here with additive geometry)
  const coneGeos = [], poolGeos = [];
  for (let i = 0; i < lampPos.length; i += 3) {
    const g = new THREE.ConeGeometry(2.3, 6.7, 28, 1, true); g.translate(lampPos[i], 6.7 / 2, lampPos[i + 2]); coneGeos.push(strip(g));
    const q = new THREE.PlaneGeometry(4.2, 4.2); q.rotateX(-Math.PI / 2); q.translate(lampPos[i], 0.02, lampPos[i + 2]); poolGeos.push(q);
  }
  const lampCones = new THREE.Mesh(mergeGeometries(coneGeos), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(1.0, 0.74, 0.46) }, uK: { value: 0.075 }, uFog: { value: 0.0105 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH; varying float vD;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        vH = clamp(position.y / 6.7, 0.0, 1.0); vD = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uK, uFog; varying vec3 vN; varying vec3 vV; varying float vH; varying float vD;
      void main() { float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.6);
        float a = edge * (0.15 + 0.85 * vH * vH) * smoothstep(0.0, 0.45, vH) * smoothstep(1.0, 0.9, vH);
        a *= exp(-vD * vD * uFog * uFog * 0.6) * smoothstep(3.0, 14.0, vD);
        gl_FragColor = vec4(uColor * a * uK, 1.0); }`,
  }));
  lampCones.renderOrder = 4; lampCones.frustumCulled = false; W.add(lampCones);
  const lampPools = new THREE.Mesh(mergeGeometries(poolGeos), new THREE.MeshBasicMaterial({ map: softDot(kit), color: new THREE.Color(0.24, 0.165, 0.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  lampPools.renderOrder = 2; W.add(lampPools);

  const glowTex = softDot(kit);
  function glowPoints(pos, col, size, opacity) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ size, map: glowTex, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: true });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
  }

  // parked cars along both kerbs (instanced, one merged body)
  const carParts = [];
  { const b = new THREE.BoxGeometry(1.78, 0.6, 4.4); b.translate(0, 0.56, 0); carParts.push(setColor(strip(b), new THREE.Color(1, 1, 1)));
    const c = new THREE.BoxGeometry(1.6, 0.52, 2.3); const p = c.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.88); p.setZ(i, p.getZ(i) * 0.72); }
    c.translate(0, 1.12, -0.15); carParts.push(setColor(strip(c), new THREE.Color(0.12, 0.13, 0.15)));
    for (const [x, z] of [[-0.86, 1.4], [0.86, 1.4], [-0.86, -1.4], [0.86, -1.4]]) { const w = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12); w.rotateZ(Math.PI / 2); w.translate(x, 0.32, z); carParts.push(setColor(strip(w), new THREE.Color(0.06, 0.06, 0.06))); }
  }
  const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.6, envMapIntensity: 1.2 });
  const carSpots = [[-4.9, -21, 0], [4.9, -27, Math.PI], [-4.9, -38, 0], [4.9, -46, Math.PI], [4.9, -52, Math.PI], [-4.9, -63, 0], [4.9, -78, Math.PI], [-4.9, -92, 0], [4.9, -104, Math.PI], [-4.9, -118, 0]];
  const carCols = [0x101114, 0xb8bcc2, 0x23314a, 0x5a1418, 0x2c2e30, 0xd8d8d4];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const covered = allMeshesOf(carG);
  if (!covered) {
    const cars = new THREE.InstancedMesh(mergeGeometries(carParts), carMat, carSpots.length);
    carSpots.forEach(([x, z, a], i) => {
      E.set(0, a, 0); Q.setFromEuler(E);
      M.compose(V.set(x, 0, z), Q, S.set(1, 1, 1)); cars.setMatrixAt(i, M);
      cars.setColorAt(i, new THREE.Color(carCols[i % carCols.length]));
      if (a === 0) { lampPos.push(x - 0.6, 0.85, z + 2.2, x + 0.6, 0.85, z + 2.2); glowCol.push(0.5, 0.04, 0.03, 0.5, 0.04, 0.03); } // tail lights facing the camera
    });
    W.add(cars);
  } else {
    // film1-alt: parked cars under weather covers (CC0 scan) instead of box cars; the covers come in a few shades
    const coverCols = [0x8a8e96, 0x5a6270, 0xa49a88, 0x6e6a66, 0x47505e, 0x9aa0a8].map((c) => new THREE.Color(c));
    for (const q of covered.parts) {
      const mt = q.material.clone(); mt.envMapIntensity = 0.7; mt.roughness = 0.6; // wet cloth
      const im = new THREE.InstancedMesh(q.geometry, mt, carSpots.length);
      carSpots.forEach(([x, z, a], i) => {
        E.set(0, a + (hash1(i * 7.3) - 0.5) * 0.06, 0); Q.setFromEuler(E);
        M.compose(V.set(x, 0.0, z), Q, S.set(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, coverCols[i % coverCols.length]);
      });
      W.add(im);
    }
  }

  // bins and boxes at the kerbs (instanced scans)
  const junk = [[bagM, 16, 0.85, 1.15], [boxM, 8, 0.8, 1.2]];
  junk.forEach(([jm, n, s0, s1]) => {
    if (!jm) return;
    const im = new THREE.InstancedMesh(jm.geometry, jm.material, n);
    for (let i = 0; i < n; i++) {
      const sd = R() < 0.5 ? -1 : 1;
      const x = sd * (FRONT - 0.5 - R() * 0.4), z = -14 - R() * 110;
      const sc = s0 + R() * (s1 - s0);
      E.set((R() - 0.5) * 0.2, R() * 6, (R() - 0.5) * 0.2); Q.setFromEuler(E);
      M.compose(V.set(x, 0.12, z), Q, S.set(sc, sc, sc)); im.setMatrixAt(i, M);
    }
    W.add(im);
  });

  // film1-alt: more CC0 street dressing: dustbins and utility cabinets at the kerb, manhole covers in the road
  if (HIGH) {
    const RD = kit.rng(4242);
    const dress = [[baseMeshOf(canG), 9, 'kerb', 0.95], [baseMeshOf(ubG), 4, 'kerb', 1.0], [baseMeshOf(mhG), 6, 'road', 1.0]];
    for (const [dm, n, where, sc] of dress) {
      if (!dm) continue;
      const mt = dm.material.clone(); mt.envMapIntensity = 0.8; mt.color.multiplyScalar(0.75);
      const im = new THREE.InstancedMesh(dm.geometry, mt, n);
      for (let i = 0; i < n; i++) {
        const sd = RD() < 0.5 ? -1 : 1;
        const x = where === 'road' ? (RD() - 0.5) * 7 : sd * (6.45 + RD() * 0.3), z = -15 - RD() * 70;
        E.set(0, where === 'road' ? RD() * 6 : (sd < 0 ? Math.PI / 2 : -Math.PI / 2) + (RD() - 0.5) * 0.3, 0); Q.setFromEuler(E);
        M.compose(V.set(x, where === 'road' ? -0.035 : 0.12, z), Q, S.setScalar(sc)); im.setMatrixAt(i, M);
      }
      W.add(im);
    }
  }

  // steam from kitchen vents and a street-food stall, and paper blown along the gutter (analytic in time)
  const steam = makePuffs([new THREE.Vector3(-7.4, 1.1, -18), new THREE.Vector3(8.6, 0.2, -31), new THREE.Vector3(-8.8, 0.2, -47), new THREE.Vector3(2.0, 0, -58), new THREE.Vector3(8.4, 0.2, -74)],
    { per: 7, period: 6.5, rise: 0.8, drift: [0.25, 0.05], grow: 3.0, size: 1.2, color: 0x8c8a94, opacity: 0.26 });
  W.add(steam.points);
  const litter = makeLitter({ count: HIGH ? 30 : 15, box: [-6, 0, -40, 6, 1.2, -12], wind: [0.8, -0.15], lift: 0.6, size: 0.2, seed: 21,
    colors: [0xcfc7b4, 0xa79c86, 0x6b655b, 0xe2dccd] });
  W.add(litter.mesh);

  // overhead wires between the buildings, merged
  const cableGeos = [];
  for (let i = 0; i < (HIGH ? 24 : 12); i++) {
    const z1 = -12 - Math.pow(R(), 1.2) * 110, z2 = z1 + (R() - 0.5) * 8;
    const y1 = 7 + R() * 7, y2 = 7 + R() * 7, sag = 0.6 + R() * 1.6;
    const pts = [];
    for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push(new THREE.Vector3(-FRONT + 2 * FRONT * u, y1 + (y2 - y1) * u - sag * 4 * u * (1 - u), z1 + (z2 - z1) * u)); }
    cableGeos.push(strip(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.025, 4, false)));
  }
  W.add(new THREE.Mesh(mergeGeometries(cableGeos), new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.6 })));

  // shop signs: vertical blade signs on brackets, one horizontal sign across the end block
  const NEONS = [
    { text: 'RAMEN', color: '#ff4f9a', x: -8.6, y: 4.6, z: -13.6, h: 4.4, vertical: true, flick: [4] },
    { text: 'HOTEL', color: '#46e0ff', x: 8.6, y: 5.6, z: -17.5, h: 4.4, vertical: true },
    { text: '24H', color: '#ff3d4a', x: -8.6, y: 7.6, z: -27, h: 2.6, vertical: true },
    { text: 'PHARMACY', color: '#5aff9c', x: 8.6, y: 6.4, z: -36, h: 6.2, vertical: true, dead: [6] },
    { text: 'BAR', color: '#ffa040', x: -8.6, y: 4.4, z: -45, h: 2.8, vertical: true, flick: [1] },
    { text: 'KARAOKE', color: '#c46aff', x: 8.6, y: 7.0, z: -58, h: 5.6, vertical: true },
    { text: 'LAUNDRY', color: '#7ab8ff', x: -8.6, y: 5.2, z: -70, h: 5.0, vertical: true },
    { text: 'OPEN', color: '#ff7a5a', x: 8.6, y: 4.0, z: -86, h: 3.2, vertical: true },
    { text: 'NOODLE HOUSE', color: '#ffb44a', x: 0, y: 6.2, z: END - 0.2, h: 1.6, vertical: false },
  ];
  const neonMeshes = [];
  NEONS.forEach((n, i) => {
    const tex = neonTexture(kit, n.text.replace(/ /g, ' '), n.color, n, 'steady');
    const asp = tex.image.width / tex.image.height;
    const geo = new THREE.PlaneGeometry(n.h * asp, n.h);
    const m1 = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    m1.color.setScalar(2.0);
    const s1 = new THREE.Mesh(geo, m1); s1.position.set(n.x, n.y, n.z); W.add(s1);
    let s2 = null;
    if (n.flick && n.flick.length) {
      const m2 = new THREE.MeshBasicMaterial({ map: neonTexture(kit, n.text, n.color, n, 'flick'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      s2 = new THREE.Mesh(geo, m2); s2.position.set(n.x, n.y, n.z + 0.02); W.add(s2);
    }
    if (n.vertical) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(Math.abs(n.x) - FRONT) + 0.3, 0.06, 0.06), metalMat);
      br.position.set((n.x + Math.sign(n.x) * FRONT) / 2, n.y + n.h * 0.45, n.z); W.add(br);
      const br2 = br.clone(); br2.position.y = n.y - n.h * 0.45; W.add(br2);
    }
    neonMeshes.push({ m1, s2, seed: i * 3.1 + 1, base: 2.0 });
    const c = new THREE.Color(n.color);
    lampPos.push(n.x, n.y, n.z + 0.4); glowCol.push(c.r * 0.7, c.g * 0.7, c.b * 0.7);
    if (n.vertical) refl.push([n.x * 0.86, n.z + 5.0, 1.1, 11.5, false, c.r, c.g, c.b, 0.65]);
    else refl.push([0, END + 4, 9, 9, false, c.r, c.g, c.b, 0.35]);
  });
  // shop windows spill onto the wet pavement
  const shopCol = [[1, 0.62, 0.32], [0.85, 0.92, 1], null, [1, 0.35, 0.7], [0.6, 1, 0.82]];
  for (const un of units) if (un.s && shopCol[un.kind]) { const c = shopCol[un.kind]; refl.push([un.s * (FRONT - 1.6), (un.z0 + un.z1) / 2, un.z0 - un.z1 - 0.4, 3.2, true, c[0], c[1], c[2], 0.32, un.s]); }
  const glows = glowPoints(lampPos, glowCol, 3.0, 0.5);
  W.add(glows);

  // light on the wet road: soft streaks under each source, drawn additively just above the surface
  {
    const streak = kit.canvasTexture(64, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const r = kit.rng(4); c.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(0,0,0,${r() * 0.6})`; c.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3); }
      const e = c.createLinearGradient(0, 0, w, 0); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(0.3, 'rgba(0,0,0,0)'); e.addColorStop(0.7, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,1)');
      c.fillStyle = e; c.fillRect(0, 0, w, h);
    });
    const gs = [];
    for (const [x, z, w, len, alongX, r, g, b, k, side] of refl) {
      const q = new THREE.PlaneGeometry(w, len); q.rotateX(-Math.PI / 2);
      if (alongX) q.rotateY(side < 0 ? Math.PI / 2 : -Math.PI / 2);
      q.translate(x, (Math.abs(x) > 6 && !alongX) || alongX ? 0.135 : 0.015, z);
      gs.push(setColor(q, new THREE.Color(r * k, g * k, b * k)));
    }
    const rm = new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ map: streak, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    rm.renderOrder = 2; W.add(rm);
  }

  // low mist in the street and a light rain (positions are analytic in time)
  const nSmog = HIGH ? 70 : 35;
  const smogBase = new Float32Array(nSmog * 4);
  for (let i = 0; i < nSmog; i++) smogBase.set([(R() - 0.5) * 18, 0.5 + R() * 5, -14 - Math.pow(R(), 1.3) * 110, R() * 100], i * 4);
  const smogPos = new Float32Array(nSmog * 3), smogCol = new Float32Array(nSmog * 3);
  for (let i = 0; i < nSmog; i++) { const v = 0.7 + R() * 0.3; smogCol.set([0.34 * v, 0.33 * v, 0.4 * v], i * 3); }
  const smogG = new THREE.BufferGeometry(); smogG.setAttribute('position', new THREE.BufferAttribute(smogPos, 3)); smogG.setAttribute('color', new THREE.BufferAttribute(smogCol, 3));
  const smog = new THREE.Points(smogG, new THREE.PointsMaterial({ size: 18, map: softDot(kit, 'rgba(255,255,255,0.5)'), vertexColors: true, transparent: true, opacity: 0.1, depthWrite: false, sizeAttenuation: true, fog: true }));
  smog.frustumCulled = false; W.add(smog);
  const nRain = HIGH ? 3500 : 1800;
  const rSeed = new Float32Array(nRain * 8), rEnd = new Float32Array(nRain * 2), rPos = new Float32Array(nRain * 6);
  for (let i = 0; i < nRain; i++) {
    let x, z; do { x = (R() - 0.5) * 22; z = -10 - R() * 60; } while (Math.hypot(x, z - 1) < 11.6);
    const ph = R(), w = R();
    for (let e = 0; e < 2; e++) { rSeed.set([x, z, ph, w], i * 8 + e * 4); rEnd[i * 2 + e] = e; rPos.set([x, 0, z], i * 6 + e * 3); }
  }
  const rainG = new THREE.BufferGeometry();
  rainG.setAttribute('position', new THREE.BufferAttribute(rPos, 3)); rainG.setAttribute('aSeed', new THREE.BufferAttribute(rSeed, 4)); rainG.setAttribute('aEnd', new THREE.BufferAttribute(rEnd, 1));
  const rainMat = new THREE.ShaderMaterial({ vertexShader: rainVert, fragmentShader: rainFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uTop: { value: 16 }, uNear: { value: 12 }, uFar: { value: 50 }, uWind: { value: new THREE.Vector2(0.6, 0.3) }, uColor: { value: new THREE.Color(0.55, 0.58, 0.68) }, uAlpha: { value: 0.1 } } });
  const rain = new THREE.LineSegments(rainG, rainMat); rain.frustumCulled = false; rain.renderOrder = 5; W.add(rain);
  wetRefl.hide(rain, smog, lampPools);

  // ---------- the crowd: people walking the pavements, some under umbrellas ----------
  const MAXN = HIGH ? 300 : 160;
  const FILM_N = HIGH ? 180 : 110;
  const uTime = { value: 0 };
  // image-based crowd rendered from the real rigged human models (js/people.js)
  const crowd = await makeCrowd(ctx.renderer, { max: MAXN, light: 0xb8b0c8, ambient: 0x0e0c12 });
  W.add(crowd.mesh);
  const umbG = (() => {
    const canopy = new THREE.ConeGeometry(0.52, 0.24, 12, 1, true); canopy.translate(0, 0.12, 0);
    const shaft = new THREE.CylinderGeometry(0.012, 0.012, 0.85, 5); shaft.translate(0, -0.42, 0);
    return mergeGeometries([strip(canopy), strip(shaft)]);
  })();
  const umbs = new THREE.InstancedMesh(umbG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide, envMapIntensity: 1 }), MAXN);
  umbs.frustumCulled = false; W.add(umbs);
  const umbCols = [0x0d0e12, 0x14161c, 0x1c2433, 0x3a0e14, 0x0e2a30, 0x111111];
  const people = [];
  let crowdSeed = -1;
  function buildCrowd(seed) {
    crowdSeed = seed;
    const r = kit.rng(seed);
    people.length = 0;
    for (let i = 0; i < MAXN; i++) {
      const k = r();
      const p = { type: 'walk', x: 0, z: 0, dir: 1, v: 0, head: 0, sc: 0.9 + r() * 0.16 + (r() < 0.1 ? -0.1 : 0), umb: false };
      const omega = 3.9 + r() * 1.4;
      let walk = 0.85 + r() * 0.25;
      if (k < 0.12) { // waiting in a shop doorway or under an awning
        p.type = 'stand'; const s = r() < 0.5 ? -1 : 1; p.x = s * (FRONT - 0.6 - r() * 0.8); p.z = -16 - Math.pow(r(), 1.2) * 100;
        p.head = s > 0 ? -Math.PI / 2 + (r() - 0.5) * 1.2 : Math.PI / 2 + (r() - 0.5) * 1.2; walk = 0;
      } else if (k < 0.2) { // crossing the road
        p.type = 'cross'; p.dir = r() < 0.5 ? -1 : 1; p.x = (r() - 0.5) * 18; p.z = -16 - r() * 60;
        p.v = omega * 0.17 * walk; p.head = p.dir * Math.PI / 2; p.umb = r() < 0.5;
      } else { // along the pavements, keeping to their side
        const s = r() < 0.5 ? -1 : 1;
        p.dir = r() < 0.5 ? -1 : 1;
        p.x = s * (6.5 + r() * (FRONT - 7.4)); p.v = omega * 0.17 * walk;
        const z = -14 - Math.pow(r(), 1.2) * 120;
        p.z = p.dir > 0 ? Math.min(z, -16 - p.v * 36) : Math.min(z, -16.6);
        p.head = (p.dir > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.12; p.umb = r() < 0.45;
      }
      p.wob = r() * 6.28; p.phase = r() * 6.28; p.walking = walk > 0 ? 1 : 0; p.model = Math.floor(r() * 64); p.tint = 0.6 + r() * 0.5;
      p.ucol = new THREE.Color(umbCols[Math.floor(r() * umbCols.length)]);
      people.push(p);
    }
  }
  buildCrowd(FILM_SEED);
  const ZN = -14, ZF = END + 2, ZSPAN = ZN - ZF;
  function updateCrowd(t, count) {
    let nu = 0;
    for (let i = 0; i < count; i++) {
      const p = people[i];
      let x = p.x, z = p.z, fade = 1;
      if (p.type === 'walk') {
        z = p.z + p.dir * p.v * t; z = ZF + (((z - ZF) % ZSPAN) + ZSPAN) % ZSPAN;
        x += Math.sin(t * 0.21 + p.wob) * 0.12;
        fade = Math.min(1, (ZN - z) / 2.5, (z - ZF) / 6);
      } else if (p.type === 'cross') {
        x = p.x + p.dir * p.v * t; x = -FRONT + (((x + FRONT) % (2 * FRONT)) + 2 * FRONT) % (2 * FRONT);
        fade = Math.min(1, (FRONT - 0.3 - Math.abs(x)) / 0.6);
      }
      const y = Math.abs(x) > 6 ? 0.12 : 0;
      const a = p.head + (p.type === 'stand' ? Math.sin(t * 0.13 + p.wob) * 0.25 : Math.sin(t * 0.35 + p.wob) * 0.04);
      const at = p.walking ? p.v * t / 1.35 * 1.03 + p.phase : t + p.phase;
      const f = Math.max(0, fade);
      crowd.set(i, x, y, z, a, { walk: p.walking, t: at, model: p.model, scale: p.sc * 1.02, fade: f, tint: p.tint });
      if (p.umb && f > 0.01) {
        M.compose(V.set(x + 0.08, y + 1.98 * p.sc, z), Q.identity(), S.setScalar(f * p.sc)); umbs.setMatrixAt(nu, M); umbs.setColorAt(nu, p.ucol); nu++;
      }
    }
    umbs.count = nu; umbs.instanceMatrix.needsUpdate = true; if (umbs.instanceColor) umbs.instanceColor.needsUpdate = true;
    crowd.commit();
  }

  // ---------- LED spill: neon violet over a cool street ----------
  vol.setSpill(0x9a7ab8, 30);

  // ================================================================ physical stage
  const physAsphalt = new THREE.MeshStandardMaterial({ map: asD || asphalt.map, normalMap: asN, roughnessMap: asphalt.rough, roughness: 0.45, color: asD ? 0x6a6662 : 0x8a8480, metalness: 0.08, envMap: W.environment || null, envMapIntensity: 1.3 });
  const rp = kit.rng(66);
  const patchG = new THREE.ShapeGeometry(arcPatchShape(-10.6, 10.6, 1.3, 0.5, rp), 1);
  patchG.rotateX(-Math.PI / 2); patchG.translate(0, 0.006, 0);
  const patch = new THREE.Mesh(uvFromXZ(patchG, 12), physAsphalt); patch.receiveShadow = true; group.add(patch);
  wetRefl.patch(physAsphalt, { strength: 1.0, rough0: 0.12, rough1: 0.7, streak: 0.07, distort: 0.05 }); // the wet stage floor mirrors the street on the wall
  const physPave = new THREE.MeshStandardMaterial({ map: pave, roughness: 0.55, roughnessMap: kit.noiseTexture(256, 5), color: 0x8c8476, envMap: W.environment || null, envMapIntensity: 0.4 });
  for (const s of [-1, 1]) {
    const shp = s > 0 ? arcPatchShape(6.0, 11, 2.7, 0, rp) : arcPatchShape(-11, -6.0, 2.7, 0, rp);
    const g = new THREE.ExtrudeGeometry(shp, { depth: 0.12, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(uvFromXZ(g, 6), physPave); m.receiveShadow = true; group.add(m);
  }

  // a couple of real bin bags at the kerb (they match the virtual ones)
  if (bagG) for (const [x, z, r, sc] of [[5.5, -6.2, 1.2, 1.0], [5.9, -5.6, 2.6, 0.85]]) {
    const b = (x === 5.5 ? bagG : { scene: bagG.scene.clone() }).scene; b.position.set(x, 0.12, z); b.rotation.y = r; b.scale.setScalar(sc); b.traverse((o) => { if (o.isMesh) o.castShadow = true; }); group.add(b);
  }

  // a real street-food stall on the left pavement: counter, awning, stools, a steaming pot and its lamp
  const DX = -7.9, DZ = -5.2;
  const stall = new THREE.Group(); stall.position.set(DX, 0.12, DZ); stall.rotation.y = 0.12; group.add(stall);
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.32, metalness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.6, map: kit.noiseTexture(128, 61, { contrast: 1.4 }) });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 2.4), woodMat); counter.position.set(0, 0.5, 0); stall.add(counter);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 2.5), steelMat); top.position.set(0.05, 1.03, 0); stall.add(top);
  for (const z of [-1.2, 1.2]) for (const x of [-0.45, 0.6]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), metalMat); post.position.set(x, 1.2, z); stall.add(post); }
  const awnTex = kit.canvasTexture(256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#e8e2d4' : '#8a1c22'; c.fillRect(i * 32, 0, 32, h); } c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(0, h - 10, w, 10); });
  const awnG = new THREE.PlaneGeometry(1.5, 2.7); awnG.rotateX(-Math.PI / 2);
  const awn = new THREE.Mesh(awnG, new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.8, side: THREE.DoubleSide }));
  awn.rotation.z = -0.28; awn.position.set(0.15, 2.4, 0); stall.add(awn);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.32, 20), steelMat); pot.position.set(-0.1, 1.22, 0.55); stall.add(pot);
  const pot2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.22, 18), steelMat); pot2.position.set(-0.1, 1.17, -0.1); stall.add(pot2);
  for (const z of [-0.8, 0.0, 0.8]) { const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.06, 14), new THREE.MeshStandardMaterial({ color: 0x8a1c22, roughness: 0.5 })); stool.position.set(0.95, 0.62, z); stall.add(stool); const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.6, 8), metalMat); leg.position.set(0.95, 0.3, z); stall.add(leg); }
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd8a0 });
  for (const z of [-0.8, 0.8]) { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), bulbMat); bulb.position.set(0.2, 2.05, z); stall.add(bulb); }
  const pFire = new THREE.PointLight(0xffb070, 0, 6, 2); pFire.position.set(DX + 0.3, 2.0, DZ); group.add(pFire);
  const potSteam = makePuffs([new THREE.Vector3(DX - 0.05, 1.42, DZ + 0.62)], { per: 6, period: 4.5, rise: 0.55, drift: [0.12, 0.02], grow: 1.6, size: 0.45, color: 0xd8d4d0, opacity: 0.28 });
  group.add(potSteam.points);
  // a pink lamp off camera left matches the virtual RAMEN sign
  const pGreen = new THREE.PointLight(0xff5aa0, 0, 13, 1.5); pGreen.position.set(-8.6, 3.6, -3.2); group.add(pGreen);
  // and a cyan one off camera right for the HOTEL sign, so the actors pick up a rim of the street's colour
  const pCyan = new THREE.PointLight(0x46d8ff, 0, 12, 1.6); pCyan.position.set(7.6, 4.2, -8.5); group.add(pCyan);

  // stand-ins (agent A): real rigged actors in dark coats, idling deterministically from state.time
  const standIns = await kit.people([
    { model: 'man_coat', clip: 'idle', pos: [-6.6, 0.12, -6.3], timeOffset: 0.4 },
    { model: 'woman_coat', clip: 'idle', pos: [0.6, 0, -6.8], rotY: Math.PI - 0.35, timeOffset: 1.3 },
    { model: 'man_work', clip: 'idle', pos: [DX - 0.7, 0.12, DZ - 0.1], timeOffset: 0.9, tint: 0x8a8070 },
  ]);
  const [m1, m2, m3] = standIns.map((p) => p.root);
  m1.rotation.y = Math.atan2(DX - m1.position.x, DZ - m1.position.z);
  m3.rotation.y = Math.PI / 2;
  standIns.forEach((p) => { group.add(p.root); p.root.traverse((o) => { if (o.isMesh) o.material.envMap = W.environment || null; }); });
  // tape marks at their feet
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xff4fa0, roughness: 0.6, emissive: 0x401028, emissiveIntensity: 0.4 });
  for (const m of [m2]) for (const r of [0, Math.PI / 2]) {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.05), tapeMat); t.rotation.set(-Math.PI / 2, 0, r + 0.3); t.position.set(m.position.x, 0.009, m.position.z + 0.3); group.add(t);
  }

  // cinema camera on the floor
  const cam = kit.makeCinemaCamera(); cam.position.set(2.0, 0, 3.2); cam.rotation.y = 0.12; group.add(cam);

  // video village cart with the generation monitor
  const cart = new THREE.Group(); cart.position.set(-3.5, 0, 6.15); cart.rotation.y = 0.78; group.add(cart);
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.55, metalness: 0.3 });
  for (const [x, z] of [[-0.42, -0.28], [0.42, -0.28], [-0.42, 0.28], [0.42, 0.28]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 8), kit.mat.aluminium); post.position.set(x, 0.55, z); cart.add(post);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12), kit.mat.rubber); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.05, z); cart.add(wheel);
  }
  for (const y of [0.16, 0.55, 1.02]) { const sh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.62), shelfMat); sh.position.y = y; cart.add(sh); }
  const node = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.5), new THREE.MeshStandardMaterial({ color: 0x232427, roughness: 0.4, metalness: 0.5 })); node.position.set(0, 0.27, 0); cart.add(node);
  const nodeLed = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.008), new THREE.MeshBasicMaterial({ color: 0x3fa0ff })); nodeLed.position.set(0, 0.3, 0.251); cart.add(nodeLed);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.14), shelfMat); kb.position.set(0, 1.045, 0.2); kb.rotation.x = 0.05; cart.add(kb);
  const vesa = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8), kit.mat.darkMetal); vesa.position.set(0, 1.17, -0.12); cart.add(vesa);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.4, 0.035), new THREE.MeshStandardMaterial({ color: 0x0d0e0f, roughness: 0.4, metalness: 0.2 })); bezel.position.set(0, 1.47, -0.1); cart.add(bezel);
  const SW = 1024, SH = 576;
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = SW; screenCanvas.height = SH;
  const screenTex = new THREE.CanvasTexture(screenCanvas); screenTex.colorSpace = THREE.SRGBColorSpace; screenTex.anisotropy = 4;
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false });
  screenMat.color.setScalar(1.0);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3375), screenMat); screen.position.set(0, 1.47, -0.081); cart.add(screen);
  const screenGlow = new THREE.PointLight(0x9fc0ff, 0, 0, 2); void screenGlow; // (no extra light: budget)

  // a tiny "preview" of the street for the monitor thumbnail
  const thumb = document.createElement('canvas'); thumb.width = 320; thumb.height = 180;
  { const c = thumb.getContext('2d'); const tr = kit.rng(5);
    const g = c.createLinearGradient(0, 0, 0, 180); g.addColorStop(0, '#0c0d14'); g.addColorStop(0.6, '#2a2232'); g.addColorStop(1, '#141218'); c.fillStyle = g; c.fillRect(0, 0, 320, 180);
    for (let i = 0; i < 8; i++) { const h = 50 + tr() * 50; const w = 20 + tr() * 18; const x = i * (130 / 8); c.fillStyle = `rgb(${34 - i * 2},${32 - i * 2},${40 - i * 2})`; c.fillRect(140 - x - w, 125 - h + i * 3, w, h + 60); c.fillRect(180 + x, 125 - h + i * 3, w, h + 60); }
    c.fillStyle = '#1a1820'; c.beginPath(); c.moveTo(0, 180); c.lineTo(148, 122); c.lineTo(174, 122); c.lineTo(320, 180); c.fill();
    for (const [x, y, col] of [[70, 60, '#ff4f9a'], [250, 55, '#46e0ff'], [95, 95, '#ffa040'], [222, 88, '#5aff9c']]) { c.fillStyle = col; c.fillRect(x, y, 6, 26); c.globalAlpha = 0.35; c.fillRect(x - 2, 150, 10, 24); c.globalAlpha = 1; }
    for (let i = 0; i < 30; i++) { const y = 128 + tr() * 46; const s = (y - 110) / 70; c.fillStyle = '#0a0a0c'; const x = tr() < 0.5 ? 30 + tr() * 90 : 200 + tr() * 90; c.fillRect(x, y - 16 * s, 4 * s, 16 * s); }
  }
  const small = document.createElement('canvas');
  let lastScreenKey = '';
  function drawScreen(prog, seed, count) {
    const key = `${Math.round(prog * 100)}|${seed}|${count}`;
    if (key === lastScreenKey) return;
    lastScreenKey = key;
    const c = screenCanvas.getContext('2d');
    c.fillStyle = '#0c0e11'; c.fillRect(0, 0, SW, SH);
    c.fillStyle = '#16191e'; c.fillRect(0, 0, SW, 52);
    c.fillStyle = '#e8c547'; c.font = '600 28px "Barlow Condensed", Arial, sans-serif'; c.textBaseline = 'middle';
    c.fillText('Image generator', 24, 27);
    c.fillStyle = '#8b939b'; c.font = '500 24px "Barlow Condensed", Arial, sans-serif'; c.textBaseline = 'alphabetic';
    c.fillText('Prompt', 24, 96);
    const prompt = `narrow shopping street at night in light rain, wet asphalt, neon shop signs, ${count} pedestrians, some with umbrellas, steam from a noodle stall, cinematic, 35mm`;
    c.fillStyle = '#eef0ea'; c.font = '500 30px "Barlow Condensed", Arial, sans-serif';
    const words = prompt.split(' '); let line = '', y = 136;
    for (const wd of words) { const tl = line ? line + ' ' + wd : wd; if (c.measureText(tl).width > 540) { c.fillText(line, 24, y); y += 38; line = wd; } else line = tl; }
    c.fillText(line, 24, y);
    // thumbnail resolving from noise and blocks
    const tx = 600, ty = 76, tw = 400, th = 225;
    const block = Math.max(1, Math.round(Math.pow(1 - prog, 2) * 40));
    small.width = Math.max(1, Math.floor(320 / block)); small.height = Math.max(1, Math.floor(180 / block));
    const sc = small.getContext('2d'); sc.imageSmoothingEnabled = true; sc.drawImage(thumb, 0, 0, small.width, small.height);
    c.imageSmoothingEnabled = false; c.drawImage(small, tx, ty, tw, th); c.imageSmoothingEnabled = true;
    const nr = kit.rng(Math.round(prog * 100) + seed);
    const nb = Math.max(4, block * 1.25);
    for (let yy = 0; yy < th; yy += nb) for (let xx = 0; xx < tw; xx += nb) { const v = nr() * 255 | 0; c.fillStyle = `rgba(${v},${v},${v},${(1 - prog) * 0.85})`; c.fillRect(tx + xx, ty + yy, nb, nb); }
    c.strokeStyle = '#2c3138'; c.lineWidth = 2; c.strokeRect(tx, ty, tw, th);
    // progress
    const steps = 50, st = Math.round(prog * steps);
    c.fillStyle = '#8b939b'; c.font = '500 24px "Barlow Condensed", Arial, sans-serif';
    c.fillText(prog >= 1 ? 'Done: sent to the LED wall' : 'Generating…', 24, 372);
    c.fillText(`${Math.round(prog * 100)}%`, 980, 372); void st;
    c.fillStyle = '#1d2228'; c.fillRect(24, 392, SW - 48, 26);
    c.fillStyle = prog >= 1 ? '#7fdc6a' : '#e8c547'; c.fillRect(24, 392, (SW - 48) * prog, 26);
    screenTex.needsUpdate = true;
  }
  drawScreen(0, FILM_SEED, FILM_N);

  // ---------- interactive controls ----------
  const sizes = HIGH ? [50, 150, 400] : [50, 100, 200];
  let uiCount = HIGH ? 400 : 200, uiSeed = FILM_SEED, regenAt = null;
  {
    const host = ctx.ui && ctx.ui.controls;
    if (host) {
      const lab = document.createElement('label');
      const txt = document.createElement('span'); txt.textContent = `Crowd size: ${uiCount} walkers`;
      const rng = document.createElement('input'); rng.type = 'range'; rng.min = '0'; rng.max = '2'; rng.step = '1'; rng.value = '2';
      rng.setAttribute('aria-label', 'Crowd size');
      rng.addEventListener('input', () => { uiCount = sizes[+rng.value]; txt.textContent = `Crowd size: ${uiCount} walkers`; });
      lab.append(txt, rng);
      const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Regenerate (new seed)';
      const note = document.createElement('label'); note.textContent = `Seed ${uiSeed}. Each run uses GPU time in a data centre.`;
      btn.addEventListener('click', () => { uiSeed = 1000 + Math.floor(hash1(uiSeed + 0.5) * 9000); regenAt = -1; note.textContent = `Seed ${uiSeed}. Each run uses GPU time in a data centre.`; });
      host.append(lab, btn, note);
    }
  }

  // physical materials that reflect the street's sky only light up when the wall shows it
  const physEnv = [];
  const shared = new Set(Object.values(kit.mat));
  group.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && !shared.has(o.material) && !o.material.envMap) { o.material.envMap = W.environment || null; o.material.envMapIntensity = 0.5; } });
  group.traverse((o) => { if (o.isMesh && o.material && o.material.envMap && o.material.envMap === W.environment && !physEnv.some((e) => e[0] === o.material)) physEnv.push([o.material, o.material.envMapIntensity]); });

  // ---------- update ----------
  const smogA = smogG.attributes.position;
  return {
    update(state) {
      const walk = state.mode === 'walk';
      const seed = walk ? uiSeed : FILM_SEED;
      const count = Math.min(MAXN, walk ? uiCount : FILM_N);
      if (seed !== crowdSeed) buildCrowd(seed);
      crowd.count = count;
      let rv = state.reveal;
      if (walk && regenAt !== null) {
        if (regenAt < 0) regenAt = state.time;
        const k = kit.smooth(0, 3, state.time - regenAt);
        rv = Math.min(rv, 0.1 + 0.9 * k);
        if (k >= 1) regenAt = null;
      } else if (!walk) regenAt = null;
      vol.setReveal(rv);
      vol.update(state);

      const t = state.localTime, T = state.time;
      const flick = (k) => 0.9 + 0.06 * Math.sin(T * 7.3 + k) + 0.04 * Math.sin(T * 13.1 + k * 2.1);
      // physical practicals follow the reveal (they are switched on with the scene)
      const on = kit.smooth(0.15, 0.7, state.reveal);
      pFire.intensity = 4.5 * on * flick(1.3);
      bulbMat.color.setScalar(0.15 + 0.85 * on);
      const neonFlick = (seed) => { const burst = Math.sin(T * 0.6 + seed * 2.3) > 0.7; return burst ? (hash1(Math.floor(T * 15) + seed * 91) > 0.4 ? 1 : 0.15) : 1; };
      pGreen.intensity = 13 * on * (0.9 + 0.1 * neonFlick(neonMeshes[0].seed));
      pCyan.intensity = 7 * on;
      drawScreen(Math.min(1, rv), seed, count);
      for (const [m, base] of physEnv) m.envMapIntensity = base * rv;

      if (vol.reveal <= 0.001 && !state.active) { wetRefl.update(state.camera, 0); return; }
      uTime.value = t;
      skyMat.uniforms.uTime.value = T;
      steam.update(T); litter.update(T); potSteam.update(T);
      rainMat.uniforms.uTime.value = T;
      updateCrowd(t, count);
      standIns.update(T);
      stallL.intensity = 26 * flick(0.4);
      neonL.intensity = 24 * (0.85 + 0.15 * neonFlick(neonMeshes[0].seed));
      neonMeshes.forEach((n) => {
        const f = neonFlick(n.seed);
        n.m1.color.setScalar(n.base * (0.92 + 0.08 * Math.sin(T * 50 + n.seed)));
        if (n.s2) n.s2.material.color.setScalar(2.4 * (hash1(Math.floor(T * 9) + n.seed * 17) > 0.35 ? 1 : 0.05) * f);
      });
      for (let i = 0; i < nSmog; i++) {
        const o = i * 4;
        let x = smogBase[o] + T * 0.18 + Math.sin(T * 0.05 + smogBase[o + 3]) * 2;
        x = -9 + (((x + 9) % 18) + 18) % 18;
        smogA.array[i * 3] = x; smogA.array[i * 3 + 1] = smogBase[o + 1] + Math.sin(T * 0.07 + smogBase[o + 3]) * 0.4; smogA.array[i * 3 + 2] = smogBase[o + 2];
      }
      smogA.needsUpdate = true;
      wetRefl.update(state.camera, vol.reveal);
    },
    dispose() {},
  };
}
