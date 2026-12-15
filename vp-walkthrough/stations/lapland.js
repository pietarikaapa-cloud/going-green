// Stage 01: Northern Lapland in winter (kaamos blue hour, aurora, tykky spruces).
import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadTexture, loadGLTF } from '../js/assets.js';
import { makeDrift, makePuffs } from './fx/particles.js';

// sourced CC0 assets (Poly Haven): see assets/CREDITS.md
const TX = (id, kind, repeat) => loadTexture(`assets/textures/${id}/${id}_${kind}_1k.jpg`, { srgb: kind === 'diff', repeat }).catch(() => null);

export const meta = {
  id: 'lapland', number: 1,
  title: 'Northern Lapland',
  subtitle: 'A polar-night location without flying the unit',
  summary: 'The bare stage becomes Finnish Lapland during kaamos, the polar night: snow-loaded spruces, distant fells and an aurora over a frozen lake. Real snow dressing and trees in front blend into the virtual snowfield on the LED wall.',
  benefits: [
    'Cast and crew stay near home: no flights to the Arctic for the main unit. In the Sustainable Production Alliance’s 2021 study, air travel was one of the largest sources of emissions on big films, after fuel.',
    'The wall still needs real images of the place. On a real production a small team usually travels to film plates or scan the location, or the images come from a library made the same way, so some travel remains. The saving applies only to the scenes the stage replaces.',
    'No diesel generators running in sub-zero cold to power lights, heaters and base camp on location.',
    'The blue hour lasts all day on the wall, so there is no waiting for weather, daylight or an aurora.',
    'The environment is a reusable digital asset for reshoots, sequels or other productions.',
  ],
  tools: ['LED volume (wall + ceiling)', 'Real-time engine scene', 'Camera tracking system', 'Render PCs', 'AI-assisted terrain and texture generation'],
  sources: ['Sustainable Production Alliance (2021) Close Up: Carbon Emissions of Film and Television Production. Fuel and air travel were the largest sources for tentpole films. greenproductionguide.com'],
  walkLimitZ: -2,
  hotspots: [
    { id: 'aurora', label: 'Aurora borealis', kind: 'virtual', pos: [-1.5, 6.9, -4.5],
      text: 'An animated aurora in the real-time scene. It also runs on the LED ceiling, so its green light falls on the actors and props.' },
    { id: 'kota', label: 'Kota hut and fells', kind: 'virtual', pos: [-3.6, 1.7, -9.2],
      text: 'The kota, the fells and the frozen lake exist only in the virtual scene, redrawn from the tracked camera’s point of view.' },
    { id: 'fells-ai', label: 'Fell terrain', kind: 'ai', pos: [4.5, 2.6, -8.8],
      text: 'On a real stage, the distant fell heightmap and snow textures might start as a generative-AI draft that an artist then refines. Quick, but AI use costs energy too.' },
    { id: 'berm', label: 'Snow berm', kind: 'physical', pos: [1.2, 0.35, -8.6],
      text: 'Snow dressing on the floor (on a real stage, paper or cellulose snow). It hides the base of the wall and blends into the virtual snowfield: the floor-to-wall seam.' },
    { id: 'spruce', label: 'Snow-loaded spruces', kind: 'physical', pos: [-6.2, 2.4, -5.9],
      text: 'Physical tykky spruces the actors can touch. Foreground props sell the depth; reusable dressing can be stored and used again.' },
    { id: 'sled', label: 'Kicksled', kind: 'physical', pos: [2.6, 0.9, -5.2],
      text: 'A real wooden kicksled on the snow dressing. Hero props that actors handle are usually physical, lit by the wall.' },
    { id: 'camera', label: 'Tracked camera', kind: 'tech', pos: [4.6, 1.75, 3.2],
      text: 'Markers on the camera tell the engine where it is, so the wall’s perspective follows it. That needs render PCs running all shoot.' },
  ],
  film: {
    duration: 26,
    shots: [
      { t: 0, pos: [0, 1.7, 8.5], look: [0, 2.6, -8] },
      { t: 7.3, pos: [-0.8, 1.65, 4.6], look: [0, 2.9, -9] },
      { t: 13.8, pos: [0.9, 0.95, 0.4], look: [1.4, 0.55, -9.5] },
      { t: 20.3, pos: [2.9, 1.05, -1.3], look: [-2.4, 1.3, -9] },
      { t: 26, pos: [2.2, 1.35, -1.9], look: [-4.8, 3.4, -10] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 2.2, v: 0 }, { t: 8.6, v: 1 }],
    captions: [
      { t: 1.2, d: 5.4, text: 'Stage one starts as a bare volume: black LED modules, a concrete floor and an empty space to perform in.' },
      { t: 7.2, d: 5.8, text: 'Then the wall comes up on northern Lapland in kaamos, the weeks of polar night when the sun stays below the horizon.' },
      { t: 13.4, d: 5.8, text: 'A real stage would still send a small team north to film or scan the place, but the full unit stays at home.' },
      { t: 19.6, d: 5.8, text: 'The cold, the dark and the waiting for light are left behind, though the wall and its computers draw power of their own.' },
    ],
  },
};

// ---------------------------------------------------------------------------
const NZ = new ImprovedNoise();
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const WALL_R = 11, WALL_CZ = 1; // LED wall arc: radius 11 around (0, 1)

// physical snow dressing height (bay-local)
function drift(x, z) { return 0.07 * NZ.noise(x * 0.33, z * 0.33, 1.3) + 0.03 * NZ.noise(x * 1.2, z * 1.2, 4.2); }
function snowEdgeR(a) { return 2.3 + 0.9 * (NZ.noise(a * 2.4, 0.5, 7.7) + 0.5) + 2.2 * Math.pow(Math.abs(a) / 1.35, 2); }
function snowH(x, z) {
  const r = Math.hypot(x, z - WALL_CZ), a = Math.atan2(x, -(z - WALL_CZ));
  const side = sm(1.38, 1.18, Math.abs(a));
  const berm = 0.27 * sm(5.0, 10.9, r) * (0.55 + 0.45 * side);
  const e = sm(snowEdgeR(a), snowEdgeR(a) + 1.5, r);
  return (0.06 + berm + drift(x, z)) * e;
}
// virtual ground: continues the berm level at the wall, then opens into the landscape
const LAKE = { x: 22, z: -125, rx: 105, rz: 42 };
const FELLS = [
  [-950, -1450, 175, 620], [-260, -1850, 125, 720], [620, -1550, 205, 640], [1350, -1050, 150, 520],
  [-1650, -900, 140, 600], [250, -950, 55, 330], [-480, -800, 40, 260], [1900, -1700, 230, 800], [-2200, -1900, 210, 900],
];
function lakeMask(x, z) { const q = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz); return sm(1.08, 0.9, q); }
function worldH(x, z) {
  const d = Math.hypot(x, z - WALL_CZ);
  let h = 0.36 + drift(x, z) * (1 - sm(20, 60, d) * 0.5);
  h += (1.6 * NZ.noise(x * 0.018, z * 0.018, 2.1) + 0.5 * NZ.noise(x * 0.07, z * 0.07, 5.5)) * sm(14, 70, d);
  let f = 0;
  for (const [fx, fz, fh, fr] of FELLS) { const dx = x - fx, dz = z - fz; f += fh * Math.exp(-(dx * dx + dz * dz) / (fr * fr)); }
  f += 30 * NZ.noise(x * 0.0025, z * 0.0025, 9.1) + 8 * NZ.noise(x * 0.012, z * 0.012, 3.3);
  h += Math.max(0, f) * sm(220, 650, d);
  h = THREE.MathUtils.lerp(h, -0.6, lakeMask(x, z));
  return h;
}

// GLSL helpers
const GLSL_NOISE = /* glsl */`
  float lpH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float lpN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(lpH(i), lpH(i + vec2(1.0, 0.0)), f.x), mix(lpH(i + vec2(0.0, 1.0)), lpH(i + vec2(1.0, 1.0)), f.x), f.y); }
`;

// physical dressing appears with the reveal: snow "settles" from the wall outward
function addDissolve(material, uniforms, { spark = 0 } = {}) {
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uRev = uniforms.uRev; sh.uniforms.uOrg = uniforms.uOrg; sh.uniforms.uSpark = uniforms.uSpark;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDWP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 dwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          dwp = instanceMatrix * dwp;
        #endif
        vDWP = (modelMatrix * dwp).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDWP; uniform float uRev; uniform vec3 uOrg; uniform float uSpark;
        ${GLSL_NOISE}`)
      .replace('void main() {', `void main() {
        vec2 lp = vDWP.xz - uOrg.xz;
        float rr = length(lp - vec2(0.0, ${WALL_CZ.toFixed(1)}));
        float dw = clamp((${WALL_R.toFixed(1)} - rr) / 8.0, 0.0, 1.0);
        float th = dw * 0.5 + (lpN(lp * 1.6) * 0.7 + lpN(lp * 7.0) * 0.3) * 0.45 + vDWP.y * 0.02;
        if (th > uRev * 1.12 - 0.03) discard;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${spark ? `{ vec3 sc = floor(vDWP * 95.0);
          float hs = fract(sin(dot(sc, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float vw = fract(hs * 31.0 + dot(normalize(cameraPosition - vDWP), vec3(4.1, 2.7, 3.3)) * 1.5);
          totalEmissiveRadiance += vec3(0.75, 0.88, 1.0) * step(0.9975, hs) * smoothstep(0.82, 1.0, vw) * uSpark; }` : ''}`);
  };
  material.customProgramCacheKey = () => 'lapland-dissolve-' + spark;
  return material;
}

// tykky spruce: stacked, noise-displaced snow lumps; dark needles show on the undersides
function tykkyGeometry(seed, { segW = 12, segH = 8, lumps = 8, trunk = true } = {}) {
  const r = (() => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const parts = [];
  const snow = new THREE.Color(0.9, 0.93, 1.0), needle = new THREE.Color(0.035, 0.065, 0.05), bark = new THREE.Color(0.08, 0.06, 0.045);
  const lean = (r() - 0.5) * 0.06;
  for (let i = 0; i < lumps; i++) {
    const t = i / (lumps - 1);
    const y = 0.1 + 0.8 * Math.pow(t, 0.95);
    const rad = (0.165 * Math.pow(1 - 0.68 * t, 1.15)) * (0.8 + 0.4 * r());
    const g = new THREE.SphereGeometry(1, segW, segH);
    const p = g.attributes.position;
    const ox = (r() - 0.5) * 0.06 + lean * t, oz = (r() - 0.5) * 0.06;
    const sy = Math.max(rad * (0.7 + 0.35 * r()), 0.8 / (lumps - 1) * (0.85 + 0.3 * r())) + 0.01;
    const s0 = seed * 0.37 + i * 3.1;
    for (let k = 0; k < p.count; k++) {
      let x = p.getX(k), yy = p.getY(k), z = p.getZ(k);
      const n = NZ.noise(x * 1.8 + s0, yy * 1.8, z * 1.8 - s0) * 0.55 + NZ.noise(x * 4.5 - s0, yy * 4.5, z * 4.5) * 0.18;
      const top = yy > 0 ? 1 - yy * 0.25 : 1 + yy * 0.18; // flatter undersides, rounded caps
      const s = (1 + n) * top;
      p.setXYZ(k, x * rad * s + ox, yy * sy * (1 + n * 0.6) + y, z * rad * s + oz);
    }
    g.computeVertexNormals();
    const nr = g.attributes.normal, col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let k = 0; k < p.count; k++) {
      const ny = nr.getY(k);
      const n2 = NZ.noise(p.getX(k) * 22 + s0, p.getY(k) * 22, p.getZ(k) * 22);
      let gr = sm(0.05, -0.5, ny) * (0.55 + 0.6 * n2) + sm(0.3, 0.5, n2) * 0.7;
      gr = Math.min(1, Math.max(0, gr));
      c.copy(snow).lerp(needle, gr);
      c.multiplyScalar(0.93 + 0.07 * n2);
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  if (trunk) {
    const g = new THREE.CylinderGeometry(0.018, 0.028, 0.16, 7); g.translate(0, 0.08, 0);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) { col[k] = bark.r; col[k + 1] = bark.g; col[k + 2] = bark.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

function colorize(g, color) {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!g.index) g = g; return g;
}

function woodTexture(kit, base = '#7a5a3a', seed = 5) {
  return kit.canvasTexture(256, 256, (c, w, h) => {
    const r = kit.rng(seed);
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const y = r() * h, a = 0.05 + r() * 0.12;
      c.strokeStyle = r() < 0.5 ? `rgba(30,18,8,${a})` : `rgba(255,230,190,${a * 0.6})`;
      c.lineWidth = 0.5 + r() * 2.5; c.beginPath(); c.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * 0.03 + i) * 2.5);
      c.stroke();
    }
  });
}

// ---------------------------------------------------------------------------
export async function create(ctx) {
  const { kit, group } = ctx;
  const low = ctx.quality === 'low';
  const R = ctx.rng(2026);
  // real snow and bark scans (normal + roughness detail), a brass storm lantern
  const [snowD, snowN, snowRgh, snowNw, barkD, barkN, barkR, lanternG] = await Promise.all([
    TX('snow_02', 'diff', [1, 1]), TX('snow_02', 'nor_gl', [11, 5.5]), TX('snow_02', 'rough', [11, 5.5]), TX('snow_02', 'nor_gl', [1, 1]),
    TX('pine_bark', 'diff', [1, 1.5]), TX('pine_bark', 'nor_gl', [1, 1.5]), TX('pine_bark', 'rough', [1, 1.5]),
    loadGLTF('assets/models/Lantern_01/Lantern_01_1k.gltf').catch(() => null),
  ]);

  const vol = kit.makeLEDVolume({ radius: WALL_R, arcDeg: 150, height: 7, center: [0, 0, WALL_CZ], ceiling: true, ceilingHeight: 7.2, revealMode: 'panels' });
  const W = vol.world;
  W.background = new THREE.Color(0x0b1631);
  W.fog = new THREE.FogExp2(0x2c3c6c, 0.00042);

  const params = { aur: 0.8, night: 0 };          // current (smoothed) look
  const ui = { aur: 0.8, night: 0 };              // student-chosen targets (walk mode only)

  // ---------------- sky ----------------
  const glowDir = new THREE.Vector3(0.38, 0, -1).normalize();
  const moonDir = new THREE.Vector3(-0.62, 0.3, -0.72).normalize();
  const skyU = { uTime: { value: 0 }, uNight: { value: 0 }, uAur: { value: 0.8 }, uGlow: { value: glowDir }, uMoon: { value: moonDir } };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uNight, uAur; uniform vec3 uGlow, uMoon; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float e = max(d.y, 0.0);
        vec3 zen = vec3(0.006, 0.016, 0.065), mid = vec3(0.028, 0.058, 0.165), hor = vec3(0.12, 0.155, 0.32);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.22, e));
        col = mix(col, zen, smoothstep(0.18, 0.8, e));
        float az = dot(normalize(d.xz + vec2(1e-5)), normalize(uGlow.xz));
        float g1 = pow(max(az, 0.0), 5.0) * exp(-e * 16.0);
        float g2 = pow(max(az * 0.5 + 0.5, 0.0), 3.0) * exp(-e * 6.0);
        col += vec3(1.15, 0.48, 0.22) * g1 * 0.85 + vec3(0.50, 0.28, 0.48) * g2 * 0.10;
        // moonlit night
        vec3 ncol = mix(vec3(0.030, 0.048, 0.10), vec3(0.004, 0.009, 0.028), smoothstep(0.0, 0.55, e));
        float md = dot(d, uMoon);
        ncol += vec3(0.20, 0.25, 0.36) * pow(max(md, 0.0), 60.0) * 0.9 + vec3(0.05, 0.07, 0.11) * pow(max(md, 0.0), 6.0);
        col = mix(col, ncol, uNight);
        col += vec3(1.9, 1.85, 1.7) * smoothstep(0.99994, 0.999965, md) * uNight;
        // faint aurora wash in the upper sky
        col += vec3(0.010, 0.050, 0.025) * uAur * smoothstep(0.04, 0.35, e) * (1.0 - smoothstep(0.7, 1.0, e) * 0.6);
        // stars
        vec3 sd = d * 230.0; vec3 cell = floor(sd); vec3 f = fract(sd) - 0.5;
        float hs = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float st = step(0.9955, hs) * smoothstep(0.42, 0.0, length(f)) * ((hs - 0.9955) / 0.0045 * 0.8 + 0.2);
        float tw = 0.75 + 0.25 * sin(uTime * 2.3 + hs * 900.0);
        col += vec3(0.8, 0.86, 1.0) * st * tw * smoothstep(0.04, 0.3, e) * mix(0.35, 1.2, uNight) * (1.0 - g1);
        if (d.y < 0.0) col = mix(col, hor * mix(0.55, 0.2, uNight), smoothstep(0.0, -0.05, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3800, 48, 24), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  W.add(sky);

  // image-based light from the sky: used by the virtual world and by the physical dressing
  // (on a real stage the LED wall and ceiling are the environment the props reflect)
  let skyEnv = null;
  try {
    const pm = new THREE.PMREMGenerator(ctx.renderer);
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
    skyEnv = pm.fromScene(es, 0, 0.1, 200).texture;
    pm.dispose();
  } catch (e) { /* reflections are optional */ }

  // ---------------- aurora curtains ----------------
  const aurU = { uTime: { value: 0 }, uStr: { value: 0.8 } };
  const aurMat = new THREE.ShaderMaterial({
    uniforms: aurU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: /* glsl */`
      attribute vec2 rad; attribute float seed; uniform float uTime; varying vec2 vUv; varying float vSeed;
      void main(){
        vUv = uv; vSeed = seed;
        vec3 p = position;
        float u = uv.x, t = uTime;
        float fold = 120.0 * sin(u * 9.0 + t * 0.05 + seed) + 45.0 * sin(u * 23.0 - t * 0.09 + seed * 2.0) + 12.0 * sin(u * 61.0 + t * 0.17);
        fold *= 1.0 + uv.y * 0.35;
        p.xz += rad * fold;
        p.y += 40.0 * sin(u * 6.0 + t * 0.04 + seed) * (1.0 - uv.y * 0.5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStr; varying vec2 vUv; varying float vSeed;
      ${GLSL_NOISE}
      void main(){
        float u = vUv.x, v = vUv.y, t = uTime;
        // soft rays: low-frequency curtain structure with a faint fine layer (high frequencies alias into hard streaks)
        float rays = lpN(vec2(u * 170.0 + t * 0.6 + vSeed * 10.0, t * 0.07 + v * 0.9)) * 0.22 + lpN(vec2(u * 52.0 - t * 0.3, vSeed + v * 0.45)) * 0.78;
        rays = mix(0.5, pow(rays, 1.4), 0.68);
        float env = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.85, u);
        env *= 0.08 + 1.3 * smoothstep(0.3, 0.8, lpN(vec2(u * 7.0 + t * 0.025, vSeed * 3.0))) + 0.5 * smoothstep(0.5, 0.9, lpN(vec2(u * 19.0 - t * 0.04, vSeed)));
        float base = smoothstep(0.0, 0.05, v);
        float vert = base * (0.3 + 1.3 * exp(-v * 9.0)) * exp(-v * 1.4) * smoothstep(1.0, 0.55, v);
        vec3 green = vec3(0.16, 1.0, 0.42), violet = vec3(0.55, 0.22, 0.95);
        vec3 col = mix(green, violet, smoothstep(0.4, 0.95, v));
        col += vec3(0.6, 0.15, 0.55) * (1.0 - smoothstep(0.0, 0.045, v)) * 0.6;
        float k = vert * env * (0.42 + 1.15 * rays) * uStr;
        gl_FragColor = vec4(col * k * 0.8, 1.0);
      }`,
  });
  function ribbon(th0, th1, R0, yb, yt, seed, str = 1) {
    const U = 220, V = 10;
    const pos = [], uv = [], rad = [], sd = [], idx = [];
    for (let i = 0; i <= U; i++) {
      const u = i / U, th = THREE.MathUtils.lerp(th0, th1, u);
      const rr = R0 * (1 + 0.12 * Math.sin(u * 4.0 + seed));
      const x = Math.sin(th) * rr, z = WALL_CZ - Math.cos(th) * rr;
      for (let j = 0; j <= V; j++) {
        const v = j / V;
        pos.push(x, THREE.MathUtils.lerp(yb, yt, v), z); uv.push(u, v); rad.push(Math.sin(th), -Math.cos(th)); sd.push(seed);
      }
    }
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('rad', new THREE.Float32BufferAttribute(rad, 2));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(sd, 1));
    const m = new THREE.Mesh(g, str === 1 ? aurMat : aurMat.clone());
    if (str !== 1) { m.material.uniforms = { uTime: aurU.uTime, uStr: { value: 0.8 * str } }; m.userData.k = str; }
    m.frustumCulled = false; m.renderOrder = -5;
    W.add(m);
    return m;
  }
  const deg = Math.PI / 180;
  const aurMain = ribbon(-78 * deg, 55 * deg, 900, 140, 600, 1.7);
  const aurHigh = ribbon(-45 * deg, 60 * deg, 300, 150, 460, 4.2, 0.75);
  const aurFar = ribbon(-15 * deg, 85 * deg, 1700, 210, 760, 7.9, 0.55);
  const aurExtra = [aurHigh, aurFar];

  // ---------------- lights (world) ----------------
  const hemi = new THREE.HemisphereLight(0x7d93cc, 0x26305a, 0.8);
  W.add(hemi);
  const glowL = new THREE.DirectionalLight(0xff9c80, 0.35);
  glowL.position.set(glowDir.x * 100, 6, glowDir.z * 100); W.add(glowL);
  const aurL = new THREE.DirectionalLight(0x6dffaa, 0.3);
  aurL.position.set(-20, 80, -60); W.add(aurL);
  const kotaPos = new THREE.Vector3(-12.5, 0, -36);
  kotaPos.y = worldH(kotaPos.x, kotaPos.z);
  const kotaL = new THREE.PointLight(0xff9440, 9, 14, 1.6);
  W.add(kotaL);

  // ---------------- terrain ----------------
  const noiseT = kit.noiseTexture(256, 41, { contrast: 1.2 });
  const snowWorldMap = kit.canvasTexture(256, 256, (c, w, h) => {
    const r = kit.rng(12); c.fillStyle = '#e9eef8'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 215 + r() * 40; c.fillStyle = `rgba(${v - 8},${v - 2},${v + 10},${0.05 + r() * 0.12})`; c.beginPath(); c.ellipse(r() * w, r() * h, 2 + r() * 9, 1 + r() * 3, 0.2, 0, Math.PI * 2); c.fill(); }
  });
  snowWorldMap.wrapS = snowWorldMap.wrapT = THREE.RepeatWrapping;
  {
    const K = low ? 64 : 92, A = low ? 150 : 220, r0 = 10.2, r1 = 3600, a0 = -118 * deg, a1 = 118 * deg;
    const pos = [], col = [], uv = [], idx = [];
    const c = new THREE.Color();
    for (let k = 0; k <= K; k++) {
      const rr = r0 * Math.pow(r1 / r0, k / K);
      for (let i = 0; i <= A; i++) {
        const a = THREE.MathUtils.lerp(a0, a1, i / A);
        const x = Math.sin(a) * rr, z = WALL_CZ - Math.cos(a) * rr, y = worldH(x, z);
        pos.push(x, y, z); uv.push(x / 9, z / 9);
        // forest darkening on lower fell slopes and the mid-distance belt
        const d = rr, rel = y;
        const fn = NZ.noise(x * 0.01, z * 0.01, 8.8) * 0.5 + 0.5, fn2 = NZ.noise(x * 0.05, z * 0.05, 1.1) * 0.5 + 0.5;
        let forest = sm(160, 420, d) * sm(150, 40, rel) * sm(0.35, 0.6, fn) * 0.65;
        forest += sm(60, 160, d) * (1 - sm(500, 900, d)) * sm(0.45, 0.7, fn2) * 0.35;
        forest *= 1 - lakeMask(x, z);
        c.setRGB(0.88, 0.92, 1.0).lerp(new THREE.Color(0.16, 0.2, 0.25), Math.min(0.85, forest));
        c.multiplyScalar(0.94 + 0.06 * fn2);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let k = 0; k < K; k++) for (let i = 0; i < A; i++) { const a = k * (A + 1) + i, b = a + A + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: snowD || snowWorldMap, normalMap: snowNw, roughness: 0.9, metalness: 0 });
    if (snowNw) m.normalScale.set(0.8, 0.8);
    const terrain = new THREE.Mesh(g, m); terrain.frustumCulled = false;
    W.add(terrain);
  }
  // frozen lake: smooth ice with wind-swept snow streaks
  const iceMap = kit.canvasTexture(512, 256, (c, w, h) => {
    const r = kit.rng(77);
    c.fillStyle = '#8fa2c4'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      c.strokeStyle = `rgba(235,242,255,${0.15 + r() * 0.45})`; c.lineWidth = 2 + r() * 14;
      const y = r() * h, x = r() * w; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 40, y + 6, x + 90, y - 8, x + 120 + r() * 120, y + (r() - 0.5) * 20); c.stroke();
    }
  });
  const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ map: iceMap, color: 0xffffff, roughness: 0.32, roughnessMap: noiseT, metalness: 0 }));
  ice.rotation.x = -Math.PI / 2; ice.scale.set(LAKE.rx, LAKE.rz, 1); ice.position.set(LAKE.x, 0.08, LAKE.z);
  W.add(ice);

  ice.material.envMapIntensity = 1.6;

  // ---------------- virtual trees ----------------
  const trail = [];  // virtual footprint path: from the wall to the kota
  for (let i = 0; i <= 40; i++) {
    const s = i / 40;
    trail.push(new THREE.Vector2(THREE.MathUtils.lerp(1.9, kotaPos.x + 2.2, s) + Math.sin(s * 5.0) * 2.2 * s, THREE.MathUtils.lerp(-10.0, kotaPos.z + 2.6, s)));
  }
  const nearTrail = (x, z) => { let m = 1e9; for (const p of trail) m = Math.min(m, Math.hypot(p.x - x, p.y - z)); return m; };
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, bumpMap: noiseT, bumpScale: 0.4 });
  if (snowNw) { treeMat.normalMap = snowNw; treeMat.normalScale.set(1.2, 1.2); }
  kit.weather(treeMat, { vary: 0.14, scale: 1.6, roughVary: 0.25 }); // clumps of fresher and older snow, tree to tree
  const dummy = new THREE.Object3D();
  function scatter(geo, count, dmin, dmax, hmin, hmax, clump, tries = 20) {
    const im = new THREE.InstancedMesh(geo, treeMat, count);
    let n = 0;
    for (let k = 0; k < count * tries && n < count; k++) {
      const a = (R() * 2 - 1) * 82 * deg;
      const d = dmin * Math.pow(dmax / dmin, R());
      const x = Math.sin(a) * d, z = WALL_CZ - Math.cos(a) * d;
      if (lakeMask(x, z) > 0.01) continue;
      if (nearTrail(x, z) < 3.2 || Math.hypot(x - kotaPos.x, z - kotaPos.z) < 7) continue;
      if (NZ.noise(x * clump, z * clump, 6.6) < -0.02 + (R() - 0.5) * 0.2) continue;
      if (d < 22 && Math.abs(x) < 4) continue; // keep the centre view open
      const hgt = THREE.MathUtils.lerp(hmin, hmax, R());
      dummy.position.set(x, worldH(x, z) - 0.15, z);
      dummy.rotation.set(0, R() * Math.PI * 2, 0);
      const wv = 0.85 + R() * 0.35;
      dummy.scale.set(hgt * wv, hgt, hgt * wv);
      dummy.updateMatrix(); im.setMatrixAt(n++, dummy.matrix);
    }
    im.count = n; im.instanceMatrix.needsUpdate = true; im.frustumCulled = false;
    W.add(im);
    return im;
  }
  scatter(tykkyGeometry(11, { segW: 10, segH: 8, lumps: 10 }), low ? 40 : 80, 12.5, 75, 3.2, 7.5, 0.06);
  scatter(tykkyGeometry(23, { segW: 9, segH: 7, lumps: 8 }), low ? 30 : 55, 13, 60, 2.2, 5.5, 0.07);
  scatter(tykkyGeometry(37, { segW: 6, segH: 5, lumps: 5, trunk: false }), low ? 260 : 520, 70, 650, 5, 10, 0.012);

  // ---------------- kota hut ----------------
  {
    const k = new THREE.Group(); k.position.copy(kotaPos); k.position.y -= 0.1; k.rotation.y = 0.55;
    const plank = woodTexture(kit, '#5e432b', 9); plank.wrapS = plank.wrapT = THREE.RepeatWrapping; plank.repeat.set(6, 2); plank.rotation = Math.PI / 2;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.6, 1.2, 8, 1, true), new THREE.MeshStandardMaterial({ map: plank, roughness: 0.85 }));
    wall.position.y = 0.6; k.add(wall);
    // snow-covered conical roof (vertex-coloured: snow on top, wood showing at the eaves)
    const roofG = new THREE.ConeGeometry(2.85, 2.6, 8, 6, true);
    const rp = roofG.attributes.position, rc = new Float32Array(rp.count * 3);
    for (let i = 0; i < rp.count; i++) {
      const yy = rp.getY(i), n = NZ.noise(rp.getX(i) * 2, yy * 2, rp.getZ(i) * 2);
      const s = sm(-1.4, -0.6, yy + n * 0.4);
      rp.setXYZ(i, rp.getX(i) * (1 + n * 0.03), yy, rp.getZ(i) * (1 + n * 0.03));
      rc[i * 3] = 0.25 + 0.63 * s; rc[i * 3 + 1] = 0.19 + 0.73 * s; rc[i * 3 + 2] = 0.14 + 0.86 * s;
    }
    roofG.setAttribute('color', new THREE.BufferAttribute(rc, 3)); roofG.computeVertexNormals();
    const roof = new THREE.Mesh(roofG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
    roof.position.y = 1.2 + 1.3; k.add(roof);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.6, metalness: 0.6 }));
    pipe.position.set(0.25, 3.8, 0); k.add(pipe);
    const warm = new THREE.MeshStandardMaterial({ color: 0x110800, emissive: 0xff8a32, emissiveIntensity: 3.2 });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.05), warm); door.position.set(0, 0.58, 2.52); k.add(door);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.06), new THREE.MeshStandardMaterial({ map: plank, roughness: 0.9, color: 0x8a6a4c }));
    doorFrame.position.set(0, 0.6, 2.5); doorFrame.scale.set(1, 1, 0.5); k.add(doorFrame); door.position.z = 2.545;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), warm.clone()); win.material.emissiveIntensity = 2.4;
    win.position.set(1.95, 0.75, 1.55); win.rotation.y = Math.PI / 4 + 0.1; k.add(win);
    W.add(k);
    k.updateMatrixWorld(true);
    const lp = new THREE.Vector3(0, 0.8, 3.4).applyMatrix4(k.matrix);
    kotaL.position.copy(lp);
    var kotaDoorMat = warm, kotaWinMat = win.material, kotaGroup = k;
  }
  // stove smoke: soft billboards rising and drifting (analytic)
  const smokeTex = kit.canvasTexture(64, 64, (c, w, h) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const SMOKE = 18;
  const smokeG = new THREE.BufferGeometry();
  smokeG.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SMOKE * 3), 3));
  const smoke = new THREE.Points(smokeG, new THREE.PointsMaterial({ map: smokeTex, color: 0x9aa6c4, size: 3.2, transparent: true, opacity: 0.5, depthWrite: false, sizeAttenuation: true }));
  smoke.frustumCulled = false; W.add(smoke);
  const pipeTop = new THREE.Vector3(0.25, 4.3, 0).applyMatrix4(kotaGroup.matrix);

  // ---------------- reindeer ----------------
  const reindeerGeo = (() => {
    const parts = [];
    const add = (g, color) => parts.push(colorize(g, color));
    const body = new THREE.SphereGeometry(1, 12, 8); body.scale(0.78, 0.36, 0.33); body.translate(0, 1.0, 0); add(body, 0x4a3a2e);
    const neck = new THREE.CylinderGeometry(0.14, 0.2, 0.62, 8); neck.rotateZ(-0.85); neck.translate(0.78, 1.25, 0); add(neck, 0xcfc4b2);
    const head = new THREE.SphereGeometry(1, 10, 6); head.scale(0.25, 0.11, 0.1); head.rotateZ(-0.5); head.translate(1.08, 1.43, 0); add(head, 0x6a594a);
    for (const [x, z] of [[-0.52, -0.16], [-0.5, 0.16], [0.5, -0.15], [0.52, 0.15]]) {
      const l = new THREE.CylinderGeometry(0.045, 0.035, 0.9, 6); l.translate(x, 0.47, z); add(l, 0x2e241c);
    }
    for (const s of [-1, 1]) {
      const a = new THREE.CylinderGeometry(0.018, 0.026, 0.62, 5); a.rotateZ(0.5); a.rotateX(s * 0.45); a.translate(0.92, 1.72, s * 0.12); add(a, 0x8b7a62);
      const b = new THREE.CylinderGeometry(0.014, 0.018, 0.3, 5); b.rotateZ(-0.4); b.rotateX(s * 0.3); b.translate(0.98, 1.92, s * 0.24); add(b, 0x8b7a62);
    }
    const tail = new THREE.SphereGeometry(0.08, 6, 4); tail.translate(-0.78, 1.1, 0); add(tail, 0xe8e0d0);
    return mergeGeometries(parts);
  })();
  const DEER = [[19, -48, 0.4], [22.5, -52, 2.8], [25, -46.5, -0.3], [27.5, -55, 1.2], [16.5, -55, 0.2], [30, -50, 3.0], [-24, -70, 1.8]];
  const deer = new THREE.InstancedMesh(reindeerGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), DEER.length);
  deer.frustumCulled = false; W.add(deer);
  const breathAt = DEER.map(() => new THREE.Vector3());
  const breath = makePuffs(breathAt, { per: 3, period: 3.6, rise: 0.12, drift: [0.25, 0.05], grow: 2.6, size: 0.22, color: 0xe6eeff, opacity: 0.5 });
  W.add(breath.points);
  const headLocal = new THREE.Vector3(1.32, 1.36, 0);
  function placeDeer(t) {
    DEER.forEach(([x, z, ry], i) => {
      const walk = i % 3 === 0 ? (t * 0.25) % 30 - 15 : 0;
      const px = x + Math.cos(ry) * walk * 0.3, pz = z - Math.sin(ry) * walk * 0.3;
      dummy.position.set(px, worldH(px, pz) - 0.05, pz);
      dummy.rotation.set(0, ry + 0.04 * Math.sin(t * 0.4 + i), 0.03 * Math.sin(t * 0.7 + i * 2));
      const s = 0.95 + (i % 3) * 0.06; dummy.scale.set(s, s, s);
      dummy.updateMatrix(); deer.setMatrixAt(i, dummy.matrix);
      breathAt[i].copy(headLocal).applyMatrix4(dummy.matrix);
    });
    deer.instanceMatrix.needsUpdate = true;
    breath.update(t);
  }

  // ---------------- virtual footprints (continue the physical trail) ----------------
  const printTex = kit.canvasTexture(64, 128, (c, w, h) => {
    const g = c.createRadialGradient(32, 64, 4, 32, 64, 30);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.7, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.save(); c.translate(32, 64); c.scale(0.55, 1.0); c.translate(-32, -64); c.beginPath(); c.arc(32, 64, 32, 0, Math.PI * 2); c.fill(); c.restore();
  });
  const prints = [];
  {
    let acc = 0, side = 1;
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i], seg = a.distanceTo(b), dir = b.clone().sub(a).normalize();
      for (let s = 0; s < seg; s += 0.72) {
        const p = a.clone().addScaledVector(dir, s);
        const n = new THREE.Vector2(-dir.y, dir.x);
        prints.push([p.x + n.x * 0.14 * side, p.y + n.y * 0.14 * side, Math.atan2(dir.x, dir.y)]);
        side = -side; acc++;
      }
    }
  }
  const printMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.34).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x55658f, alphaMap: printTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), prints.length);
  prints.forEach(([x, z, r], i) => { dummy.position.set(x, worldH(x, z) + 0.06, z); dummy.rotation.set(0, r, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); printMesh.setMatrixAt(i, dummy.matrix); });
  printMesh.frustumCulled = false; W.add(printMesh);

  // ===================== PHYSICAL SET (stage floor) =====================
  const dU = { uRev: { value: 0 }, uOrg: { value: ctx.origin.clone() }, uSpark: { value: 0.9 } };

  // painted footprints + wind ripples for the snow dressing
  const X0 = -12, X1 = 12, Z0 = -12, Z1 = 0;
  const pxm = 2048 / (X1 - X0);
  const physTrail = [];
  for (let i = 0; i <= 20; i++) { const s = i / 20; physTrail.push([0.1 + 1.7 * Math.pow(s, 1.2) + Math.sin(s * 3.2) * 0.25, THREE.MathUtils.lerp(-1.4, -10.4, s)]); }
  function drawPrints(c, kind) {
    let side = 1;
    for (let i = 1; i < physTrail.length; i++) {
      const [ax, az] = physTrail[i - 1], [bx, bz] = physTrail[i];
      const seg = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / seg, dz = (bz - az) / seg;
      for (let s = 0; s < seg; s += 0.36) {
        const x = ax + dx * s - dz * 0.14 * side, z = az + dz * s + dx * 0.14 * side;
        if (snowH(x, z) < 0.07) { side = -side; continue; }
        const u = (x - X0) * pxm, v = (z - Z0) * pxm;
        c.save(); c.translate(u, v); c.rotate(Math.atan2(dx, dz) * -1);
        if (kind === 'bump') {
          const g = c.createRadialGradient(0, 0, 1, 0, 0, 14); g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.8, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.scale(0.5, 1.15); c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fill();
          c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(0, 15, 6, 0, Math.PI * 2); c.fill();
        } else {
          const g = c.createRadialGradient(0, 0, 1, 0, 0, 14); g.addColorStop(0, 'rgba(120,138,175,0.75)'); g.addColorStop(1, 'rgba(160,175,205,0)');
          c.fillStyle = g; c.scale(0.5, 1.15); c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fill();
        }
        c.restore();
        side = -side;
      }
    }
  }
  const snowMap = kit.canvasTexture(2048, 1024, (c, w, h) => {
    const r = kit.rng(3);
    c.fillStyle = '#eef2fa'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 7000; i++) { const v = 220 + r() * 35; c.fillStyle = `rgba(${v - 10},${v - 4},${v + 8},${0.06 + r() * 0.1})`; c.beginPath(); c.ellipse(r() * w, r() * h, 3 + r() * 18, 1 + r() * 4, (r() - 0.5) * 0.4, 0, Math.PI * 2); c.fill(); }
    drawPrints(c, 'color');
  });
  const snowBump = kit.canvasTexture(2048, 1024, (c, w, h) => {
    const r = kit.rng(4);
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
    // sastrugi: wind ripples
    for (let i = 0; i < 900; i++) {
      const y = r() * h, x = r() * w, L = 30 + r() * 140;
      c.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.05 + r() * 0.12})` : `rgba(0,0,0,${0.05 + r() * 0.1})`; c.lineWidth = 2 + r() * 5;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + L / 2, y + (r() - 0.5) * 12, x + L, y + (r() - 0.5) * 8); c.stroke();
    }
    for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 255 : 0},128,0.08)`; c.fillRect(r() * w, r() * h, 2, 2); }
    drawPrints(c, 'bump');
  });
  snowBump.colorSpace = THREE.NoColorSpace;
  const snowMat = addDissolve(new THREE.MeshStandardMaterial({ color: 0xdde4f0, map: snowMap, bumpMap: snowBump, bumpScale: 1.2, normalMap: snowN, roughness: 0.9, roughnessMap: snowRgh || noiseT, metalness: 0 }), dU, { spark: 1 });
  if (snowN) snowMat.normalScale.set(0.9, 0.9);
  {
    const RN = low ? 36 : 56, AN = low ? 120 : 180, r0 = 1.9, r1 = WALL_R - 0.03, a0 = -80 * deg, a1 = 80 * deg;
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= RN; j++) {
      const rr = THREE.MathUtils.lerp(r0, r1, Math.pow(j / RN, 0.8));
      for (let i = 0; i <= AN; i++) {
        const a = THREE.MathUtils.lerp(a0, a1, i / AN);
        const x = Math.sin(a) * rr, z = WALL_CZ - Math.cos(a) * rr;
        let y = snowH(x, z);
        y -= 0.025 * (1 - sm(0.0, 0.05, y)); // tuck the feathered edge into the floor
        pos.push(x, y, z); uv.push((x - X0) / (X1 - X0), 1 - (z - Z0) / (Z1 - Z0));
      }
    }
    for (let j = 0; j < RN; j++) for (let i = 0; i < AN; i++) { const a = j * (AN + 1) + i, b = a + AN + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    snowMap.flipY = true; snowBump.flipY = true;
    const snow = new THREE.Mesh(g, snowMat); snow.receiveShadow = true;
    group.add(snow);
  }
  // loose snow clumps around the feathered edge
  {
    const cg = new THREE.IcosahedronGeometry(1, 1);
    const cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) { const n = 1 + 0.25 * NZ.noise(cp.getX(i) * 2, cp.getY(i) * 2, cp.getZ(i) * 2); cp.setXYZ(i, cp.getX(i) * n, cp.getY(i) * n * 0.35, cp.getZ(i) * n); }
    cg.computeVertexNormals();
    const N = low ? 18 : 36;
    const clumps = new THREE.InstancedMesh(cg, addDissolve(new THREE.MeshStandardMaterial({ color: 0xeef2fa, roughness: 0.85, bumpMap: noiseT, bumpScale: 0.5 }), dU), N);
    for (let i = 0; i < N; i++) {
      const a = (R() * 2 - 1) * 75 * deg, er = snowEdgeR(a) + (R() - 0.3) * 1.4;
      const x = Math.sin(a) * er, z = WALL_CZ - Math.cos(a) * er, s = 0.025 + R() * 0.05;
      dummy.position.set(x, 0, z); dummy.rotation.set(0, R() * 6, 0); dummy.scale.set(s * (1 + R()), s, s * (1 + R())); dummy.updateMatrix(); clumps.setMatrixAt(i, dummy.matrix);
    }
    group.add(clumps);
  }

  // physical tykky spruces
  const physTreeMat = addDissolve(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, bumpMap: noiseT, bumpScale: 0.5 }), dU);
  if (snowNw) { physTreeMat.normalMap = snowNw; physTreeMat.normalScale.set(1.4, 1.4); }
  kit.weather(physTreeMat, { vary: 0.1, scale: 0.9, roughVary: 0.25 });
  const physTrees = [[-6.3, -5.7, 3.5, 3], [-4.5, -7.7, 2.6, 5], [6.7, -4.5, 3.1, 8]];
  for (const [x, z, h, s] of physTrees) {
    const m = new THREE.Mesh(tykkyGeometry(100 + s, { segW: 20, segH: 14, lumps: 12 }), physTreeMat);
    m.position.set(x, snowH(x, z) - 0.06, z); m.scale.set(h * 0.95, h, h * 0.95); m.rotation.y = s;
    m.castShadow = true;
    group.add(m);
  }

  // kicksled (potkukelkka): a small seat at the front, two long flat steel runners reaching far behind it,
  // and tall uprights leaning back to a handlebar the rider holds while kicking (local -z = front)
  {
    const steel = [], wood = [];
    const RW = 0.21; // half track width
    const tube = (pts, r, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 6, false);
    for (const sx of [-RW, RW]) {
      // runner: flat on the snow for ~2.3 m, a curl at the front and a slight lift at the tail
      const pts = [
        new THREE.Vector3(sx, 0.09, 1.62), new THREE.Vector3(sx, 0.026, 1.45), new THREE.Vector3(sx, 0.022, 0.6),
        new THREE.Vector3(sx, 0.022, -0.45), new THREE.Vector3(sx, 0.055, -0.74), new THREE.Vector3(sx, 0.236, -0.86),
        new THREE.Vector3(sx, 0.436, -0.82),
      ];
      const rg = tube(pts, 0.011, 60); rg.scale(1.6, 0.55, 1); rg.translate(sx * -0.6, 0, 0); steel.push(rg); // flatten into a strip (y pre-scaled by 1/0.55)
      // front struts from the runner up to the seat
      steel.push(tube([new THREE.Vector3(sx, 0.02, -0.56), new THREE.Vector3(sx * 0.92, 0.27, -0.55), new THREE.Vector3(sx * 0.86, 0.47, -0.53)], 0.011, 8));
      // rubber foot pad on each runner behind the uprights
      const pad = new THREE.BoxGeometry(0.075, 0.012, 0.3); pad.translate(sx, 0.026, 0.45); wood.push(pad);
    }
    // uprights: from the runner just behind the seat, leaning back to the handlebar
    const base = (sx) => new THREE.Vector3(sx, 0.02, -0.26), top = (sx) => new THREE.Vector3(sx * 1.02, 1.04, 0.2);
    for (const sx of [-RW, RW]) {
      const b0 = base(sx), t0 = top(sx), d = t0.clone().sub(b0), len = d.length();
      const post = new THREE.BoxGeometry(0.038, len, 0.03);
      post.rotateX(Math.atan2(d.z, d.y)); post.translate((b0.x + t0.x) / 2, (b0.y + t0.y) / 2, (b0.z + t0.z) / 2);
      wood.push(post);
    }
    // handlebar: a bent bar across the tops with grips angled outwards
    steel.push(tube([new THREE.Vector3(-0.33, 1.08, 0.27), new THREE.Vector3(-0.22, 1.05, 0.21), new THREE.Vector3(0, 1.045, 0.2),
      new THREE.Vector3(0.22, 1.05, 0.21), new THREE.Vector3(0.33, 1.08, 0.27)], 0.014, 24));
    for (const sx of [-1, 1]) { const g = new THREE.CylinderGeometry(0.019, 0.019, 0.11, 10); g.rotateZ(Math.PI / 2); g.rotateY(sx * -0.5); g.translate(sx * 0.34, 1.085, 0.28); wood.push(g); }
    // seat: small slatted birch seat on the struts, a low rail behind it between the uprights
    const seat = new THREE.BoxGeometry(0.4, 0.03, 0.34); seat.translate(0, 0.49, -0.42); wood.push(seat);
    const rail = new THREE.BoxGeometry(0.44, 0.04, 0.022); rail.rotateX(Math.atan2(0.46, 1.02)); rail.translate(0, 0.66, -0.06); wood.push(rail);
    const brace = new THREE.CylinderGeometry(0.009, 0.009, 0.44, 6); brace.rotateZ(Math.PI / 2); brace.translate(0, 0.24, -0.4); steel.push(brace);
    const steelG = mergeGeometries(steel.map((g) => g.toNonIndexed()));
    const woodG = mergeGeometries(wood.map((g) => g.toNonIndexed())); woodG.computeVertexNormals();
    const woodT = woodTexture(kit, '#6a2418', 21);
    const sled = new THREE.Group();
    sled.add(new THREE.Mesh(steelG, addDissolve(new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.35, metalness: 0.85 }), dU)));
    sled.add(new THREE.Mesh(woodG, addDissolve(new THREE.MeshStandardMaterial({ map: woodT, roughness: 0.55, metalness: 0 }), dU)));
    const sx = 2.3, sz = -5.6;
    sled.position.set(sx, snowH(sx, sz) - 0.02, sz); sled.rotation.y = -0.95;
    sled.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(sled);
  }
  // spruce log with a snow cap
  {
    const bark = kit.canvasTexture(512, 128, (c, w, h) => {
      const r = kit.rng(31); c.fillStyle = '#3d2e22'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) { const v = 30 + r() * 50; c.fillStyle = `rgba(${v + 10},${v},${v - 8},${0.3 + r() * 0.5})`; c.fillRect(r() * w, r() * h, 6 + r() * 30, 2 + r() * 6); }
    });
    bark.wrapS = bark.wrapT = THREE.RepeatWrapping; bark.repeat.set(1, 3);
    const lg = new THREE.Group();
    const L = 2.3, rad = 0.17;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.08, L, 20, 6), addDissolve(barkD ? new THREE.MeshStandardMaterial({ map: barkD, normalMap: barkN, roughnessMap: barkR, roughness: 1 }) : new THREE.MeshStandardMaterial({ map: bark, roughness: 0.9, bumpMap: noiseT, bumpScale: 1.0 }), dU));
    trunk.rotation.z = Math.PI / 2; lg.add(trunk);
    const ends = kit.canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = '#c9a77a'; c.fillRect(0, 0, w, h);
      for (let i = 1; i < 14; i++) { c.strokeStyle = `rgba(110,75,40,${0.25 + (i % 3) * 0.1})`; c.lineWidth = 1.5; c.beginPath(); c.arc(64, 64, i * 4.4, 0, Math.PI * 2); c.stroke(); }
      c.strokeStyle = '#3d2e22'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 61, 0, Math.PI * 2); c.stroke();
    });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CircleGeometry(rad * (s > 0 ? 1 : 1.08), 20), addDissolve(new THREE.MeshStandardMaterial({ map: ends, roughness: 0.8 }), dU));
      e.position.x = s * L / 2; e.rotation.y = s * Math.PI / 2; lg.add(e);
    }
    const capG = new THREE.CylinderGeometry(rad * 1.04, rad * 1.04, L * 0.94, 20, 8, false, -Math.PI / 2.2, Math.PI / 1.1);
    const cp = capG.attributes.position;
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i); const n = 1 + 0.25 * (NZ.noise(y * 3, x * 6, z * 6) + 0.5); cp.setXYZ(i, x * n, y, z * (1 + 0.6 * (n - 1))); }
    capG.computeVertexNormals();
    const cap = new THREE.Mesh(capG, snowMat); cap.rotation.z = Math.PI / 2; cap.position.y = 0.035; lg.add(cap);
    const lx = 4.7, lz = -6.9;
    lg.position.set(lx, snowH(lx, lz) + rad * 0.55, lz); lg.rotation.y = 0.75;
    lg.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    group.add(lg);
  }

  // tracked cinema camera on the floor (stage technology, always present)
  const cam = kit.makeCinemaCamera(); cam.position.set(4.6, 0, 3.4); cam.rotation.y = 0.32; group.add(cam);

  // stage light (the wall spill is the second)
  const ceilL = new THREE.PointLight(0x6cffc0, 0, 15, 1.5); ceilL.position.set(-1, 6.9, -4); group.add(ceilL);

  // a real brass storm lantern on the snow beside the sled: a warm practical against the blue (third light)
  const LANT = new THREE.Vector3(1.45, 0, -4.75); LANT.y = snowH(LANT.x, LANT.z) - 0.01;
  const lantern = new THREE.Group(); lantern.position.copy(LANT); lantern.rotation.y = 0.6;
  let lanternGlass = null;
  if (lanternG) {
    const m = lanternG.scene; m.scale.setScalar(1.45); lantern.add(m);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (/glass/i.test(o.material.name)) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xffa040); o.material.emissiveIntensity = 2.5; lanternGlass = o.material; } } });
  }
  group.add(lantern);
  const lanternL = new THREE.PointLight(0xffa24a, 0, 4.5, 1.8); lanternL.position.set(LANT.x, LANT.y + 0.24, LANT.z); group.add(lanternL);

  // wind-blown snow: fine crystals drifting across the stage, and a matching drift in the virtual snowfield
  const bayDrift = makeDrift({ count: low ? 700 : 1500, box: [-12, 0, -10.5, 12, 7, 9], fall: 0.35, wind: [0.55, 0.12], sway: 0.25, gust: 0.6, size: 0.022, color: 0xe8f0ff, opacity: 0.85, seed: 11 });
  group.add(bayDrift.points);
  const worldDrift = makeDrift({ count: low ? 1200 : 2600, box: [-34, 0, -70, 34, 14, -9.5], fall: 0.4, wind: [0.7, 0.1], sway: 0.4, gust: 0.8, size: 0.05, color: 0xdfe8ff, opacity: 0.8, seed: 12 });
  W.add(worldDrift.points);
  // ground blizzard: a low, faster stream of spindrift skimming over the virtual snow
  const spindrift = makeDrift({ count: low ? 600 : 1400, box: [-30, 0.2, -48, 30, 1.4, -10], fall: 0.05, wind: [2.6, 0.4], sway: 0.15, gust: 0.3, size: 0.04, color: 0xeef3ff, opacity: 0.55, seed: 13 });
  W.add(spindrift.points);

  // ---------------- interactive controls ----------------
  {
    const host = ctx.ui && ctx.ui.controls;
    if (host) {
      const lab = document.createElement('label');
      lab.textContent = 'Aurora strength';
      const inp = document.createElement('input'); inp.type = 'range'; inp.min = '0'; inp.max = '100'; inp.value = String(ui.aur * 100);
      inp.setAttribute('aria-label', 'Aurora strength');
      inp.addEventListener('input', () => { ui.aur = +inp.value / 100; });
      lab.appendChild(inp); host.appendChild(lab);
      const b1 = document.createElement('button'), b2 = document.createElement('button');
      b1.type = b2.type = 'button';
      b1.textContent = 'Blue hour (kaamos midday)'; b2.textContent = 'Moonlit night';
      const sync = () => { b1.setAttribute('aria-pressed', String(ui.night < 0.5)); b2.setAttribute('aria-pressed', String(ui.night >= 0.5)); };
      b1.addEventListener('click', () => { ui.night = 0; sync(); });
      b2.addEventListener('click', () => { ui.night = 1; sync(); });
      sync(); host.appendChild(b1); host.appendChild(b2);
    }
  }

  // IBL for world and physical set
  const envFor = (root, k, skip) => root.traverse((o) => {
    if (skip && skip.has(o)) return;
    const m = o.material;
    if (m && m.isMeshStandardMaterial && skyEnv && !m.userData.lpEnv) { m.envMap = skyEnv; m.envMapIntensity = m === ice.material ? 1.6 : k; m.userData.lpEnv = 1; }
  });
  envFor(W, 0.98); // not 1: the core lowers materials left at the default
  const skipSet = new Set(); cam.traverse((o) => skipSet.add(o)); vol.group.traverse((o) => skipSet.add(o));
  envFor(group, 0.98, skipSet);

  const cBlue = new THREE.Color(0x86a6dc), cGreen = new THREE.Color(0x7fe0b8), cMoon = new THREE.Color(0x9fb2d8), spillC = new THREE.Color();
  const hemiSkyDay = new THREE.Color(0x7d93cc), hemiSkyNight = new THREE.Color(0x3a4a78);
  // an actor in a dark winter coat waiting by the kicksled for the take (skinned, posed from film time)
  const actors = await kit.people([
    { model: 'man_coat', clip: 'idle', pos: [3.25, snowH(3.25, -6.05) - 0.02, -6.05], rotY: -0.45, tint: 0x3a4250, timeOffset: 1.3 },
  ]);
  for (const a of actors) group.add(a.root);
  const fogDay = new THREE.Color(0x2c3c6c), fogNight = new THREE.Color(0x0c1328);

  return {
    update(state) {
      const t = state.time, lt = state.localTime;
      // look parameters: fixed in film; student-controlled (smoothed) in walk mode
      if (state.mode === 'walk') {
        const k = Math.min(1, (state.dt || 0.016) * 2.5);
        params.aur += (ui.aur - params.aur) * k; params.night += (ui.night - params.night) * k;
      } else { params.aur = 0.8; params.night = 0; }
      const aur = params.aur, night = params.night;

      vol.setReveal(state.reveal);
      dU.uRev.value = Math.min(1, Math.max(0, (state.reveal - 0.15) / 0.85));
      dU.uSpark.value = 0.9 * (1 - 0.5 * night);

      skyU.uTime.value = t % 1000; skyU.uNight.value = night; skyU.uAur.value = aur;
      aurU.uTime.value = t % 2000; aurU.uStr.value = aur;
      for (const m of aurExtra) m.material.uniforms.uStr.value = aur * m.userData.k;
      aurMain.visible = aurHigh.visible = aurFar.visible = aur > 0.01;

      hemi.color.copy(hemiSkyDay).lerp(hemiSkyNight, night);
      hemi.intensity = THREE.MathUtils.lerp(0.8, 0.45, night) + aur * 0.1;
      glowL.color.set(night > 0.5 ? 0xbfd0ff : 0xff9c80);
      glowL.intensity = THREE.MathUtils.lerp(0.35, 0.0, night);
      aurL.intensity = 0.22 * aur * (1 - 0.4 * night);
      W.fog.color.copy(fogDay).lerp(fogNight, night);
      W.background.copy(fogDay).lerp(fogNight, night);
      const flick = 0.9 + 0.06 * Math.sin(t * 7.3) + 0.04 * Math.sin(t * 13.1 + 1.3);
      kotaL.intensity = 9 * flick * (1 + 0.4 * night);
      kotaDoorMat.emissiveIntensity = 3.2 * flick; kotaWinMat.emissiveIntensity = 2.4 * flick;

      // smoke
      const sp = smokeG.attributes.position;
      for (let i = 0; i < SMOKE; i++) {
        const ph = ((t * 0.09 + i / SMOKE) % 1);
        sp.setXYZ(i, pipeTop.x + ph * 9 + Math.sin(ph * 6 + i) * 0.6, pipeTop.y + ph * 14, pipeTop.z - ph * 3);
      }
      sp.needsUpdate = true;
      smoke.material.opacity = 0.45 * (1 - 0.4 * night);
      placeDeer(t);

      // light the physical set like the world: cold blue, tinted green by the aurora
      spillC.copy(cBlue).lerp(cGreen, 0.35 * aur).lerp(cMoon, night * 0.7);
      vol.setSpill(spillC, THREE.MathUtils.lerp(7, 4, night) * (0.85 + 0.15 * aur));
      // drifting snow + lantern follow the dressing
      bayDrift.update(t); worldDrift.update(t); spindrift.update(t);
      bayDrift.points.visible = dU.uRev.value > 0.05; bayDrift.uniforms.uOpacity.value = 0.85 * Math.min(1, dU.uRev.value * 1.5);
      lantern.visible = dU.uRev.value > 0.6;
      for (const a of actors) a.root.visible = dU.uRev.value > 0.6;
      actors.update(t);
      const lf = 0.88 + 0.08 * Math.sin(t * 9.1) + 0.04 * Math.sin(t * 23.7 + 0.7);
      lanternL.intensity = lantern.visible ? 1.6 * lf : 0;
      if (lanternGlass) lanternGlass.emissiveIntensity = 2.5 * lf;
      ceilL.intensity = 3 * aur * state.reveal * (1 - 0.3 * night) * (0.92 + 0.08 * Math.sin(t * 0.3));
      vol.update(state);
      void lt;
    },
  };
}
