// Stage 2: a snowbound UK residential street at dusk.
// Victorian terrace on the LED wall, a real kerb / pavement / lamp post / garden wall on the stage,
// and one continuous snowfall: a particle system deep in the virtual street and a matching one in the room.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { loadTexture } from '../js/assets.js';

// sourced CC0 scans (Poly Haven), see assets/CREDITS.md
const TX = (id, kind) => loadTexture(`assets/textures/${id}/${id}_${kind}_1k.jpg`, { srgb: kind === 'diff' }).catch(() => null);
const PBR = async (id) => { const [d, n, r] = await Promise.all([TX(id, 'diff'), TX(id, 'nor_gl'), TX(id, 'rough')]); return d ? { d, n, r } : null; };

export const meta = {
  id: 'snow-street', number: 2,
  title: 'Snowbound street',
  subtitle: 'Heavy snow on a British street, without the snow',
  summary: 'A Victorian terrace at dusk in heavy snow. The houses, cars and distant lamps are a real-time scene on the LED wall; on a real stage, the kerb, pavement, lamp post, bin and garden wall in front of it would be built. The snowfall is one storm that starts deep in the virtual street and drifts past the camera.',
  benefits: [
    'No snow machines or tonnes of paper, foam or cellulose snow to truck in, spread and clean up afterwards.',
    'No road closure, parking suspensions, filming permits or night-shoot generators on a real street.',
    'No waiting for real snow: the same virtual street can be shot in snow, rain or sun, and reused.',
    'Trade-off: real-time snow particles need powerful GPUs, whose power use you calculate in the next stage.',
  ],
  tools: ['LED volume (wall + ceiling)', 'Real-time engine scene', 'GPU particle system on render nodes', 'Camera tracking', 'AI texture generation'],
  walkLimitZ: -2,
  hotspots: [
    { id: 'kerb', label: 'Kerb and pavement', kind: 'physical', pos: [3.9, 0.5, -0.6],
      text: 'A real 12 cm kerb and paving section with a thin reusable snow blanket. It hides the line where the stage floor meets the LED wall.' },
    { id: 'lamp', label: 'Street lamp', kind: 'physical', pos: [4.15, 3.0, -3],
      text: 'A real lamp post with a warm LED lantern. The 3D scene has a matching light, so its glow carries on along the virtual pavement.' },
    { id: 'snow', label: 'Falling snow', kind: 'virtual', pos: [-1.6, 2.7, 2.5],
      text: 'Real-time particles, not paper or foam. A second layer matched in size, colour and wind brings the flakes off the wall towards the lens.' },
    { id: 'postbox', label: 'Pillar box and terrace', kind: 'virtual', pos: [-4.6, 1.5, -14],
      text: 'The post box, parked cars and houses exist only in the 3D scene, so nobody has to close or dress a real street.' },
    { id: 'textures', label: 'Brick and slate surfaces', kind: 'ai', pos: [9.0, 5.0, -21],
      text: 'On a real stage, brick, slate and window textures could come from an AI texture tool, checked by the art department, instead of a photo survey trip.' },
    { id: 'wall', label: 'LED wall and render nodes', kind: 'tech', pos: [-7.8, 5.8, -6.2],
      text: 'LED modules show the street, drawn by GPU render nodes. Thousands of particles per frame make this a power-hungry scene.' },
  ],
  film: {
    duration: 32,
    shots: [
      { t: 0, pos: [0, 1.7, 8.5], look: [0, 2.2, -8] },
      { t: 9, pos: [-0.6, 1.65, 5.2], look: [0.6, 2.4, -10] },
      { t: 18, pos: [2.3, 0.95, 1.4], look: [4.7, 0.75, -8] },
      { t: 25, pos: [1.5, 1.3, -0.4], look: [3.0, 2.9, -12] },
      { t: 32, pos: [-0.3, 1.55, -1.3], look: [0.5, 2.3, -14] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 2.5, v: 0 }, { t: 8.5, v: 1 }],
    captions: [
      { t: 1, d: 5.2, text: 'A snowy residential street at dusk, built on a bare stage: an LED wall and a few metres of real pavement.' },
      { t: 6.4, d: 5.2, text: "The terrace, parked cars and street lamps are a real-time 3D scene, redrawn for the camera's position." },
      { t: 11.8, d: 5.2, text: 'Snow falls deep in the virtual street and keeps coming past the lens, so the wall reads as a window.' },
      { t: 17.2, d: 5.2, text: 'On a real stage only the kerb, lamp post, bin and garden wall would be built. No tonnes of paper or foam snow to sweep up.' },
      { t: 22.6, d: 5.2, text: 'No road closure, permits or night-shoot generators, and the same street can be reshot in rain or sunshine.' },
      { t: 28, d: 4.4, text: 'The trade-off: drawing this much snow in real time needs powerful GPUs, and they use electricity.' },
    ],
  },
};

// ---------------------------------------------------------------- layout (bay-local metres)
const G = 0.13;            // raised deck / virtual road level (hides the wall's rubber kick)
const KH = 0.12;           // kerb height
const ROAD = 3.6;          // half width of the carriageway
const KERB = 0.15;         // kerb stone width
const PAVE = 5.6;          // back of pavement / garden wall line
const GW = 0.25;           // garden wall thickness
const HOUSE = 8.1;         // house front line
const RC = 10.97;          // physical dressing clip radius around the wall centre (0, 1)
const ZF = 3.0;            // front edge of the physical dressing
const XS = 10.6;           // max |x| of the dressing
const zArc = (x) => 1 - Math.sqrt(RC * RC - x * x);
const POST_H = 5.7;
const L0 = new THREE.Vector3(3.45, G + KH + POST_H + 0.05, -3); // the real lantern

const SNOW_VS = /* glsl */`
  attribute vec4 aA; attribute vec4 aB;
  uniform float uTime, uWind, uDensity, uViewH, uOpacity, uWorld, uFogD;
  uniform vec3 uBoxMin, uBoxSize, uAmb, uFogCol, uLampCol;
  uniform vec3 uLamps[8]; uniform float uLampI;
  varying vec4 vC; varying float vSoft;
  float hh(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    if (aB.z > uDensity) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vC = vec4(0.0); vSoft = 0.0; return; }
    float speed = mix(0.85, 1.45, aB.x);
    float H, hw = 0.0, D = 0.0;
    if (uWorld > 0.5) { D = 11.0 + 125.0 * aA.y * aA.y; H = min(6.0 + 0.62 * D, 55.0); hw = 4.0 + 0.95 * D; }
    else H = uBoxSize.y;
    float s = aA.z * H + uTime * speed;
    float cyc = floor(s / H);
    float yf = s - cyc * H;
    float age = yf / speed;
    float rx = hh(aA.x * 91.7 + cyc * 13.13);
    float rz = hh(aA.x * 57.3 + aA.y * 17.1 + cyc * 7.77);
    float gust = 0.5 + 0.5 * sin(0.41 * uTime - 2.1 * rx + 1.7) * sin(0.17 * uTime + 0.4);
    float W = uWind * (0.4 + 1.2 * gust * gust);
    float flut = (0.10 + 0.14 * uWind) * sin(uTime * (0.9 + aB.y) + aA.x * 40.0);
    float flz = 0.10 * cos(uTime * (0.7 + 0.6 * aB.y) + aA.z * 30.0);
    vec3 p;
    if (uWorld > 0.5) {
      p.y = ${G.toFixed(2)} + H - yf;
      p.x = mod((rx * 2.0 - 1.0) * hw + W * age + flut + hw, 2.0 * hw) - hw;
      p.z = 4.0 - D + mod((rz - 0.5) * 4.0 + 0.35 * W * age + flz + 2.0, 4.0) - 2.0;
    } else {
      p.y = uBoxMin.y + uBoxSize.y - yf;
      p.x = uBoxMin.x + mod(rx * uBoxSize.x + W * age + flut, uBoxSize.x);
      p.z = uBoxMin.z + mod(rz * uBoxSize.z + 0.35 * W * age + flz, uBoxSize.z);
    }
    // hand-over at the LED wall: virtual flakes outside the wall cylinder, physical ones inside
    float r = length(vec2(p.x, p.z - 1.0));
    float a = uWorld > 0.5 ? smoothstep(10.5, 11.3, r) : 1.0 - smoothstep(10.5, 11.3, r);
    a *= smoothstep(0.0, 0.8, yf) * smoothstep(0.0, 0.12, p.y - ${G.toFixed(2)});
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = max(-mv.z, 0.05);
    float dia = mix(0.016, 0.05, aA.w * aA.w) * (uWorld > 0.5 ? 1.3 : 1.0);
    float px = dia * projectionMatrix[1][1] * 0.5 * uViewH / dist;
    float soft = smoothstep(2.4, 0.5, dist);          // out of focus close to the lens
    px *= 1.0 + 2.6 * soft;
    a *= 1.0 / (1.0 + 3.2 * soft);
    if (px < 1.5) { a *= px * px / 2.25; px = 1.5; }
    px = min(px, 55.0);
    vec3 lit = uAmb;
    for (int i = 0; i < 8; i++) {
      vec3 L = uLamps[i] - p; float d2 = dot(L, L); float d = sqrt(d2);
      float cone = smoothstep(0.362, 0.887, L.y / d);
      float att = pow(clamp(1.0 - pow(d / 30.0, 4.0), 0.0, 1.0), 2.0) / max(d2, 0.4);
      lit += uLampCol * (uLampI * cone * att * 0.32);
    }
    float f = uFogD > 0.0 ? exp(-pow(uFogD * dist, 2.0)) : 1.0;
    lit = mix(uFogCol, lit, f);
    a *= mix(0.2, 1.0, f);
    vC = vec4(lit, a * uOpacity);
    vSoft = soft;
    gl_PointSize = px;
    gl_Position = projectionMatrix * mv;
  }`;
const SNOW_FS = /* glsl */`
  varying vec4 vC; varying float vSoft;
  void main() {
    vec2 c = gl_PointCoord - 0.5; float r2 = dot(c, c) * 4.0;
    if (r2 > 1.0) discard;
    float sharp = exp(-r2 * 2.6) * smoothstep(1.0, 0.55, r2);
    float disc = smoothstep(1.0, 0.75, r2) * (0.75 + 0.25 * r2);
    gl_FragColor = vec4(vC.rgb, vC.a * mix(sharp, disc, vSoft));
  }`;

const BOKEH_VS = /* glsl */`
  attribute vec4 aA;
  uniform vec3 uCam; uniform float uTime, uWind, uViewH, uOpacity;
  varying float vA;
  void main() {
    float B = 3.2;
    float sp = 0.45 + 0.4 * aA.w;
    vec3 drift = vec3(uWind * (0.6 + aA.w) * uTime * 1.3, -sp * uTime, uWind * 0.45 * uTime);
    vec3 q = aA.xyz * B + drift + 0.16 * vec3(sin(uTime * 0.9 + aA.x * 20.0), 0.0, cos(uTime * 0.7 + aA.y * 20.0));
    vec3 rel = mod(q - uCam + B * 0.5, B) - B * 0.5;
    vec3 p = uCam + rel;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    float a = smoothstep(0.2, 0.4, dist) * (1.0 - smoothstep(1.1, 1.5, dist));
    a *= 1.0 - smoothstep(B * 0.5 - 0.35, B * 0.5, max(abs(rel.x), max(abs(rel.y), abs(rel.z))));
    float px = clamp(20.0 * uViewH / 720.0 / max(dist, 0.05), 4.0, 90.0);
    vA = a * uOpacity * mix(0.14, 0.05, smoothstep(30.0, 140.0, px));
    gl_PointSize = px;
    gl_Position = projectionMatrix * mv;
  }`;
const BOKEH_FS = /* glsl */`
  uniform vec3 uCol; varying float vA;
  void main() {
    vec2 c = gl_PointCoord - 0.5; float r2 = dot(c, c) * 4.0;
    if (r2 > 1.0) discard;
    float a = smoothstep(1.0, 0.45, r2) * (0.75 + 0.25 * r2);
    gl_FragColor = vec4(uCol, vA * a);
  }`;

const HALO_VS = /* glsl */`
  attribute float aS;
  uniform float uViewH, uFogD, uI;
  varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 0.1);
    gl_PointSize = clamp(aS * projectionMatrix[1][1] * 0.5 * uViewH / dist, 1.0, 400.0);
    vA = uI * (uFogD > 0.0 ? exp(-pow(uFogD * dist * 0.8, 2.0)) : 1.0);
    gl_Position = projectionMatrix * mv;
  }`;
const HALO_FS = /* glsl */`
  uniform vec3 uCol; varying float vA;
  void main() {
    vec2 c = gl_PointCoord - 0.5; float r2 = dot(c, c) * 4.0;
    if (r2 > 1.0) discard;
    float a = (exp(-r2 * 7.0) * 0.8 + exp(-r2 * 2.2) * 0.25) * (1.0 - r2);
    gl_FragColor = vec4(uCol * vA * a, 1.0);
  }`;

const SKY_VS = `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SKY_FS = /* glsl */`
  uniform vec3 uZen, uHor, uGlow, uTint; uniform sampler2D uPlate; uniform float uHasPlate, uTime; varying vec3 vD;
  void main() {
    float h = max(vD.y, 0.0);
    vec3 c = mix(uHor, uZen, pow(smoothstep(0.0, 0.75, h), 0.7));
    if (uHasPlate > 0.5) {
      // photographed overcast night sky (Poly Haven backplate, top 55 % of the equirect), slowly drifting
      float u = atan(vD.x, -vD.z) / 6.2831853 + 0.5 + uTime * 0.0004;
      float el = degrees(asin(clamp(vD.y, -1.0, 1.0)));
      float v = 1.0 - (90.0 - el) / 99.0;
      vec3 p = texture2D(uPlate, vec2(u, clamp(v, 0.002, 0.998))).rgb;
      c = mix(c, p * uTint, smoothstep(0.02, 0.2, h));
    }
    float glow = pow(max(-vD.z, 0.0), 3.0) * (1.0 - smoothstep(0.0, 0.35, h));
    c = mix(c, uGlow, glow * 0.6);
    if (vD.y < 0.0) c = uHor;
    gl_FragColor = vec4(c, 1.0);
  }`;

export async function create(ctx) {
  const { kit, group, rng } = ctx;
  const low = ctx.quality === 'low';
  const R = rng(2024);
  const [brickS, slateS, tarS, skyPlate] = await Promise.all([
    PBR('medieval_red_brick'), PBR('roof_slates_03'), PBR('asphalt_02'),
    loadTexture('assets/hdri/kloppenheim_07_puresky/kloppenheim_07_puresky_2k_sky.jpg', { srgb: true, wrap: false }).catch(() => null),
  ]);

  // ---------------------------------------------------------------- textures
  const noise = kit.noiseTexture(256, 77, { contrast: 1.1 });
  const brickTex = kit.canvasTexture(1024, 456, (c, w, h) => {
    const r = rng(5);
    c.fillStyle = '#6e675d'; c.fillRect(0, 0, w, h);
    const rows = 8, cols = 6, bh = h / rows, bw = w / cols;
    for (let y = 0; y < rows; y++) for (let x = -1; x < cols + 1; x++) {
      const off = (y % 2) * bw / 2;
      const k = r();
      let cr = 118 + r() * 34, cg = 56 + r() * 16, cb = 40 + r() * 12;
      if (k < 0.12) { cr *= 0.62; cg *= 0.6; cb *= 0.62; } else if (k > 0.93) { cr = 150; cg = 112; cb = 76; }
      c.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
      c.fillRect(x * bw + off + 3, y * bh + 3, bw - 6, bh - 6);
      for (let i = 0; i < 40; i++) { const v = r() * 40 - 20; c.fillStyle = `rgba(${cr + v | 0},${cg + v | 0},${cb + v | 0},0.5)`; c.fillRect(x * bw + off + 3 + r() * (bw - 8), y * bh + 3 + r() * (bh - 8), 2 + r() * 5, 2 + r() * 4); }
    }
    c.fillStyle = 'rgba(20,16,14,0.18)'; c.fillRect(0, 0, w, h * 0.06);
  });
  const paveTex = kit.canvasTexture(512, 512, (c, w, h) => {
    const r = rng(9);
    c.fillStyle = '#4a4a48'; c.fillRect(0, 0, w, h);
    const n = 3, s = w / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = 118 + r() * 26; c.fillStyle = `rgb(${v},${v - 2},${v - 6})`; c.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
      for (let i = 0; i < 260; i++) { const q = v + (r() - 0.5) * 40; c.fillStyle = `rgba(${q | 0},${q | 0},${q - 4 | 0},0.5)`; c.fillRect(x * s + r() * s, y * s + r() * s, 1 + r() * 3, 1 + r() * 3); }
    }
  });
  const tarmacTex = kit.canvasTexture(512, 512, (c, w, h) => {
    const r = rng(13);
    c.fillStyle = '#2b2b2c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 16000; i++) { const v = 25 + r() * 55; c.fillStyle = `rgba(${v},${v},${v + 2},0.7)`; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  });
  const graniteTex = kit.canvasTexture(256, 256, (c, w, h) => {
    const r = rng(17);
    c.fillStyle = '#77787a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = 70 + r() * 90; c.fillStyle = `rgba(${v},${v},${v + 4},0.6)`; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    c.fillStyle = '#3a3a3b'; c.fillRect(0, 0, 3, h); c.fillRect(0, 0, w, 3);
  });
  const slateTex = kit.canvasTexture(256, 256, (c, w, h) => {
    const r = rng(19);
    c.fillStyle = '#23262b'; c.fillRect(0, 0, w, h);
    const rows = 8;
    for (let y = 0; y < rows; y++) for (let x = 0; x < 6; x++) {
      const v = 46 + r() * 22; c.fillStyle = `rgb(${v - 4},${v},${v + 8})`;
      c.fillRect(x * w / 6 + (y % 2) * w / 12 + 1, y * h / rows + 1, w / 6 - 2, h / rows - 2);
    }
  });
  const stoneTex = kit.canvasTexture(256, 256, (c, w, h) => {
    const r = rng(23);
    c.fillStyle = '#cfc8b8'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { const v = 180 + r() * 50; c.fillStyle = `rgba(${v},${v - 6},${v - 18},0.35)`; c.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3); }
  });
  const windowTex = kit.canvasTexture(128, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#ffcf8a'); g.addColorStop(0.55, '#f0a45a'); g.addColorStop(1, '#a8602c');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const rg = c.createRadialGradient(w * 0.55, h * 0.35, 4, w * 0.55, h * 0.35, w * 0.8);
    rg.addColorStop(0, 'rgba(255,236,190,0.9)'); rg.addColorStop(1, 'rgba(255,200,120,0)');
    c.fillStyle = rg; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(120,40,30,0.85)'; c.fillRect(6, 6, 20, h - 12); c.fillRect(w - 26, 6, 20, h - 12); // curtains
    c.fillStyle = 'rgba(80,25,20,0.5)'; for (let x = 8; x < 26; x += 6) { c.fillRect(x, 6, 2, h - 12); c.fillRect(w - 26 + x - 8, 6, 2, h - 12); }
    c.fillStyle = 'rgba(255,245,225,0.28)'; c.fillRect(26, h * 0.55, w - 52, h * 0.45 - 6); // nets
    c.fillStyle = '#eeeae0'; // sash frame + meeting rail
    c.fillRect(0, 0, w, 7); c.fillRect(0, h - 9, w, 9); c.fillRect(0, 0, 6, h); c.fillRect(w - 6, 0, 6, h); c.fillRect(0, h / 2 - 5, w, 10);
    c.fillRect(w / 2 - 2, 0, 4, h);
  });
  for (const t of [brickTex, paveTex, tarmacTex, graniteTex, slateTex, stoneTex]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }

  // ---------------------------------------------------------------- shared uniforms
  const lampCol = new THREE.Color(0xffb46e);
  const lampVecs = [L0.clone()];
  const lampPosts = []; // virtual lamp posts {x, z, side}
  for (let k = 0; k < 11; k++) { lampPosts.push({ x: -4.15, z: -17 - 28 * k, s: -1 }); lampPosts.push({ x: 4.15, z: -31 - 28 * k, s: 1 }); }
  lampPosts.sort((a, b) => b.z - a.z);
  for (const p of lampPosts.slice(0, 7)) lampVecs.push(new THREE.Vector3(p.x - p.s * 0.7, G + KH + POST_H + 0.05, p.z));
  const SU = {
    tSNoise: { value: noise }, uLamps: { value: lampVecs }, uLampCol: { value: lampCol },
    uLampI: { value: 34 }, uOrigin: { value: ctx.origin.clone() },
    uCars: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uWet: { value: 1 },
  };
  const snowWorld = { value: 1 }, snowPhys = { value: 0 };
  const gainWorld = { value: 1 }, gainPhys = { value: 0.22 }; // physical snow is lit by real lights + wall spill: matched to the virtual road at the wall base

  function mk(params, { space = 'world', road = false, pave = false, scale = [1, 1], side = 0, pbr = null, norScale = 1 } = {}) {
    if (pbr) params = Object.assign({}, params, { map: pbr.d });
    const m = new THREE.MeshStandardMaterial(params);
    const lamps = space === 'world';
    const defs = {};
    if (road) defs.SP_ROAD = ''; if (pave) defs.SP_PAVE = ''; if (lamps) defs.SP_LAMPS = ''; if (params.map) defs.SP_WUV = '';
    if (pbr && pbr.n) defs.SP_WNOR = ''; if (pbr && pbr.r) defs.SP_WROUGH = '';
    m.defines = defs;
    const own = { uSnowGain: lamps ? gainWorld : gainPhys, uSnow: lamps ? snowWorld : snowPhys, uMapScale: { value: new THREE.Vector2(1 / scale[0], 1 / scale[1]) }, uSideSnow: { value: side },
      tNor: { value: pbr && pbr.n }, tRough: { value: pbr && pbr.r }, uNorScale: { value: norScale } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, SU, own);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uOrigin; varying vec3 vLoc; varying vec3 vWN;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 spW = vec4(transformed, 1.0); vec3 spNo = objectNormal;
          #ifdef USE_INSTANCING
            spW = instanceMatrix * spW; spNo = mat3(instanceMatrix) * spNo;
          #endif
          spW = modelMatrix * spW; vLoc = spW.xyz - uOrigin; vWN = normalize(mat3(modelMatrix) * spNo);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uSnow; uniform float uSnowGain; uniform sampler2D tSNoise; uniform vec2 uMapScale; uniform float uSideSnow;
          uniform vec3 uLamps[8]; uniform vec3 uLampCol; uniform float uLampI;
          uniform vec4 uCars[2]; uniform float uWet; uniform vec3 uOrigin;
          #ifdef SP_WNOR
            uniform sampler2D tNor; uniform float uNorScale;
          #endif
          #ifdef SP_WROUGH
            uniform sampler2D tRough;
          #endif
          varying vec3 vLoc; varying vec3 vWN;
          float spCover; float spTrack;`)
        .replace('#include <map_fragment>', `
          vec3 spN = normalize(vWN); vec3 spA = abs(spN);
          vec2 spUV = spA.y > max(spA.x, spA.z) ? vLoc.xz : (spA.x > spA.z ? vLoc.zy : vLoc.xy);
          #ifdef SP_WUV
            diffuseColor *= texture2D(map, spUV * uMapScale);
          #else
            #include <map_fragment>
          #endif`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float spN1 = texture2D(tSNoise, vLoc.xz * 0.21 + vLoc.y * 0.05).r;
          float spN2 = texture2D(tSNoise, spUV * 1.9 + 0.37).r;
          float spUp = smoothstep(0.5, 0.92, spN.y);
          spCover = spUp * smoothstep(0.0, 0.3, uSnow * 1.3 - (1.0 - spN1) * 0.45);
          spCover = max(spCover, uSideSnow * uSnow * smoothstep(0.5, 0.8, spN2) * (1.0 - spA.y));
          spTrack = 0.0;
          #ifdef SP_ROAD
          {
            float zz = vLoc.z, x = vLoc.x;
            float w1 = 0.05 * sin(zz * 0.13 + 1.0) + 0.04 * sin(zz * 0.37);
            float w2 = 0.07 * sin(zz * 0.09 + 2.3) + 0.03 * sin(zz * 0.51 + 0.5);
            float t = 0.0;
            t = max(t, 1.0 - smoothstep(0.08, 0.16, abs(x + 0.62 - w1)));
            t = max(t, 1.0 - smoothstep(0.08, 0.16, abs(x - 0.94 - w1)));
            t = max(t, 0.75 * (1.0 - smoothstep(0.06, 0.15, abs(x + 0.22 - w2))));
            t = max(t, 0.75 * (1.0 - smoothstep(0.06, 0.15, abs(x - 1.34 - w2))));
            t *= step(abs(x), 3.55) * (0.65 + 0.35 * spN2) * step(vLoc.y, ${(G + 0.02).toFixed(3)});
            spTrack = t; spCover *= 1.0 - 0.62 * t;
          }
          #endif
          #ifdef SP_PAVE
            float spPath = 1.0 - smoothstep(0.25, 0.7, abs(abs(vLoc.x) - 4.7));
            spCover *= 1.0 - 0.22 * spPath * smoothstep(0.4, 0.75, spN2);
          #endif
          vec3 spSnow = vec3(0.80, 0.84, 0.90) * (0.9 + 0.12 * spN2) * uSnowGain;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.11, 0.105, 0.1), spTrack * uSnow * 0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, spSnow, spCover);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          #ifdef SP_WROUGH
            roughnessFactor *= texture2D(tRough, spUV * uMapScale).g;
          #endif
          roughnessFactor = mix(roughnessFactor, 0.8, spCover);
          roughnessFactor = mix(roughnessFactor, 0.12, spTrack * uSnow * uWet);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          #ifdef SP_WNOR
          {
            vec3 tn = texture2D(tNor, spUV * uMapScale).xyz * 2.0 - 1.0;
            tn.xy *= uNorScale * (1.0 - spCover * 0.85);
            vec3 Tw, Bw;
            if (spA.y > max(spA.x, spA.z)) { Tw = vec3(1.0, 0.0, 0.0); Bw = vec3(0.0, 0.0, -1.0); }
            else if (spA.x > spA.z) { Tw = vec3(0.0, 0.0, sign(spN.x)); Bw = vec3(0.0, 1.0, 0.0); }
            else { Tw = vec3(-sign(spN.z), 0.0, 0.0); Bw = vec3(0.0, 1.0, 0.0); }
            vec3 nw = normalize(Tw * tn.x + Bw * tn.y + spN * max(tn.z, 0.2));
            normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
          }
          #endif`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #ifdef SP_LAMPS
          {
            // wet glints: the sodium lamps and passing headlights reflect in the slush tracks and wet tarmac
            vec3 V = normalize(cameraPosition - uOrigin - vLoc);
            vec3 Nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
            float gloss = clamp(1.0 - roughnessFactor, 0.0, 1.0);
            float shin = 8.0 + 220.0 * gloss * gloss;
            for (int i = 0; i < 8; i++) {
              vec3 L = uLamps[i] - vLoc; float d = length(L); vec3 Ld = L / d;
              float att = pow(clamp(1.0 - pow(d / 60.0, 4.0), 0.0, 1.0), 2.0) / max(d * d * 0.25, 0.01);
              float sp = pow(max(dot(Nw, normalize(Ld + V)), 0.0), shin) * (shin + 8.0) / 25.0;
              reflectedLight.directSpecular += uLampCol * (uLampI * 0.22 * att * sp * gloss);
            }
            for (int i = 0; i < 2; i++) {
              vec4 cr = uCars[i]; if (cr.w <= 0.0) continue;
              float dir = cr.z, cz = cr.y;  // (x, z, heading along z: +1 / -1, headlight intensity)
              float ahead = (vLoc.z - cz) * dir - 2.2;
              float lat = vLoc.x - cr.x;
              float ah = max(ahead, 0.0);
              float pool = smoothstep(0.0, 3.0, ahead) * exp(-ah / 16.0) * exp(-lat * lat / (0.9 + ah * 0.08));
              float up = smoothstep(0.3, 0.9, Nw.y);
              reflectedLight.directDiffuse += vec3(1.0, 0.93, 0.8) * (cr.w * 2.4 * pool * up) * BRDF_Lambert(material.diffuseColor);
              // headlight glare reflected on the wet road toward the camera
              vec3 hp = vec3(cr.x, 0.7, cz + dir * 2.2);
              vec3 Lh = hp - vLoc; float dh = length(Lh);
              float sh = pow(max(dot(Nw, normalize(Lh / dh + V)), 0.0), shin);
              reflectedLight.directSpecular += vec3(1.0, 0.95, 0.85) * (cr.w * 6.0 * sh * gloss / max(dh, 1.0));
            }
          }
          {
            float acc = 0.0;
            for (int i = 0; i < 8; i++) {
              vec3 L = uLamps[i] - vLoc; float d = length(L); vec3 Ld = L / d;
              float cone = smoothstep(0.362, 0.887, Ld.y);
              float att = pow(clamp(1.0 - pow(d / 30.0, 4.0), 0.0, 1.0), 2.0) / max(d * d, 0.01);
              acc += max(dot(spN, Ld), 0.0) * cone * att;
            }
            reflectedLight.directDiffuse += uLampCol * (uLampI * acc) * BRDF_Lambert(material.diffuseColor);
          }
          #endif`);
    };
    if (!lamps) m.envMapIntensity = 0.25;
    m.customProgramCacheKey = () => 'snowst|' + Object.keys(defs).join(',');
    return m;
  }

  // material sets: identical looks for the real set (lit by real lights) and the virtual street (analytic lamps)
  function mats(space) {
    return {
      tarmac: mk({ color: tarS ? 0x9a9a9a : 0xffffff, map: tarmacTex, roughness: tarS ? 0.95 : 0.85 }, { space, road: true, scale: tarS ? [3, 3] : [2.2, 2.2], pbr: tarS }),
      pave: mk({ color: 0xffffff, map: paveTex, roughness: 0.8 }, { space, pave: true, scale: [1.8, 1.8] }),
      kerb: mk({ color: 0xffffff, map: graniteTex, roughness: 0.7 }, { space, scale: [0.3, 0.915] }),
      brick: mk({ color: 0xffffff, map: brickTex, roughness: 0.9 }, { space, scale: brickS ? [2, 2] : [1.35, 0.6], side: 0.12, pbr: brickS, norScale: 1.2 }),
      stone: mk({ color: 0xffffff, map: stoneTex, roughness: 0.75 }, { space, scale: [0.8, 0.8], side: 0.1 }),
      slate: mk({ color: slateS ? 0x8a8e96 : 0xffffff, map: slateTex, roughness: slateS ? 0.8 : 0.55 }, { space, scale: slateS ? [3, 3] : [1.6, 1.2], pbr: slateS }),
      garden: mk({ color: 0x3b3a2e, roughness: 0.95 }, { space }),
      iron: mk({ color: 0x0d0e10, roughness: 0.5, metalness: 0.6 }, { space, side: 0.25 }),
      post: mk({ color: 0x3b3e42, roughness: 0.55, metalness: 0.5 }, { space, side: 0.04 }),
      plastic: mk({ color: 0x1d2a20, roughness: 0.55 }, { space, side: 0.1 }),
    };
  }
  const W = mats('world'), P = mats('phys');

  // ---------------------------------------------------------------- geometry helpers
  const V2 = (x, z) => new THREE.Vector2(x, -z);
  function clipShape(x0, x1, zf = ZF) {
    const pts = [V2(x0, zf), V2(x1, zf)];
    const n = Math.max(4, Math.ceil(Math.abs(x1 - x0) * 3));
    for (let i = 0; i <= n; i++) { const x = x1 + (x0 - x1) * i / n; pts.push(V2(x, zArc(x))); }
    return new THREE.Shape(pts);
  }
  const rectShape = (x0, x1, z0, z1) => new THREE.Shape([V2(x0, z0), V2(x1, z0), V2(x1, z1), V2(x0, z1)]);
  function slab(shape, y0, h) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
    return g;
  }
  function addMesh(parent, geo, m, shadow = false) {
    const o = new THREE.Mesh(geo, m); o.receiveShadow = shadow; parent.add(o); return o;
  }
  const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g.toNonIndexed(); };
  const merge = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);

  // street cross-section, shared by the physical set and the virtual street
  function buildCrossSection(parent, M, shapeFn) {
    const side = (x0, x1, s) => (s > 0 ? [x0, x1] : [-x1, -x0]);
    addMesh(parent, slab(shapeFn(-ROAD, ROAD), 0, G), M.tarmac);
    const kerbs = [], paves = [], walls = [], copes = [], gardens = [];
    for (const s of [-1, 1]) {
      kerbs.push(slab(shapeFn(...side(ROAD, ROAD + KERB, s)), 0, G + KH));
      paves.push(slab(shapeFn(...side(ROAD + KERB, PAVE, s)), 0, G + KH));
      walls.push(slab(shapeFn(...side(PAVE, PAVE + GW, s)), G + KH, 0.55));
      copes.push(slab(shapeFn(...side(PAVE - 0.03, PAVE + GW + 0.03, s)), G + KH + 0.55, 0.07));
      gardens.push(slab(shapeFn(...side(PAVE + GW, XS, s)), 0, G + KH + 0.03));
    }
    addMesh(parent, merge(kerbs), M.kerb);
    addMesh(parent, merge(paves), M.pave);
    addMesh(parent, merge(walls), M.brick);
    addMesh(parent, merge(copes), M.stone);
    addMesh(parent, merge(gardens), M.garden);
  }

  function railings(parent, M, z0, z1fn, x) {
    const bars = [];
    for (const s of [-1, 1]) {
      const xx = s * x;
      const z1 = z1fn(xx);
      for (let z = z0; z > z1; z -= 0.13) bars.push([xx, z]);
    }
    const geo = new THREE.BoxGeometry(0.018, 0.92, 0.018); geo.translate(0, 0.46, 0);
    const im = new THREE.InstancedMesh(geo, M.iron, bars.length);
    const m4 = new THREE.Matrix4();
    bars.forEach(([bx, bz], i) => { m4.makeTranslation(bx, G + KH + 0.62, bz); im.setMatrixAt(i, m4); });
    parent.add(im);
    // top and bottom rails
    const rails = [];
    for (const s of [-1, 1]) {
      const xx = s * x, z1 = z1fn(xx), L = z0 - z1;
      for (const y of [0.08, 0.84]) rails.push(box(0.03, 0.03, L, xx, G + KH + 0.62 + y, (z0 + z1) / 2));
    }
    addMesh(parent, merge(rails), M.iron);
  }

  // lamp post geometry (base at origin, lantern reaching toward -x)
  function lampGeo() {
    const col = new THREE.CylinderGeometry(0.055, 0.085, POST_H, 10); col.translate(0, POST_H / 2, 0);
    const base = new THREE.CylinderGeometry(0.12, 0.13, 1.0, 10); base.translate(0, 0.5, 0);
    const arm = box(0.75, 0.06, 0.06, -0.35, POST_H - 0.05, 0);
    const head = new RoundedBoxGeometry(0.6, 0.11, 0.3, 2, 0.03); head.translate(-0.72, POST_H + 0.02, 0);
    return merge([col, base, arm, head]);
  }
  const lensGeo = new THREE.BoxGeometry(0.46, 0.015, 0.2); lensGeo.translate(-0.72, POST_H - 0.04, 0);
  const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc68a).multiplyScalar(6) });

  // ================================================================ VIRTUAL STREET (vol.world)
  const vol = kit.makeLEDVolume({ radius: 11, arcDeg: 150, height: 7, center: [0, 0, 1], ceiling: true, ceilingHeight: 7.2, revealMode: 'panels' });
  const world = vol.world;
  const fogCol = new THREE.Color(0x5d6476);
  world.background = fogCol.clone();
  world.fog = new THREE.FogExp2(fogCol, 0.022);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uZen: { value: new THREE.Color(0x283149) }, uHor: { value: fogCol }, uGlow: { value: new THREE.Color(0x7a6a66) },
      uPlate: { value: skyPlate }, uHasPlate: { value: skyPlate ? 1 : 0 }, uTint: { value: new THREE.Color(0.2, 0.22, 0.3) }, uTime: { value: 0 } },
  }));
  sky.renderOrder = -1; world.add(sky);
  const hemi = new THREE.HemisphereLight(0x7d90bb, 0x3a3634, 1.1);
  world.add(hemi);
  const moon = new THREE.DirectionalLight(0x8ea2cc, 0.25); moon.position.set(-30, 40, -80); world.add(moon);

  const ZW0 = 3, ZW1 = -420;
  buildCrossSection(world, W, (x0, x1) => rectShape(x0, x1, ZW0, ZW1));
  railings(world, W, ZW0, () => -90, PAVE + 0.12);

  // --- terrace houses (instanced by material)
  const hp = { brick: [], stone: [], slate: [], pots: [], door: [], dark: [] };
  hp.brick.push(box(5.0, 7.4, 8.0, 0, 3.4, -4.0));
  // canted bay: brick base, stone mullions, lintel band, roof cap
  const bayShape = (e) => new THREE.Shape([V2(-2.35 - e, 0), V2(0.35 + e, 0), V2(-0.3 + e * 0.4, 0.65 + e), V2(-1.7 - e * 0.4, 0.65 + e)]);
  hp.brick.push(slab(bayShape(0), -0.3, 1.1));
  hp.stone.push(slab(bayShape(0.04), 0.78, 0.07));
  hp.stone.push(slab(bayShape(0), 2.55, 0.32));
  hp.slate.push(slab(bayShape(0.06), 2.87, 0.22));
  for (const [x, z] of [[-2.35, 0], [-1.7, 0.65], [-0.3, 0.65], [0.35, 0]]) hp.stone.push(box(0.1, 1.72, 0.1, x * 0.97 - 0.03, 1.7, z * 0.95));
  // first floor windows + door surrounds
  const winList = [
    { x: -1.0, y: 1.7, z: 0.66, w: 1.36, h: 1.7, r: 0 },
    { x: -2.03, y: 1.7, z: 0.33, w: 0.88, h: 1.7, r: -Math.PI / 4 },
    { x: 0.03, y: 1.7, z: 0.33, w: 0.88, h: 1.7, r: Math.PI / 4 },
    { x: -1.0, y: 4.75, z: 0.012, w: 1.0, h: 1.6, r: 0 },
    { x: 1.5, y: 4.75, z: 0.012, w: 0.8, h: 1.5, r: 0 },
    { x: 1.5, y: 2.42, z: 0.012, w: 0.86, h: 0.34, r: 0 },
  ];
  for (const wd of winList.slice(3, 5)) {
    hp.stone.push(box(wd.w + 0.24, 0.2, 0.1, wd.x, wd.y + wd.h / 2 + 0.1, 0.05));
    hp.stone.push(box(wd.w + 0.18, 0.07, 0.16, wd.x, wd.y - wd.h / 2 - 0.035, 0.08));
  }
  hp.stone.push(box(1.25, 0.24, 0.12, 1.5, 2.72, 0.06)); // door head
  hp.stone.push(box(0.12, 2.6, 0.08, 0.98, 1.3, 0.04)); hp.stone.push(box(0.12, 2.6, 0.08, 2.02, 1.3, 0.04));
  hp.stone.push(box(1.2, 0.16, 0.4, 1.5, 0.0, 0.2)); // step
  hp.door.push(box(0.92, 2.1, 0.04, 1.5, 1.13, 0.02));
  hp.stone.push(box(5.0, 0.26, 0.26, 0, 6.95, 0.1)); // eaves cornice
  hp.stone.push(box(5.0, 0.12, 0.08, 0, 4.0 - 0.95, 0.04)); // string course
  hp.dark.push(box(5.0, 0.12, 0.14, 0, 7.12, 0.24)); // gutter
  // roof slopes
  const roofL = Math.hypot(4.3, 3.55), roofA = Math.atan2(3.55, 4.3);
  { const g = new THREE.BoxGeometry(5.0, 0.08, roofL); g.rotateX(roofA); g.translate(0, 7.05 + 3.55 / 2, 0.3 - 4.3 / 2); hp.slate.push(g.toNonIndexed()); }
  { const g = new THREE.BoxGeometry(5.0, 0.08, roofL); g.rotateX(-roofA); g.translate(0, 7.05 + 3.55 / 2, -4.0 - 4.3 / 2 + 0.3); hp.slate.push(g.toNonIndexed()); }
  // chimney stack on the party wall
  hp.brick.push(box(0.75, 1.6, 1.0, 2.5, 10.9, -4.0));
  hp.stone.push(box(0.9, 0.1, 1.15, 2.5, 11.75, -4.0));
  for (const dz of [-0.25, 0.25]) { const g = new THREE.CylinderGeometry(0.1, 0.12, 0.45, 8); g.translate(2.5, 12.02, -4.0 + dz); hp.pots.push(g); }

  const houseMats = {
    brick: W.brick, stone: W.stone, slate: W.slate,
    pots: mk({ color: 0x8e4f35, roughness: 0.8 }, { space: 'world' }),
    door: mk({ color: 0xffffff, roughness: 0.4 }, { space: 'world' }),
    dark: mk({ color: 0x141518, roughness: 0.5, metalness: 0.4 }, { space: 'world' }),
  };
  const houses = [];
  for (const s of [-1, 1]) {
    const zs = s > 0 ? -6.5 : -7.6;
    for (let i = 0; i < 28; i++) houses.push({ x: s * HOUSE, z: zs - 2.5 - i * 5, rot: s > 0 ? -Math.PI / 2 : Math.PI / 2, s });
  }
  const hm4 = houses.map((h) => new THREE.Matrix4().compose(new THREE.Vector3(h.x, G + KH, h.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.rot), new THREE.Vector3(1, 1, 1)));
  const doorCols = [0x14233d, 0x123326, 0x5c1a1a, 0x111111, 0x2b3f4a, 0x3f2a4a, 0x6b5a2a];
  const brickTints = [[1, 1, 1], [0.92, 0.95, 1.0], [1.08, 1.0, 0.92], [0.85, 0.82, 0.8], [1.15, 1.1, 0.95]];
  for (const [k, list] of Object.entries(hp)) {
    const im = new THREE.InstancedMesh(merge(list), houseMats[k], houses.length);
    hm4.forEach((m, i) => im.setMatrixAt(i, m));
    if (k === 'door') houses.forEach((h, i) => im.setColorAt(i, new THREE.Color(doorCols[Math.floor(R() * doorCols.length)])));
    if (k === 'brick') houses.forEach((h, i) => { const t = brickTints[Math.floor(R() * brickTints.length)]; im.setColorAt(i, new THREE.Color(t[0], t[1], t[2])); });
    world.add(im);
  }
  // windows: one instance per pane, warm / dim / dark variation
  {
    const wmat = new THREE.MeshBasicMaterial({ map: windowTex, color: 0xffffff });
    const geo = new THREE.PlaneGeometry(1, 1);
    const n = houses.length * winList.length;
    const im = new THREE.InstancedMesh(geo, wmat, n);
    const m4 = new THREE.Matrix4(), lm = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    let i = 0;
    houses.forEach((h, hi) => {
      winList.forEach((wd, wi) => {
        lm.compose(new THREE.Vector3(wd.x, wd.y, wd.z), q.setFromAxisAngle(up, wd.r), new THREE.Vector3(wd.w, wd.h, 1));
        m4.multiplyMatrices(hm4[hi], lm);
        im.setMatrixAt(i, m4);
        const k = R();
        const bay = wi < 3;
        let c;
        if (bay) c = hi % 5 === 3 ? new THREE.Color(0.05, 0.06, 0.08) : (hi % 7 === 2 ? new THREE.Color(0.35, 0.5, 0.9) : new THREE.Color(1.5, 1.25, 1.0));
        else if (k < 0.4) c = new THREE.Color(0.04, 0.05, 0.07);
        else if (k < 0.55) c = new THREE.Color(0.35, 0.3, 0.28);
        else c = new THREE.Color(1.2, 1.0, 0.85).multiplyScalar(0.7 + R() * 0.6);
        im.setColorAt(i, c);
        i++;
      });
    });
    world.add(im);
  }

  // --- virtual lamp posts + lanterns + halos
  const lgeo = lampGeo();
  {
    const im = new THREE.InstancedMesh(lgeo, W.post, lampPosts.length);
    const li = new THREE.InstancedMesh(lensGeo, lensMat, lampPosts.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    lampPosts.forEach((p, i) => {
      m4.compose(new THREE.Vector3(p.x, G + KH, p.z), q.setFromAxisAngle(up, p.s > 0 ? 0 : Math.PI), one);
      im.setMatrixAt(i, m4); li.setMatrixAt(i, m4);
    });
    world.add(im, li);
  }
  function haloPoints(list, size) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((v) => [v.x, v.y, v.z]), 3));
    g.setAttribute('aS', new THREE.Float32BufferAttribute(list.map(() => size), 1));
    const m = new THREE.ShaderMaterial({
      vertexShader: HALO_VS, fragmentShader: HALO_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uViewH: { value: 720 }, uFogD: { value: 0 }, uI: { value: 1 }, uCol: { value: new THREE.Color(0xffb878) } },
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false;
    pts.onBeforeRender = (r) => { const rt = r.getRenderTarget(); m.uniforms.uViewH.value = rt ? rt.height : r.domElement.height; };
    return pts;
  }
  const worldHalo = haloPoints(lampPosts.map((p) => new THREE.Vector3(p.x - p.s * 0.72, G + KH + POST_H - 0.12, p.z)), 3.2);
  world.add(worldHalo);

  // --- parked cars under snow
  const traffic = { cars: [] };
  {
    const body = new RoundedBoxGeometry(4.1, 0.72, 1.76, 3, 0.16); body.translate(0, 0.62, 0);
    const cabin = new RoundedBoxGeometry(2.3, 0.6, 1.56, 3, 0.18); cabin.translate(-0.2, 1.22, 0);
    const snow = merge([
      (() => { const g = new RoundedBoxGeometry(2.3, 0.24, 1.58, 2, 0.1); g.translate(-0.2, 1.56, 0); return g; })(),
      (() => { const g = new RoundedBoxGeometry(1.05, 0.1, 1.62, 2, 0.045); g.translate(1.45, 1.0, 0); return g; })(),
      (() => { const g = new RoundedBoxGeometry(0.75, 0.1, 1.6, 2, 0.045); g.translate(-1.65, 1.0, 0); return g; })(),
    ]);
    const wheels = merge([-1.35, 1.35].flatMap((x) => [-0.78, 0.78].map((z) => { const g = new THREE.CylinderGeometry(0.31, 0.31, 0.2, 14); g.rotateX(Math.PI / 2); g.translate(x, 0.31, z); return g; })));
    for (const g of [body, cabin, snow, wheels]) g.rotateY(Math.PI / 2);
    const cars = [
      [2.55, -13.4], [2.55, -27.5], [2.5, -36.5], [2.55, -52], [2.6, -66], [2.55, -84], [2.55, -101],
      [-2.55, -12.6], [-2.5, -43.5], [-2.55, -58], [-2.6, -79], [-2.55, -96],
    ];
    const cols = [0xa8adb3, 0x1b2a44, 0x7a1a1a, 0x121314, 0xd8d8d4, 0x3c4a3e, 0x4a4f57, 0x8a8f96];
    const bodyMat = mk({ color: 0xffffff, roughness: 0.35, metalness: 0.6 }, { space: 'world' });
    const glassMat = mk({ color: 0x0c0f13, roughness: 0.12, metalness: 0.3 }, { space: 'world' });
    const snowMat = mk({ color: 0xd0d6e0, roughness: 0.85 }, { space: 'world' });
    const tyreMat = mk({ color: 0x111111, roughness: 0.9 }, { space: 'world' });
    const parts = [[body, bodyMat], [cabin, glassMat], [snow, snowMat], [wheels, tyreMat]];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (const [g, m] of parts) {
      const im = new THREE.InstancedMesh(g, m, cars.length);
      cars.forEach(([x, z], i) => {
        m4.compose(new THREE.Vector3(x, G, z), q.setFromAxisAngle(up, (i % 3 === 1 ? Math.PI : 0) + (i * 0.37 % 0.06) - 0.03), one);
        im.setMatrixAt(i, m4);
        if (m === bodyMat) im.setColorAt(i, new THREE.Color(cols[i % cols.length]));
      });
      world.add(im);
    }
    // traffic: one car arrives down the street and parks, one snowed-in car pulls out and drives away
    const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8) });
    const tailM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.15, 0.1) });
    const mkCar = (color, snowy) => {
      const gC = new THREE.Group();
      const bm = mk({ color, roughness: 0.3, metalness: 0.6 }, { space: 'world' });
      gC.add(new THREE.Mesh(body, bm), new THREE.Mesh(cabin, glassMat), new THREE.Mesh(wheels, tyreMat));
      if (snowy) gC.add(new THREE.Mesh(snow, snowMat));
      for (const sx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.03), lampM); hl.position.set(sx, 0.72, 2.06); gC.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.03), tailM); tl.position.set(sx, 0.78, -2.06); gC.add(tl);
      }
      world.add(gC); return gC;
    };
    const carA = mkCar(0x2a3440, false), carB = mkCar(0x8a1c1c, true);
    traffic.cars = [carA, carB];
  }

  // headlight / tail-light glare (positions follow the moving cars)
  const headHalo = haloPoints([0, 1, 2, 3].map(() => new THREE.Vector3()), 2.4);
  const tailHalo = haloPoints([0, 1, 2, 3].map(() => new THREE.Vector3()), 1.4);
  headHalo.material.uniforms.uCol.value.set(0xfff2dc); tailHalo.material.uniforms.uCol.value.set(0xff2a14);
  world.add(headHalo, tailHalo);
  const _v = new THREE.Vector3();
  function placeTraffic(lt) {
    const [carA, carB] = traffic.cars;
    // A: arrives from 320 m away at ~40 km/h, slows and pulls in to the kerb at z = -44.2, lights off
    const tl = lt % 90;
    const rem = 276 - 11 * tl, D = 0.5 * (rem + Math.sqrt(rem * rem + 16));
    const zA = -44.2 - D, xA = 2.55 - 1.2 * Math.min(1, Math.max(0, (D - 0.3) / 14));
    const iA = 1 - kit.smooth(27.5, 29.5, tl);
    carA.position.set(xA, G, zA); carA.rotation.y = -0.06 * kit.smooth(14, 2, D) * (D > 0.3 ? 1 : 0);
    // B: snowed-in car pulls out at 7 s and drives away down the street
    const tb = Math.max(0, tl - 7), dB = tb < 6 ? tb * tb : 36 + 12 * (tb - 6);
    const xB = -2.55 + 1.2 * Math.min(1, dB / 9);
    const zB = -21.8 - dB;
    carB.position.set(xB, G, zB); carB.rotation.y = Math.PI + (dB > 0.1 && dB < 9 ? 0.09 * Math.sin(Math.PI * dB / 9) : 0);
    const iB = kit.smooth(4.5, 6, tl) * (zB > -330 ? 1 : 0);
    carB.visible = zB > -330;
    SU.uCars.value[0].set(xA, zA, 1, iA);
    SU.uCars.value[1].set(xB, zB, -1, iB);
    const hp = headHalo.geometry.attributes.position, tp = tailHalo.geometry.attributes.position, hs = headHalo.geometry.attributes.aS, ts = tailHalo.geometry.attributes.aS;
    [carA, carB].forEach((c, ci) => {
      c.updateMatrix();
      const on = ci ? iB : iA;
      for (let k = 0; k < 2; k++) {
        _v.set(k ? 0.62 : -0.62, 0.72, 2.1).applyMatrix4(c.matrix); hp.setXYZ(ci * 2 + k, _v.x, _v.y, _v.z); hs.setX(ci * 2 + k, 2.6 * on);
        _v.set(k ? 0.62 : -0.62, 0.78, -2.1).applyMatrix4(c.matrix); tp.setXYZ(ci * 2 + k, _v.x, _v.y, _v.z); ts.setX(ci * 2 + k, (ci ? 1.6 : 1.1) * Math.max(on, ci ? 0 : 0.0));
      }
    });
    hp.needsUpdate = tp.needsUpdate = hs.needsUpdate = ts.needsUpdate = true;
  }

  // --- pillar box and phone box (left pavement)
  {
    const red = mk({ color: 0x9e0f0f, roughness: 0.35, metalness: 0.1 }, { space: 'world' });
    const blk = mk({ color: 0x0b0b0b, roughness: 0.5 }, { space: 'world' });
    const pb = new THREE.Group(); pb.position.set(-4.75, G + KH, -14.2); world.add(pb);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 1.25, 24), red); body.position.y = 0.72; pb.add(body);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.31, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), red); cap.position.y = 1.36; cap.scale.y = 0.55; pb.add(cap);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 24), red); rim.position.y = 1.36; pb.add(rim);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.12, 24), blk); base.position.y = 0.06; pb.add(base);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.02), blk); slot.position.set(0.26, 1.12, 0); slot.rotation.y = Math.PI / 2; pb.add(slot);
    const ph = new THREE.Group(); ph.position.set(-4.9, G + KH, -38); world.add(ph);
    const pbody = new THREE.Mesh(merge([box(0.92, 2.3, 0.92, 0, 1.15, 0), box(1.0, 0.2, 1.0, 0, 2.38, 0), box(0.7, 0.18, 0.7, 0, 2.56, 0)]), red); ph.add(pbody);
    const pglass = new THREE.Mesh(merge([box(0.7, 1.6, 0.01, 0, 1.25, 0.465), box(0.01, 1.6, 0.7, 0.465, 1.25, 0)]), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.95, 0.75) }));
    ph.add(pglass);
  }

  // --- virtual snowfall
  function makeSnow({ count, worldMode, box: bx, seed }) {
    const r = rng(seed);
    const g = new THREE.BufferGeometry();
    const A = new Float32Array(count * 4), B = new Float32Array(count * 4), pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      A.set([r(), r(), r(), r()], i * 4);
      B.set([r(), r(), r(), r()], i * 4);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aA', new THREE.BufferAttribute(A, 4));
    g.setAttribute('aB', new THREE.BufferAttribute(B, 4));
    const m = new THREE.ShaderMaterial({
      vertexShader: SNOW_VS, fragmentShader: SNOW_FS, transparent: true, depthWrite: false,
      uniforms: {
        uTime: { value: 0 }, uWind: { value: 0.35 }, uDensity: { value: 0.7 }, uViewH: { value: 720 }, uOpacity: { value: 1 },
        uWorld: { value: worldMode ? 1 : 0 }, uFogD: { value: 0 },
        uBoxMin: { value: new THREE.Vector3(...(bx ? bx[0] : [0, 0, 0])) }, uBoxSize: { value: new THREE.Vector3(...(bx ? bx[1] : [1, 1, 1])) },
        uAmb: { value: new THREE.Color(0.42, 0.46, 0.55) }, uFogCol: { value: fogCol },
        uLamps: SU.uLamps, uLampCol: SU.uLampCol, uLampI: SU.uLampI,
      },
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false;
    pts.onBeforeRender = (rr) => { const rt = rr.getRenderTarget(); m.uniforms.uViewH.value = rt ? rt.height : rr.domElement.height; };
    return pts;
  }
  const snowV = makeSnow({ count: low ? 7500 : 15000, worldMode: true, seed: 31 });
  world.add(snowV);

  // ================================================================ PHYSICAL SET (ctx.group)
  const phys = new THREE.Group(); group.add(phys);
  buildCrossSection(phys, P, (x0, x1) => clipShape(x0, x1));
  railings(phys, P, ZF - 0.08, (x) => zArc(Math.abs(x)) + 0.05, PAVE + 0.12);

  // real lamp post
  const post = new THREE.Mesh(lgeo, P.post); post.position.set(4.15, G + KH, -3); phys.add(post);
  const lensP = new THREE.Mesh(lensGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc68a).multiplyScalar(6) }));
  lensP.position.copy(post.position); phys.add(lensP);
  const lampLight = new THREE.SpotLight(0xffb46e, 0, 30, 1.2, 0.6, 2);
  lampLight.position.copy(L0); lampLight.target.position.set(L0.x, 0, L0.z);
  phys.add(lampLight, lampLight.target);
  const physHalo = haloPoints([new THREE.Vector3(L0.x, L0.y - 0.17, L0.z)], 3.2);
  phys.add(physHalo);
  // cool sky fill (stands in for the LED ceiling's soft top light)
  const fill = new THREE.PointLight(0x9fb2dd, 0, 24, 1.6);
  fill.position.set(0, 9, 1); phys.add(fill);

  // wheelie bin against the garden wall
  {
    const bin = new THREE.Group(); bin.position.set(5.12, G + KH, 1.4); bin.rotation.y = -0.12; phys.add(bin);
    const bodyG = new THREE.BoxGeometry(0.58, 0.95, 0.72); bodyG.translate(0, 0.52, 0);
    const p = bodyG.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.3) { p.setX(i, p.getX(i) * 0.9); p.setZ(i, p.getZ(i) * 0.9); }
    bodyG.computeVertexNormals();
    bin.add(new THREE.Mesh(bodyG, P.plastic));
    const lid = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.06, 0.78, 2, 0.02), P.plastic); lid.position.set(0, 1.02, 0.02); bin.add(lid);
    for (const z of [-0.3, 0.3]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14), P.post); w.rotation.z = Math.PI / 2; w.position.set(-0.3, 0.1, z); bin.add(w); }
  }

  // physical snowfall in the bay + out-of-focus flakes at the lens
  const snowP = makeSnow({ count: low ? 4500 : 9000, worldMode: false, box: [[-11.5, G, -10.4], [23, 7.1, 19.9]], seed: 57 });
  phys.add(snowP);
  const bokeh = (() => {
    const n = low ? 18 : 32, r = rng(91);
    const g = new THREE.BufferGeometry();
    const A = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) A[i] = r();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(A, 4));
    const m = new THREE.ShaderMaterial({
      vertexShader: BOKEH_VS, fragmentShader: BOKEH_FS, transparent: true, depthWrite: false, depthTest: false,
      uniforms: { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uWind: { value: 0.35 }, uViewH: { value: 720 }, uOpacity: { value: 0 }, uCol: { value: new THREE.Color(0.95, 0.9, 0.86) } },
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 10;
    pts.onBeforeRender = (rr) => { const rt = rr.getRenderTarget(); m.uniforms.uViewH.value = rt ? rt.height : rr.domElement.height; };
    return pts;
  })();
  phys.add(bokeh);

  vol.setSpill(0x8d9fcc, 9);

  // ---------------------------------------------------------------- controls (walk mode only)
  const ctl = { snow: 0.65, wind: 0.35 };
  if (ctx.ui && ctx.ui.controls) {
    const mkSlider = (label, key, left, right) => {
      const l = document.createElement('label');
      const span = document.createElement('span');
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = '0'; inp.max = '1'; inp.step = '0.01'; inp.value = String(ctl[key]);
      const txt = () => { const v = +inp.value; span.textContent = `${label}: ${v < 0.33 ? left : v > 0.75 ? right : 'moderate'}`; };
      inp.addEventListener('input', () => { ctl[key] = +inp.value; txt(); });
      txt(); l.append(span, inp); ctx.ui.controls.appendChild(l);
    };
    mkSlider('Snowfall', 'snow', 'light flurries', 'blizzard');
    mkSlider('Wind', 'wind', 'calm', 'gale');
  }

  // people: two pedestrians on the virtual pavements (vol.world) and an actor on the real pavement by the lamp
  const STRIDE = 1.35, CYC = 1.03; // walk clip: ~1.35 m per 1.03 s cycle -> clip time from distance, so feet don't slide
  const walkers = await kit.people([
    { model: 'woman_casual', clip: 'walk', castShadow: false, tint: 0x6a4a4a },
    { model: 'man_coat', clip: 'walk', castShadow: false, tint: 0x484c58 },
  ]);
  // paths on the virtual street (bay-local x, z); one comes down the left pavement, crosses and walks away up the right
  const walkPaths = [
    { pts: [[-4.9, -30], [-4.9, -17.5], [4.85, -14.8], [4.85, -64]], v: 1.08, off: 0 }, // crosses ~12-22 s into the shot
    { pts: [[4.85, -13.6], [4.85, -64]], v: 0.9, off: 3 },
  ].map((w) => { let L = 0; const segs = []; for (let k = 1; k < w.pts.length; k++) { const [ax, az] = w.pts[k - 1], [bx, bz] = w.pts[k], l = Math.hypot(bx - ax, bz - az); segs.push({ ax, az, dx: (bx - ax) / l, dz: (bz - az) / l, l, s0: L }); L += l; } return { ...w, segs, L }; });
  for (const w of walkers) world.add(w.root);
  const placeWalkers = (lt) => walkers.forEach((w, i) => {
    const p = walkPaths[i], d = (lt * p.v + p.off) % p.L; // no wrap inside the 32 s film shot
    const sg = p.segs.find((q) => d <= q.s0 + q.l) || p.segs[p.segs.length - 1], u = d - sg.s0;
    const x = sg.ax + sg.dx * u; w.root.position.set(x, Math.abs(x) > ROAD + KERB ? G + KH : G, sg.az + sg.dz * u);
    w.root.rotation.y = Math.atan2(sg.dx, sg.dz);
    w.update(d / STRIDE * CYC);
  });
  const actors = await kit.people([
    { model: 'woman_coat', clip: 'idle', pos: [4.95, G + KH, -1.7], rotY: -0.75, tint: 0x5a3038, timeOffset: 2.1 },
  ]);
  for (const a of actors) group.add(a.root);

  const camLocal = new THREE.Vector3();
  return {
    update(state) {
      const rv = state.reveal;
      vol.setReveal(rv);
      vol.update(state);
      const snowAmt = state.mode === 'walk' ? ctl.snow : 0.8;
      const wind = state.mode === 'walk' ? ctl.wind : 0.35;
      const t = state.time;
      const dens = 0.12 + 0.88 * snowAmt;
      const windMs = wind * 6.0;
      const fogD = 0.013 + 0.02 * snowAmt;
      world.fog.density = fogD;
      sky.material.uniforms.uTime.value = t;
      placeTraffic(state.localTime || 0);
      placeWalkers(state.localTime || 0);
      for (const a of actors) a.root.visible = rv > 0.6;
      actors.update(t);
      for (const s of [snowV, snowP]) {
        const u = s.material.uniforms;
        u.uTime.value = t; u.uWind.value = windMs; u.uDensity.value = dens;
      }
      snowV.material.uniforms.uFogD.value = fogD;
      snowP.material.uniforms.uOpacity.value = kit.smooth(0.45, 1.0, rv);
      worldHalo.material.uniforms.uFogD.value = fogD;
      const haloI = 0.35 + 0.65 * snowAmt;
      worldHalo.material.uniforms.uI.value = haloI;
      for (const hh of [headHalo, tailHalo]) { hh.material.uniforms.uFogD.value = fogD * 0.8; hh.material.uniforms.uI.value = 1; }
      physHalo.material.uniforms.uI.value = haloI * kit.smooth(0.3, 0.9, rv);
      snowPhys.value = kit.smooth(0.15, 0.85, rv);
      const lampOn = kit.smooth(0.2, 0.6, rv);
      lampLight.intensity = SU.uLampI.value * lampOn;
      lensP.material.color.setRGB(1, 0.776, 0.54).multiplyScalar(0.25 + 5.75 * lampOn);
      fill.intensity = 3 * rv;
      // near-lens flakes only while the camera is inside this bay
      camLocal.copy(state.camera.position).sub(ctx.origin);
      const inBay = state.active && Math.abs(camLocal.x) < 13 && camLocal.z < 9.5;
      const bu = bokeh.material.uniforms;
      bu.uCam.value.copy(camLocal); bu.uTime.value = t; bu.uWind.value = windMs * 0.5;
      bu.uOpacity.value = inBay ? kit.smooth(0.5, 1.0, rv) * (0.4 + 0.6 * snowAmt) : 0;
      bokeh.visible = bu.uOpacity.value > 0.001;
    },
    dispose() {},
  };
}
