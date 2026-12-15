// Renderer, post-processing and LED-volume portal rendering.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { portals } from './kit.js';
import { filmFx } from './film.js';

// subtle film look: vignette + grain + gentle chromatic fringe
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVignette: { value: 0.27 }, uFade: { value: 0 }, uGrade: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; uniform float uVignette; uniform float uFade; uniform float uGrade; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.0) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d,d);
      vec3 c;
      c.r = texture2D(tDiffuse, vUv - d * 0.0025).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv + d * 0.0025).b;
      // camera-negative grade: blacks lifted a touch and kept slightly cool, highlights a touch warm, a little
      // saturation taken out of the brightest colours (film shoulder) so neon and lamps do not clip to flat primaries
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 g = c;
      g = mix(g, vec3(l), 0.18 * smoothstep(0.55, 1.0, l));
      g += (1.0 - smoothstep(0.0, 0.35, l)) * vec3(-0.004, 0.002, 0.010);
      g += smoothstep(0.45, 1.0, l) * vec3(0.012, 0.004, -0.014);
      g = 0.014 + g * 0.986;
      c = mix(c, g, uGrade);
      c *= 1.0 - uVignette * r2 * 1.6;
      // grain: stronger in the mids than in deep shadow or highlight, as on film
      c += (h(vUv * 1000.0) - 0.5) * uGrain * (0.55 + 1.6 * l * (1.0 - l));
      gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
    }`,
};

// Depth-only ambient occlusion (no extra scene render): reads the depth buffer of the main render, rebuilds
// view-space positions and estimates how much of the hemisphere above each point is blocked. Computed at half
// resolution with a 3x3 rotation pattern, then a depth-aware 3x3 blur at full resolution removes that pattern exactly,
// so the result is smooth and depends only on the current frame (no temporal accumulation, no flicker).
const AO_COMMON = `
  uniform sampler2D tDepth; uniform vec2 uTan; uniform float uNear; uniform float uFar;
  float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return (uNear * uFar) / ((uFar - uNear) * d - uFar); }
  vec3 vpos(vec2 uv, float z){ return vec3((uv * 2.0 - 1.0) * uTan * (-z), z); }`;
const AO_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
class AOPass extends Pass {
  constructor(camera, { radius = 0.6, intensity = 1.0, maxDist = 70 } = {}) {
    super();
    this.camera = camera;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false });
    const shared = { tDepth: { value: null }, uTan: { value: new THREE.Vector2(1, 1) }, uNear: { value: 0.05 }, uFar: { value: 4000 } };
    this.shared = shared;
    this.aoMat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uFull: { value: new THREE.Vector2(1, 1) }, uRadius: { value: radius }, uMaxDist: { value: maxDist } }, shared),
      vertexShader: AO_VERT, depthTest: false, depthWrite: false,
      fragmentShader: AO_COMMON + `
        uniform vec2 uFull; uniform float uRadius; uniform float uMaxDist; varying vec2 vUv;
        void main(){
          float z = viewZ(vUv);
          if (-z > uMaxDist) { gl_FragColor = vec4(1.0); return; }
          vec3 P = vpos(vUv, z);
          vec2 px = 1.0 / uFull;
          vec2 ul = vUv - vec2(px.x, 0.0), ur = vUv + vec2(px.x, 0.0), ud = vUv - vec2(0.0, px.y), uu = vUv + vec2(0.0, px.y);
          vec3 L = vpos(ul, viewZ(ul)), R = vpos(ur, viewZ(ur)), D = vpos(ud, viewZ(ud)), U = vpos(uu, viewZ(uu));
          vec3 dx = abs(R.z - P.z) < abs(P.z - L.z) ? R - P : P - L;
          vec3 dy = abs(U.z - P.z) < abs(P.z - D.z) ? U - P : P - D;
          vec3 N = normalize(cross(dx, dy));
          if (dot(N, P) > 0.0) N = -N;
          float rad = clamp(uRadius / (-z * uTan.y * 2.0), 4.0 * px.y, 0.1);
          vec2 cell = mod(floor(gl_FragCoord.xy), 3.0);
          float rot = (cell.x * 3.0 + cell.y) / 9.0 * 6.2831853;
          float occ = 0.0;
          const int N_S = 12;
          for (int i = 0; i < N_S; i++) {
            float fi = float(i);
            float a = fi * 2.39996 + rot;
            float r = sqrt((fi + 0.5) / float(N_S)) * rad;
            vec2 suv = vUv + vec2(cos(a) * uFull.y / uFull.x, sin(a)) * r;
            vec3 v = vpos(suv, viewZ(suv)) - P;
            float d2 = dot(v, v);
            float f = 1.0 - smoothstep(0.0, uRadius * uRadius * 4.0, d2);
            occ += max(0.0, dot(N, v) * inversesqrt(d2 + 1e-6) - 0.1) * f;
          }
          float ao = 1.0 - occ / float(N_S) * 1.6;
          ao = mix(ao, 1.0, smoothstep(uMaxDist * 0.6, uMaxDist, -z));
          gl_FragColor = vec4(vec3(clamp(ao, 0.0, 1.0)), 1.0);
        }`,
    });
    this.compMat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ tDiffuse: { value: null }, tAO: { value: null }, uHalf: { value: new THREE.Vector2(1, 1) }, uIntensity: { value: intensity }, uDebug: { value: 0 } }, shared),
      vertexShader: AO_VERT, depthTest: false, depthWrite: false,
      fragmentShader: AO_COMMON + `
        uniform sampler2D tDiffuse; uniform sampler2D tAO; uniform vec2 uHalf; uniform float uIntensity; uniform float uDebug; varying vec2 vUv;
        void main(){
          vec4 col = texture2D(tDiffuse, vUv);
          float zc = viewZ(vUv);
          float s = 0.0, ws = 0.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j)) / uHalf;
            float zs = viewZ(vUv + o);
            float w = exp(-abs(zs - zc) / (0.03 * -zc + 0.02));
            s += texture2D(tAO, vUv + o).r * w; ws += w;
          }
          float ao = s / max(ws, 1e-4);
          ao = 1.0 - (1.0 - ao) * uIntensity;
          // occlusion only darkens ambient light: bright (directly lit, specular, emissive) pixels and LED pixels (alpha 0) are left alone
          float lum = dot(col.rgb, vec3(0.2126, 0.7152, 0.0722));
          ao = mix(ao, 1.0, smoothstep(0.3, 1.4, lum));
          ao = mix(1.0, ao, col.a);
          gl_FragColor = vec4(uDebug > 0.5 ? vec3(ao) : col.rgb * clamp(ao, 0.0, 1.0), 1.0);
        }`,
    });
    this.fsq = new FullScreenQuad(this.aoMat);
  }
  setSize(w, h) {
    const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2));
    this.rt.setSize(hw, hh);
    this.aoMat.uniforms.uFull.value.set(w, h);
    this.compMat.uniforms.uHalf.value.set(hw, hh);
  }
  render(renderer, writeBuffer, readBuffer) {
    const c = this.camera, u = this.shared;
    u.tDepth.value = readBuffer.depthTexture; u.uNear.value = c.near; u.uFar.value = c.far;
    const ty = Math.tan(THREE.MathUtils.degToRad(c.fov) / 2) / c.zoom;
    u.uTan.value.set(ty * c.aspect, ty);
    renderer.setRenderTarget(this.rt);
    this.fsq.material = this.aoMat; this.fsq.render(renderer);
    this.compMat.uniforms.tDiffuse.value = readBuffer.texture; this.compMat.uniforms.tAO.value = this.rt.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsq.material = this.compMat; this.fsq.render(renderer);
  }
}

// render tuning knobs (URL): msaa=<samples> aa=fxaa|none rt=<portal scale> rtmsaa=<portal samples> bloom=<bloom size scale>
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const qnum = (k, d) => (Q.has(k) && !Number.isNaN(+Q.get(k)) ? +Q.get(k) : d);

export function createEngine(canvas, { quality = 'high', pixelRatio } = {}) {
  const RENDER = Q.get('mode') === 'render';
  // the canvas only receives full-screen post passes, so it needs no MSAA of its own in render mode
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !RENDER, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(pixelRatio ?? Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1));
  renderer.toneMapping = Q.get('tm') === 'agx' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = qnum('exp', 1.0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07080a);
  scene.fog = new THREE.Fog(0x07080a, 40, 140);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.userData.renderer = renderer; scene.userData.pmrem = pmrem; // studio.js swaps in an HDRI environment
  const frameHooks = scene.userData.onFrame = []; // (time) => void, deterministic per-frame updates owned by the core (studio people)
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 4000);
  camera.position.set(-60, 1.65, 13);

  // The film (mode=render) runs in software WebGL: FXAA instead of 4x MSAA halves the frame time at nearly the same look.
  const msaa = qnum('msaa', RENDER ? 0 : quality === 'high' ? 4 : 0);
  const aoOn = qnum('ao', 1) > 0 && msaa === 0; // needs a readable depth buffer (no MSAA target)
  const baseRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: msaa });
  if (aoOn) baseRT.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const composer = new EffectComposer(renderer, baseRT);
  if (aoOn) composer.renderTarget2.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); // its own, so the AO pass never samples the target it draws into
  composer.addPass(new RenderPass(scene, camera));
  let ao = null;
  if (aoOn) {
    ao = new AOPass(camera, { radius: qnum('aor', 0.5), intensity: qnum('aoi', 0.8) });
    ao.compMat.uniforms.uDebug.value = qnum('aodbg', 0);
    composer.addPass(ao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.6, 0.86);
  // halation: the wider bloom mips glow warmer, as light scattering back through a film base does
  if (qnum('hal', 1) > 0) bloom.bloomTintColors.forEach((v, i) => v.set(1 + 0.04 * i, 1 - 0.015 * i, 1 - 0.05 * i));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // FXAA (aa=fxaa, the render-mode default) instead of MSAA: much cheaper in software WebGL
  const fxaa = (Q.get('aa') || (RENDER && msaa === 0 ? 'fxaa' : 'none')) === 'fxaa' ? new ShaderPass(FXAAShader) : null;
  if (fxaa) composer.addPass(fxaa);
  const film = new ShaderPass(FilmShader);
  film.uniforms.uGrade.value = qnum('grade', 1);
  composer.addPass(film);

  const size = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  const portalScale = qnum('rt', quality === 'high' ? 0.75 : 0.5);
  const portalMsaa = qnum('rtmsaa', msaa);
  const bloomScale = qnum('bloom', 1);

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    composer.setSize(w, h);
    if (fxaa) fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
    if (bloomScale !== 1) bloom.setSize(Math.round(w * bloomScale), Math.round(h * bloomScale)); // bloom mips work at any size
  }

  function renderPortals() {
    renderer.getDrawingBufferSize(size);
    // pick up to two nearby portals with something to show
    const list = [];
    for (const p of portals) {
      p.material.uniforms.uCam.value.copy(camera.position);
      if (p.reveal <= 0.001) { p.material.uniforms.uHasWorld.value = 0; continue; }
      tmp.copy(p.bayOrigin);
      const d = tmp.distanceTo(camera.position);
      if (d > 45) { p.material.uniforms.uHasWorld.value = 0; continue; }
      list.push([d, p]);
    }
    list.sort((a, b) => a[0] - b[0]);
    list.slice(0, 2).forEach(([, p]) => {
      const w = Math.max(2, Math.floor(size.x * portalScale)), h = Math.max(2, Math.floor(size.y * portalScale));
      if (!p.rt) p.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: portalMsaa });
      if (p.rt.width !== w || p.rt.height !== h) p.rt.setSize(w, h);
      renderer.setRenderTarget(p.rt);
      renderer.clear();
      renderer.render(p.world, camera);
      renderer.setRenderTarget(null);
      const u = p.material.uniforms;
      u.tWorld.value = p.rt.texture; u.uHasWorld.value = 1;
      u.uRes.value.set(size.x, size.y);
    });
    list.slice(2).forEach(([, p]) => { p.material.uniforms.uHasWorld.value = 0; });
  }

  // Lights in a bay only reach a few metres beyond it, but every light in the scene is evaluated for every lit pixel.
  // Switch off (via layers, so stations can still use .visible) the point/spot lights of bays the camera is far from,
  // with the same reach as the portals. Shader variants exist only per light *count*, so this compiles a handful of
  // programs once and then just picks between them. Shadow maps update only while a shadow light is in reach.
  const LIGHT_REACH = 46;
  let bayLights = null;
  const lp = new THREE.Vector3();
  function collectLights() {
    bayLights = [];
    scene.updateMatrixWorld();
    scene.traverse((o) => {
      if (!(o.isPointLight || o.isSpotLight) || !(o.distance > 0)) return;
      o.getWorldPosition(lp);
      // bays sit every 30 m along x; anchor each light to its bay's centre
      const bx = Math.round(lp.x / 30) * 30;
      bayLights.push({ light: o, anchor: new THREE.Vector3(bx, 0, 0) });
    });
  }
  function cullLights() {
    if (!bayLights) collectLights();
    let shadowNear = false;
    for (const b of bayLights) {
      const on = b.anchor.distanceTo(camera.position) < LIGHT_REACH;
      if (on) b.light.layers.set(0); else b.light.layers.set(31);
      if (on && b.light.castShadow) shadowNear = true;
    }
    renderer.shadowMap.autoUpdate = shadowNear;
  }

  function render(time) {
    for (const f of frameHooks) f(time);
    cullLights();
    film.uniforms.uTime.value = time % 100;
    film.uniforms.uFade.value = filmFx.fade; filmFx.fade = 0; // set by the film timeline for this frame only
    renderPortals();
    composer.render();
  }

  const api = { renderer, scene, camera, composer, resize, render, bloom, film, portals, ao };
  if (typeof window !== 'undefined') window.__engine = api; // QA / profiling handle (read only)
  return api;
}
