// Shared building blocks for the studio and the stations.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { person, people, makeCrowd, MODELS as PEOPLE_MODELS } from './people.js';

export function rng(seed = 1) {
  // mulberry32
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const ease = (t) => { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function noiseTexture(size = 256, seed = 7, { scale = 1, contrast = 1 } = {}) {
  // value noise, tileable, several octaves -> single channel in RGBA
  const r = rng(seed);
  const grid = 16;
  const g = new Float32Array(grid * grid).map(() => r());
  const at = (x, y) => g[((y % grid + grid) % grid) * grid + ((x % grid + grid) % grid)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, amp = 0.5, f = 1;
    for (let o = 0; o < 5; o++) {
      const fx = (x / size) * grid * f * scale, fy = (y / size) * grid * f * scale;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const p = f * scale; // keep tileable for integer scale
      const w = (gx, gy) => at(Math.floor(gx % (grid * p)), Math.floor(gy % (grid * p)));
      const a = lerp(w(x0, y0), w(x0 + 1, y0), sx), b = lerp(w(x0, y0 + 1), w(x0 + 1, y0 + 1), sx);
      v += lerp(a, b, sy) * amp; amp *= 0.5; f *= 2;
    }
    v = clamp01(0.5 + (v - 0.48) * 1.6 * contrast);
    const i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = Math.round(v * 255); data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// ---------- shared materials ----------
const rough = noiseTexture(256, 11, { contrast: 0.8 });
function m(opts) { return new THREE.MeshStandardMaterial(opts); }
export const mat = {
  concrete: (() => {
    const map = canvasTexture(512, 512, (c, w, h) => {
      c.fillStyle = '#5b5d5c'; c.fillRect(0, 0, w, h);
      const r = rng(3);
      for (let i = 0; i < 9000; i++) { const v = 70 + r() * 40; c.fillStyle = `rgba(${v},${v},${v + 2},${0.08 + r() * 0.1})`; c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
      c.strokeStyle = 'rgba(30,30,30,.35)'; c.lineWidth = 2; c.strokeRect(0, 0, w, h);
    });
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1, 1);
    return m({ color: 0x6a6c6c, map, roughness: 0.5, roughnessMap: rough, metalness: 0.0 });
  })(),
  darkMetal: m({ color: 0x1c1e21, roughness: 0.45, metalness: 0.8 }),
  aluminium: m({ color: 0xb9bdc2, roughness: 0.35, metalness: 0.9 }),
  blackDrape: m({ color: 0x0b0b0c, roughness: 0.95, metalness: 0 }),
  rubber: m({ color: 0x151515, roughness: 0.9, metalness: 0 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0x111418, roughness: 0.05, metalness: 0.2, clearcoat: 1 }),
  plywood: m({ color: 0xb08a5e, roughness: 0.8, metalness: 0 }),
  tape: m({ color: 0xe8c547, roughness: 0.6 }),
};

// ---------- LED volume / camera-tracked portal ----------
const ledVert = /* glsl */`
  varying vec2 vPanel;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  attribute vec2 panel;
  void main() {
    vPanel = panel;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vPosW = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const ledFrag = /* glsl */`
  uniform sampler2D tWorld;
  uniform vec2 uRes;
  uniform float uReveal;
  uniform float uMode;      // 0 panels, 1 diffusion, 2 fade
  uniform float uTime;
  uniform float uBright;
  uniform float uHasWorld;
  uniform vec3 uCam;
  varying vec2 vPanel;      // metres along the wall (arc length, height)
  varying vec3 vNormalW;
  varying vec3 vPosW;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    vec2 pc = vPanel / 0.5;                     // 500 mm LED modules
    vec2 cell = floor(pc);
    vec2 f = fract(pc);
    // anti-aliased seams: widen by the screen-space footprint, fade out when modules get tiny on screen
    vec2 fw = max(fwidth(pc), vec2(1e-4));
    vec2 sw = max(vec2(0.025), fw * 1.2);
    vec2 sm = smoothstep(vec2(0.0), sw, f) * smoothstep(vec2(1.0), 1.0 - sw, f);
    float tiny = smoothstep(0.08, 0.3, max(fw.x, fw.y));
    float seam = mix(sm.x * sm.y, 1.0, tiny);
    float h = hash(cell) * (1.0 - tiny) + 0.5 * tiny;

    // what the panel shows when on
    vec2 suv = gl_FragCoord.xy / uRes;
    float on;
    vec3 img;
    if (uMode < 0.5) {
      on = smoothstep(0.0, 1.0, uReveal);           // the whole wall fades up together, as a real wall does
      img = texture2D(tWorld, suv).rgb;
    } else if (uMode < 1.5) {
      // AI-style generation: blocks + noise resolve into the image
      float k = 1.0 - uReveal;
      float block = mix(1.0, 48.0, k * k);
      vec2 q = (floor(gl_FragCoord.xy / block) + 0.5) * block / uRes;
      img = texture2D(tWorld, q).rgb;
      float n = hash(floor(gl_FragCoord.xy / max(block * 0.5, 1.0)) + floor(uTime * 12.0));
      img = mix(img, vec3(n) * 0.6 + img * 0.4, k * 0.9);
      on = smoothstep(0.0, 0.05, uReveal);
    } else {
      on = uReveal;
      img = texture2D(tWorld, suv).rgb;
    }
    if (uHasWorld < 0.5) img = vec3(0.0);

    // off-state: glossy black modules with a faint reflection gradient
    vec3 V = normalize(uCam - vPosW);
    float fres = pow(1.0 - max(dot(V, vNormalW), 0.0), 3.0);
    vec3 offc = vec3(0.010, 0.011, 0.013) + vec3(0.035) * fres + vec3(0.006) * h;
    // LED ceiling (faces down): seen from below it is satin black modules with a faint sheen and clear seams
    float isCeil = step(0.5, -vNormalW.y);
    offc = mix(offc, vec3(0.030, 0.032, 0.036) + vec3(0.05) * fres + vec3(0.014) * h + vec3(0.02) * smoothstep(0.6, 1.0, abs(dot(V, vec3(0.0, -1.0, 0.0)))), isCeil);
    // sub-pixel grid becomes visible when close
    float dist = length(uCam - vPosW);
    vec2 px = fract(vPanel / 0.0026);
    float grid = mix(1.0, 0.82 + 0.18 * step(0.25, px.x) * step(0.25, px.y), smoothstep(3.0, 0.8, dist));
    vec3 col = mix(offc, img * uBright * grid, on);
    // module seams: obvious when the wall is dark or you stand close, nearly invisible from the camera position
    float seamVis = mix(mix(0.55, 0.3, isCeil), mix(0.9, 0.985, smoothstep(2.0, 9.0, dist)), on);
    col *= mix(seamVis, 1.0, seam);
    gl_FragColor = vec4(col, 0.0); // alpha 0 marks emissive LED pixels: the AO pass (js/engine.js) leaves them unshaded
  }`;

function arcWallGeometry(radius, arcDeg, height, segX = 96, segY = 8) {
  const g = new THREE.BufferGeometry();
  const pos = [], nor = [], panel = [], idx = [];
  const a0 = -arcDeg / 2 * Math.PI / 180, a1 = arcDeg / 2 * Math.PI / 180;
  for (let j = 0; j <= segY; j++) for (let i = 0; i <= segX; i++) {
    const a = lerp(a0, a1, i / segX), y = height * j / segY;
    const x = Math.sin(a) * radius, z = -Math.cos(a) * radius;
    pos.push(x, y, z); nor.push(-Math.sin(a), 0, Math.cos(a));
    panel.push((a - a0) * radius, y);
  }
  for (let j = 0; j < segY; j++) for (let i = 0; i < segX; i++) {
    const a = j * (segX + 1) + i, b = a + 1, c = a + segX + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('panel', new THREE.Float32BufferAttribute(panel, 2));
  return g;
}

function ceilingGeometry(radius, arcDeg, seg = 48) {
  // a fan covering the arc, slightly inset
  const g = new THREE.BufferGeometry();
  // apex pulled back behind the volume centre, so the ceiling's front edge sits further upstage (less of it in frame)
  const az = -radius * 0.3;
  const pos = [0, 0, az], nor = [0, -1, 0], panel = [40, az + 40], idx = [];
  const a0 = -arcDeg / 2 * Math.PI / 180, a1 = arcDeg / 2 * Math.PI / 180;
  for (let i = 0; i <= seg; i++) {
    const a = lerp(a0, a1, i / seg), x = Math.sin(a) * radius, z = -Math.cos(a) * radius;
    pos.push(x, 0, z); nor.push(0, -1, 0); panel.push(x + 40, z + 40);
  }
  for (let i = 1; i <= seg; i++) idx.push(0, i, i + 1);
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('panel', new THREE.Float32BufferAttribute(panel, 2));
  return g;
}

export const portals = new Set(); // registered LED volumes, rendered by the engine

export function makeLEDVolume(ctx, opts = {}) {
  const o = Object.assign({ radius: 11, arcDeg: 150, height: 7, center: [0, 0, 1], ceiling: true, ceilingHeight: 7.2, revealMode: 'panels' }, opts);
  const group = new THREE.Group();
  group.position.set(...o.center);
  const material = new THREE.ShaderMaterial({
    vertexShader: ledVert, fragmentShader: ledFrag, side: THREE.DoubleSide,
    uniforms: {
      tWorld: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uReveal: { value: 0 },
      uMode: { value: { panels: 0, diffusion: 1, fade: 2 }[o.revealMode] ?? 0 },
      uTime: { value: 0 }, uBright: { value: 1 }, uHasWorld: { value: 0 }, uCam: { value: new THREE.Vector3() },
    },
  });
  // with a ceiling the wall runs right up to it, so there is no dark gap between wall top and ceiling edge
  const wallH = o.ceiling ? Math.max(o.height, o.ceilingHeight) : o.height;
  const wall = new THREE.Mesh(arcWallGeometry(o.radius, o.arcDeg, wallH), material);
  wall.position.y = 0.0;
  group.add(wall);
  const meshes = [wall];
  if (o.ceiling) {
    const ceil = new THREE.Mesh(ceilingGeometry(o.radius * 1.004, o.arcDeg), material);
    ceil.position.y = o.ceilingHeight;
    group.add(ceil); meshes.push(ceil);
    // ceiling hardware: a box truss (two chords + struts) along the open edges, a rim along the arc and chain hoists
    const R = o.radius * 1.004, A = o.arcDeg * Math.PI / 360, az = -R * 0.3, H = o.ceilingHeight;
    const ends = [[-Math.sin(A) * R, -Math.cos(A) * R], [Math.sin(A) * R, -Math.cos(A) * R]];
    const tm = mat.darkMetal;
    for (const [ex, ez] of ends) {
      const dx = ex, dz = ez - az, L = Math.hypot(dx, dz), ang = Math.atan2(dx, dz);
      for (const [y, w] of [[H + 0.06, 0.32], [H + 0.52, 0.22]]) {
        const ch = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, L), tm);
        ch.position.set(dx / 2, y, az + dz / 2); ch.rotation.y = ang; group.add(ch);
      }
      const n = Math.max(2, Math.round(L / 1.1));
      for (let k = 0; k <= n; k++) {
        const f = k / n;
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.46, 0.05), tm);
        st.position.set(dx * f, H + 0.29, az + dz * f); group.add(st);
      }
      // chain hoist up to the grid
      const hx = dx * 0.55, hz = az + dz * 0.55;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.2, 5), mat.aluminium); chain.position.set(hx, H + 2.2, hz); group.add(chain);
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.24), tm); motor.position.set(hx, H + 3.9, hz); group.add(motor);
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(o.radius + 0.12, 0.07, 6, 48, 2 * A), tm);
    rim.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - A); rim.position.y = H + 0.1; group.add(rim);
  }
  // back structure: steel frame behind the panels + top rail
  const frameMat = mat.darkMetal;
  const ribs = Math.round(o.arcDeg / 7.5);
  for (let i = 0; i <= ribs; i++) {
    const a = (-o.arcDeg / 2 + o.arcDeg * i / ribs) * Math.PI / 180;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.12, o.height + 0.4, 0.3), frameMat);
    rib.position.set(Math.sin(a) * (o.radius + 0.6), (o.height + 0.4) / 2, -Math.cos(a) * (o.radius + 0.6));
    rib.rotation.y = -a;
    group.add(rib);
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(o.radius + 0.2, 0.08, 6, 64, o.arcDeg * Math.PI / 180), frameMat);
  rail.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - o.arcDeg / 2 * Math.PI / 180);
  rail.position.y = wallH + 0.05;
  group.add(rail);
  // floor edge: black rubber kick at the base of the wall
  const kick = new THREE.Mesh(arcWallGeometry(o.radius - 0.02, o.arcDeg, 0.12, 48, 1), mat.rubber);
  group.add(kick);

  // light the wall casts on the physical set
  const spill = new THREE.PointLight(0xffffff, 0, 24, 1.6);
  spill.position.set(0, 4, -o.radius * 0.35);
  group.add(spill);
  let spillColor = new THREE.Color(0xffffff), spillIntensity = 0;

  // the virtual world, placed at the bay origin (bay-local coordinates)
  const world = new THREE.Scene();
  world.background = new THREE.Color(0x000000);

  const vol = {
    group, world, material, meshes, reveal: 0, opts: o, ctx, spill,
    setReveal(v) { this.reveal = clamp01(v); material.uniforms.uReveal.value = this.reveal; },
    setSpill(color, intensity) { spillColor = new THREE.Color(color); spillIntensity = intensity; },
    setBrightness(b) { material.uniforms.uBright.value = b; },
    update(state) {
      material.uniforms.uTime.value = state.time;
      spill.color.copy(spillColor);
      spill.intensity = spillIntensity * this.reveal * material.uniforms.uBright.value;
    },
    // engine: is this portal worth rendering this frame?
    bayOrigin: ctx.origin,
  };
  world.position.copy(ctx.origin);
  world.updateMatrixWorld(true);
  ctx.group.add(group);
  portals.add(vol);
  return vol;
}

// ---------- props ----------
export function makeCinemaCamera() {
  const g = new THREE.Group();
  // dolly base
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.25, 0.8, 2, 0.05), mat.darkMetal);
  base.position.y = 0.3; g.add(base);
  for (const [x, z] of [[-0.45, -0.32], [0.45, -0.32], [-0.45, 0.32], [0.45, 0.32]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16), mat.rubber);
    w.rotation.z = Math.PI / 2; w.position.set(x, 0.12, z); g.add(w);
  }
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.8, 12), mat.aluminium);
  col.position.y = 0.8; g.add(col);
  const head = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.2, 0.3, 2, 0.03), mat.darkMetal);
  head.position.y = 1.25; g.add(head);
  // camera body
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.24, 0.42, 3, 0.03), new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.5, metalness: 0.4 }));
  body.position.set(0, 1.48, 0.02); g.add(body);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.32, 24), mat.darkMetal);
  lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.46, -0.35); g.add(lens);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.068, 24), mat.glass);
  glass.position.set(0, 1.46, -0.512); glass.rotation.y = Math.PI; g.add(glass);
  const mb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.06), mat.rubber);
  mb.position.set(0, 1.46, -0.55); g.add(mb);
  const mon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.02), new THREE.MeshStandardMaterial({ color: 0x223, emissive: 0x6688aa, emissiveIntensity: 0.7 }));
  mon.position.set(0.18, 1.6, 0.15); mon.rotation.y = -0.5; g.add(mon);
  // tracking marker bar (the bit that tells the LED wall where the camera is)
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.06), mat.aluminium);
  bar.position.set(0, 1.66, 0.05); g.add(bar);
  const markerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xccddff, emissiveIntensity: 1.4 });
  for (const x of [-0.16, -0.05, 0.08, 0.16]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), markerMat);
    s.position.set(x, 1.69, 0.05 + (x > 0 ? 0.02 : -0.02)); g.add(s);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return g;
}

function stand(height) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, height, 8), mat.darkMetal);
  pole.position.y = height / 2; g.add(pole);
  for (let i = 0; i < 3; i++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 6), mat.darkMetal);
    const a = i * Math.PI * 2 / 3;
    leg.position.set(Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3);
    leg.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75);
    g.add(leg);
  }
  return g;
}

export function makeLightPanel({ w = 1.2, h = 0.6, color = 0xfff1e0, intensity = 2.5, height = 2.4 } = {}) {
  const g = stand(height);
  const head = new THREE.Group(); head.position.y = height + h / 2; g.add(head);
  const frame = new THREE.Mesh(new RoundedBoxGeometry(w + 0.08, h + 0.08, 0.08, 2, 0.02), mat.darkMetal);
  head.add(frame);
  const faceMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: new THREE.Color(color), emissiveIntensity: 0 });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
  face.position.z = -0.045; face.rotation.y = Math.PI; head.add(face);
  g.userData.head = head;
  g.userData.setOn = (v) => { faceMat.emissiveIntensity = intensity * v; };
  return g;
}

export function makeFresnel({ color = 0xffc98a, intensity = 6, height = 2.2 } = {}) {
  const g = stand(height);
  const head = new THREE.Group(); head.position.y = height + 0.25; g.add(head);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.55, 20, 1, true), mat.darkMetal);
  body.rotation.x = Math.PI / 2; head.add(body);
  const back = new THREE.Mesh(new THREE.CircleGeometry(0.26, 20), mat.darkMetal); back.position.z = 0.27; head.add(back);
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x332211, emissive: new THREE.Color(color), emissiveIntensity: 0, roughness: 0.2 });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), lensMat);
  lens.position.z = -0.28; lens.rotation.y = Math.PI; head.add(lens);
  for (const s of [-1, 1]) { // barn doors
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.5, 0.3), mat.darkMetal);
    d.position.set(s * 0.34, 0, -0.38); d.rotation.y = s * 0.5; head.add(d);
  }
  const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.02, 6, 16, Math.PI), mat.darkMetal);
  yoke.rotation.z = Math.PI; head.add(yoke);
  g.userData.head = head;
  g.userData.setOn = (v) => { lensMat.emissiveIntensity = intensity * v; };
  return g;
}

export function makeTrackingCeiling(width = 20, depth = 14, height = 8.6) {
  const g = new THREE.Group();
  const tube = (len) => new THREE.CylinderGeometry(0.05, 0.05, len, 6);
  for (const z of [-depth / 2, 0, depth / 2]) {
    const t = new THREE.Mesh(tube(width), mat.aluminium); t.rotation.z = Math.PI / 2; t.position.set(0, height, z); g.add(t);
    const t2 = t.clone(); t2.position.y = height + 0.4; g.add(t2);
  }
  for (const x of [-width / 2, width / 2]) {
    const t = new THREE.Mesh(tube(depth), mat.aluminium); t.rotation.x = Math.PI / 2; t.position.set(x, height, 0); g.add(t);
  }
  const camMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });
  const ring = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 2.2 });
  for (let i = 0; i < 12; i++) {
    const x = -width / 2 + (i % 6) * width / 5, z = i < 6 ? -depth / 2 : depth / 2;
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.2), camMat);
    c.position.set(x, height - 0.12, z); g.add(c);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 16), ring);
    r.position.set(x, height - 0.16, z); r.rotation.x = Math.PI / 2; g.add(r);
  }
  return g;
}

export function label(text, { size = 0.5, color = '#f2f2ee', bg = 'rgba(12,14,16,0.85)' } = {}) {
  const pad = 24, fs = 64;
  const c = document.createElement('canvas'); const x = c.getContext('2d');
  x.font = `600 ${fs}px "Barlow Condensed", Arial, sans-serif`;
  const w = Math.ceil(x.measureText(text).width) + pad * 2, h = fs + pad * 2;
  c.width = w; c.height = h;
  x.font = `600 ${fs}px "Barlow Condensed", Arial, sans-serif`;
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = color; x.textBaseline = 'middle'; x.fillText(text, pad, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, toneMapped: false }));
  s.scale.set(size * w / h, size, 1);
  return s;
}

// ---------- wet-ground planar reflection ----------
// Renders `world` once per frame from the camera mirrored in the plane y = planeY (world coordinates) into a small
// render target, and patches MeshStandardMaterials to add that reflection, streaked and broken up by their normal
// map, weighted by Fresnel and by how smooth (wet) each texel is. Deterministic: it depends only on this frame.
export function planarReflection(renderer, world, { planeY = 0, width = 480, height = 270 } = {}) {
  const rt = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType });
  const vcam = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const uniforms = { tRefl: { value: rt.texture }, uReflMat: { value: textureMatrix }, uReflOn: { value: 0 } };
  const camPos = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
  const N = new THREE.Vector3(0, 1, 0), P0 = new THREE.Vector3(0, planeY, 0);
  const hidden = [];
  const api = {
    texture: rt.texture, uniforms,
    hide(...objs) { hidden.push(...objs); return api; },
    // render the reflection for this frame's camera; strength 0 skips the render
    update(camera, strength = 1) {
      uniforms.uReflOn.value = strength;
      if (strength <= 0.001) return;
      camera.updateMatrixWorld();
      camPos.setFromMatrixPosition(camera.matrixWorld);
      if (camPos.y <= planeY + 0.01) { uniforms.uReflOn.value = 0; return; }
      rot.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(camPos);
      vcam.position.set(camPos.x, 2 * planeY - camPos.y, camPos.z);
      look.y = 2 * planeY - look.y;
      vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N);
      vcam.lookAt(look);
      vcam.far = camera.far; vcam.near = camera.near;
      vcam.updateMatrixWorld();
      vcam.projectionMatrix.copy(camera.projectionMatrix);
      textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      textureMatrix.multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
      // oblique near plane: clip everything below the reflecting plane
      plane.setFromNormalAndCoplanarPoint(N, P0).applyMatrix4(vcam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = vcam.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;
      const vis = hidden.map((o) => o.visible); hidden.forEach((o) => { o.visible = false; });
      const prev = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(world, vcam);
      renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = sh;
      hidden.forEach((o, i) => { o.visible = vis[i]; });
    },
    // add the reflection to a standard material. strength: overall mirror amount; rough0/rough1: roughness range
    // from fully wet (mirror) to dry (no reflection); streak: vertical blur length in texture units
    patch(material, { strength = 1, rough0 = 0.25, rough1 = 0.75, streak = 0.05, distort = 0.04, tint = 0xffffff } = {}) {
      const u = Object.assign({}, uniforms, { uReflK: { value: strength }, uRough: { value: new THREE.Vector2(rough0, rough1) },
        uStreak: { value: streak }, uDistort: { value: distort }, uReflTint: { value: new THREE.Color(tint) } });
      material.userData.reflUniforms = u;
      const prevCompile = material.onBeforeCompile;
      material.onBeforeCompile = (sh, r) => {
        if (prevCompile) prevCompile(sh, r);
        Object.assign(sh.uniforms, u);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform mat4 uReflMat; varying vec4 vReflUv;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n vReflUv = uReflMat * modelMatrix * vec4(transformed, 1.0);');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform sampler2D tRefl; uniform float uReflOn, uReflK, uStreak, uDistort; uniform vec2 uRough; uniform vec3 uReflTint; varying vec4 vReflUv;`)
          .replace('#include <opaque_fragment>', `{
            float wet = (1.0 - smoothstep(uRough.x, uRough.y, roughnessFactor)) * uReflOn * uReflK;
            if (wet > 0.001) {
              vec2 ruv = vReflUv.xy / vReflUv.w;
              ruv += (normal.xy - nonPerturbedNormal.xy) * uDistort;
              vec3 rc = vec3(0.0); float wsum = 0.0;
              for (int i = 0; i < 6; i++) {
                float k = float(i) / 5.0;
                float w = 1.0 - 0.75 * k;
                rc += texture2D(tRefl, ruv + vec2(0.0, (k - 0.2) * uStreak * (0.4 + roughnessFactor))).rgb * w; wsum += w;
              }
              rc /= wsum;
              float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
              float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
              fr = mix(fr, 1.0, 0.12);
              outgoingLight = outgoingLight * (1.0 - 0.35 * wet) + rc * uReflTint * fr * wet;
            }
          }
          #include <opaque_fragment>`);
      };
      const key = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
      material.customProgramCacheKey = () => key() + '|wetrefl';
      material.needsUpdate = true;
      return material;
    },
  };
  return api;
}

// ---------- weathering: world-space colour variation, ground grime and rain streaks ----------
// Breaks up tiling and the clean "CG" look of large surfaces. All terms are functions of world position (no time),
// so they are stable from frame to frame. opts: vary (albedo variation), scale (metres per noise cell),
// grime (darkening near the ground: amount, up to grimeH metres above grimeY), streaks (vertical run-off marks
// hanging from streakTop), roughVary (roughness variation).
const WEATHER_GLSL = `
  float wxH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float wxN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(wxH(i), wxH(i + vec3(1,0,0)), f.x), mix(wxH(i + vec3(0,1,0)), wxH(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(wxH(i + vec3(0,0,1)), wxH(i + vec3(1,0,1)), f.x), mix(wxH(i + vec3(0,1,1)), wxH(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float wxF(vec3 x){ return 0.55 * wxN(x) + 0.3 * wxN(x * 2.13 + 7.1) + 0.15 * wxN(x * 4.7 + 3.3); }`;
export function weather(material, { vary = 0.12, scale = 6, grime = 0, grimeY = 0, grimeH = 2, grimeColor = 0x5a4e40, streaks = 0, streakTop = 10, roughVary = 0.2 } = {}) {
  const u = { uWxVary: { value: vary }, uWxScale: { value: scale }, uWxGrime: { value: new THREE.Vector3(grime, grimeY, grimeH) }, uWxGrimeCol: { value: new THREE.Color(grimeColor) },
    uWxStreak: { value: new THREE.Vector2(streaks, streakTop) }, uWxRough: { value: roughVary } };
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWxP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wxp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wxp = instanceMatrix * wxp;
          #endif
          vWxP = (modelMatrix * wxp).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWxP; uniform float uWxVary, uWxScale, uWxRough; uniform vec3 uWxGrime, uWxGrimeCol; uniform vec2 uWxStreak;
        ${WEATHER_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float wxv = wxF(vWxP / uWxScale);
        diffuseColor.rgb *= 1.0 + uWxVary * (wxv - 0.5) * 2.0;
        if (uWxGrime.x > 0.0) {
          float gh = 1.0 - smoothstep(0.0, uWxGrime.z, vWxP.y - uWxGrime.y + (wxN(vWxP * 1.7) - 0.5) * uWxGrime.z * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uWxGrimeCol * 1.6, clamp(gh * uWxGrime.x, 0.0, 1.0));
        }
        if (uWxStreak.x > 0.0) {
          float sn = wxN(vec3((vWxP.x + vWxP.z) * 1.3, vWxP.y * 0.07, 0.5)) * wxN(vec3((vWxP.x - vWxP.z) * 0.37, vWxP.y * 0.04, 3.1));
          float sh2 = smoothstep(0.2, 0.55, sn) * smoothstep(-8.0, 0.0, vWxP.y - uWxStreak.y) * (1.0 - smoothstep(-0.2, 0.3, vWxP.y - uWxStreak.y));
          diffuseColor.rgb *= 1.0 - uWxStreak.x * sh2;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (1.0 + uWxRough * (wxv - 0.5) * 2.0), 0.02, 1.0);`);
  };
  const key = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
  material.customProgramCacheKey = () => key() + '|weather';
  material.needsUpdate = true;
  return material;
}

export function makeKit(ctx) {
  return {
    makeLEDVolume: (opts) => makeLEDVolume(ctx, opts),
    makeCinemaCamera, makeLightPanel, makeFresnel, makeTrackingCeiling,
    canvasTexture, noiseTexture, label, mat, ease, smooth, lerp, clamp01, rng,
    // people (async): realistic rigged humans and an impostor crowd, see js/people.js
    person, people, peopleModels: PEOPLE_MODELS,
    makeCrowd: (opts) => makeCrowd(ctx.renderer, opts),
    planarReflection: (world, opts) => planarReflection(ctx.renderer, world, opts),
    weather,
  };
}
