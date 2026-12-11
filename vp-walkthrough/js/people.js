// People: realistic rigged humans (CC0 MakeHuman bodies/clothes, Mixamo walk/idle retargeted offline,
// see assets/models/people/_build) and an impostor crowd for distant walkers.
//
//   const p = await person({ model: 'man_coat', clip: 'idle', pos: [x, 0, z], rotY: 0, timeOffset: 1.3 });
//   group.add(p.root);  ...  update(state) { p.update(state.time); }
//
//   const crowd = await makeCrowd(renderer, { max: 300 });   // InstancedMesh of camera-facing impostors
//   world.add(crowd.mesh);
//   crowd.set(i, x, y, z, heading, { walk: 1, t: state.time + phase, model: k, scale: 1, fade: 1, tint: 1 });
//   crowd.mesh.count = n;  crowd.commit();
//
// Everything is a pure function of the time you pass in (film-safe).
import * as THREE from 'three';
import { loadGLTF } from './assets.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

export const PEOPLE_URL = 'assets/models/people/people.glb';
export const MODELS = ['man_coat', 'woman_coat', 'man_work', 'man_casual', 'woman_casual', 'man_crew', 'woman_crew', 'man_old'];


// ------------------------------------------------------------------ natural pose
// The idle clip was retargeted from a game rig and stands wide-legged with arms held out, which reads as a toy.
// After the clip is sampled we pull the legs under the hips, drop the arms to the sides with a soft elbow, and add
// breathing and a slow weight shift. Pure function of t (film-safe). Rotations are applied in the figure's own space.
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
const _ax = new THREE.Vector3(), _m = new THREE.Matrix4();
function rotInRoot(root, bone, axis, ang) {
  if (!bone || !ang) return;
  root.updateMatrixWorld(true);
  root.getWorldQuaternion(_qr);
  bone.parent.getWorldQuaternion(_qp);
  _ax.copy(axis).applyQuaternion(_qr);                 // root-space axis -> world
  _q.setFromAxisAngle(_ax, ang);                        // world-space delta
  const pinv = _qp.clone().invert();
  bone.quaternion.premultiply(pinv.multiply(_q).multiply(_qp)); // parent^-1 * delta * parent * local
  bone.updateMatrixWorld(true);
}
function inRoot(root, obj, out) {
  obj.getWorldPosition(out); return root.worldToLocal(out);
}
const AX_Z = new THREE.Vector3(0, 0, 1), AX_X = new THREE.Vector3(1, 0, 0), AX_Y = new THREE.Vector3(0, 1, 0);
export function naturalPose(root, name, clip, t, seed = 0) {
  const B = (n) => root.getObjectByName(name + '_' + n) || root.getObjectByName((name + '_' + n).replace(/\./g, ''));
  const idle = clip === 'idle';
  const ph = seed * 2.399;
  // legs: rotate each hip so the ankle sits about 11 cm from the midline (idle) and keep the foot flat
  if (idle) {
    for (const [side, sg] of [['L', 1], ['R', -1]]) {
      const hip = B('upperleg01.' + side), ank = B('foot.' + side);
      if (!hip || !ank) continue;
      const h = inRoot(root, hip, _v1).clone(), a = inRoot(root, ank, _v2).clone();
      const cur = Math.atan2(a.x - h.x, h.y - a.y);           // lateral lean of the leg
      const target = Math.atan2(sg * 0.11 - h.x, h.y - a.y) + sg * 0.015 * Math.sin(t * 0.35 + ph);
      const d = target - cur;
      rotInRoot(root, hip, AX_Z, d);
      rotInRoot(root, ank, AX_Z, -d);
    }
  }
  // arms: lower the upper arm towards the body, soften the elbow
  for (const [side, sg] of [['L', 1], ['R', -1]]) {
    const sh = B('upperarm01.' + side), el = B('lowerarm01.' + side), wr = B('wrist.' + side);
    if (!sh || !el || !wr) continue;
    const a = inRoot(root, sh, _v1).clone(), w = inRoot(root, wr, _v2).clone();
    const cur = Math.atan2(w.x - a.x, a.y - w.y);             // abduction of the whole arm
    const want = sg * (idle ? 0.10 : 0.13);
    const k = idle ? 1 : 0.7;
    rotInRoot(root, sh, AX_Z, (want - cur) * k);
    if (idle) rotInRoot(root, el, AX_X, -0.22 - 0.03 * Math.sin(t * 0.5 + ph));
  }
  // breathing, a slow weight shift and a little head movement
  const sp = B('spine03'), hd = B('head'), pel = B('root');
  if (sp) rotInRoot(root, sp, AX_X, 0.012 * Math.sin(t * 1.6 + ph));
  if (hd) { rotInRoot(root, hd, AX_Y, 0.10 * Math.sin(t * 0.23 + ph)); rotInRoot(root, hd, AX_X, 0.03 * Math.sin(t * 0.31 + ph * 2)); }
  if (idle && pel) rotInRoot(root, pel, AX_Z, 0.012 * Math.sin(t * 0.35 + ph));
}

// Physically based materials tuned per part: skin gets a soft sheen and a faint oily clearcoat so it no longer
// reads as painted plastic; cloth gets a fibre sheen; hair a lighter sheen; eyes a wet clearcoat.
export function lifelike(m) {
  const P = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(P, m);
  P.name = m.name; P.envMapIntensity = 0.35;
  switch (m.name) {
    case 'body':
      P.roughness = 0.52; P.sheen = 0.2; P.sheenRoughness = 0.5; P.sheenColor = new THREE.Color(0.45, 0.24, 0.18);
      P.clearcoat = 0.06; P.clearcoatRoughness = 0.45; P.envMapIntensity = 0.45; break;
    case 'outfit': P.roughness = Math.max(0.75, m.roughness); P.sheen = 0.3; P.sheenRoughness = 0.8; P.sheenColor = m.color.clone().multiplyScalar(0.6); break;
    case 'hair': P.roughness = 0.5; P.sheen = 0.25; P.sheenRoughness = 0.4; P.sheenColor = m.color.clone().multiplyScalar(2.2); break;
        case 'eyes': P.roughness = 0.2; P.clearcoat = 1; P.clearcoatRoughness = 0.03; break;
    case 'shoes': P.clearcoat = 0.25; P.clearcoatRoughness = 0.35; break;
  }
  return P;
}

let srcPromise = null;
function source() {
  if (!srcPromise) {
    srcPromise = loadGLTF(PEOPLE_URL).then(({ source: g }) => {
      const roots = {};
      for (const c of g.scene.children) roots[c.name] = c;
      // gentle skin/cloth look: no strong env reflections, soft roughness
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.frustumCulled = false; // skinned bounds are bind-pose only
        o.material = lifelike(o.material);
      });
      return { gltf: g, roots, clips: g.animations };
    });
  }
  return srcPromise;
}
export const preloadPeople = () => source();

/**
 * One person. opts: { model (name or index), clip 'walk'|'idle', pos, rotY, scale, timeOffset, timeScale,
 *   castShadow=true, tint (hex, multiplies clothes), speed (m/s; walking along local +z, set 0 to walk in place) }
 * Returns { root, update(t), model, clip, setClip(name) }.
 */
export async function person(opts = {}) {
  const S = await source();
  const name = typeof opts.model === 'number' ? MODELS[opts.model % MODELS.length] : (opts.model || 'man_crew');
  const src = S.roots[name] || S.roots[MODELS[0]];
  const inner = skeletonClone(src);
  inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0);
  const root = new THREE.Group();
  root.name = 'person:' + name;
  root.add(inner);
  if (opts.pos) root.position.set(...opts.pos);
  root.rotation.y = opts.rotY ?? 0;
  if (opts.scale) root.scale.setScalar(opts.scale);
  inner.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = opts.castShadow ?? true; o.receiveShadow = false;
    // skinned bounds are bind-pose only: use a generous person-sized sphere so off-screen people are culled
    o.frustumCulled = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4);
    o.material = o.material.clone(); // per-person materials: stations may tune envMap/intensity freely
    if (opts.tint && o.material.name === 'outfit') o.material.color.multiply(new THREE.Color(opts.tint));
  });
  const mixer = new THREE.AnimationMixer(inner);
  const seedOf = (opts.timeOffset ?? 0) * 3.7 + (opts.pos ? opts.pos[0] * 1.3 + opts.pos[2] * 0.7 : 0);
  const actions = {};
  for (const c of S.clips) if (c.name.startsWith(name + '|')) actions[c.name.split('|')[1]] = mixer.clipAction(c);
  let cur = null;
  const api = {
    root, model: name, clip: null,
    setClip(c) {
      if (api.clip === c || !actions[c]) return;
      if (cur) cur.stop();
      cur = actions[c]; cur.play(); api.clip = c;
    },
    /** t: absolute seconds (film time). Sets the pose deterministically. */
    update(t) {
      if (!cur) return;
      const d = cur.getClip().duration;
      const tt = (t + (opts.timeOffset ?? 0)) * (opts.timeScale ?? 1);
      mixer.setTime(((tt % d) + d) % d);
      naturalPose(inner, name, api.clip, tt, seedOf);
    },
  };
  api.setClip(opts.clip || 'idle');
  api.update(0);
  return api;
}

/** Several people at once: specs = [{...person opts}] -> array of person apis, plus update(t) for all. */
export async function people(specs) {
  const list = await Promise.all(specs.map((s) => person(s)));
  list.update = (t) => list.forEach((p) => p.update(t));
  return list;
}

// ------------------------------------------------------------------ impostor crowd
// An atlas of every model x 8 view directions x (12 walk + 4 idle) frames, rendered once at load time from the
// real skinned models (deterministic), drawn as cylindrical billboards that pick the right view and frame.
const VIEWS = 8, WALKF = 12, IDLEF = 4, FR = WALKF + IDLEF, CW = 64, CH = 128;
let atlasPromise = null;

function buildAtlas(renderer) {
  if (!atlasPromise) atlasPromise = source().then((S) => {
    const nM = MODELS.length;
    const cells = nM * VIEWS * FR;
    const cols = 64, rows = Math.ceil(cells / cols);
    const W = cols * CW, H = rows * CH;
    const rt = new THREE.WebGLRenderTarget(W, H);
    rt.texture.generateMipmaps = true; rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x3a3530, 1.6));
    const key = new THREE.DirectionalLight(0xfff2e6, 2.2); key.position.set(-1.5, 3, 2.5); scene.add(key);
    const cam = new THREE.OrthographicCamera(-0.5, 0.5, 1.0, -1.0, 0.1, 20);
    cam.position.set(0, 0.95, 6); cam.lookAt(0, 0.95, 0);
    const prev = { rt: renderer.getRenderTarget(), auto: renderer.autoClear, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), tm: renderer.toneMapping, sc: renderer.getScissorTest() };
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0); renderer.clear();
    rt.texture.generateMipmaps = false; // mip chain allocated above; generated once with the last cell
    renderer.autoClear = false;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setScissorTest(true);
    const meta = [];
    MODELS.forEach((name, m) => {
      const inner = skeletonClone(S.roots[name]);
      inner.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.material = o.material.clone(); o.material.envMapIntensity = 0; } });
      scene.add(inner);
      const mixer = new THREE.AnimationMixer(inner);
      const walk = S.clips.find((c) => c.name === name + '|walk'), idle = S.clips.find((c) => c.name === name + '|idle');
      const aw = mixer.clipAction(walk), ai = mixer.clipAction(idle);
      meta.push({ walk: walk.duration, idle: idle.duration, h: inner.userData.height || 1.7 });
      for (let f = 0; f < FR; f++) {
        const isWalk = f < WALKF;
        aw.stop(); ai.stop();
        const a = isWalk ? aw : ai; a.play();
        mixer.setTime(isWalk ? (f / WALKF) * walk.duration : ((f - WALKF) / IDLEF) * idle.duration);
        naturalPose(inner, name, isWalk ? 'walk' : 'idle', isWalk ? (f / WALKF) * walk.duration : ((f - WALKF) / IDLEF) * idle.duration, m);
        for (let v = 0; v < VIEWS; v++) {
          inner.rotation.y = (v / VIEWS) * Math.PI * 2;
          inner.updateMatrixWorld(true);
          const idx = (m * VIEWS + v) * FR + f;
          const x = (idx % cols) * CW, y = Math.floor(idx / cols) * CH;
          renderer.setViewport(x, y, CW, CH); renderer.setScissor(x, y, CW, CH);
          if (m === nM - 1 && f === FR - 1 && v === VIEWS - 1) rt.texture.generateMipmaps = true;
          renderer.render(scene, cam);
        }
      }
      scene.remove(inner);
    });
    renderer.setScissorTest(prev.sc);
    renderer.autoClear = prev.auto; renderer.toneMapping = prev.tm;
    renderer.setClearColor(prev.cc, prev.ca);
    renderer.setRenderTarget(prev.rt);
    const size = new THREE.Vector2(); renderer.getSize(size); renderer.setViewport(0, 0, size.x, size.y);
    return { texture: rt.texture, cols, rows, meta };
  });
  return atlasPromise;
}

const crowdVert = /* glsl */`
  attribute vec4 iPos;     // xyz, heading
  attribute vec4 iAnim;    // frame (0..15), model, scale, fade
  attribute float iTint;
  uniform vec2 uGrid;      // cols, rows
  varying vec2 vUv; varying float vFade; varying float vTint; varying float vShade;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vec4 wc = modelMatrix * vec4(iPos.xyz, 1.0);
    vec3 toCam = cameraPosition - wc.xyz;
    float phi = atan(toCam.x, toCam.z);
    float rel = iPos.w - phi;   // model rotation seen from a camera at +z
    float v = mod(floor(rel / (6.2831853 / ${VIEWS}.0) + 0.5), ${VIEWS}.0);
    float idx = (iAnim.y * ${VIEWS}.0 + v) * ${FR}.0 + iAnim.x;
    vec2 cell = vec2(mod(idx, uGrid.x), floor(idx / uGrid.x));
    vUv = (cell + uv) / uGrid;
    vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x));
    float s = iAnim.z;
    vec3 wp = wc.xyz + right * (position.x * s) + vec3(0.0, position.y * s, 0.0);
    vFade = iAnim.w; vTint = iTint; vShade = uv.y;
    vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const crowdFrag = /* glsl */`
  uniform sampler2D tAtlas; uniform vec3 uLight; uniform vec3 uAmbient;
  varying vec2 vUv; varying float vFade; varying float vTint; varying float vShade;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec4 c = texture2D(tAtlas, vUv);
    if (c.a < 0.5) discard;
    if (vFade < 0.999) { float hq = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); if (hq > vFade) discard; }
    vec3 col = c.rgb / max(c.a, 0.001);
    col *= uLight * vTint * (0.75 + 0.25 * vShade) + uAmbient;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/**
 * Impostor crowd. opts: { max=300, light=0xffffff (multiplier), ambient=0x000000 }.
 * Returns { mesh, set(i, x, y, z, heading, { walk=1, t, model, scale=1, fade=1, tint=1 }), commit(), meta }.
 * heading: radians, 0 = facing/walking toward +z. For walkers, t drives the cycle (period meta[model].walk s).
 * A walker's ground speed for no foot sliding is about 1.05 m per cycle (≈1.0 m/s at timeScale 1).
 */
export async function makeCrowd(renderer, opts = {}) {
  const A = await buildAtlas(renderer);
  const max = opts.max ?? 300;
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 2); quad.translate(0, 0.95, 0);
  g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iAnim = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const iTint = new THREE.InstancedBufferAttribute(new Float32Array(max).fill(1), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iPos', iPos); g.setAttribute('iAnim', iAnim); g.setAttribute('iTint', iTint);
  g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader: crowdVert, fragmentShader: crowdFrag, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      tAtlas: { value: null }, uGrid: { value: new THREE.Vector2(A.cols, A.rows) },
      uLight: { value: new THREE.Color(opts.light ?? 0xffffff) }, uAmbient: { value: new THREE.Color(opts.ambient ?? 0x000000) },
    }]),
  });
  mat.uniforms.tAtlas.value = A.texture;
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  const nM = MODELS.length;
  const api = {
    mesh, material: mat, meta: A.meta, max,
    get count() { return g.instanceCount; },
    set count(n) { g.instanceCount = Math.min(max, n); },
    set(i, x, y, z, heading, o = {}) {
      const m = ((o.model ?? i) % nM + nM) % nM;
      const walk = o.walk ?? 1, t = o.t ?? 0;
      let f;
      if (walk > 0.5) { const p = t / A.meta[m].walk; f = Math.floor((p - Math.floor(p)) * WALKF) % WALKF; }
      else { const p = t / A.meta[m].idle; f = WALKF + (Math.floor((p - Math.floor(p)) * IDLEF) % IDLEF); }
      iPos.setXYZW(i, x, y, z, heading);
      iAnim.setXYZW(i, f, m, o.scale ?? 1, o.fade ?? 1);
      iTint.setX(i, o.tint ?? 1);
    },
    commit() { iPos.needsUpdate = true; iAnim.needsUpdate = true; iTint.needsUpdate = true; },
  };
  return api;
}
