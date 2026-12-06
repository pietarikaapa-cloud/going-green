// Shared, deterministic particle helpers for the stage files (snow, drifting flakes, litter, breath puffs).
// Every position is computed in the vertex shader from a per-particle seed and uTime, so a film frame is a pure
// function of time (no accumulated state) and nothing is uploaded per frame.
import * as THREE from 'three';

function softDotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let dot = null;
export const softDot = () => (dot ||= softDotTexture());

/**
 * Falling / drifting particles inside a box that wraps around (snow, ash, sleet).
 * opts: { count, box: [x0,y0,z0,x1,y1,z1], fall (m/s), wind: [x,z] (m/s), sway (m), size (px at 1 m... world units),
 *         color, opacity, seed, gust (0..1 extra horizontal swirl), fog }
 * Returns { points, uniforms, update(t) }.
 */
export function makeDrift(opts) {
  const o = Object.assign({ count: 1500, box: [-12, 0, -10, 12, 7, 8], fall: 0.6, wind: [0.3, 0], sway: 0.35, size: 0.035,
    color: 0xffffff, opacity: 0.9, seed: 1, gust: 0.5, fog: true, minPx: 1.2 }, opts);
  const n = o.count, seeds = new Float32Array(n * 4);
  let a = (o.seed * 2654435761) >>> 0 || 1;
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < n * 4; i++) seeds[i] = r();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 4));
  const [x0, y0, z0, x1, y1, z1] = o.box;
  const uniforms = {
    uTime: { value: 0 }, uMin: { value: new THREE.Vector3(x0, y0, z0) }, uSize3: { value: new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0) },
    uFall: { value: o.fall }, uWind: { value: new THREE.Vector2(o.wind[0], o.wind[1]) }, uSway: { value: o.sway }, uGust: { value: o.gust },
    uSize: { value: o.size }, uColor: { value: new THREE.Color(o.color) }, uOpacity: { value: o.opacity }, uMap: { value: softDot() },
    uMinPx: { value: o.minPx },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, fog: o.fog,
    vertexShader: /* glsl */`
      attribute vec4 seed; uniform float uTime, uFall, uSway, uGust, uSize, uMinPx; uniform vec3 uMin, uSize3; uniform vec2 uWind;
      varying float vA;
      #include <fog_pars_vertex>
      void main(){
        float t = uTime;
        float sp = 0.6 + 0.8 * seed.w;                       // per-flake fall speed factor
        vec3 p = seed.xyz * uSize3;
        p.y -= t * uFall * sp;
        p.xz += t * uWind * (0.7 + 0.6 * seed.w);
        float ph = seed.x * 61.0 + seed.z * 17.0;
        p.x += uSway * sin(t * (0.6 + seed.y) + ph) + uGust * sin(t * 0.21 + seed.z * 6.28) * 1.4;
        p.z += uSway * cos(t * (0.5 + seed.z * 0.7) + ph * 1.3);
        p.y += uGust * 0.3 * sin(t * 0.9 + ph);
        p = uMin + mod(p, uSize3);
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float px = uSize * (0.55 + 0.9 * seed.y) * projectionMatrix[1][1] * 360.0 / max(0.05, -mvPosition.z);
        // fade at the box edges so the wrap is invisible, and very close to the lens
        vec3 e = (p - uMin) / uSize3;
        float edge = smoothstep(0.0, 0.06, e.y) * smoothstep(1.0, 0.9, e.y) * smoothstep(0.0, 0.05, e.x) * smoothstep(1.0, 0.95, e.x) * smoothstep(0.0, 0.05, e.z) * smoothstep(1.0, 0.95, e.z);
        vA = edge * smoothstep(0.12, 0.5, -mvPosition.z) * clamp(px / uMinPx, 0.0, 1.0);
        gl_PointSize = clamp(max(px, uMinPx), 0.0, 48.0);
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity; uniform sampler2D uMap; varying float vA;
      #include <fog_pars_fragment>
      void main(){
        float a = texture2D(uMap, gl_PointCoord).a * vA * uOpacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
        #include <fog_fragment>
      }`,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  return { points, uniforms, material: m, update(t) { uniforms.uTime.value = t % 3600; } };
}

/**
 * Tumbling flat litter (paper, leaves, plastic) blown along a box: an InstancedMesh whose motion is in the vertex shader.
 * opts: { count, box, wind:[x,z], lift, size, colors:[...], seed, material params }
 */
export function makeLitter(opts) {
  const o = Object.assign({ count: 60, box: [-12, 0, -10, 12, 3, 8], wind: [1.6, 0.3], lift: 1.2, size: 0.22, colors: [0xd8d2c4, 0xb9ae96, 0x8a8478, 0xe9e4da], seed: 3, roughness: 0.8 }, opts);
  const geo = new THREE.PlaneGeometry(o.size, o.size * 0.75, 2, 1);
  // crumple: bend the sheet a little
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.12 * o.size * Math.abs(p.getX(i)) / o.size * 2 * (i % 2 ? 1 : -0.6));
  geo.computeVertexNormals();
  let a = (o.seed * 2654435761) >>> 0 || 1;
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const seeds = new Float32Array(o.count * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = r();
  geo.setAttribute('lseed', new THREE.InstancedBufferAttribute(seeds, 4));
  const uniforms = { uTime: { value: 0 }, uMin: { value: new THREE.Vector3(o.box[0], o.box[1], o.box[2]) },
    uSize3: { value: new THREE.Vector3(o.box[3] - o.box[0], o.box[4] - o.box[1], o.box[5] - o.box[2]) }, uWind: { value: new THREE.Vector2(...o.wind) }, uLift: { value: o.lift } };
  const mat = new THREE.MeshStandardMaterial({ roughness: o.roughness, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 lseed; uniform float uTime, uLift; uniform vec3 uMin, uSize3; uniform vec2 uWind;
        mat3 rotXYZ(vec3 a){ vec3 s = sin(a), c = cos(a);
          return mat3(c.y*c.z, c.y*s.z, -s.y, s.x*s.y*c.z - c.x*s.z, s.x*s.y*s.z + c.x*c.z, s.x*c.y, c.x*s.y*c.z + s.x*s.z, c.x*s.y*s.z - s.x*c.z, c.x*c.y); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float lt = uTime * (0.6 + 0.7 * lseed.w);
        vec3 ang = vec3(lt * (1.5 + lseed.x * 2.0) + lseed.y * 6.28, lt * (0.9 + lseed.z) , lt * (1.2 + lseed.y * 1.5));
        mat3 lR = rotXYZ(ang);
        objectNormal = lR * objectNormal;`)
      .replace('#include <begin_vertex>', `
        vec3 base = lseed.xyz * uSize3;
        base.xz += uWind * lt;
        // gusts: lifted in arcs, then settling
        float gph = fract(lt * 0.18 + lseed.w);
        base.y = uLift * (0.15 + lseed.y) * sin(gph * 3.14159) * sin(gph * 3.14159) + 0.03 + 0.4 * lseed.y * (0.5 + 0.5 * sin(lt * 1.7 + lseed.x * 9.0));
        base.x += 0.35 * sin(lt * 1.3 + lseed.z * 9.0);
        base = uMin + vec3(mod(base.x, uSize3.x), base.y, mod(base.z, uSize3.z));
        vec3 transformed = lR * position + base;`);
  };
  mat.customProgramCacheKey = () => 'fx-litter';
  const im = new THREE.InstancedMesh(geo, mat, o.count);
  const c = new THREE.Color(), id = new THREE.Matrix4();
  for (let i = 0; i < o.count; i++) { im.setMatrixAt(i, id); c.set(o.colors[i % o.colors.length]).multiplyScalar(0.75 + 0.25 * seeds[i * 4 + 1]); im.setColorAt(i, c); }
  im.frustumCulled = false;
  return { mesh: im, uniforms, update(t) { uniforms.uTime.value = t % 3600; } };
}

/**
 * Soft billboard puffs (breath, steam, smoke) at given emitter points: each emitter releases `per` puffs on a cycle.
 * emitters: array of THREE.Vector3 (positions may be updated each frame by the caller).
 * opts: { per, period, rise, drift:[x,z], grow, size, color, opacity }
 */
export function makePuffs(emitters, opts = {}) {
  const o = Object.assign({ per: 4, period: 3.2, rise: 0.5, drift: [0.15, 0], grow: 1.8, size: 0.25, color: 0xdde6f0, opacity: 0.35, burst: 0.5 }, opts);
  const n = emitters.length * o.per;
  const pos = new Float32Array(n * 3), sz = new Float32Array(n), al = new Float32Array(n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('psize', new THREE.BufferAttribute(sz, 1));
  g.setAttribute('palpha', new THREE.BufferAttribute(al, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: softDot() }, uColor: { value: new THREE.Color(o.color) }, uOpacity: { value: o.opacity },
      fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0 } },
    transparent: true, depthWrite: false, fog: true,
    vertexShader: `attribute float psize, palpha; varying float vA;
      #include <fog_pars_vertex>
      void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition; vA = palpha;
        gl_PointSize = clamp(psize * projectionMatrix[1][1] * 360.0 / max(0.1, -mvPosition.z), 0.0, 256.0);
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; varying float vA;
      #include <fog_pars_fragment>
      void main(){ float a = texture2D(uMap, gl_PointCoord).a * vA * uOpacity; if (a < 0.004) discard; gl_FragColor = vec4(uColor, a);
        #include <fog_fragment>
      }`,
  });
  const points = new THREE.Points(g, m); points.frustumCulled = false;
  return {
    points, material: m,
    update(t, strength = 1) {
      let k = 0;
      emitters.forEach((e, ei) => {
        for (let j = 0; j < o.per; j++, k++) {
          const ph = ((t + ei * 1.37) / o.period + j / o.per) % 1;
          const tt = ph * o.period;
          pos[k * 3] = e.x + o.drift[0] * tt + 0.05 * Math.sin(tt * 2 + j);
          pos[k * 3 + 1] = e.y + o.rise * tt * (1 - 0.3 * ph);
          pos[k * 3 + 2] = e.z + o.drift[1] * tt;
          sz[k] = o.size * (1 + o.grow * ph);
          // quick exhale, slow dissipation
          al[k] = strength * Math.min(1, ph / 0.08) * Math.pow(1 - ph, 1.6);
        }
      });
      g.attributes.position.needsUpdate = true; g.attributes.psize.needsUpdate = true; g.attributes.palpha.needsUpdate = true;
    },
  };
}
