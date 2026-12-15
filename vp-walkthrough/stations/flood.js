// Stage 4: Climate change, the flood.
// A riverside high street under a storm sky on the LED wall; the river rises and floods the quay
// and, as a real-time CG water layer, the practical set pieces in the bay. One water shader is
// used both on the wall (virtual world) and in the bay, so the two surfaces meet at the wall.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadTexture, loadGLTF } from '../js/assets.js';

// sourced CC0 scans and models (Poly Haven), see assets/CREDITS.md
const TX = (id, kind, repeat) => loadTexture(`assets/textures/${id}/${id}_${kind}_1k.jpg`, { srgb: kind === 'diff', repeat }).catch(() => null);

// rain-soaked look: everything darkens and turns glossy, most of all just above the rising waterline
function addWet(m, U) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWetL = U.uWetL; sh.uniforms.uWetR = U.uWetR;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWetY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vWetY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWetY; uniform float uWetL, uWetR;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float wetK = max(uWetR * (0.55 + 0.45 * smoothstep(1.2, 0.0, vWetY)), smoothstep(uWetL + 0.45, uWetL + 0.02, vWetY) * step(-1.5, uWetL));
        diffuseColor.rgb *= mix(1.0, 0.5, wetK);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.25 + 0.06, wetK);`);
  };
  m.customProgramCacheKey = () => 'flood-wet';
  return m;
}

export const meta = {
  id: 'flood', number: 4,
  title: 'The Flood',
  subtitle: 'Climate change on screen, without flooding a set',
  summary: 'A riverside high street in a storm. The river rises over the quay and floods the bus stop, the post box and the shopfront on the stage. The town and the storm are on the LED wall; the water around the props is a real-time CG layer, so nothing on the stage ever gets wet.',
  benefits: [
    'No tank or flooded street: no water to fill, heat, treat and pump away.',
    'Nothing to dry out afterwards: no water damage, mould or rebuilt sets and locations.',
    'Much lower risk for cast and crew: no cold deep water, slippery floors or electrics near water.',
    'Not free: convincing water simulation needs a lot of GPU and render-farm time (next stage).',
  ],
  tools: ['LED volume', 'Real-time engine scene', 'Real-time water and rain shaders', 'Offline fluid simulation (render farm)', 'AI image model (facade textures)', 'Camera tracking'],
  walkLimitZ: -2,
  // the demountable flood barrier is solid; the crew gap in the middle is the way in (bay-local boxes)
  colliders: [{ x: -7.35, z: 7.3, w: 13.1, d: 0.3 }, { x: 7.35, z: 7.3, w: 13.1, d: 0.3 }],
  hotspots: [
    { id: 'town', label: 'Riverside high street', kind: 'virtual', pos: [-6.6, 4.6, -7.4],
      text: 'The shops, the bridge, the church and the storm sky are a real-time 3D scene on the LED wall. No town had to be closed or flooded.' },
    { id: 'water', label: 'Floodwater on the stage', kind: 'virtual', pos: [1.2, 1.25, -4.5],
      text: 'The water around the props is a CG layer matched to the wall. No tank, pumps or heating, but realistic water simulation costs a lot of GPU time.' },
    { id: 'shelter', label: 'Bus shelter', kind: 'physical', pos: [5.4, 2.6, -4.8],
      text: 'A real hired prop on the stage floor. The actors can lean on it and the wall light falls on its glass, and it goes back to stock dry.' },
    { id: 'sandbags', label: 'Sandbags and shopfront', kind: 'physical', pos: [-7.0, 1.0, -2.2],
      text: 'A braced shopfront flat and a stack of sandbags, real set dressing in front of the wall. They never get wet, so nothing has to be thrown away.' },
    { id: 'lightning', label: 'Lightning from the wall', kind: 'tech', pos: [0, 6.4, -9.6],
      text: 'The lightning flashes are played on the LED wall, and its spill brightens the real props at the same moment. No strobe rigs or rain towers.' },
    { id: 'facades', label: 'Shop facade textures', kind: 'ai', pos: [-10.0, 3.2, -4.6],
      text: 'On a real stage, shop signs and brick textures could come from an AI image model, checked by an art director. Quick to make, but the model uses power too.' },
  ],
  film: {
    duration: 26,
    shots: [
      { t: 0, pos: [0.7, 2.3, 9.1], look: [0, 2.0, -8] },     // high enough to crane over the flood barrier at z 7.3
      { t: 7.3, pos: [-1.4, 1.95, 5.2], look: [0.5, 2.6, -9] },
      { t: 14.6, pos: [2.6, 1.55, 0.6], look: [5.6, 1.2, -8.5] },
      { t: 26, pos: [-2.9, 2.0, -1.3], look: [2.2, 1.6, -10] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 1.2, v: 0 }, { t: 7.3, v: 0.4 }, { t: 8.9, v: 0.4 }, { t: 19, v: 1 }],
    captions: [
      { t: 1.2, d: 5.6, text: 'A town flooding in a storm, a scene that usually means a water tank or a real street under water.' },
      { t: 7, d: 6, text: 'Here the street, the bridge, the storm and the water around the bus stop are digital, and the props stay dry.' },
      { t: 13.2, d: 5.8, text: 'Without a tank to fill, heat and pump out, or a set to dry afterwards, the crew also works at far less risk.' },
      { t: 19.2, d: 6, text: 'The cost moves elsewhere: realistic water simulation takes many hours of GPU and render-farm time.' },
    ],
  },
};

// ---------------------------------------------------------------- helpers
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const fract = (x) => x - Math.floor(x);
const hash1 = (k, s) => fract(Math.sin(k * 12.9898 + s * 78.233) * 43758.5453);

function makeTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// world-planar UVs (bay-local metres / tile size), so bay floor and virtual ground line up
function planarUV(g, tile) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / tile; uv[i * 2 + 1] = -p.getZ(i) / tile; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// deterministic lightning: returns { f, az } for a time and storm amount
const FILM_STRIKES = [7.6, 12.8, 17.6, 23.0];
function lightning(t, storm, film, local) {
  let f = 0, az = 0;
  const strike = (dt, a) => {
    if (dt < 0 || dt > 1.4) return;
    let s = Math.exp(-dt * 10);
    if (dt > 0.16) s += 0.7 * Math.exp(-(dt - 0.16) * 13);
    if (dt > 0.42) s += 0.4 * Math.exp(-(dt - 0.42) * 9);
    s *= a;
    if (s > f) { f = s; }
  };
  if (film) {
    FILM_STRIKES.forEach((te, k) => { const before = f; strike(local - te, 0.75 + 0.25 * hash1(k, 2)); if (f !== before) az = (hash1(k, 3) - 0.5) * 1.6; });
  } else {
    const P = 5.5, k0 = Math.floor(t / P);
    for (let k = k0 - 1; k <= k0; k++) {
      if (hash1(k, 1) > storm * 0.85) continue;
      const before = f;
      strike(t - (k * P + hash1(k, 4) * (P - 1.4)), (0.55 + 0.45 * hash1(k, 2)) * (0.4 + 0.6 * storm));
      if (f !== before) az = (hash1(k, 3) - 0.5) * 1.6;
    }
  }
  return { f: Math.min(1.6, f), az };
}

// ---------------------------------------------------------------- shaders
const waterVert = /* glsl */`
  uniform vec3 uOrigin;
  varying vec3 vW; varying vec3 vL;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz; vL = wp.xyz - uOrigin;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const waterFrag = /* glsl */`
  uniform float uTime, uLevel, uStorm, uFlash, uFogDensity;
  uniform vec3 uBody, uSkyTop, uSkyHor, uFogColor, uFlashDir;
#ifdef BAY
  uniform vec4 uBox[NBOX];
  uniform vec2 uRot[NBOX];
#endif
  varying vec3 vW; varying vec3 vL;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float groundH(vec2 p) {
#ifdef WORLD
    if (p.x > 8.0 && p.x < 44.0) return -3.5;
    if (p.x >= 44.0) return 0.6;
#endif
    return 0.0;
  }
  float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  float contactDist(vec2 p) {
    float d = 1e3;
#ifdef WORLD
    d = min(d, p.x + 17.0);                                       // left terrace frontage
    d = min(d, sdBox(p - vec2(-5.5, -76.0), vec2(11.5, 4.0)));    // end of the street
    if (uLevel < 0.95) d = min(d, sdBox(p - vec2(7.8, -30.0), vec2(0.22, 90.0))); // quay parapet
    d = min(d, sdBox(p - vec2(26.0, -60.0), vec2(22.0, 4.6)));    // bridge
    d = min(d, sdBox(p - vec2(51.0, -50.0), vec2(4.0, 80.0)));    // far-bank houses
    if (uLevel < 0.0) { d = min(d, abs(p.x - 8.0)); d = min(d, abs(p.x - 44.0)); }
#else
    for (int i = 0; i < NBOX; i++) {
      vec2 q = p - uBox[i].xy;
      q = vec2(uRot[i].x * q.x - uRot[i].y * q.y, uRot[i].y * q.x + uRot[i].x * q.y);
      d = min(d, sdBox(q, uBox[i].zw));
    }
    d = min(d, 7.28 - p.y);                                       // flood barrier
#endif
    return d;
  }
  vec2 ripple(vec2 p, float t, float s, float seed) {
    vec2 c = floor(p / s);
    float h1 = hash(c + seed), h2 = hash(c + seed + 17.3), h3 = hash(c + seed + 41.7);
    float ph = fract(t * (0.8 + h3 * 0.9) + h1);
    vec2 ctr = (c + 0.25 + 0.5 * vec2(h2, h3)) * s;
    vec2 dv = p - ctr; float d = length(dv) + 1e-4;
    float x = (d - ph * 0.42 * s) * (34.0 / s);
    float env = exp(-x * x * 0.08) * (1.0 - ph) * (1.0 - ph);
    return dv / d * cos(x) * env;
  }
  uniform vec3 uLamps[NLAMP];
  float hashC(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
  // reflected town: a facade plane (axis x or z) with shop windows and a few lit upper windows
  vec4 facade(vec3 P, vec3 R, float axisX, float plane, float a0, float a1, float top, float L) {
    float rc = axisX > 0.5 ? R.x : R.z;
    float pc = axisX > 0.5 ? P.x : P.z;
    float tt = (plane - pc) / rc;
    if (tt <= 0.0) return vec4(0.0);
    vec3 h = P + R * tt;
    float along = axisX > 0.5 ? h.z : h.x;
    if (along < min(a0, a1) || along > max(a0, a1) || h.y > top) return vec4(0.0);
    vec3 c = vec3(0.028, 0.026, 0.025);
    float y = h.y;
    float u = fract(along / 7.1);
    float sw = smoothstep(0.5, 0.75, y) * smoothstep(2.9, 2.6, y) * smoothstep(0.06, 0.14, u) * smoothstep(0.64, 0.56, u);
    c = mix(c, vec3(0.5, 0.33, 0.16) * (0.6 + 0.4 * hashC(vec2(floor(along / 7.1), 3.0))), sw);
    vec2 cell = vec2(floor(along / 2.3), floor((y - 4.4) / 3.0));
    vec2 f = vec2(fract(along / 2.3), fract((y - 4.4) / 3.0));
    if (y > 4.4 && hashC(cell) < 0.25) c = mix(c, vec3(0.3, 0.19, 0.085), smoothstep(0.26, 0.34, f.x) * smoothstep(0.74, 0.66, f.x) * smoothstep(0.62, 0.52, f.y) * smoothstep(0.0, 0.06, f.y));
    float fadeTop = smoothstep(top, top - 0.3, y);
    return vec4(c, fadeTop);
  }
  vec3 sky(vec3 r) {
    float u = clamp(r.y, 0.0, 1.0);
    vec3 c = mix(uSkyHor, uSkyTop, pow(u, 0.6));
    vec2 cu = r.xz / (r.y + 0.12) * 0.55 + vec2(uTime * 0.012, uTime * 0.006);
    float cl = vnoise(cu) * 0.6 + vnoise(cu * 2.1 + 3.0) * 0.4;
    c *= mix(1.25, 0.5, smoothstep(0.3, 0.75, cl));
    float fl = max(dot(normalize(vec3(uFlashDir.x, 0.35, uFlashDir.z)), r), 0.0);
    c += uFlash * vec3(0.55, 0.6, 0.75) * (0.25 + 0.75 * pow(fl, 3.0));
    return c;
  }
  void main() {
    vec2 p = vL.xz;
    float t = uTime;
    float depth = uLevel - groundH(p);
    if (depth < 0.0) discard;
#ifdef BAY
    if (p.y < 1.0 && abs(p.x) < 10.75 && length(p - vec2(0.0, 1.0)) > 10.97) discard;
#endif
    vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
    float st = 0.35 + 0.65 * uStorm;
    float shallow = smoothstep(0.0, 0.35, depth);
    vec2 g = vec2(0.0);
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float a = 0.55 + fi * 1.37 + 0.2 * sin(fi * 3.1);
      vec2 dir = vec2(cos(a), sin(a));
      float k = 1.1 * pow(1.62, fi);
      float w = sqrt(9.8 * k) * 0.55;
      float amp = 0.032 / pow(1.55, fi);
      float lod = 1.0 - smoothstep(6.0 + 40.0 / k, 14.0 + 120.0 / k, dist);
      g += dir * k * amp * cos(dot(dir, p) * k - w * t + fi * 2.1) * lod;
    }
    g *= st * (0.3 + 0.7 * shallow);
    // slow surface drift (current) via value-noise gradient
    vec2 q = p * 0.35 + vec2(t * 0.05, t * 0.02);
    float e = 0.15;
    float n0 = vnoise(q);
    g += vec2(vnoise(q + vec2(e, 0.0)) - n0, vnoise(q + vec2(0.0, e)) - n0) / e * 0.05 * st;
    // raindrop rings
    float rl = (1.0 - smoothstep(7.0, 22.0, dist)) * uStorm;
    if (rl > 0.0) g += (ripple(p, t, 0.34, 0.0) + ripple(p + 0.31, t * 1.17, 0.27, 9.0) + ripple(p - 0.17, t * 0.91, 0.46, 4.0)) * 0.075 * rl;
    vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
    float cosT = max(dot(N, V), 0.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    vec3 refl = sky(R);
    vec3 P = vL;
    vec4 fc = facade(P, R, 1.0, -17.0, 9.0, -72.0, 11.5, uLevel);
    vec4 fb = facade(P, R, 0.0, -72.0, -17.0, 6.0, 11.0, uLevel);
    vec4 ff = facade(P, R, 1.0, 47.0, 24.0, -150.0, 11.8, uLevel);
    refl = mix(refl, fc.rgb, fc.a); refl = mix(refl, fb.rgb, fb.a); refl = mix(refl, ff.rgb, ff.a);
    vec3 lampC = vec3(0.0);
    for (int i = 0; i < NLAMP; i++) {
      vec3 ld = uLamps[i] - P; float dl = length(ld); ld /= dl;
      float sp = max(dot(R, ld), 0.0);
      lampC += vec3(1.0, 0.62, 0.3) * (pow(sp, 900.0) * 9.0 + pow(sp, 120.0) * 0.035) * (12.0 / (6.0 + dl));
    }
    refl += lampC;
    // murky silt-laden body, lit by the overcast sky (and lightning)
    float lum = dot(uSkyHor, vec3(0.3, 0.5, 0.2));
    vec3 body = uBody * (0.5 + 1.6 * lum) * (1.0 + 2.5 * uFlash);
    body *= 0.85 + 0.3 * vnoise(p * 0.6 + t * 0.03);
    float murk = smoothstep(0.0, 0.7, depth);
    // foam and contact lines
    float fn = vnoise(p * 4.0 + vec2(t * 0.25, -t * 0.18)) * 0.6 + vnoise(p * 11.0 - t * 0.4) * 0.4;
    float cd = min(contactDist(p), depth * 1.6 + 0.02);
    float foam = (1.0 - smoothstep(0.0, 0.12 + 0.22 * fn, cd)) * smoothstep(0.25, 0.7, fn + 0.15);
    foam += smoothstep(0.8, 0.98, vnoise(p * 1.7 + t * vec2(0.12, 0.05)) * 0.7 + fn * 0.3) * 0.12 * st;
    foam = clamp(foam, 0.0, 1.0);
    vec3 col = mix(body, refl * 0.82, F);
    vec3 H = normalize(V + normalize(vec3(uFlashDir.x, 0.5, uFlashDir.z)));
    col += uFlash * pow(max(dot(N, H), 0.0), 120.0) * 4.0 * vec3(0.85, 0.9, 1.0);
    col += pow(max(dot(N, normalize(V + vec3(0.0, 0.8, -0.6))), 0.0), 60.0) * 0.12 * uSkyHor;
    col = mix(col, vec3(0.30, 0.29, 0.27) * (0.6 + 2.0 * lum) * (1.0 + 2.0 * uFlash), foam * 0.75);
    float alpha = mix(0.22, 0.95, murk);
    alpha = max(alpha, F * 0.9);
    alpha = max(alpha, foam * 0.85);
#ifdef WORLD
    float fogF = 1.0 - exp(-pow(uFogDensity * dist, 2.0));
    col = mix(col, uFogColor * (1.0 + uFlash * 1.5), fogF);
#endif
    gl_FragColor = vec4(col, alpha);
  }`;

const skyVert = /* glsl */`
  varying vec3 vDir;
  void main() { vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const skyFrag = /* glsl */`
  uniform float uTime, uFlash, uStorm, uHasPlate;
  uniform vec3 uTop, uHor, uFlashDir;
  uniform sampler2D uPlate;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
  void main() {
    vec3 d = normalize(vDir);
    float h = max(d.y, 0.0);
    vec2 uv = d.xz / (h + 0.09);
    float t = uTime;
    float c1 = fbm(uv * 0.55 + vec2(t * 0.012, t * 0.006));
    float c2 = fbm(uv * 1.3 - vec2(t * 0.025, -t * 0.01) + c1 * 1.5);
    float dens = smoothstep(0.3, 0.85, c1 * 0.65 + c2 * 0.55);
    vec3 base = mix(uHor, uTop, pow(h, 0.45));
    vec3 lightC = base * 1.25 + vec3(0.012, 0.013, 0.016);
    vec3 darkC = base * 0.42;
    vec3 col = mix(lightC, darkC, dens);
    if (uHasPlate > 0.5) {
      // photographed storm cloud deck (Poly Haven backplate), graded down to the storm palette, drifting with the wind
      float u = atan(d.x, -d.z) / 6.2831853 + 0.5 + t * 0.0012;
      float v = 1.0 - (90.0 - degrees(asin(clamp(d.y, -1.0, 1.0)))) / 99.0;
      vec3 p = texture2D(uPlate, vec2(u, clamp(v, 0.002, 0.998))).rgb;
      float lum = dot(p, vec3(0.3, 0.55, 0.15));
      vec3 graded = mix(darkC, lightC * 1.35, smoothstep(0.08, 0.55, lum)) * (0.7 + 0.6 * lum);
      col = mix(col, graded, 0.75 * smoothstep(0.0, 0.12, h));
      dens = mix(dens, 1.0 - smoothstep(0.1, 0.5, lum), 0.6);
    }
    // undersides catch a little light near the horizon, low scud
    col = mix(col, uHor * 1.05, smoothstep(0.18, 0.0, h) * 0.75);
    // lightning: lights the cloud mass around the strike, and the whole sky a bit
    vec3 fd = normalize(vec3(uFlashDir.x, 0.25, uFlashDir.z));
    float near = pow(max(dot(d, fd), 0.0), 6.0);
    col += uFlash * (vec3(0.6, 0.66, 0.85) * near * (0.8 + 2.2 * (1.0 - dens)) + vec3(0.2, 0.22, 0.28));
    if (d.y < 0.0) col = mix(col, uHor * 0.9, smoothstep(0.0, -0.08, d.y));
    gl_FragColor = vec4(col, 1.0);
  }`;

const rainVert = /* glsl */`
  attribute vec4 aSeed;
  attribute float aEnd;
  uniform float uTime, uStorm, uTop, uBottom, uNear, uFar;
  uniform vec2 uWind;
  varying float vA;
  void main() {
    float H = max(uTop - uBottom, 0.1);
    float sp = 8.5 + aSeed.w * 3.0;
    float f = fract(aSeed.z + uTime * sp / H);
    float y = uTop - f * H;
    vec3 p = vec3(aSeed.x + uWind.x * f * 0.8, y, aSeed.y + uWind.y * f * 0.8);
    float len = 0.28 + aSeed.w * 0.34;
    p += normalize(vec3(-uWind.x * 0.08, 1.0, -uWind.y * 0.08)) * len * aEnd;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    float dist = length(cameraPosition - wp.xyz);
    vA = step(fract(aSeed.z * 7.13 + aSeed.w * 3.1), uStorm) * (0.45 + 0.55 * aSeed.w);
    vA *= smoothstep(uNear * 0.4, uNear, dist) * (1.0 - smoothstep(uFar * 0.5, uFar, dist));
    vA *= mix(0.25, 1.0, aEnd);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const rainFrag = /* glsl */`
  uniform vec3 uColor; uniform float uFlash, uAlpha;
  varying float vA;
  void main() { gl_FragColor = vec4(uColor * (1.0 + uFlash * 3.0) * vA * uAlpha, 1.0); }`;

// ---------------------------------------------------------------- textures
function pavingLayout(seed) {
  // York-stone flags in courses over a 4 m tile
  const rr = mulberry(seed);
  const rows = []; let y = 0;
  const heights = [0.45, 0.6, 0.6, 0.75];
  while (y < 4 - 0.01) {
    let h = heights[Math.floor(rr() * heights.length)];
    if (y + h > 4) h = 4 - y;
    const stones = []; let x = rr() * -0.5;
    while (x < 4) { const w = 0.45 + rr() * 0.5; stones.push([x, w, rr(), rr()]); x += w; }
    rows.push({ y, h, stones }); y += h;
  }
  return rows;
}
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function pavingTextures() {
  const S = 1024, ppm = S / 4, rows = pavingLayout(21);
  const each = (c, fn) => rows.forEach((row) => row.stones.forEach((s) => {
    for (const off of [0, 4]) { const x = (s[0] + off) * ppm; if (x > S || x + s[1] * ppm < 0) continue; fn(c, x, row.y * ppm, s[1] * ppm, row.h * ppm, s[2], s[3]); }
  }));
  const map = makeTex(S, S, (c) => {
    c.fillStyle = '#2b2925'; c.fillRect(0, 0, S, S);
    const rr = mulberry(5);
    each(c, (c, x, y, w, h, a, b) => {
      const v = 92 + a * 34, warm = b * 10;
      c.fillStyle = `rgb(${v + warm},${v + warm * 0.6 - 2},${v - 8})`;
      c.fillRect(x + 3, y + 3, w - 6, h - 6);
      // weathering speckle and darker wet edges
      for (let i = 0; i < w * h / 70; i++) { const g = rr(); c.fillStyle = `rgba(${g > 0.5 ? 40 : 160},${g > 0.5 ? 38 : 150},${g > 0.5 ? 34 : 130},${0.05 + rr() * 0.08})`; c.fillRect(x + 3 + rr() * (w - 6), y + 3 + rr() * (h - 6), 1 + rr() * 3, 1 + rr() * 3); }
      const gr = c.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, 'rgba(20,18,15,0.18)'); gr.addColorStop(0.15, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(20,18,15,0.22)');
      c.fillStyle = gr; c.fillRect(x + 3, y + 3, w - 6, h - 6);
    });
    // lichen / dirt patches
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(40,42,30,${0.04 + rr() * 0.05})`; c.beginPath(); c.arc(rr() * S, rr() * S, 10 + rr() * 50, 0, 7); c.fill(); }
  });
  const rough = makeTex(S, S, (c) => {
    c.fillStyle = '#c8c8c8'; c.fillRect(0, 0, S, S);
    each(c, (c, x, y, w, h, a) => { const v = 95 + a * 60; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x + 3, y + 3, w - 6, h - 6); });
    const rr = mulberry(9);
    for (let i = 0; i < 26; i++) { // puddles: mirror-smooth
      const x = rr() * S, y = rr() * S, rx = 30 + rr() * 90, ry = rx * (0.4 + rr() * 0.5);
      const gr = c.createRadialGradient(x, y, 0, x, y, rx); gr.addColorStop(0, 'rgba(14,14,14,0.95)'); gr.addColorStop(0.7, 'rgba(14,14,14,0.8)'); gr.addColorStop(1, 'rgba(14,14,14,0)');
      c.fillStyle = gr; c.save(); c.translate(x, y); c.scale(1, ry / rx); c.beginPath(); c.arc(0, 0, rx, 0, 7); c.restore(); c.fill();
    }
  }, false);
  const bump = makeTex(S, S, (c) => {
    c.fillStyle = '#202020'; c.fillRect(0, 0, S, S);
    each(c, (c, x, y, w, h, a) => { const v = 150 + a * 40; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x + 4, y + 4, w - 8, h - 8); });
  }, false);
  return { map, rough, bump };
}

const WALLS = [
  { col: '#6e3426', brick: true }, { col: '#5f4434', brick: true }, { col: '#9a8463', brick: true },
  { col: '#c9c0aa' }, { col: '#7f979c' }, { col: '#8a9580' }, { col: '#958c7c', stone: true }, { col: '#d3cec2' },
];
const SHOP = [
  { name: 'BAKERY', paint: '#1f3a33' }, { name: 'CHEMIST', paint: '#16233f' }, { name: 'THE SWAN', paint: '#3b1414' }, { name: 'HARDWARE', paint: '#202020' },
  { name: 'BOOKS', paint: '#2d3b22' }, { name: 'NEWSAGENT', paint: '#4a1d2a' }, { name: 'CAFE', paint: '#28323a' }, { name: 'FLORIST', paint: '#33402f' },
];

// draws a terraced shop building, bottom-left at (ox, oy) in canvas px; layer: albedo | emissive | rough
function drawFacade(c, ox, oy, W, H, ppm, style, shop, layer, rr, upper = true) {
  const X = (m) => ox + m * ppm, Y = (m) => oy - m * ppm, S = (m) => m * ppm;
  const rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(X(x), Y(y + h), S(w), S(h)); };
  const A = layer === 'albedo', E = layer === 'emissive', R = layer === 'rough';
  // wall
  rect(0, 0, W, H + 2, A ? style.col : E ? '#000' : '#b4b4b4');
  if (A && (style.brick || style.stone)) {
    const ch = style.brick ? 0.075 : 0.3, cw = style.brick ? 0.225 : 0.6;
    for (let y = 0, row = 0; y < H + 2; y += ch, row++) {
      for (let x = (row % 2) * -cw / 2; x < W; x += cw) {
        const v = rr() - 0.5;
        c.fillStyle = v > 0 ? `rgba(255,235,210,${v * 0.16})` : `rgba(10,5,0,${-v * 0.22})`;
        c.fillRect(X(x) + 0.5, Y(y + ch) + 0.5, S(cw) - 1, S(ch) - 1);
      }
      c.fillStyle = 'rgba(200,190,175,0.10)'; c.fillRect(X(0), Y(y), S(W), Math.max(1, S(0.01)));
    }
  } else if (A) {
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(30,30,25,${rr() * 0.06})`; c.fillRect(X(rr() * W), Y(rr() * H), S(0.2 + rr()), S(0.2 + rr() * 2)); }
  }
  if (A) { // rain streaking from sills and the cornice
    for (let i = 0; i < 30; i++) { const x = rr() * W; const g = c.createLinearGradient(0, Y(H), 0, Y(H - 3)); g.addColorStop(0, 'rgba(20,20,18,0.25)'); g.addColorStop(1, 'rgba(20,20,18,0)'); c.fillStyle = g; c.fillRect(X(x), Y(H), S(0.08 + rr() * 0.2), S(3)); }
  }
  // upper floors: sash windows
  if (upper) {
    const n = Math.max(2, Math.floor(W / 2.3));
    for (let fl = 0; 3.95 + fl * 3.0 + 2.2 < H; fl++) {
      const y0 = 4.5 + fl * 3.0, wh = fl === 0 ? 1.8 : 1.55, ww = 0.95;
      for (let i = 0; i < n; i++) {
        const cx = W * (i + 0.5) / n, x0 = cx - ww / 2;
        const lit = rr() < 0.28;
        if (A) {
          rect(x0 - 0.12, y0 - 0.14, ww + 0.24, 0.12, '#b9b2a3');           // sill
          rect(x0 - 0.08, y0 + wh, ww + 0.16, 0.22, style.brick ? '#a59a86' : 'rgba(0,0,0,0.12)'); // lintel
          rect(x0, y0, ww, wh, '#e6e2d8');                                   // frame
          const gl = c.createLinearGradient(0, Y(y0 + wh), 0, Y(y0));
          gl.addColorStop(0, lit ? '#8a6a45' : '#3a4651'); gl.addColorStop(1, lit ? '#5a412a' : '#161b21');
          c.fillStyle = gl;
          for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) c.fillRect(X(x0 + 0.06 + px * (ww - 0.06) / 2), Y(y0 + 0.06 + (py + 1) * (wh - 0.1) / 2), S((ww - 0.18) / 2), S((wh - 0.22) / 2));
          if (lit && rr() < 0.7) { rect(x0 + 0.06, y0 + 0.08, 0.2, wh - 0.16, 'rgba(120,40,30,0.7)'); rect(x0 + ww - 0.26, y0 + 0.08, 0.2, wh - 0.16, 'rgba(120,40,30,0.7)'); }
        } else if (E) {
          if (lit) rect(x0 + 0.06, y0 + 0.06, ww - 0.12, wh - 0.12, `rgb(${150 + rr() * 60},${95 + rr() * 30},${45})`);
        } else rect(x0, y0, ww, wh, '#1a1a1a');
      }
    }
    // cornice / parapet
    rect(0, H - 0.45, W, 0.3, A ? '#b8b0a0' : E ? '#000' : '#999');
    rect(0, H - 0.5, W, 0.05, A ? 'rgba(0,0,0,0.35)' : E ? '#000' : '#999');
  }
  // shopfront 0..3.7 m
  const paint = shop.paint;
  rect(0, 0, W, 3.75, A ? paint : E ? '#000' : '#7a7a7a');
  rect(0, 3.6, W, 0.15, A ? '#c9c2b0' : E ? '#000' : '#8a8a8a');
  // fascia with sign
  if (A) {
    rect(0.25, 2.95, W - 0.5, 0.6, paint);
    c.strokeStyle = '#c8a860'; c.lineWidth = Math.max(1, S(0.02)); c.strokeRect(X(0.32), Y(3.48), S(W - 0.64), S(0.46));
    c.fillStyle = '#e8dcb8'; c.font = `700 ${Math.round(S(0.36))}px Georgia, "Times New Roman", serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(shop.name, X(W / 2), Y(3.24)); c.textAlign = 'left';
  }
  // window + door
  const doorW = 1.0, dx = W - 0.45 - doorW, wx0 = 0.45, wx1 = dx - 0.25;
  if (A) {
    rect(wx0, 0, wx1 - wx0, 0.55, 'rgba(0,0,0,0.25)'); // stall riser shading
    const g = c.createLinearGradient(0, Y(2.8), 0, Y(0.6));
    g.addColorStop(0, '#4a3e30'); g.addColorStop(1, '#1d1813');
    c.fillStyle = g; c.fillRect(X(wx0), Y(2.8), S(wx1 - wx0), S(2.2));
    // shelves and goods
    for (let i = 0; i < 3; i++) rect(wx0 + 0.1, 1.0 + i * 0.6, wx1 - wx0 - 0.2, 0.04, '#2b2218');
    for (let i = 0; i < 18; i++) rect(wx0 + 0.15 + rr() * (wx1 - wx0 - 0.4), 1.04 + Math.floor(rr() * 3) * 0.6, 0.12 + rr() * 0.15, 0.15 + rr() * 0.25, `hsl(${rr() * 360},30%,${25 + rr() * 20}%)`);
    const nm = Math.max(1, Math.round((wx1 - wx0) / 1.2));
    for (let i = 0; i <= nm; i++) rect(wx0 + (wx1 - wx0) * i / nm - 0.03, 0.6, 0.06, 2.2, paint);
    rect(wx0, 2.78, wx1 - wx0, 0.05, paint);
    // door
    rect(dx, 0, doorW, 2.1, '#1a1714'); rect(dx + 0.08, 0.95, doorW - 0.16, 1.05, '#2c2a26'); rect(dx + 0.1, 0.1, doorW - 0.2, 0.75, paint);
    rect(dx - 0.05, 2.1, doorW + 0.1, 0.6, '#3a3430'); // fanlight
  } else if (E) {
    const g = c.createLinearGradient(0, Y(2.8), 0, Y(0.6));
    const b = shop.lit === false ? 0 : 1;
    g.addColorStop(0, `rgb(${200 * b},${150 * b},${90 * b})`); g.addColorStop(1, `rgb(${110 * b},${70 * b},${35 * b})`);
    c.fillStyle = g; c.fillRect(X(wx0), Y(2.8), S(wx1 - wx0), S(2.2));
    rect(dx - 0.05, 2.1, doorW + 0.1, 0.6, `rgb(${90 * b},${60 * b},${30 * b})`);
  } else {
    rect(wx0, 0.6, wx1 - wx0, 2.2, '#161616'); rect(dx - 0.05, 2.1, doorW + 0.1, 0.6, '#161616');
  }
}

// ---------------------------------------------------------------- create
export async function create(ctx) {
  const { kit, group } = ctx;
  const low = ctx.quality === 'low';
  const origin = ctx.origin.clone();
  const rnd = ctx.rng(4040);
  const CR = 4 / 2.4; // cobble scan covers 2.4 m; the floor UVs are in 4 m tiles
  const [cobD, cobN, skyPlate, crateGL, woodCrateGL] = await Promise.all([
    TX('cobblestone_floor_001', 'diff', [CR, CR]), TX('cobblestone_floor_001', 'nor_gl', [CR, CR]),
    loadTexture('assets/hdri/kloppenheim_07_puresky/kloppenheim_07_puresky_2k_sky.jpg', { srgb: true, wrap: false }).catch(() => null),
    loadGLTF('assets/models/plastic_crate_01/plastic_crate_01_1k.gltf').catch(() => null),
    loadGLTF('assets/models/wooden_crate_01/wooden_crate_01_1k.gltf').catch(() => null),
  ]);
  const WET = { uWetL: { value: -3 }, uWetR: { value: 0 } };

  const vol = kit.makeLEDVolume({ revealMode: 'panels', radius: 11, arcDeg: 150, height: 7, center: [0, 0, 1], ceiling: true, ceilingHeight: 7.2 });
  const W = vol.world;

  // storm palette (linear)
  const SKY_TOP = new THREE.Color(0.030, 0.036, 0.044);
  const SKY_HOR = new THREE.Color(0.135, 0.150, 0.165);
  const FOG = new THREE.Color(0.105, 0.118, 0.130);
  const BODY = new THREE.Color(0.048, 0.039, 0.027);
  W.background = FOG.clone();
  W.fog = new THREE.FogExp2(FOG.clone(), 0.0105);

  // ---------- environment map for wet reflections (storm sky + warm shop glow)
  let envTex = null;
  try {
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { uTop: { value: SKY_TOP }, uHor: { value: SKY_HOR } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 uTop, uHor; varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = mix(uHor, uTop, pow(max(d.y,0.),0.5)); if (d.y < 0.) c = uHor*0.35; gl_FragColor = vec4(c*1.4,1.); }',
    })));
    const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.75, 0.38) });
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 2), warm); const a = i * 1.05; m.position.set(Math.sin(a) * 30, 2, Math.cos(a) * 30); m.lookAt(0, 2, 0); es.add(m); }
    const pm = new THREE.PMREMGenerator(ctx.renderer);
    envTex = pm.fromScene(es, 0.02).texture;
    pm.dispose();
  } catch (e) { envTex = null; }
  W.environment = envTex;

  // ---------- world lights (3)
  const hemi = new THREE.HemisphereLight(0x8494a6, 0x2c2822, 1.25); W.add(hemi);
  const skyDir = new THREE.DirectionalLight(0xa4b2c4, 0.55); skyDir.position.set(-20, 40, -30); W.add(skyDir);
  const flashW = new THREE.DirectionalLight(0xdfe8ff, 0); flashW.position.set(0, 60, -80); W.add(flashW);

  // ---------- sky dome
  const skyU = { uTime: { value: 0 }, uFlash: { value: 0 }, uStorm: { value: 1 }, uTop: { value: SKY_TOP }, uHor: { value: SKY_HOR }, uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
    uPlate: { value: skyPlate }, uHasPlate: { value: skyPlate ? 1 : 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.renderOrder = -10; W.add(sky);

  // ---------- paving (shared layout for the bay floor and the virtual quay)
  const pav = pavingTextures();
  const pavingMat = cobD ? new THREE.MeshStandardMaterial({ map: cobD, normalMap: cobN, roughnessMap: pav.rough, roughness: 0.95, metalness: 0, color: 0xb4ada2, envMapIntensity: 0.9 })
    : new THREE.MeshStandardMaterial({ map: pav.map, roughnessMap: pav.rough, bumpMap: pav.bump, bumpScale: 0.6, roughness: 0.8, metalness: 0, color: 0x9a968e, envMapIntensity: 0.9 });
  const pavingMatW = pavingMat.clone();
  addWet(pavingMat, WET); addWet(pavingMatW, WET);
  const quayG = planarUV(new THREE.PlaneGeometry(40, 96, 1, 1).rotateX(-Math.PI / 2).translate(-12, 0, -36), 4);
  const quayMesh = new THREE.Mesh(quayG, pavingMatW); W.add(quayMesh);
  // rain-soaked cobbles mirror the lamps, windows and shelter (one small extra render while the quay is dry)
  const wetRefl = kit.planarReflection(W, { planeY: ctx.origin.y, width: 480, height: 270 });
  wetRefl.patch(pavingMatW, { strength: 0.8, rough0: 0.3, rough1: 0.85, streak: 0.06, distort: 0.07 });
  wetRefl.patch(pavingMat, { strength: 0.8, rough0: 0.3, rough1: 0.85, streak: 0.06, distort: 0.07 });
  wetRefl.hide(quayMesh);

  // stone texture for embankments, bridge, church
  const stoneMap = makeTex(512, 512, (c, w, h) => {
    c.fillStyle = '#4a463e'; c.fillRect(0, 0, w, h);
    const r = mulberry(31);
    for (let y = 0, row = 0; y < h; y += 42, row++) for (let x = (row % 2) * -50; x < w; x += 100) {
      const v = 95 + r() * 40; c.fillStyle = `rgb(${v},${v - 4},${v - 14})`; c.fillRect(x + 2, y + 2, 96, 38);
      for (let i = 0; i < 20; i++) { c.fillStyle = `rgba(30,30,25,${r() * 0.12})`; c.fillRect(x + r() * 96, y + r() * 38, 3, 3); }
    }
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(25,30,20,0.25)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  stoneMap.repeat.set(1 / 4, 1 / 4);
  const stoneMat = addWet(new THREE.MeshStandardMaterial({ map: stoneMap, color: 0x9b968a, roughness: 0.7, roughnessMap: kit.noiseTexture(128, 17), envMapIntensity: 0.6 }), WET);

  // ---------- river channel, embankments, far bank
  const mudMat = new THREE.MeshStandardMaterial({ color: 0x2a251d, roughness: 0.9 });
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(36, 400).rotateX(-Math.PI / 2), mudMat); bed.position.set(26, -3.5, -100); W.add(bed);
  const grassMap = makeTex(256, 256, (c, w, h) => { c.fillStyle = '#2f3627'; c.fillRect(0, 0, w, h); const r = mulberry(8); for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(${40 + r() * 40},${50 + r() * 40},${30 + r() * 20},0.5)`; c.fillRect(r() * w, r() * h, 2, 2); } });
  grassMap.repeat.set(40, 60);
  const farBank = new THREE.Mesh(new THREE.PlaneGeometry(160, 320).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: grassMap, color: 0x8a8f80, roughness: 0.85 }));
  farBank.position.set(124, 0.6, -100); W.add(farBank);
  const embGeos = [];
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  embGeos.push(box(1.0, 3.6, 220, 7.5, -1.8, -90));    // quay wall
  embGeos.push(box(1.0, 4.2, 220, 44.5, -1.5, -90));   // far-bank wall
  embGeos.push(box(0.4, 0.95, 62, 7.8, 0.475, -23.5)); // parapet near
  embGeos.push(box(0.4, 0.95, 50, 7.8, 0.475, -90));   // parapet beyond the bridge
  for (let z = 6; z > -54; z -= 4) embGeos.push(box(0.5, 1.05, 0.5, 7.8, 0.52, z)); // piers in the parapet
  const embG = mergeGeometries(embGeos.map((g) => planarUVBox(g)));
  W.add(new THREE.Mesh(embG, stoneMat));

  // ---------- bridge: three segmental arches
  const bs = new THREE.Shape();
  bs.moveTo(3.5, 0.4); bs.lineTo(48.5, 0.4); bs.lineTo(48.5, -3.6); bs.lineTo(44, -3.6);
  const spans = [[44, 33.5], [31.5, 20.5], [18.5, 8]];
  spans.forEach(([a, b], i) => {
    const cx = (a + b) / 2, rx = (a - b) / 2;
    bs.lineTo(a, -2.9); bs.absellipse(cx, -2.9, rx, 2.25, 0, Math.PI, false); bs.lineTo(b, -3.6);
    if (i < 2) bs.lineTo(spans[i + 1][0], -3.6);
  });
  bs.lineTo(3.5, -3.6); bs.closePath();
  const bridgeG = new THREE.ExtrudeGeometry(bs, { depth: 8.6, bevelEnabled: false, curveSegments: 18 });
  bridgeG.translate(0, 0, -64.3);
  const bridge = new THREE.Mesh(bridgeG, stoneMat); W.add(bridge);
  const parG = mergeGeometries([box(45, 1.1, 0.45, 26, 0.95, -55.95), box(45, 1.1, 0.45, 26, 0.95, -64.05)].map(planarUVBox));
  W.add(new THREE.Mesh(parG, stoneMat));

  // ---------- terraced buildings from a facade atlas
  const CELL = [ // width, height (m) per atlas cell
    [7.2, 11.5], [6.4, 10.2], [8.0, 12.8], [6.8, 9.6], [7.6, 13.4], [6.0, 10.8], [7.8, 11.0], [6.6, 12.2],
  ];
  const AT = 2048, CPX = 512, PPM = CPX / 8;
  const drawAtlas = (layer) => (c) => {
    c.fillStyle = layer === 'rough' ? '#b0b0b0' : '#000'; c.fillRect(0, 0, AT, AT);
    const rr = mulberry(77);
    CELL.forEach(([w, h], i) => {
      const cx = (i % 4) * CPX, cy = Math.floor(i / 4) * 1024;
      c.save(); c.beginPath(); c.rect(cx, cy, CPX, 1024); c.clip();
      drawFacade(c, cx, cy + 1024, w, h, PPM, WALLS[i], Object.assign({}, SHOP[i], { lit: i !== 3 }), layer, rr);
      c.restore();
    });
  };
  const atlasMap = makeTex(AT, AT, drawAtlas('albedo'));
  const atlasEmi = makeTex(AT, AT, drawAtlas('emissive'));
  const atlasRough = makeTex(AT, AT, drawAtlas('rough'), false);
  [atlasMap, atlasEmi, atlasRough].forEach((t) => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; });
  const facadeMat = addWet(new THREE.MeshStandardMaterial({ map: atlasMap, roughnessMap: atlasRough, roughness: 1, emissive: 0xffffff, emissiveMap: atlasEmi, emissiveIntensity: 1.0, envMapIntensity: 0.8 }), WET);
  const slateN = kit.noiseTexture(128, 5); slateN.repeat.set(0.2, 0.2);
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x353a41, roughness: 0.62, roughnessMap: slateN, envMapIntensity: 0.7 });

  const facadeGeos = [], roofGeos = [];
  // facing: 'px' front faces +x, 'nx' faces -x, 'pz' faces +z. (fx, fz) = front-centre at ground.
  function building(facing, fx, fz, cell, depth = 10, baseY = 0) {
    const [w, h] = CELL[cell];
    const cu = (cell % 4) * CPX / AT, cv = 1 - (Math.floor(cell / 4) + 1) * 0.5;
    const du = w * PPM / AT, dv = h * PPM / AT;
    const sw = [cu + 6 / AT, cv + (h + 1) * PPM / AT]; // plain wall swatch just above the facade
    let g, frontFace;
    if (facing === 'px' || facing === 'nx') { g = new THREE.BoxGeometry(depth, h, w); frontFace = facing === 'px' ? 0 : 1; }
    else { g = new THREE.BoxGeometry(w, h, depth); frontFace = 4; }
    const uv = g.attributes.uv;
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f === frontFace) uv.setXY(i, cu + uv.getX(i) * du, cv + uv.getY(i) * dv);
      else uv.setXY(i, sw[0], sw[1]);
    }
    const off = facing === 'px' ? [-depth / 2, 0] : facing === 'nx' ? [depth / 2, 0] : [0, -depth / 2];
    g.translate(fx + off[0], baseY + h / 2, fz + off[1]);
    facadeGeos.push(g);
    // pitched roof and chimneys
    const rh = 2.6 + (cell % 3) * 0.4;
    const s = new THREE.Shape(); s.moveTo(-depth / 2 - 0.15, 0); s.lineTo(depth / 2 + 0.15, 0); s.lineTo(0, rh); s.closePath();
    let rg = new THREE.ExtrudeGeometry(s, { depth: w + 0.02, bevelEnabled: false });
    rg.translate(0, 0, -(w + 0.02) / 2);
    if (facing === 'pz') rg.rotateY(Math.PI / 2);
    rg.translate(fx + off[0], baseY + h - 0.35, fz + off[1]);
    roofGeos.push(rg);
    const ch = new THREE.BoxGeometry(0.7, 1.6, 1.1);
    const cuv = ch.attributes.uv; for (let i = 0; i < cuv.count; i++) cuv.setXY(i, sw[0], sw[1]);
    const along = facing === 'pz' ? [w / 2 - 0.6, 0] : [0, w / 2 - 0.6];
    ch.translate(fx + off[0] + along[0], baseY + h + rh - 0.6, fz + off[1] + along[1]);
    facadeGeos.push(ch);
  }
  // left terrace along the quay
  let zc = 9, ci = 0;
  const order = [2, 0, 5, 1, 4, 3, 6, 7, 0, 2, 5, 4, 1, 6];
  while (zc > -72) { const cell = order[ci++ % order.length]; const w = CELL[cell][0]; building('px', -17, zc - w / 2, cell); zc -= w; }
  // end of the street, facing the camera
  let xc = -17; ci = 3;
  while (xc < 6) { const cell = order[ci++ % order.length]; const w = CELL[cell][0]; building('pz', xc + w / 2, -72, cell); xc += w; }
  // far bank, facing the river (skip a gap where the bridge lands)
  zc = 24; ci = 6;
  while (zc > -150) {
    const cell = order[ci++ % order.length]; const w = CELL[cell][0];
    if (!(zc - w < -54 && zc > -66)) building('nx', 47, zc - w / 2, cell, 10, 0.6);
    zc -= w;
  }
  W.add(new THREE.Mesh(mergeGeometries(facadeGeos), facadeMat));
  W.add(new THREE.Mesh(mergeGeometries(roofGeos.map((g) => g.index ? g.toNonIndexed() : g)), slateMat));

  // church with a spire across the river
  const churchGeos = [
    box(12, 11, 26, 78, 0.6 + 5.5, -96), box(6.5, 22, 6.5, 78, 0.6 + 11, -80),
    box(7.2, 0.8, 7.2, 78, 0.6 + 22.4, -80),
  ].map(planarUVBox);
  const spire = new THREE.ConeGeometry(3.4, 19, 4, 1).rotateY(Math.PI / 4).translate(78, 0.6 + 22.8 + 9.5, -80);
  churchGeos.push(planarUVBox(spire));
  const nave = new THREE.Mesh(mergeGeometries(churchGeos.map((g) => g.index ? g.toNonIndexed() : g)), stoneMat); W.add(nave);
  const naveRoof = new THREE.Shape(); naveRoof.moveTo(-6.3, 0); naveRoof.lineTo(6.3, 0); naveRoof.lineTo(0, 5); naveRoof.closePath();
  const nr = new THREE.ExtrudeGeometry(naveRoof, { depth: 26, bevelEnabled: false }); nr.translate(78, 11.6, -109);
  W.add(new THREE.Mesh(nr, slateMat));

  // distant hills (silhouettes in the rain haze)
  const hillG = new THREE.PlaneGeometry(2400, 2400, 96, 96).rotateX(-Math.PI / 2);
  { const p = hillG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const d = Math.hypot(x - 20, z + 60); const k = THREE.MathUtils.smoothstep(d, 180, 600); p.setY(i, -6 + k * (40 + 30 * Math.sin(x * 0.006 + 1.3) * Math.cos(z * 0.005) + 18 * Math.sin(x * 0.017 + z * 0.011))); } hillG.computeVertexNormals(); }
  W.add(new THREE.Mesh(hillG, new THREE.MeshStandardMaterial({ color: 0x2b3229, roughness: 1 })));

  // trees on the far bank (dark masses that sway a little)
  const treeN = low ? 10 : 20;
  const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x1f2a1c, roughness: 0.95, flatShading: true }), treeN);
  const treeBase = [];
  for (let i = 0; i < treeN; i++) treeBase.push([60 + rnd() * 50, 0.6 + 4 + rnd() * 3, -20 - rnd() * 120, 3 + rnd() * 2.5, rnd() * 6]);
  W.add(trees);

  // quay lamp posts (instanced) with lit lanterns
  const lampZ = [-14, -27, -40, -51, -70, -83, -96];
  const postI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.11, 4.2, 8).translate(0, 2.1, 0), new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.4, metalness: 0.6 }), lampZ.length);
  const headI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.14, 0.5, 6).translate(0, 4.45, 0), new THREE.MeshStandardMaterial({ color: 0x332211, emissive: 0xffb466, emissiveIntensity: 3.5 }), lampZ.length);
  const m4 = new THREE.Matrix4();
  lampZ.forEach((z, i) => { m4.makeTranslation(7.2, 0, z); postI.setMatrixAt(i, m4); headI.setMatrixAt(i, m4); });
  W.add(postI, headI);

  // ---------- water (shared shader)
  const LAMPS = [new THREE.Vector3(2.4, 4.05, -7.6), ...lampZ.map((z) => new THREE.Vector3(7.2, 4.45, z))];
  const commonU = () => ({
    uTime: { value: 0 }, uLevel: { value: 0 }, uStorm: { value: 1 }, uFlash: { value: 0 },
    uBody: { value: BODY }, uSkyTop: { value: SKY_TOP }, uSkyHor: { value: SKY_HOR },
    uFogColor: { value: FOG }, uFogDensity: { value: W.fog.density }, uFlashDir: { value: skyU.uFlashDir.value },
    uOrigin: { value: origin }, uLamps: { value: LAMPS },
  });
  const waterW = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: commonU(), vertexShader: waterVert, fragmentShader: waterFrag, transparent: true, depthWrite: false, defines: { WORLD: 1, NLAMP: 8 },
  }));
  waterW.renderOrder = 2; W.add(waterW);

  // ---------- rain (world): streaks beyond the wall
  function rainGeo(n, place) {
    const seed = new Float32Array(n * 8), end = new Float32Array(n * 2), pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const [x, z] = place();
      const ph = rnd(), w = rnd();
      for (let e = 0; e < 2; e++) { seed.set([x, z, ph, w], i * 8 + e * 4); end[i * 2 + e] = e; pos.set([x, 0, z], i * 6 + e * 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, -20), 200);
    return g;
  }
  wetRefl.hide(waterW);
  const rainMat = (o) => new THREE.ShaderMaterial({
    uniforms: Object.assign({ uTime: { value: 0 }, uStorm: { value: 1 }, uTop: { value: 18 }, uBottom: { value: 0 }, uNear: { value: 2 }, uFar: { value: 60 }, uWind: { value: new THREE.Vector2(1.4, 0.6) }, uColor: { value: new THREE.Color(0.5, 0.54, 0.6) }, uFlash: { value: 0 }, uAlpha: { value: 0.5 } }, o),
    vertexShader: rainVert, fragmentShader: rainFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const rainWGeo = rainGeo(low ? 3500 : 7000, () => {
    for (;;) {
      const x = -30 + rnd() * 60, z = 4 - rnd() * 60;
      if (Math.hypot(x, z - 1) > 11.6) return [x, z];
    }
  });
  const rainW = new THREE.LineSegments(rainWGeo, rainMat({ uTop: { value: 16 }, uBottom: { value: -2 }, uNear: { value: 12 }, uFar: { value: 55 }, uAlpha: { value: 0.2 } }));
  rainW.frustumCulled = false; rainW.renderOrder = 5; W.add(rainW);
  wetRefl.hide(rainW);

  // ---------- debris (instanced, both scenes)
  const firstMesh = (g, name) => { if (!g) return null; let m = null; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh && (!m || o.name === name)) m = o; }); return m && { geometry: m.geometry.clone().applyMatrix4(m.matrixWorld).translate(0, -0.06, 0), material: m.material }; };
  const crateMesh = firstMesh(crateGL);
  function debrisSet(scene, count, area, inside, matOpts) {
    const crateM = new THREE.MeshStandardMaterial({ color: 0x8a6d44, roughness: 0.8, map: kit.noiseTexture(64, 3), envMapIntensity: 0.5 });
    const bottleM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.85, envMapIntensity: 1.2 });
    const leafM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide });
    Object.assign(crateM, matOpts); Object.assign(bottleM, matOpts); Object.assign(leafM, matOpts);
    let crateG = new THREE.BoxGeometry(0.55, 0.3, 0.38);
    if (crateMesh) { crateG = crateMesh.geometry; Object.assign(crateM, { map: crateMesh.material.map, normalMap: crateMesh.material.normalMap, roughnessMap: crateMesh.material.roughnessMap, roughness: 1 }); }
    const bottleG = new THREE.CylinderGeometry(0.036, 0.036, 0.26, 8).rotateZ(Math.PI / 2);
    const leafG = new THREE.PlaneGeometry(0.09, 0.055).rotateX(-Math.PI / 2);
    const sets = [
      [new THREE.InstancedMesh(crateG, crateM, count[0]), 0.09, [0x8a6d44, 0x5c6b78, 0x3a5c3e, 0x7a2d24]],
      [new THREE.InstancedMesh(bottleG, bottleM, count[1]), 0.012, [0x3f6b3a, 0x6b4a22, 0xc9d6dc, 0x88a8b8]],
      [new THREE.InstancedMesh(leafG, leafM, count[2]), -0.004, [0x4a3a1f, 0x5a4a22, 0x3a3a1c, 0x6b5a2e]],
    ];
    const items = [];
    sets.forEach(([im, draft, cols], s) => {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < im.count; i++) {
        let x, z; do { x = area[0] + rnd() * (area[1] - area[0]); z = area[2] + rnd() * (area[3] - area[2]); } while (!inside(x, z));
        items.push({ im, i, x, z, draft, ph: rnd() * 6.28, sp: 0.5 + rnd(), yaw: rnd() * 6.28, s });
        im.setColorAt(i, new THREE.Color(cols[Math.floor(rnd() * cols.length)]).multiplyScalar(0.7 + rnd() * 0.5));
      }
      im.frustumCulled = false;
      scene.add(im);
    });
    return { items, meshes: sets.map((x) => x[0]) };
  }
  // a few big wooden crates riding the flood in the street (scan)
  const woodCrate = firstMesh(woodCrateGL, 'wooden_crate_01');
  const bigCrates = [];
  if (woodCrate) {
    const spots = [[-4.5, -15], [3.0, -21], [-9.5, -29], [1.0, -38], [-6.0, -47]];
    const im = new THREE.InstancedMesh(woodCrate.geometry, woodCrate.material, spots.length);
    im.frustumCulled = false; W.add(im);
    spots.forEach(([x, z], i) => bigCrates.push({ im, i, x, z, ph: i * 1.9, yaw: i * 0.8 }));
  }
  const debrisW = debrisSet(W, low ? [6, 14, 60] : [12, 30, 140], [-16, 43, -70, 0], (x, z) => Math.hypot(x, z - 1) > 12 && !(x > 4 && x < 48 && z < -55 && z > -65), {});

  // =============================================================== physical set (bay)
  // floor dressing: the same paving as the virtual quay, up to a shallow cove at the wall
  const bayFloorG = planarUV(new THREE.PlaneGeometry(27.8, 19.6, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.005, -2.4), 4);
  pavingMat.envMap = envTex; pavingMat.color.set(cobD ? 0x9c968c : 0x8a867f);
  const bayFloor = new THREE.Mesh(bayFloorG, pavingMat); bayFloor.receiveShadow = true; group.add(bayFloor);
  { // cove: ramps from the floor up over the rubber kick at the wall base
    const seg = 64, a0 = -75 * Math.PI / 180, a1 = 75 * Math.PI / 180, pos = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (a1 - a0) * i / seg;
      for (const [r, y] of [[10.35, 0.005], [10.95, 0.13]]) pos.push(Math.sin(a) * r, y, 1 - Math.cos(a) * r);
    }
    for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    planarUV(g, 4);
    group.add(new THREE.Mesh(g, pavingMat));
  }

  const paint = (color, rough = 0.45, metal = 0.2) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: envTex, envMapIntensity: 0.9 });
  const ironMat = paint(0x15171a, 0.38, 0.55);
  const boxes = []; // foam/contact footprint for the bay water [cx, cz, hx, hz, rotY]

  // --- bus shelter
  const shelter = new THREE.Group();
  {
    const L = 3.2, D = 1.3, Hs = 2.45;
    const frameM = paint(0x2a2d31, 0.4, 0.6);
    for (const [x, z] of [[-L / 2, -D / 2], [L / 2, -D / 2], [-L / 2, D / 2], [L / 2, D / 2], [0, -D / 2]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, Hs, 0.07), frameM); p.position.set(x, Hs / 2, z); shelter.add(p);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(L + 0.3, 0.09, D + 0.35), frameM); roof.position.set(0, Hs + 0.04, 0.05); roof.rotation.x = 0.05; shelter.add(roof);
    const glassM = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.16, envMap: envTex, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(L, 2.1), glassM); back.position.set(0, 1.15, -D / 2); shelter.add(back);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(D * 0.9, 2.1), glassM); e.rotation.y = Math.PI / 2; e.position.set(s * L / 2, 1.15, -0.05); shelter.add(e); }
    // rails on the glass, perch seat
    const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.04, 0.05), frameM); rail.position.set(0, 0.12, -D / 2); shelter.add(rail);
    const rail2 = rail.clone(); rail2.position.y = 2.2; shelter.add(rail2);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.28), paint(0x6d7277, 0.35, 0.7)); seat.position.set(-0.5, 0.72, -D / 2 + 0.2); shelter.add(seat);
    // lit advert panel at one end: a flood warning poster
    const ad = kit.canvasTexture(256, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0e3a5a'); g.addColorStop(1, '#06202f'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f2c230'; c.fillRect(18, 30, w - 36, 90);
      c.fillStyle = '#111'; c.font = '800 46px Arial, sans-serif'; c.textAlign = 'center'; c.fillText('FLOOD', w / 2, 92);
      c.fillStyle = '#eaf2f6'; c.font = '700 34px Arial, sans-serif'; c.fillText('WARNING', w / 2, 170); c.fillText('IN FORCE', w / 2, 212);
      c.font = '400 20px Arial, sans-serif'; ['Move valuables upstairs', 'Do not walk or drive', 'through flood water'].forEach((t, i) => c.fillText(t, w / 2, 290 + i * 32));
      c.strokeStyle = '#eaf2f6'; c.lineWidth = 4; c.beginPath(); for (let i = 0; i < 3; i++) { c.moveTo(40, 420 + i * 22); for (let x = 40; x <= w - 40; x += 8) c.lineTo(x, 420 + i * 22 + Math.sin(x * 0.08) * 6); } c.stroke();
    });
    const adBox = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.75, 1.2), frameM); adBox.position.set(L / 2 + 0.09, 1.15, -0.05); shelter.add(adBox);
    const adFace = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.6), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: ad, emissiveIntensity: 0.9, roughness: 0.1 }));
    adFace.rotation.y = -Math.PI / 2; adFace.position.set(L / 2 + 0.005, 1.15, -0.05); shelter.add(adFace);
    const adOut = adFace.clone(); adOut.rotation.y = Math.PI / 2; adOut.position.x = L / 2 + 0.175; shelter.add(adOut);
    // bus stop flag
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.9, 10), frameM); pole.position.set(-L / 2 - 0.6, 1.45, 0.4); shelter.add(pole);
    const flagT = kit.canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#1b5e3a'; c.lineWidth = 16; c.strokeRect(8, 8, w - 16, h - 16);
      c.fillStyle = '#1b5e3a'; c.font = '800 58px Arial, sans-serif'; c.textAlign = 'center'; c.fillText('BUS', w / 2, 96); c.fillText('STOP', w / 2, 160);
      c.fillStyle = '#222'; c.font = '700 30px Arial, sans-serif'; c.fillText('12  X4  27', w / 2, 220);
    });
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.03), [paint(0xeeeeee), paint(0xeeeeee), paint(0xeeeeee), paint(0xeeeeee), new THREE.MeshStandardMaterial({ map: flagT, roughness: 0.4 }), new THREE.MeshStandardMaterial({ map: flagT, roughness: 0.4 })]);
    flag.rotation.y = Math.PI / 2; flag.position.set(-L / 2 - 0.6, 2.6, 0.4); shelter.add(flag);
  }
  shelter.position.set(5.3, 0, -4.9); shelter.rotation.y = 0.55 - Math.PI / 2; group.add(shelter);
  {
    const r = shelter.rotation.y, c = Math.cos(r), sn = Math.sin(r);
    const toW = (lx, lz) => [5.3 + c * lx + sn * lz, -4.9 - sn * lx + c * lz];
    boxes.push([...toW(0, -0.65), 1.62, 0.05, r]);   // back glass
    boxes.push([...toW(1.69, -0.05), 0.1, 0.62, r]); // advert end
    boxes.push([...toW(-1.6, 0.65), 0.05, 0.05, r], [...toW(1.6, 0.65), 0.05, 0.05, r], [...toW(-2.2, 0.4), 0.05, 0.05, r]);
  }

  // no one waits in the shelter: a real person would be standing in the rising (digital) water
  const actors = { update() {} };

  // --- bench (cast-iron ends, timber slats)
  const bench = new THREE.Group();
  {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2e, roughness: 0.6, map: kit.noiseTexture(128, 12), envMap: envTex, envMapIntensity: 0.6 });
    for (const x of [-0.8, 0.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.5), ironMat); leg.position.set(x, 0.225, 0); bench.add(leg);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.5), ironMat); arm.position.set(x, 0.66, 0.02); bench.add(arm);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), ironMat); back.position.set(x, 0.7, -0.24); back.rotation.x = -0.15; bench.add(back);
    }
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.035, 0.09), wood); s.position.set(0, 0.46, -0.18 + i * 0.12); bench.add(s); }
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.09, 0.03), wood); s.position.set(0, 0.62 + i * 0.12, -0.26 - i * 0.02); bench.add(s); }
  }
  bench.position.set(-1.6, 0, -7.4); bench.rotation.y = 0.12; group.add(bench);
  boxes.push([-1.6, -7.4, 0.9, 0.26, 0.12]);

  // --- pillar post box (generic red pillar box, no markings)
  const post = new THREE.Group();
  {
    const red = paint(0x8c0f0b, 0.32, 0.1);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 1.32, 32), red); body.position.y = 0.66; post.add(body);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), red); cap.position.y = 1.36; cap.scale.y = 0.55; post.add(cap);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.07, 32), red); lip.position.y = 1.34; post.add(lip);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.31, 0.12, 32), ironMat); base.position.y = 0.06; post.add(base);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.05), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 })); slot.position.set(0, 1.15, 0.26); post.add(slot);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.01), paint(0xdedad0, 0.5, 0)); plate.position.set(0, 0.92, 0.27); post.add(plate);
  }
  post.position.set(-3.7, 0, -5.5); post.rotation.y = 0.5; group.add(post);
  boxes.push([-3.7, -5.5, 0.28, 0.28, 0]);

  // --- shopfront flat with bracing, sandbags at the door
  const flat = new THREE.Group();
  const FW = 4.2, FH = 4.4;
  {
    const S = 128, pw = Math.round(FW * S), ph = Math.round(FH * S);
    const rr1 = mulberry(55), rr2 = mulberry(55), rr3 = mulberry(55);
    const shop = { name: 'HARDWARE', paint: '#233a2e' };
    const fmap = kit.canvasTexture(pw, ph, (c) => drawFacade(c, 0, ph, FW, FH, S, WALLS[0], shop, 'albedo', rr1, false));
    const femi = kit.canvasTexture(pw, ph, (c) => drawFacade(c, 0, ph, FW, FH, S, WALLS[0], shop, 'emissive', rr2, false));
    const frough = makeTex(pw, ph, (c) => drawFacade(c, 0, ph, FW, FH, S, WALLS[0], shop, 'rough', rr3, false), false);
    const fm = addWet(new THREE.MeshStandardMaterial({ map: fmap, emissiveMap: femi, emissive: 0xffffff, emissiveIntensity: 0.55, roughnessMap: frough, roughness: 1, envMap: envTex, envMapIntensity: 0.8 }), WET);
    const back = paint(0x6b5a44, 0.85, 0);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(FW, FH, 0.12), [back, back, back, back, fm, back]);
    panel.position.set(0, FH / 2, 0); flat.add(panel);
    // proud details: fascia, sill, pilasters
    const pm = paint(0x233a2e, 0.35, 0.1);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(FW - 0.4, 0.62, 0.12), pm); fascia.position.set(0, 3.24, 0.1); flat.add(fascia);
    fascia.material = [pm, pm, pm, pm, fm, pm];
    // map the fascia front to the same texture region
    { const uv = fascia.geometry.attributes.uv; for (let k = 16; k < 20; k++) { uv.setXY(k, (0.2 + uv.getX(k) * (FW - 0.4)) / FW, (2.93 + uv.getY(k) * 0.62) / FH); } }
    for (const x of [-FW / 2 + 0.17, FW / 2 - 0.17]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.0, 0.1), pm); p.position.set(x, 1.5, 0.09); flat.add(p); }
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 2.2), new THREE.MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.32, envMap: envTex, envMapIntensity: 1.8 }));
    glass.position.set(-FW / 2 + 0.45 + 1.0, 1.7, 0.075); flat.add(glass);
    // stage bracing behind (a flat, not a building)
    const timber = new THREE.MeshStandardMaterial({ color: 0xa88458, roughness: 0.85 });
    for (const x of [-1.5, 0, 1.5]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.4, 0.1), timber); br.position.set(x, 1.45, -0.95); br.rotation.x = 0.55; flat.add(br);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.5), timber); foot.position.set(x, 0.03, -0.78); flat.add(foot);
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.35), ironMat); w.position.set(x, 0.09, -1.35); flat.add(w);
    }
  }
  const FLAT_ROT = Math.PI / 2 - 0.62;
  flat.position.set(-7.7, 0, -3.1); flat.rotation.y = FLAT_ROT; group.add(flat);
  boxes.push([-7.7, -3.1, FW / 2, 0.08, FLAT_ROT]);
  // sandbags (instanced), stacked across the shop door
  const bagG = new THREE.SphereGeometry(1, 14, 8); bagG.scale(0.3, 0.1, 0.19);
  const bagM = new THREE.MeshStandardMaterial({ color: 0x8a7650, roughness: 0.95, map: kit.noiseTexture(128, 23), bumpMap: kit.noiseTexture(128, 29), bumpScale: 2, envMap: envTex, envMapIntensity: 0.3 });
  const bagLayout = [];
  for (let r = 0; r < 3; r++) { const n = 4 - r; for (let i = 0; i < n; i++) bagLayout.push([(i - (n - 1) / 2) * 0.58, 0.09 + r * 0.17, 0, (i * 7 + r * 3) % 5 * 0.05]); }
  const bags = new THREE.InstancedMesh(bagG, bagM, bagLayout.length);
  {
    const doorLocalX = FW / 2 - 0.45 - 0.5; // door centre in flat-local x
    const c = Math.cos(FLAT_ROT), s = Math.sin(FLAT_ROT);
    const o = new THREE.Object3D();
    bagLayout.forEach(([x, y, z, jit], i) => {
      const lx = doorLocalX + x * 0.9, lz = 0.45 + z;
      o.position.set(-7.7 + c * lx + s * lz, y, -3.1 - s * lx + c * lz);
      o.rotation.set(jit * 0.6, FLAT_ROT + jit, jit * 0.3); o.updateMatrix(); bags.setMatrixAt(i, o.matrix);
    });
    const bx = -7.7 + c * doorLocalX + s * 0.45, bz = -3.1 - s * doorLocalX + c * 0.45;
    boxes.push([bx, bz, 1.2, 0.22, FLAT_ROT]);
  }
  group.add(bags);

  // --- Victorian street lamp, lit (one warm practical light)
  const lamp = new THREE.Group();
  {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.6, 12), ironMat); base.position.y = 0.3; lamp.add(base);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 3.3, 12), ironMat); col.position.y = 2.2; lamp.add(col);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.04), ironMat); bar.position.y = 3.5; lamp.add(bar);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.13, 0.55, 6), new THREE.MeshStandardMaterial({ color: 0x2a1c0e, emissive: 0xffb062, emissiveIntensity: 4, roughness: 0.2 }));
    lantern.position.y = 4.05; lamp.add(lantern);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.3, 6), ironMat); top.position.y = 4.48; lamp.add(top);
  }
  lamp.position.set(2.4, 0, -7.6); group.add(lamp);
  boxes.push([2.4, -7.6, 0.24, 0.24, 0]);
  const lampLight = new THREE.PointLight(0xffaa5e, 4, 8, 2); lampLight.position.set(2.4, 3.95, -7.6); group.add(lampLight);

  // --- bollards
  for (const [x, z] of [[0.6, -3.6], [-0.9, -2.9]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.95, 16), ironMat); b.position.set(x, 0.475, z); group.add(b);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 8), ironMat); cap.position.set(x, 0.95, z); group.add(cap);
    boxes.push([x, z, 0.12, 0.12, 0]);
  }

  // --- demountable flood barrier across the front of the bay (keeps the CG water "in")
  {
    const alu = new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: 0.4, metalness: 0.85, map: kit.noiseTexture(128, 41), envMap: envTex, envMapIntensity: 1 });
    const beamG = [];
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) beamG.push(new THREE.BoxGeometry(13.0, 0.19, 0.12).translate(s * 7.35, 0.1 + i * 0.2, 7.3));
    // the crew gap: two spare stop-logs lying on the floor beside it
    beamG.push(new THREE.BoxGeometry(2.6, 0.19, 0.12).translate(-2.3, 0.095, 7.85), new THREE.BoxGeometry(2.6, 0.19, 0.12).rotateY(0.04).translate(-2.25, 0.285, 7.86));
    group.add(new THREE.Mesh(mergeGeometries(beamG), alu));
    const postG = [];
    for (const x of [-13.8, -11.04, -8.28, -5.52, -2.76, -0.86, 0.86, 2.76, 5.52, 8.28, 11.04, 13.8]) postG.push(new THREE.BoxGeometry(0.16, 1.48, 0.22).translate(x, 0.74, 7.3), new THREE.BoxGeometry(0.4, 0.04, 0.5).translate(x, 0.02, 7.45));
    group.add(new THREE.Mesh(mergeGeometries(postG), paint(0x2b3036, 0.5, 0.6)));
    // yellow-black hazard tape on the jambs of the gap
    const tape = kit.canvasTexture(64, 256, (c, w, h) => { c.fillStyle = '#f2c230'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; for (let y = -64; y < h; y += 48) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + 32); c.lineTo(w, y + 56); c.lineTo(0, y + 24); c.fill(); } });
    for (const x of [-0.86, 0.86]) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1.4), new THREE.MeshStandardMaterial({ map: tape, roughness: 0.6 })); t.position.set(x, 0.74, 7.415); group.add(t); }
  }

  // --- bay lights: cold storm top light (plus wall spill and the lamp)
  const topLight = new THREE.PointLight(0xa8b8cc, 30, 22, 1.4); topLight.position.set(-1, 8.2, -1.5); group.add(topLight);
  vol.setSpill(0x9fb2c8, 14);

  // --- bay water
  const NBOX = 14;
  while (boxes.length < NBOX) boxes.push([100, 100, 0.01, 0.01, 0]);
  const bayU = commonU();
  bayU.uBox = { value: boxes.slice(0, NBOX).map(([x, z, hx, hz]) => new THREE.Vector4(x, z, hx, hz)) };
  bayU.uRot = { value: boxes.slice(0, NBOX).map((b) => new THREE.Vector2(Math.cos(b[4]), Math.sin(b[4]))) };
  const waterB = new THREE.Mesh(new THREE.PlaneGeometry(27.8, 19.4, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -2.4), new THREE.ShaderMaterial({
    uniforms: bayU, vertexShader: waterVert, fragmentShader: waterFrag, transparent: true, depthWrite: false, defines: { BAY: 1, NBOX, NLAMP: 8 },
  }));
  waterB.renderOrder = 2; group.add(waterB);

  // bay rain (inside the volume only)
  const rainBGeo = rainGeo(low ? 900 : 1800, () => {
    for (;;) { const x = -12.5 + rnd() * 25, z = -9.5 + rnd() * 16.5; if (z > 1 || Math.hypot(x, z - 1) < 10.6) return [x, z]; }
  });
  const rainB = new THREE.LineSegments(rainBGeo, rainMat({ uTop: { value: 7.0 }, uNear: { value: 2.2 }, uFar: { value: 20 }, uAlpha: { value: 0.16 }, uColor: { value: new THREE.Color(0.55, 0.6, 0.68) } }));
  rainB.frustumCulled = false; rainB.renderOrder = 5; group.add(rainB);

  const debrisB = debrisSet(group, low ? [3, 8, 40] : [6, 16, 90], [-10, 10, -9.2, 6.8], (x, z) => (z > 1 ? Math.abs(x) < 12.5 : Math.hypot(x, z - 1) < 10.2) && z < 6.8, { envMap: envTex });

  // =============================================================== controls (walk mode only)
  const ui = { level: null, storm: 0.8 };
  try {
    const host = ctx.ui && ctx.ui.controls;
    if (host) {
      const mk = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
      const lvl = mk('<label>Water level: <span data-v>follows the stage</span><input type="range" min="0" max="130" step="1" value="0"></label>');
      const auto = mk('<button type="button" aria-pressed="true">Reset: water follows the stage</button>');
      const storm = mk('<label>Storm intensity (rain and lightning): <span data-v>80%</span><input type="range" min="0" max="100" step="1" value="80"></label>');
      const lv = lvl.querySelector('[data-v]'), li = lvl.querySelector('input'), sv = storm.querySelector('[data-v]'), si = storm.querySelector('input');
      li.addEventListener('input', () => { ui.level = +li.value / 100; lv.textContent = `${(+li.value / 100).toFixed(2)} m`; auto.setAttribute('aria-pressed', 'false'); });
      auto.addEventListener('click', () => { ui.level = null; lv.textContent = 'follows the stage'; auto.setAttribute('aria-pressed', 'true'); });
      si.addEventListener('input', () => { ui.storm = +si.value / 100; sv.textContent = `${si.value}%`; });
      host.append(lvl, auto, storm);
    }
  } catch (e) { /* controls are optional */ }

  // =============================================================== update
  const o3 = new THREE.Object3D();
  const groundAt = (x, z, world) => (world ? (x > 8 && x < 44 ? -3.5 : x >= 44 ? 0.6 : 0) : 0);
  function updateDebris(set, L, t, world, worldVis) {
    set.items.forEach((d) => {
      const dx = 0.5 * Math.sin(t * 0.06 * d.sp + d.ph) + (world ? 0.8 * Math.sin(t * 0.03 + d.ph * 2) : 0);
      const dz = 0.4 * Math.cos(t * 0.05 * d.sp + d.ph * 1.3);
      const x = d.x + dx, z = d.z + dz;
      const depth = L - groundAt(x, z, world);
      const vis = depth > (d.s === 2 ? 0.02 : 0.14) && worldVis > 0.02;
      const bob = (d.s === 0 ? 0.025 : 0.012) * Math.sin(t * (1.4 + d.sp * 0.6) + d.ph);
      o3.position.set(x, L - d.draft + bob, z);
      o3.rotation.set(0.07 * Math.sin(t * 1.1 + d.ph), d.yaw + 0.15 * Math.sin(t * 0.2 + d.ph), 0.07 * Math.cos(t * 1.3 + d.ph));
      o3.scale.setScalar(vis ? 1 : 0);
      o3.updateMatrix(); d.im.setMatrixAt(d.i, o3.matrix);
    });
    set.meshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }

  return {
    update(state) {
      const t = state.time, r = clamp01(state.reveal);
      const walk = state.mode === 'walk';
      const storm = walk ? ui.storm : 0.85;
      // phase 1: the world comes up on the wall; phase 2: the water rises
      const worldV = clamp01(r / 0.4);
      const f = clamp01((r - 0.4) / 0.6);
      let L = f < 0.25 ? -2.4 + 2.4 * (f / 0.25) : 1.12 * ((f - 0.25) / 0.75);
      if (walk && ui.level !== null) L = ui.level > 0.005 ? ui.level : -1.0;
      vol.setReveal(worldV);
      actors.update(t);

      const lt = lightning(t, storm, !walk, state.localTime);
      const fl = lt.f * worldV;
      const fd = skyU.uFlashDir.value.set(Math.sin(lt.az), 0, -Math.cos(lt.az));
      void fd;

      skyU.uTime.value = t; skyU.uFlash.value = fl; skyU.uStorm.value = storm;
      flashW.intensity = fl * 5; flashW.position.set(Math.sin(lt.az) * 80, 60, -Math.cos(lt.az) * 80);
      hemi.intensity = 1.25 + fl * 1.5;
      W.fog.color.copy(FOG).multiplyScalar(1 + fl * 1.2);
      W.background.copy(W.fog.color);

      for (const m of [waterW.material, waterB.material]) {
        const u = m.uniforms;
        u.uTime.value = t; u.uLevel.value = L; u.uStorm.value = storm; u.uFlash.value = fl;
      }
      waterW.position.y = L;
      waterB.position.y = Math.max(L, 0.003);
      waterB.visible = L > 0.003 && (worldV > 0.01 || (walk && ui.level !== null));
      waterW.visible = worldV > 0.001;

      const rainAmt = storm * worldV;
      for (const [rm, mat] of [[rainW, rainW.material], [rainB, rainB.material]]) {
        mat.uniforms.uTime.value = t; mat.uniforms.uStorm.value = rainAmt; mat.uniforms.uFlash.value = fl;
        rm.visible = rainAmt > 0.01;
      }
      rainW.material.uniforms.uBottom.value = Math.max(L, -2.5);
      rainB.material.uniforms.uBottom.value = Math.max(L, 0);

      // trees sway
      treeBase.forEach(([x, y, z, s, ph], i) => {
        o3.position.set(x, y, z); o3.rotation.set(0.04 * Math.sin(t * 1.3 + ph) * storm, ph, 0.05 * Math.sin(t * 0.9 + ph) * storm);
        o3.scale.set(s, s * 1.3, s); o3.updateMatrix(); trees.setMatrixAt(i, o3.matrix);
      });
      trees.instanceMatrix.needsUpdate = true;

      updateDebris(debrisW, L, t, true, worldV);
      bigCrates.forEach((d) => {
        const x = d.x + 0.6 * Math.sin(t * 0.05 + d.ph) + t * 0.0, z = d.z + 0.5 * Math.cos(t * 0.04 + d.ph);
        const vis = L > 0.25 && worldV > 0.02;
        o3.position.set(x, L - 0.12 + 0.035 * Math.sin(t * 1.2 + d.ph), z);
        o3.rotation.set(0.06 * Math.sin(t * 0.9 + d.ph), d.yaw + 0.12 * Math.sin(t * 0.15 + d.ph), 0.06 * Math.cos(t * 1.1 + d.ph));
        o3.scale.setScalar(vis ? 1.6 : 0); o3.updateMatrix(); d.im.setMatrixAt(d.i, o3.matrix);
      });
      if (bigCrates.length) bigCrates[0].im.instanceMatrix.needsUpdate = true;
      WET.uWetL.value = L; WET.uWetR.value = 0.55 * storm * worldV;
      updateDebris(debrisB, L, t, false, L > 0.003 ? 1 : 0);

      // stage light: cold spill from the wall, brightened by each lightning flash
      vol.setSpill(fl > 0.05 ? 0xc4d4f0 : 0x9fb2c8, 14 + fl * 70);
      topLight.intensity = (12 + 18 * worldV) + fl * 60;
      lampLight.intensity = 4 * (0.94 + 0.06 * Math.sin(t * 23.0) * Math.sin(t * 7.1));
      vol.update(state);
      wetRefl.update(state.camera, worldV * kit.smooth(0.03, -0.02, L)); // once the quay is under water the water shader reflects instead
    },
    dispose() {},
  };
}

// planar UVs for boxes/blocks: project by the dominant normal axis (metres; texture repeat sets the scale)
function planarUVBox(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
