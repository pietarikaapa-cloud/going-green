// Stage 3: AI backdrops, sets and crowds.
// A derelict megacity street at a smoggy dusk, "generated" on the LED wall (diffusion reveal),
// with an instanced crowd of slow walkers animated in a vertex shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadTexture, loadGLTF } from '../js/assets.js';
import { makePuffs, makeLitter } from './fx/particles.js';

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

const FILM_SEED = 1042;

export const meta = {
  id: 'ai-crowd', number: 3,
  title: 'AI Crowd Street',
  subtitle: 'A city street and its crowd, generated instead of built',
  summary: 'A derelict city street at dusk, with hundreds of slow walkers, was generated with AI tools from a text prompt and plays back on the LED wall. Only the kerb, the rubble, a burning drum and two stand-ins in coats are real.',
  benefits: [
    'No large street set to build, transport and dispose of: the backdrop is generated and shown on the LED wall.',
    'A digital crowd replaces hundreds of extras travelling, costumed and catered for over several shoot days.',
    'Changing the scene means editing a prompt and regenerating, so iteration is fast and cheap.',
    'Not free: generating images and crowds runs on data-centre GPUs that use power, and crowd work raises job and consent questions for background actors.',
  ],
  tools: ['LED volume', 'Real-time engine (render nodes)', 'AI image/backdrop generation model', 'AI crowd generation and animation', 'Camera tracking'],
  walkLimitZ: -3,
  hotspots: [
    { id: 'crowd', label: 'Crowd of walkers', kind: 'ai', pos: [1.2, 1.7, -9.7],
      text: 'Generated with AI crowd tools and animated in real time. No extras were transported, costumed or fed, but background actors\' jobs and consent to use their likeness must be handled.' },
    { id: 'towers', label: 'City backdrop', kind: 'ai', pos: [-5.8, 5.4, -8.2],
      text: 'The towers, street and smog were generated from a text prompt instead of being built as a set. Generating them used GPU time in a data centre.' },
    { id: 'neon', label: 'Broken neon sign', kind: 'virtual', pos: [-7.6, 3.2, -6.6],
      text: 'Exists only in the scene on the LED wall. Its green light is matched by a real lamp on the stage so the actors look lit by it.' },
    { id: 'standins', label: 'Actors in coats', kind: 'physical', pos: [-2.1, 1.95, -5.8],
      text: 'Real people (here, stand-ins) on the stage floor. The wall lights them with the street\'s colours, so little extra lighting is needed.' },
    { id: 'kerb', label: 'Kerb and rubble', kind: 'physical', pos: [6.5, 0.45, -4.6],
      text: 'Real floor dressing. The kerb lines up with the virtual kerb on the wall, hiding the seam between the floor and the LED wall.' },
    { id: 'village', label: 'Video village monitor', kind: 'tech', pos: [-3.5, 1.75, 6.15], filmT: [4, 31],
      text: 'Shows the prompt and the generation progress. The crew can change a word and regenerate in minutes instead of rebuilding a set.' },
    { id: 'wall', label: 'LED volume', kind: 'tech', pos: [3.5, 6.2, -8.6],
      text: 'LED modules show the generated street and cast its light on the set. The wall and its render computers draw power while they run.' },
  ],
  film: {
    duration: 32,
    shots: [
      { t: 0, pos: [0.4, 1.72, 8.6], look: [0, 2.4, -8] },
      { t: 8, pos: [-1.75, 1.58, 7.75], look: [-3.9, 1.1, 4.0] },
      { t: 16, pos: [0.2, 1.6, 2.4], look: [-0.6, 1.9, -9] },
      { t: 24, pos: [-4.5, 0.78, -2.1], look: [-6.5, 0.45, -9.8] },
      { t: 32, pos: [1.2, 1.3, -2.4], look: [-1.0, 1.75, -10] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 2.5, v: 0 }, { t: 13, v: 1 }],
    captions: [
      { t: 1.2, d: 5.6, text: 'This city street was never built. The backdrop and its crowd were generated with AI tools.' },
      { t: 7.2, d: 5.6, text: 'The monitor shows the text prompt. Changing a word and regenerating takes minutes, not weeks.' },
      { t: 13.2, d: 5.6, text: 'Hundreds of walkers, and no extras to transport, costume and feed for days on set.' },
      { t: 19.2, d: 5.6, text: 'Only the kerb, the rubble, a fire and two stand-ins are real. The street carries on behind them.' },
      { t: 25.2, d: 6.2, text: 'AI generation runs on data-centre power, and digital crowds raise job and consent questions for extras.' },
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

const flameVert = `
  uniform float uScale; varying vec2 vUv;
  void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uScale; gl_Position = projectionMatrix * mv; }`;
const flameFrag = `
  uniform float uTime, uSeed, uAmp; varying vec2 vUv;
  float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hh(i),hh(i+vec2(1,0)),f.x), mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x), f.y); }
  void main(){
    vec2 p = vUv - vec2(0.5, 0.0);
    float t = uTime * 2.6 + uSeed;
    float n = vn(vec2(p.x * 5.0, vUv.y * 4.0 - t * 1.6)) * 0.6 + vn(vec2(p.x * 11.0, vUv.y * 9.0 - t * 2.7)) * 0.4;
    float w = (0.34 - vUv.y * 0.3) * (0.75 + 0.5 * n);
    float body = smoothstep(w, w * 0.3, abs(p.x + (n - 0.5) * 0.12 * vUv.y));
    body *= smoothstep(1.0, 0.25, vUv.y + n * 0.35) * smoothstep(0.0, 0.08, vUv.y);
    vec3 col = mix(vec3(1.0, 0.25, 0.04), vec3(1.0, 0.75, 0.35), body * body);
    col = mix(col, vec3(1.0, 0.95, 0.8), pow(body, 5.0));
    gl_FragColor = vec4(col * body * uAmp * 3.0, body);
  }`;

// ---------------------------------------------------------------- crowd figure
const PART = { body: 0, head: 1, legL: 2, legR: 3, armL: 4, armR: 5 };
function figureGeometry() {
  const parts = [];
  const add = (geo, part, pivot, color, tint) => {
    geo = strip(geo);
    const n = geo.attributes.position.count;
    geo.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
    const pv = new Float32Array(n * 3); for (let i = 0; i < n; i++) pv.set(pivot, i * 3);
    geo.setAttribute('aPivot', new THREE.BufferAttribute(pv, 3));
    geo.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n).fill(tint), 1));
    setColor(geo, new THREE.Color(color));
    parts.push(geo);
  };
  for (const s of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(0.075, 0.06, 0.86, 6, 1); leg.translate(s * 0.1, 0.45, 0);
    add(leg, s < 0 ? PART.legL : PART.legR, [s * 0.1, 0.88, 0], 0x2a2724, 0.25);
    const foot = new THREE.BoxGeometry(0.11, 0.07, 0.26); foot.translate(s * 0.1, 0.035, 0.05);
    add(foot, s < 0 ? PART.legL : PART.legR, [s * 0.1, 0.88, 0], 0x141312, 0);
    const arm = new THREE.CylinderGeometry(0.06, 0.05, 0.64, 5, 1); arm.translate(s * 0.27, 1.17, 0.0);
    add(arm, s < 0 ? PART.armL : PART.armR, [s * 0.27, 1.47, 0], 0xffffff, 1);
    const hand = new THREE.SphereGeometry(0.045, 5, 4); hand.translate(s * 0.27, 0.84, 0.02);
    add(hand, s < 0 ? PART.armL : PART.armR, [s * 0.27, 1.47, 0], 0x6a5244, 0);
  }
  const coat = new THREE.CylinderGeometry(0.2, 0.27, 0.95, 8, 2); coat.translate(0, 1.07, 0);
  add(coat, PART.body, [0, 0.95, 0], 0xffffff, 1);
  const sh = new THREE.SphereGeometry(0.235, 8, 5); sh.scale(1, 0.42, 0.72); sh.translate(0, 1.5, -0.01);
  add(sh, PART.body, [0, 0.95, 0], 0xffffff, 1);
  const head = new THREE.SphereGeometry(0.105, 8, 6); head.scale(1, 1.15, 1); head.translate(0, 1.67, 0.03);
  add(head, PART.head, [0, 1.55, 0], 0x6e5a4c, 0.0);
  const hood = new THREE.SphereGeometry(0.13, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62); hood.scale(1, 1.1, 1.05); hood.translate(0, 1.68, 0.0);
  add(hood, PART.head, [0, 1.55, 0], 0xb0aaa0, 0.85);
  return mergeGeometries(parts);
}

function crowdMaterial(uTime) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92, metalness: 0, envMapIntensity: 0.4 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aPart; attribute vec3 aPivot; attribute float aTint; attribute vec4 aAnim; attribute float aFade;
        uniform float uTime; varying float vFade;
        mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }
        mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0.0, -s,c,0.0, 0.0,0.0,1.0); }`)
      .replace('#include <beginnormal_vertex>', `
        float ph = aAnim.x + uTime * aAnim.w;
        float walk = aAnim.y;
        float sw = sin(ph);
        float limb = 0.0;
        if (aPart > 1.5 && aPart < 2.5) limb = -sw * 0.36 * walk;
        else if (aPart > 2.5 && aPart < 3.5) limb = sw * 0.36 * walk;
        else if (aPart > 3.5 && aPart < 4.5) limb = sw * 0.26 * walk + 0.05;
        else if (aPart > 4.5) limb = -sw * 0.26 * walk + 0.05;
        bool upper = aPart < 1.5 || aPart > 3.5;
        float sway = (1.0 - walk) * 0.035 * sin(uTime * 0.55 + aAnim.x * 3.0);
        mat3 Rl = rx(limb);
        mat3 Rh = rx(aPart > 0.5 && aPart < 1.5 ? aAnim.z * 0.7 + 0.05 * sin(uTime * 0.4 + aAnim.x) : 0.0);
        mat3 Ru = upper ? rz(sway + walk * 0.04 * sw) * rx(aAnim.z) : mat3(1.0);
        vec3 objectNormal = Ru * Rh * Rl * vec3(normal);
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        vec3 waist = vec3(0.0, 0.92, 0.0);
        if (aPart > 1.5) transformed = aPivot + Rl * (transformed - aPivot);
        if (aPart > 0.5 && aPart < 1.5) transformed = aPivot + Rh * (transformed - aPivot);
        if (upper) transformed = waist + Ru * (transformed - waist);
        transformed.y += walk * 0.032 * (1.0 - abs(sw));
        vFade = aFade;`)
      .replace('#include <color_vertex>', `
        vColor = vec3(1.0);
        #ifdef USE_COLOR
          vColor *= color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vColor *= mix(vec3(1.0), instanceColor.rgb, aTint);
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vFade < 0.999) { float hq = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); if (hq > vFade) discard; }`);
  };
  m.customProgramCacheKey = () => 'ai-crowd-walkers';
  return m;
}

// ---------------------------------------------------------------- create
export async function create(ctx) {
  const { kit, group, quality } = ctx;
  const HIGH = quality !== 'low';
  const R = ctx.rng(7301);
  const [asD, asN, conN, debD, debN, stoveG, tyreG, bagG, boxG] = await Promise.all([
    TX('asphalt_02', 'diff', [4, 4]), TX('asphalt_02', 'nor_gl', [4, 4]), TX('dirty_concrete', 'nor_gl', [16, 18]),
    TX('concrete_debris', 'diff', [1, 1]), TX('concrete_debris', 'nor_gl', [1, 1]),
    GL('barrel_stove'), GL('old_tyre'), GL('trashbag'), GL('cardboard_box_01'),
  ]);
  const stove = meshOf(stoveG), tyreM = meshOf(tyreG), bagM = meshOf(bagG), boxM = meshOf(boxG);

  const vol = kit.makeLEDVolume({ revealMode: 'diffusion' });
  // the black rubber kick would draw a line through the floor-to-wall blend; our floor dressing replaces it
  vol.group.children.forEach((o) => { if (o.isMesh && o.material === kit.mat.rubber) o.visible = false; });
  const W = vol.world;

  // ---------- palette: smoggy sodium dusk ----------
  const FOG = new THREE.Color(0x3e3a2b);
  W.background = FOG.clone();
  W.fog = new THREE.FogExp2(FOG.getHex(), 0.0064);

  // environment for wet puddles: just the sky, prefiltered once
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x141216) }, uMid: { value: new THREE.Color(0x3a3329) }, uHor: { value: FOG.clone() },
      uGlow: { value: new THREE.Color(0x9a5a22) }, uSun: { value: new THREE.Vector3(-0.28, 0.06, -1).normalize() }, uTime: { value: 0 },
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
  } catch (e) { /* no env, puddles stay dull */ }

  W.add(new THREE.HemisphereLight(0x8a7c62, 0x241e18, 0.85));
  const sun = new THREE.DirectionalLight(0xd98a4a, 0.9); sun.position.set(-60, 30, -200); W.add(sun);
  const fireL = new THREE.PointLight(0xff8a3a, 30, 16, 2); fireL.position.set(-4.2, 1.4, -19); W.add(fireL);
  const neonL = new THREE.PointLight(0x7dff6a, 28, 15, 2); neonL.position.set(-10.2, 4.0, -13.5); W.add(neonL);

  // ---------- ground: road + sidewalks ----------
  const asphalt = asphaltTextures(kit, 501);
  const roadMat = new THREE.MeshStandardMaterial({ map: asD || asphalt.map, normalMap: asN, roughnessMap: asphalt.rough, roughness: 1, metalness: 0, color: asD ? 0x8e887e : 0xb8b0a4, envMapIntensity: 1.2 });
  const roadGeo = new THREE.PlaneGeometry(24, 420, 1, 1); roadGeo.rotateX(-Math.PI / 2); roadGeo.translate(0, 0, -200);
  W.add(new THREE.Mesh(uvFromXZ(roadGeo, 12), roadMat));
  const pave = pavingTexture(kit, 77);
  const paveMat = new THREE.MeshStandardMaterial({ map: pave, roughness: 0.92, roughnessMap: kit.noiseTexture(256, 5), color: 0xc8beb0, envMapIntensity: 0.6 });
  const conN2 = conN && conN.clone(); if (conN2) { conN2.repeat.set(2, 2); conN2.needsUpdate = true; paveMat.normalMap = conN2; }
  const swGeos = [];
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(6.2, 0.12, 420); g.translate(s * 9.1, 0.06, -200); swGeos.push(uvFromXZ(g, 6));
  }
  // cross street at z -96..-108: no sidewalk there
  W.add(new THREE.Mesh(mergeGeometries(swGeos), paveMat));

  // ---------- buildings: one merged geometry ----------
  const fac = facadeTextures(kit, 9090);
  const bMat = new THREE.MeshStandardMaterial({ map: fac.map, emissiveMap: fac.emissive, emissive: 0xffffff, emissiveIntensity: 1.1, vertexColors: true, roughness: 0.93, metalness: 0, envMapIntensity: 0.25, normalMap: conN });
  bMat.normalScale.set(1.6, 1.6); // weathered, stained concrete relief from the scan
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
      const soot = 0.62 + 0.38 * Math.min(1, y / 26);
      col[i * 3] = tint.r * soot; col[i * 3 + 1] = tint.g * soot; col[i * 3 + 2] = tint.b * soot;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (plain ? pGeos : far ? fGeos : bGeos).push(g);
  }
  const tintOf = () => { const v = 0.72 + R() * 0.35; return new THREE.Color(v * (0.98 + R() * 0.06), v * (0.96 + R() * 0.05), v * (0.9 + R() * 0.06)); };
  const fl = (n) => Math.round(n / 3.4) * 3.4; // heights in whole floors
  const facades = [];
  for (const s of [-1, 1]) {
    let z = -5;
    while (z > -330) {
      if (z < -94 && z > -110) { z = -110; continue; } // cross street
      const d = 10 + R() * 20, front = 12.2 + (R() < 0.25 ? R() * 2.5 : 0);
      const wdt = 16 + R() * 16;
      const tall = R() < 0.22;
      const h = fl(tall ? 70 + R() * 80 : 17 + R() * 40);
      const tint = tintOf(), uo = Math.floor(R() * 16) / 16;
      const cx = s * (front + wdt / 2), cz = z - d / 2;
      box(cx, h / 2, cz, wdt, h, d, uo, tint);
      facades.push({ s, z0: z, z1: z - d, front, h });
      // brutalist setback tower on top
      if (h > 30 && R() < 0.6) { const h2 = fl(10 + R() * 30), w2 = wdt * (0.5 + R() * 0.3), d2 = d * (0.55 + R() * 0.3); box(cx + s * (wdt - w2) * 0.3, h + h2 / 2, cz, w2, h2, d2, uo + 0.25, tint); }
      // horizontal concrete balcony bands on the street face
      if (R() < 0.55) {
        const every = R() < 0.5 ? 1 : 2;
        for (let y = 3.4 * 2; y < h - 2; y += 3.4 * every) box(s * (front - 0.35), y - 0.5, cz, 0.7, 0.22, d - 0.4, 0, tint, true);
      } else if (R() < 0.6) { // vertical fins
        for (let k = 0.75; k < d; k += 3) box(s * (front - 0.3), h / 2, z - k, 0.6, h, 0.3, 0, tint, true);
      }
      // rooftop clutter: water tanks / plant rooms
      if (R() < 0.5) box(cx + (R() - 0.5) * wdt * 0.5, h + 1.4, cz + (R() - 0.5) * d * 0.5, 3 + R() * 3, 2.8, 3 + R() * 3, 0, tint, true);
      z -= d + (R() < 0.3 ? 2.5 + R() * 4 : 0.0);
    }
  }
  // block closing the far end of the cross street + distant megastructures as silhouettes in the haze
  for (let i = 0; i < 26; i++) {
    const x = (R() - 0.5) * 380, z = -190 - R() * 170;
    if (Math.abs(x) < 16 && z > -420) continue;
    const h = fl(60 + R() * 200), w = 25 + R() * 45;
    box(x, h / 2, z, w, h, 25 + R() * 40, R(), tintOf());
  }
  box(-6, 105, -300, 40, 210, 40, 0.3, tintOf()); // the hulking tower that ends the street's perspective
  box(-6, 222, -300, 5, 24, 5, 0, tintOf(), true);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) box(s * (34 + k * 22), fl(30 + R() * 30) / 2, -102 - R() * 2, 20, fl(30 + R() * 30), 14, R(), tintOf());
  W.add(new THREE.Mesh(mergeGeometries(bGeos), bMat));
  W.add(new THREE.Mesh(mergeGeometries(fGeos), new THREE.MeshStandardMaterial({ map: fac.map, vertexColors: true, roughness: 0.95, envMapIntensity: 0.25 })));
  W.add(new THREE.Mesh(mergeGeometries(pGeos), new THREE.MeshStandardMaterial({ color: 0x6e6a62, vertexColors: true, roughness: 0.95, roughnessMap: kit.noiseTexture(128, 17), envMapIntensity: 0.25 })));

  // ---------- street furniture: lamp posts, cars, rubble, drums, cables ----------
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x2b2926, roughness: 0.6, metalness: 0.7, envMapIntensity: 0.5 });
  const poleGeos = [], lampPos = [], glowCol = [];
  for (const s of [-1, 1]) for (let z = -16 - (s > 0 ? 12 : 0); z > -260; z -= 26) {
    const lean = (R() - 0.5) * 0.1;
    const p = new THREE.CylinderGeometry(0.07, 0.11, 8, 6); p.rotateZ(lean); p.translate(s * 6.6, 4, z); poleGeos.push(strip(p));
    const arm = new THREE.BoxGeometry(1.8, 0.1, 0.12); arm.translate(s * 5.8, 7.9, z); poleGeos.push(strip(arm));
    const head = new THREE.BoxGeometry(0.7, 0.18, 0.32); head.translate(s * 5.0, 7.82, z); poleGeos.push(strip(head));
    if (R() < 0.45) { lampPos.push(s * 5.0, 7.66, z); glowCol.push(1, 0.55, 0.2); }
  }
  W.add(new THREE.Mesh(mergeGeometries(poleGeos), metalMat));

  // glows: sodium lamps, lit windows' haze, fires, ember-lit smoke
  const glowTex = softDot(kit);
  function glowPoints(pos, col, size, opacity) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ size, map: glowTex, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: true });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
  }

  // burnt-out cars (instanced, one merged body)
  const carParts = [];
  { const b = new THREE.BoxGeometry(1.8, 0.62, 4.3); b.translate(0, 0.52, 0); carParts.push(setColor(strip(b), new THREE.Color(0x3a2a20)));
    const c = new THREE.BoxGeometry(1.6, 0.55, 2.2); const p = c.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.86); p.setZ(i, p.getZ(i) * 0.7); }
    c.translate(0, 1.1, -0.2); carParts.push(setColor(strip(c), new THREE.Color(0x1d1714)));
    for (const [x, z] of [[-0.86, 1.35], [0.86, 1.35], [-0.86, -1.35], [0.86, -1.35]]) { const w = new THREE.CylinderGeometry(0.3, 0.3, 0.2, 10); w.rotateZ(Math.PI / 2); w.translate(x, 0.24, z); carParts.push(setColor(strip(w), new THREE.Color(0x121110))); }
  }
  const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.45, map: kit.noiseTexture(256, 41, { contrast: 1.6 }), envMapIntensity: 0.6 });
  const carSpots = [[-3.6, -24, 0.4], [4.2, -31, 2.9], [-2.4, -47, -0.25], [3.5, -63, 0.15], [-4.0, -82, 1.8], [2.8, -126, -0.3], [-3.2, -150, 0.2], [4.0, -178, 3.0]];
  const cars = new THREE.InstancedMesh(mergeGeometries(carParts), carMat, carSpots.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  carSpots.forEach(([x, z, a], i) => {
    E.set(0, a, (R() - 0.5) * 0.08); Q.setFromEuler(E);
    M.compose(V.set(x, -0.05, z), Q, S.set(1, 1, 1)); cars.setMatrixAt(i, M);
    const v = 0.5 + R() * 0.6; cars.setColorAt(i, new THREE.Color(v, v * (0.8 + R() * 0.2), v * 0.75));
  });
  W.add(cars);

  // rubble (virtual): heaps along the kerbs, at building bases and right behind the wall base
  const rubbleMat = debD ? new THREE.MeshStandardMaterial({ color: 0xb0a89c, roughness: 0.95, map: debD, normalMap: debN, envMapIntensity: 0.3 })
    : new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 0.95, map: kit.mat.concrete.map, bumpMap: kit.noiseTexture(128, 3), bumpScale: 2, envMapIntensity: 0.3 });
  const rockG = rockGeometry(kit.rng(4), 1);
  const nR = HIGH ? 520 : 260;
  const rubble = new THREE.InstancedMesh(rockG, rubbleMat, nR);
  for (let i = 0; i < nR; i++) {
    let x, z, sc;
    const k = R();
    if (k < 0.18) { const a = (R() - 0.5) * 2.4; x = Math.sin(a) * (11.3 + R() * 1.5); z = 1 - Math.cos(a) * (11.3 + R() * 1.5); sc = 0.06 + R() * 0.2; } // just behind the wall seam
    else if (k < 0.6) { const s = R() < 0.5 ? -1 : 1; x = s * (5.3 + R() * 1.3 + (R() < 0.3 ? 4 : 0)); z = -11 - Math.pow(R(), 1.4) * 170; sc = 0.08 + Math.pow(R(), 2) * 0.55; }
    else if (k < 0.85) { const s = R() < 0.5 ? -1 : 1; x = s * (10.5 + R() * 1.6); z = -11 - R() * 200; sc = 0.15 + Math.pow(R(), 2) * 1.1; }
    else { x = (R() - 0.5) * 11; z = -12 - R() * 140; sc = 0.05 + R() * 0.14; }
    E.set(R() * 6, R() * 6, R() * 6); Q.setFromEuler(E);
    M.compose(V.set(x, sc * 0.2 + (Math.abs(x) > 6 ? 0.12 : 0), z), Q, S.set(sc * (0.8 + R() * 0.6), sc, sc * (0.8 + R() * 0.6)));
    rubble.setMatrixAt(i, M);
    const v = 0.6 + R() * 0.5; rubble.setColorAt(i, new THREE.Color(v, v * 0.97, v * 0.92));
  }
  W.add(rubble);

  // oil-drum fires
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.7, metalness: 0.6, map: kit.noiseTexture(128, 88, { contrast: 1.8 }) });
  const fireSpots = [[-4.2, -19], [8.0, -33], [-8.4, -51], [2.2, -71], [-1.5, -118]];
  const drumG = new THREE.CylinderGeometry(0.29, 0.29, 0.88, 14, 1, true);
  drumG.translate(0, 0.44, 0);
  const drums = stove ? new THREE.InstancedMesh(stove.geometry, stove.material, fireSpots.length) : new THREE.InstancedMesh(drumG, drumMat, fireSpots.length);
  const flames = [];
  const flameGeo = new THREE.PlaneGeometry(1, 1.6); flameGeo.translate(0, 0.8, 0);
  fireSpots.forEach(([x, z], i) => {
    const y0 = Math.abs(x) > 6 ? 0.12 : 0;
    M.compose(V.set(x, y0, z), Q.identity(), S.set(1, 1, 1)); drums.setMatrixAt(i, M);
    const fm = new THREE.ShaderMaterial({ vertexShader: flameVert, fragmentShader: flameFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uSeed: { value: i * 7.3 }, uAmp: { value: 1 }, uScale: { value: 0.75 } } });
    const f = new THREE.Mesh(flameGeo, fm); f.position.set(x, y0 + 0.82, z); f.frustumCulled = false; W.add(f); flames.push(f);
  });
  W.add(drums);

  // dumped rubbish: bin bags, soggy boxes and tyres along the kerbs (instanced scans)
  const junk = [[bagM, 34, 0.9, 1.25], [boxM, 18, 0.8, 1.3], [tyreM, 10, 1.0, 1.0]];
  junk.forEach(([jm, n, s0, s1], ji) => {
    if (!jm) return;
    const im = new THREE.InstancedMesh(jm.geometry, jm.material, n);
    for (let i = 0; i < n; i++) {
      const sd = R() < 0.5 ? -1 : 1;
      const x = sd * (5.6 + R() * (ji === 2 ? 0.6 : 1.6)), z = -12 - Math.pow(R(), 1.3) * 110;
      const sc = s0 + R() * (s1 - s0);
      if (ji === 2) E.set(Math.PI / 2 + (R() - 0.5) * 0.3, R() * 6, 0); else E.set((R() - 0.5) * 0.3, R() * 6, (R() - 0.5) * 0.3);
      Q.setFromEuler(E);
      M.compose(V.set(x, (Math.abs(x) > 6 ? 0.12 : 0) + (ji === 2 ? 0.08 : ji === 1 ? 0.15 * sc : 0), z), Q, S.set(sc, sc, sc)); im.setMatrixAt(i, M);
    }
    W.add(im);
  });

  // steam from street grates and a broken main, wind-blown paper litter (analytic in time)
  const steam = makePuffs([new THREE.Vector3(1.6, 0, -24), new THREE.Vector3(-6.6, 0.12, -41), new THREE.Vector3(4.2, 0, -57), new THREE.Vector3(-2.0, 0, -86)],
    { per: 7, period: 6.5, rise: 0.75, drift: [0.35, 0.05], grow: 3.2, size: 1.3, color: 0x9a8f7c, opacity: 0.32 });
  W.add(steam.points);
  const litter = makeLitter({ count: HIGH ? 90 : 45, box: [-10, 0, -48, 10, 3, -11.8], wind: [1.5, -0.25], lift: 1.6, size: 0.26, seed: 21,
    colors: [0xcfc7b4, 0xa79c86, 0x6b655b, 0xe2dccd, 0x8a7a5a] });
  W.add(litter.mesh);

  // hanging cables across the street (catenaries), merged
  const cableGeos = [];
  for (let i = 0; i < (HIGH ? 30 : 16); i++) {
    const z1 = -13 - Math.pow(R(), 1.2) * 130, z2 = z1 + (R() - 0.5) * 14;
    const y1 = 5 + R() * 9, y2 = 5 + R() * 9, sag = 1 + R() * 3.5;
    const pts = [];
    for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push(new THREE.Vector3(-12 + 24 * u, y1 + (y2 - y1) * u - sag * 4 * u * (1 - u), z1 + (z2 - z1) * u)); }
    if (R() < 0.15) { pts.length = 10; pts.push(pts[9].clone().add(new THREE.Vector3(0.2, -3 - R() * 3, 0))); } // snapped, dangling
    cableGeos.push(strip(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.03 + R() * 0.03, 4, false)));
  }
  W.add(new THREE.Mesh(mergeGeometries(cableGeos), new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 0.7 })));

  // neon blade signs, some letters dead, some stuttering
  const NEONS = [
    { text: 'HOTEL', color: '#7dff5a', x: -10.5, y: 3.6, z: -13.6, h: 4.2, vertical: true, dead: [3], flick: [1] },
    { text: 'NOODLE', color: '#ff9330', x: 10.4, y: 5.0, z: -16.5, h: 4.8, vertical: true, flick: [2, 5] },
    { text: '24H', color: '#ff3d4a', x: -10.6, y: 7.5, z: -27, h: 2.6, vertical: true, dead: [0] },
    { text: 'PHARMA', color: '#5aff8c', x: 10.6, y: 6.0, z: -38, h: 5.2, vertical: true, dead: [4], flick: [0] },
    { text: 'BAR', color: '#ffa040', x: -10.6, y: 4.2, z: -46, h: 2.8, vertical: true, flick: [1] },
    { text: 'LIQUOR', color: '#ff5a3a', x: 10.6, y: 7.0, z: -60, h: 5.0, vertical: true, dead: [2] },
    { text: 'OPEN', color: '#9cff5a', x: -10.8, y: 3.4, z: -72, h: 3.2, vertical: true, flick: [0, 3] },
    { text: 'PAWN', color: '#ff9a3a', x: 10.8, y: 9.0, z: -88, h: 3.6, vertical: true },
  ];
  const neonMeshes = [];
  NEONS.forEach((n, i) => {
    const tex = neonTexture(kit, n.text, n.color, n, 'steady');
    const asp = tex.image.width / tex.image.height;
    const geo = new THREE.PlaneGeometry(n.h * asp, n.h);
    const m1 = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    m1.color.setScalar(2.2);
    const s1 = new THREE.Mesh(geo, m1); s1.position.set(n.x, n.y, n.z); W.add(s1);
    let s2 = null;
    if (n.flick && n.flick.length) {
      const m2 = new THREE.MeshBasicMaterial({ map: neonTexture(kit, n.text, n.color, n, 'flick'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      s2 = new THREE.Mesh(geo, m2); s2.position.set(n.x, n.y, n.z + 0.02); W.add(s2);
    }
    // bracket to the facade
    const br = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(Math.abs(n.x) - 12.2) + 0.3, 0.08, 0.08), metalMat);
    br.position.set((n.x + Math.sign(n.x) * 12.2) / 2, n.y + n.h * 0.45, n.z); W.add(br);
    neonMeshes.push({ m1, s2, seed: i * 3.1 + 1, base: 2.2 });
    lampPos.push(n.x, n.y, n.z + 0.4); const c = new THREE.Color(n.color); glowCol.push(c.r * 0.7, c.g * 0.7, c.b * 0.7);
  });
  fireSpots.forEach(([x, z]) => { lampPos.push(x, 1.3, z); glowCol.push(1, 0.42, 0.12); });
  const glows = glowPoints(lampPos, glowCol, 3.2, 0.55);
  W.add(glows);

  // smog banks and drifting ash (positions are analytic in time)
  const nSmog = HIGH ? 150 : 70, nAsh = HIGH ? 1800 : 900;
  const smogBase = new Float32Array(nSmog * 4);
  for (let i = 0; i < nSmog; i++) smogBase.set([(R() - 0.5) * 30, 1 + R() * 9, -14 - Math.pow(R(), 1.3) * 160, R() * 100], i * 4);
  const smogPos = new Float32Array(nSmog * 3), smogCol = new Float32Array(nSmog * 3);
  for (let i = 0; i < nSmog; i++) { const v = 0.65 + R() * 0.35; smogCol.set([0.42 * v, 0.38 * v, 0.27 * v], i * 3); }
  const smogG = new THREE.BufferGeometry(); smogG.setAttribute('position', new THREE.BufferAttribute(smogPos, 3)); smogG.setAttribute('color', new THREE.BufferAttribute(smogCol, 3));
  const smog = new THREE.Points(smogG, new THREE.PointsMaterial({ size: 26, map: softDot(kit, 'rgba(255,255,255,0.5)'), vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false, sizeAttenuation: true, fog: true }));
  smog.frustumCulled = false; W.add(smog);
  const ashBase = new Float32Array(nAsh * 4);
  for (let i = 0; i < nAsh; i++) ashBase.set([(R() - 0.5) * 28, R() * 18, -11 - R() * 70, R() * 100], i * 4);
  const ashPos = new Float32Array(nAsh * 3);
  const ashG = new THREE.BufferGeometry(); ashG.setAttribute('position', new THREE.BufferAttribute(ashPos, 3));
  const ash = new THREE.Points(ashG, new THREE.PointsMaterial({ size: 0.06, color: 0x9a9080, transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true, fog: true }));
  ash.frustumCulled = false; W.add(ash);

  // ---------- the crowd ----------
  const MAXN = HIGH ? 400 : 200;
  const FILM_N = HIGH ? 300 : 150;
  const uTime = { value: 0 };
  const figGeo = figureGeometry();
  const animAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 4), 4);
  const fadeAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAXN).fill(1), 1);
  fadeAttr.setUsage(THREE.DynamicDrawUsage);
  figGeo.setAttribute('aAnim', animAttr); figGeo.setAttribute('aFade', fadeAttr);
  const crowd = new THREE.InstancedMesh(figGeo, crowdMaterial(uTime), MAXN);
  crowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  crowd.frustumCulled = false;
  W.add(crowd);
  const people = [];
  const COATS = [0x4b4740, 0x3a342d, 0x5a4a36, 0x3f4436, 0x2e3035, 0x4d3a2c, 0x56524a, 0x2b2622, 0x5d5140, 0x37403f, 0x6a5a44, 0x433027];
  let crowdSeed = -1;
  function buildCrowd(seed) {
    crowdSeed = seed;
    const r = kit.rng(seed);
    people.length = 0;
    const col = new THREE.Color();
    for (let i = 0; i < MAXN; i++) {
      const k = r();
      const p = { type: 'walk', x: 0, z: 0, dir: 1, v: 0, head: 0, sc: 0.9 + r() * 0.16 + (r() < 0.1 ? -0.1 : 0) };
      const omega = 3.7 + r() * 1.5;
      let walk = 0.75 + r() * 0.3;
      const hunch = 0.12 + r() * 0.32;
      if (k < 0.1) { // huddled around a fire
        const f = fireSpots[Math.floor(r() * 4)];
        const a = r() * Math.PI * 2, rad = 0.9 + r() * 0.7;
        p.type = 'stand'; p.x = f[0] + Math.cos(a) * rad; p.z = f[1] + Math.sin(a) * rad;
        p.head = Math.atan2(f[0] - p.x, f[1] - p.z); walk = 0;
      } else if (k < 0.2) { // standing still, staring
        p.type = 'stand'; p.x = (r() - 0.5) * 20; p.z = -14 - Math.pow(r(), 1.3) * 120; p.head = (r() - 0.5) * 6.28; walk = 0;
      } else if (k < 0.32) { // crossing the street
        p.type = 'cross'; p.dir = r() < 0.5 ? -1 : 1; p.x = (r() - 0.5) * 30; p.z = -14 - r() * 70;
        if (p.z < -92 && p.z > -110) p.z = -85;
        p.v = omega * 0.17 * walk; p.head = p.dir * Math.PI / 2;
      } else { // along the street, toward or away from the wall
        p.dir = r() < 0.55 ? -1 : 1;
        p.x = (r() - 0.5) * 19; p.v = omega * 0.17 * walk;
        const z = -14 - Math.pow(r(), 1.25) * 140;
        // walkers coming toward camera start far enough back not to reach the wall during the film
        p.z = p.dir > 0 ? Math.min(z, -16 - p.v * 36) : Math.min(z, -16.6);
        p.head = (p.dir > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.25;
      }
      p.wob = r() * 6.28;
      animAttr.setXYZW(i, r() * 6.28, walk, hunch, omega);
      col.setHex(COATS[Math.floor(r() * COATS.length)]).multiplyScalar(0.7 + r() * 0.6);
      crowd.setColorAt(i, col);
      people.push(p);
    }
    animAttr.needsUpdate = true; crowd.instanceColor.needsUpdate = true;
  }
  buildCrowd(FILM_SEED);
  const ZN = -14, ZF = -160, ZSPAN = ZN - ZF;
  const me = crowd.instanceMatrix.array;
  function updateCrowd(t, count) {
    for (let i = 0; i < count; i++) {
      const p = people[i];
      let x = p.x, z = p.z, fade = 1;
      if (p.type === 'walk') {
        z = p.z + p.dir * p.v * t; z = ZF + (((z - ZF) % ZSPAN) + ZSPAN) % ZSPAN;
        x += Math.sin(t * 0.21 + p.wob) * 0.35;
        fade = Math.min(1, (ZN - z) / 2.5, (z - ZF) / 8);
        if (x > 5.4 || x < -5.4) { /* on the sidewalk */ }
      } else if (p.type === 'cross') {
        x = p.x + p.dir * p.v * t; x = -16 + (((x + 16) % 32) + 32) % 32;
        fade = Math.min(1, (12.3 - Math.abs(x)) / 0.5);
      }
      const y = Math.abs(x) > 6 ? 0.12 : 0;
      const a = p.head + (p.type === 'stand' ? Math.sin(t * 0.13 + p.wob) * 0.25 : Math.sin(t * 0.35 + p.wob) * 0.05);
      const c = Math.cos(a) * p.sc, s = Math.sin(a) * p.sc, o = i * 16;
      me[o] = c; me[o + 1] = 0; me[o + 2] = -s; me[o + 3] = 0;
      me[o + 4] = 0; me[o + 5] = p.sc; me[o + 6] = 0; me[o + 7] = 0;
      me[o + 8] = s; me[o + 9] = 0; me[o + 10] = c; me[o + 11] = 0;
      me[o + 12] = x; me[o + 13] = y; me[o + 14] = z; me[o + 15] = 1;
      fadeAttr.array[i] = Math.max(0, fade);
    }
    crowd.instanceMatrix.needsUpdate = true; fadeAttr.needsUpdate = true;
  }

  // ---------- LED spill: dirty sodium orange ----------
  vol.setSpill(0xd08a4c, 34);

  // ================================================================ physical stage
  const physAsphalt = new THREE.MeshStandardMaterial({ map: asD || asphalt.map, normalMap: asN, roughnessMap: asphalt.rough, roughness: 1, color: asD ? 0x7a756c : 0x9a948a, metalness: 0, envMap: W.environment || null, envMapIntensity: 0.7 });
  const rp = kit.rng(66);
  const patchG = new THREE.ShapeGeometry(arcPatchShape(-10.6, 10.6, 1.3, 0.5, rp), 1);
  patchG.rotateX(-Math.PI / 2); patchG.translate(0, 0.006, 0);
  const patch = new THREE.Mesh(uvFromXZ(patchG, 12), physAsphalt); patch.receiveShadow = true; group.add(patch);
  const physPave = new THREE.MeshStandardMaterial({ map: pave, roughness: 0.92, roughnessMap: kit.noiseTexture(256, 5), color: 0x8c8476, envMap: W.environment || null, envMapIntensity: 0.4 });
  for (const s of [-1, 1]) {
    const shp = s > 0 ? arcPatchShape(6.0, 11, 2.7, 0, rp) : arcPatchShape(-11, -6.0, 2.7, 0, rp);
    const g = new THREE.ExtrudeGeometry(shp, { depth: 0.12, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(uvFromXZ(g, 6), physPave); m.receiveShadow = true; group.add(m);
  }

  // physical rubble, bricks and trash, concentrated at the floor-to-wall seam and along the kerbs
  const physRubbleMat = new THREE.MeshStandardMaterial({ color: debD ? 0xb0a89c : 0x8c867c, roughness: 0.95, map: debD || kit.mat.concrete.map, normalMap: debN, bumpMap: debD ? null : kit.noiseTexture(128, 13), bumpScale: 1.5, envMap: W.environment || null, envMapIntensity: 0.3 });
  const nPR = HIGH ? 150 : 90;
  const pr = new THREE.InstancedMesh(rockGeometry(kit.rng(9), 1), physRubbleMat, nPR);
  let iPR = 0;
  for (let i = 0; i < nPR * 2 && iPR < nPR; i++) {
    let x, z, sc; const k = rp();
    if (k < 0.55) { const a = (rp() - 0.5) * 2.35; const rr = 10.95 - rp() * 1.3; x = Math.sin(a) * rr; z = 1 - Math.cos(a) * rr; sc = 0.05 + Math.pow(rp(), 2) * 0.32; }
    else if (k < 0.85) { const s = rp() < 0.5 ? -1 : 1; x = s * (5.75 - rp() * 0.9); z = -2.6 - rp() * 6; sc = 0.04 + Math.pow(rp(), 2) * 0.2; }
    else { x = (rp() - 0.5) * 10; z = -2 - rp() * 7; sc = 0.03 + rp() * 0.07; }
    if (Math.hypot(x, z - 1) > 10.94) continue;
    E.set(rp() * 6, rp() * 6, rp() * 6); Q.setFromEuler(E);
    M.compose(V.set(x, sc * 0.25 + (Math.abs(x) > 6.05 && z < -2.7 ? 0.12 : 0), z), Q, S.set(sc * (0.8 + rp() * 0.6), sc, sc * (0.8 + rp() * 0.6)));
    pr.setMatrixAt(iPR, M);
    const v = 0.65 + rp() * 0.45; pr.setColorAt(iPR, new THREE.Color(v, v * 0.96, v * 0.9));
    iPR++;
  }
  pr.count = iPR;
  group.add(pr);
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x5a3a2e, roughness: 0.92 });
  const nB = 24;
  const bricks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.215, 0.065, 0.1025), brickMat, nB);
  for (let i = 0; i < nB; i++) {
    const cl = i < 10 ? [-1.8, -8.4] : [3.0, -8.6];
    const x = cl[0] + (rp() - 0.5) * 2.4, z = cl[1] + (rp() - 0.5) * 1.6;
    E.set((rp() - 0.5) * 0.6, rp() * 6, (rp() - 0.5) * 0.6); Q.setFromEuler(E);
    M.compose(V.set(x, 0.035 + rp() * 0.06, z), Q, S.set(1, 1, 1)); bricks.setMatrixAt(i, M);
    const v = 0.6 + rp() * 0.5; bricks.setColorAt(i, new THREE.Color(v, v * 0.9, v * 0.85));
  }
  group.add(bricks);
  // a broken concrete slab leaning on rubble, a tyre, and a fallen street sign
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.9), physRubbleMat);
  slab.position.set(-5.0, 0.28, -6.9); slab.rotation.set(0.1, 0.5, 0.32); group.add(slab);
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.1, 10, 24), new THREE.MeshStandardMaterial({ color: 0x161514, roughness: 0.88 }));
  tyre.position.set(2.4, 0.1, -4.4); tyre.rotation.x = -Math.PI / 2 + 0.08;
  if (tyreG) { const ty = tyreG.scene; ty.position.set(2.4, 0.085, -4.4); ty.rotation.set(-Math.PI / 2 + 0.08, 0, 0.4); group.add(ty); } else group.add(tyre);
  // real bin bags and a split box dumped against the kerb (they match the virtual ones)
  if (bagG) for (const [x, z, r, sc] of [[-5.3, -3.6, 0.4, 1.05], [-5.8, -4.3, 2.1, 0.92], [-4.9, -4.5, 4.0, 0.8], [5.4, -6.2, 1.2, 1.0]]) {
    const b = (x === -5.3 ? bagG : { scene: bagG.scene.clone() }).scene; b.position.set(x, 0, z); b.rotation.y = r; b.scale.setScalar(sc); b.traverse((o) => { if (o.isMesh) o.castShadow = true; }); group.add(b);
  }
  if (boxG) for (const [x, z, r] of [[-4.6, -3.9, 0.6], [5.9, -5.5, 2.3]]) { const b = boxG.scene.clone(); b.position.set(x, 0.17, z); b.rotation.set(0.05, r, 0.12); group.add(b); }
  const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 8), metalMat);
  signPole.position.set(7.4, 0.17, -4.0); signPole.rotation.set(0, 0.4, Math.PI / 2 - 0.06); group.add(signPole);

  // practical fire in a drum (real, with a real light)
  const DX = -3.9, DZ = -7.1;
  const rustTex = kit.canvasTexture(256, 256, (c, w, h) => {
    const r = kit.rng(12); c.fillStyle = '#4a2a1a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { const v = r(); c.fillStyle = v < 0.5 ? `rgba(110,52,24,${r() * 0.5})` : `rgba(20,14,10,${r() * 0.5})`; c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 4); }
    for (let i = 0; i < 40; i++) { const x = r() * w; const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(15,10,8,0.7)'); g.addColorStop(0.4 + r() * 0.5, 'rgba(15,10,8,0)'); c.fillStyle = g; c.fillRect(x, 0, 2 + r() * 8, h); }
    c.fillStyle = 'rgba(8,6,5,0.85)'; c.fillRect(0, 0, w, 18);
  });
  rustTex.wrapS = THREE.RepeatWrapping;
  const pDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.45, map: rustTex, side: THREE.DoubleSide }));
  pDrum.position.set(DX, 0.44, DZ);
  if (stoveG) { const st = stoveG.scene; st.position.set(DX, 0, DZ); st.rotation.y = 0.7; st.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); } }); group.add(st); }
  else {
    group.add(pDrum);
    for (const y of [0.3, 0.6]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.012, 6, 28), pDrum.material); ring.rotation.x = Math.PI / 2; ring.position.set(DX, y, DZ); group.add(ring); }
  }
  const pFlameMat = new THREE.ShaderMaterial({ vertexShader: flameVert, fragmentShader: flameFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uSeed: { value: 3.7 }, uAmp: { value: 0 }, uScale: { value: 0.7 } } });
  const pFlame = new THREE.Mesh(flameGeo, pFlameMat); pFlame.position.set(DX, 0.85, DZ); pFlame.frustumCulled = false; group.add(pFlame);
  const pFire = new THREE.PointLight(0xff7a2e, 0, 7, 2); pFire.position.set(DX, 1.35, DZ); group.add(pFire);
  // green "neon" lamp off camera left, matching the virtual HOTEL sign
  const pGreen = new THREE.PointLight(0x86ff70, 0, 12, 1.6); pGreen.position.set(-8.6, 3.6, -5.2); group.add(pGreen);

  // stand-ins: mannequins in long worn coats
  function mannequin(coatHex, opts = {}) {
    const g = new THREE.Group();
    const fabTex = kit.noiseTexture(128, 31, { scale: 2, contrast: 0.5 }); fabTex.repeat.set(3, 3);
    const fabric = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 1, map: fabTex, envMap: W.environment || null, envMapIntensity: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x23211f, roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: 0x6e6a66, roughness: 0.5 }); // grey mannequin shell
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.72, 10), dark); leg.position.set(s * 0.1, 0.38, 0); g.add(leg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.28), dark); shoe.position.set(s * 0.1, 0.04, 0.05); g.add(shoe);
    }
    const up = new THREE.Group(); up.position.y = 0.95; up.rotation.x = opts.hunch ?? 0.18; g.add(up);
    const prof = [[0.0, -0.4], [0.28, -0.4], [0.27, -0.2], [0.25, 0.05], [0.22, 0.3], [0.245, 0.48], [0.22, 0.58], [0.12, 0.62], [0.075, 0.66], [0.0, 0.66]].map(([r, y]) => new THREE.Vector2(r, y));
    const coat = new THREE.Mesh(new THREE.LatheGeometry(prof, 20), fabric); coat.scale.z = 0.78; up.add(coat);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.045, 8, 16), fabric); collar.rotation.x = Math.PI / 2; collar.position.y = 0.63; up.add(collar);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 14), skin); head.scale.set(0.92, 1.18, 1); head.position.set(0, 0.79, 0.04); up.add(head);
    if (opts.hat) { const hat = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: opts.hat, roughness: 1 })); hat.position.set(0, 0.82, 0.035); up.add(hat); }
    for (const s of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), fabric); pad.scale.set(1.1, 0.8, 1); pad.position.set(s * 0.21, 0.52, 0); up.add(pad);
      const arm = new THREE.Group(); arm.position.set(s * 0.255, 0.52, 0); arm.rotation.set(-(opts.armsFwd ?? 0.2), 0, s * (opts.armsFwd ? 0.04 : 0.02)); up.add(arm);
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, opts.armsFwd ? 0.62 : 0.52, 10), fabric); sl.position.y = opts.armsFwd ? -0.3 : -0.25; arm.add(sl);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), skin); hand.position.y = -0.64; if (opts.armsFwd) arm.add(hand);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  const m1 = mannequin(0x4a4234, { hat: 0x23201c }); m1.position.set(-1.7, 0, -5.2); m1.rotation.y = 0.3; group.add(m1);
  const m2 = mannequin(0x3a3d35, { hunch: 0.3 }); m2.position.set(0.9, 0, -7.4); m2.rotation.y = Math.PI - 0.15; group.add(m2);
  const m3 = mannequin(0x5a4836, { hunch: 0.24, armsFwd: 0.85 }); group.add(m3);
  m3.position.set(DX + 0.72, 0, DZ + 0.4); m3.rotation.y = Math.atan2(DX - m3.position.x, DZ - m3.position.z);
  // tape marks at their feet
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xff4fa0, roughness: 0.6, emissive: 0x401028, emissiveIntensity: 0.4 });
  for (const m of [m1, m2]) for (const r of [0, Math.PI / 2]) {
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
    const g = c.createLinearGradient(0, 0, 0, 180); g.addColorStop(0, '#2a2526'); g.addColorStop(0.55, '#8a7a52'); g.addColorStop(1, '#3a3630'); c.fillStyle = g; c.fillRect(0, 0, 320, 180);
    c.fillStyle = '#5c5448'; c.fillRect(150, 40, 22, 80);
    for (let i = 0; i < 9; i++) { const h = 40 + tr() * 90; const w = 18 + tr() * 22; const x = i * (140 / 9); c.fillStyle = `rgb(${50 - i * 3},${46 - i * 3},${40 - i * 3})`; c.fillRect(140 - x - w, 120 - h + i * 4, w, h + 60); c.fillRect(180 + x, 120 - h + i * 4, w, h + 60); }
    c.fillStyle = '#2a2824'; c.beginPath(); c.moveTo(0, 180); c.lineTo(150, 118); c.lineTo(172, 118); c.lineTo(320, 180); c.fill();
    for (let i = 0; i < 40; i++) { const y = 125 + tr() * 50; const s = (y - 110) / 70; c.fillStyle = '#141210'; c.fillRect(40 + tr() * 240, y - 16 * s, 4 * s, 16 * s); }
    c.fillStyle = '#7dff5a'; c.fillRect(70, 70, 6, 22); c.fillStyle = '#ff9330'; c.fillRect(240, 60, 6, 26);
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
    c.fillStyle = '#e8c547'; c.font = '600 26px "IBM Plex Mono", monospace'; c.textBaseline = 'middle';
    c.fillText('SCENE GEN', 24, 27);
    c.fillStyle = '#8b939b'; c.font = '400 22px "IBM Plex Mono", monospace';
    c.fillText(`backdrop + crowd · diffusion model · seed ${seed}`, 196, 27);
    c.fillStyle = '#8b939b'; c.font = '500 20px "IBM Plex Mono", monospace'; c.textBaseline = 'alphabetic';
    c.fillText('PROMPT', 24, 96);
    const prompt = `derelict city street at dusk, smog, crowd of ${count} slow walkers, broken neon, burnt-out cars, oil-drum fires, cinematic, 35mm`;
    c.fillStyle = '#eef0ea'; c.font = '400 27px "IBM Plex Mono", monospace';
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
    c.fillStyle = '#8b939b'; c.font = '500 20px "IBM Plex Mono", monospace';
    c.fillText(prog >= 1 ? 'DONE · streaming to LED volume' : 'GENERATING', 24, 372);
    c.fillText(`step ${String(st).padStart(2, '0')}/${steps}  ${Math.round(prog * 100)}%`, 760, 372);
    c.fillStyle = '#1d2228'; c.fillRect(24, 392, SW - 48, 26);
    c.fillStyle = prog >= 1 ? '#7fdc6a' : '#e8c547'; c.fillRect(24, 392, (SW - 48) * prog, 26);
    c.fillStyle = '#5d656d'; c.font = '400 20px "IBM Plex Mono", monospace';
    c.fillText(`crowd agents ${count}  ·  plate 8K  ·  GPU node: render-02`, 24, 462);
    c.fillText('take 3 · v12 · iteration time ~4 min', 24, 498);
    c.fillStyle = '#e8c547'; c.fillRect(24, 530, 10, 10); c.fillStyle = '#5d656d'; c.fillText('power draw logged for footprint report', 44, 541);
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
  const smogA = smogG.attributes.position, ashA = ashG.attributes.position;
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
      const fire = (s) => 0.72 + 0.14 * Math.sin(T * 11.3 + s) + 0.09 * Math.sin(T * 23.1 + s * 2.1) + 0.06 * Math.sin(T * 4.7 + s * 0.7);
      // physical practicals follow the reveal (they are switched on with the scene)
      const on = kit.smooth(0.15, 0.7, state.reveal);
      pFlameMat.uniforms.uTime.value = T; pFlameMat.uniforms.uAmp.value = on;
      pFire.intensity = 5.5 * on * fire(1.3);
      const g0 = NEONS[0];
      const neonFlick = (seed) => { const burst = Math.sin(T * 0.6 + seed * 2.3) > 0.55; return burst ? (hash1(Math.floor(T * 15) + seed * 91) > 0.45 ? 1 : 0.08) : 1; };
      pGreen.intensity = 9 * on * (0.85 + 0.15 * neonFlick(neonMeshes[0].seed)); void g0;
      drawScreen(Math.min(1, rv), seed, count);
      for (const [m, base] of physEnv) m.envMapIntensity = base * rv;

      if (vol.reveal <= 0.001 && !state.active) return;
      uTime.value = t;
      skyMat.uniforms.uTime.value = T;
      steam.update(T); litter.update(T);
      updateCrowd(t, count);
      fireL.intensity = 30 * fire(0.4);
      neonL.intensity = 26 * (0.8 + 0.2 * neonFlick(neonMeshes[0].seed));
      flames.forEach((f, i) => { f.material.uniforms.uTime.value = T; f.material.uniforms.uAmp.value = fire(i * 1.7); });
      neonMeshes.forEach((n) => {
        const f = neonFlick(n.seed);
        n.m1.color.setScalar(n.base * (0.92 + 0.08 * Math.sin(T * 50 + n.seed)));
        if (n.s2) n.s2.material.color.setScalar(2.4 * (hash1(Math.floor(T * 9) + n.seed * 17) > 0.35 ? 1 : 0.05) * f);
      });
      for (let i = 0; i < nSmog; i++) {
        const o = i * 4;
        let x = smogBase[o] + T * 0.35 + Math.sin(T * 0.05 + smogBase[o + 3]) * 2;
        x = -15 + (((x + 15) % 30) + 30) % 30;
        smogA.array[i * 3] = x; smogA.array[i * 3 + 1] = smogBase[o + 1] + Math.sin(T * 0.07 + smogBase[o + 3]) * 0.6; smogA.array[i * 3 + 2] = smogBase[o + 2];
      }
      smogA.needsUpdate = true;
      for (let i = 0; i < nAsh; i++) {
        const o = i * 4, ph = ashBase[o + 3];
        let y = ashBase[o + 1] - T * (0.25 + (ph % 1) * 0.25); y = ((y % 18) + 18) % 18;
        let x = ashBase[o] + T * 0.4 + Math.sin(T * 0.8 + ph) * 0.4; x = -14 + (((x + 14) % 28) + 28) % 28;
        ashA.array[i * 3] = x; ashA.array[i * 3 + 1] = y; ashA.array[i * 3 + 2] = ashBase[o + 2] + Math.cos(T * 0.6 + ph) * 0.3;
      }
      ashA.needsUpdate = true;
    },
    dispose() {},
  };
}
