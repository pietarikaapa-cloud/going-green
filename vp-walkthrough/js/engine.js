// Renderer, post-processing and LED-volume portal rendering.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { portals } from './kit.js';
import { filmFx } from './film.js';

// subtle film look: vignette + grain + gentle chromatic fringe
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVignette: { value: 0.27 }, uFade: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; uniform float uVignette; uniform float uFade; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.0) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d,d);
      vec3 c;
      c.r = texture2D(tDiffuse, vUv - d * 0.0025).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv + d * 0.0025).b;
      c *= 1.0 - uVignette * r2 * 1.6;
      c += (h(vUv * 1000.0) - 0.5) * uGrain;
      gl_FragColor = vec4(c * (1.0 - uFade), 1.0);
    }`,
};

// render tuning knobs (URL): msaa=<samples> aa=fxaa|none rt=<portal scale> rtmsaa=<portal samples> bloom=<bloom size scale>
const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const qnum = (k, d) => (Q.has(k) && !Number.isNaN(+Q.get(k)) ? +Q.get(k) : d);

export function createEngine(canvas, { quality = 'high', pixelRatio } = {}) {
  const RENDER = Q.get('mode') === 'render';
  // the canvas only receives full-screen post passes, so it needs no MSAA of its own in render mode
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !RENDER, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(pixelRatio ?? Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.5 : 1));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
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
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: msaa }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.6, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // FXAA (aa=fxaa, the render-mode default) instead of MSAA: much cheaper in software WebGL
  const fxaa = (Q.get('aa') || (RENDER && msaa === 0 ? 'fxaa' : 'none')) === 'fxaa' ? new ShaderPass(FXAAShader) : null;
  if (fxaa) composer.addPass(fxaa);
  const film = new ShaderPass(FilmShader);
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

  const api = { renderer, scene, camera, composer, resize, render, bloom, film, portals };
  if (typeof window !== 'undefined') window.__engine = api; // QA / profiling handle (read only)
  return api;
}
