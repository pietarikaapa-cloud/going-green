// Renderer, post-processing and LED-volume portal rendering.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { portals } from './kit.js';

// subtle film look: vignette + grain + gentle chromatic fringe
const FilmShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVignette: { value: 0.32 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; uniform float uVignette; varying vec2 vUv;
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
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function createEngine(canvas, { quality = 'high', pixelRatio } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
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
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  scene.environmentIntensity = 0.18; // used by r163+, harmless here

  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 4000);
  camera.position.set(-60, 1.65, 13);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.6, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const film = new ShaderPass(FilmShader);
  composer.addPass(film);

  const size = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  const portalScale = quality === 'high' ? 0.75 : 0.5;

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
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
      if (!p.rt) p.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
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

  function render(time) {
    film.uniforms.uTime.value = time % 100;
    renderPortals();
    composer.render();
  }

  return { renderer, scene, camera, composer, resize, render, bloom, film };
}
