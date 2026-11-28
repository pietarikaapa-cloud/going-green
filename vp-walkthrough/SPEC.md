# Virtual Production Walkthrough: build spec

One three.js codebase, two outputs:

- **Interactive walkthrough**: `index.html`, where a student walks a studio with five virtual production (VP) bays, transforms each set and identifies what is physical, virtual or AI-generated.
- **Rendered film**: `index.html?mode=film` plays a scripted camera path with captions. `tools/render-film.mjs` renders it frame by frame to MP4.

The project goal is to show the **benefits of virtual production and AI tools for sustainable screen production**. A later stage (not built yet) asks students to calculate the emissions of the digital tools themselves, so stations should name the tools they use (LED volume, render nodes, AI models) without claiming they are zero-impact.

## Files

```
index.html            UI shell + import map (three -> vendor/three/three.module.min.js, three/addons/ -> vendor/three/addons/)
js/main.js            boot, mode selection, render loop
js/engine.js          renderer, composer (bloom), portals render
js/studio.js          studio hall, bay shells, entrance
js/kit.js             shared helpers (LED volume/portal, props, rng, textures)
js/walk.js            interactive controls
js/hotspots.js        identify-quiz markers
js/film.js            film timeline, captions, deterministic frame rendering
stations/*.js         ONE FILE PER STATION (owned by station authors)
tools/render-film.mjs headless renderer -> MP4
```

Only `three` and `three/addons/...` may be imported (all vendored; no network at runtime). Safe addons: postprocessing/*, environments/RoomEnvironment.js, math/SimplexNoise.js, math/ImprovedNoise.js, utils/BufferGeometryUtils.js, geometries/RoundedBoxGeometry.js, objects/Sky.js, objects/Reflector.js. Do **not** import anything that pulls in `nodes/`.

## World layout

- Units are metres; y is up. Bays sit in a row along x: bay `i` (0..4) is centred at world x = `(i-2) * 30`, z = 0.
- **Bay-local coordinates** (all station code uses these; the core positions the group): performance area x ∈ [-13, 13], z ∈ [-12, 9], height up to 11.
  The bay opens toward +z onto a shared corridor (z 9..16). The core builds the floor, black side drapes at x = ±14, header sign and corridor.
- The visitor's default **mark** is (0, 1.65, 5.5) looking toward (0, 2.5, -10). The walk limit inside a bay is z ≥ `meta.walkLimitZ` (default -2).

## Station module contract

`stations/<id>.js` exports:

```js
export const meta = {
  id: 'lapland', number: 1,
  title: 'Northern Lapland',            // short
  subtitle: 'A winter location without the flights',
  summary: '2–3 sentences shown in the station panel.',
  benefits: ['Bullet on sustainability / VP / AI benefit', ...],   // 3–4 items, plain claims, approximate figures only if well-established
  tools: ['LED volume', 'Unreal Engine scene', ...],              // digital tools used (feeds the future emissions stage)
  walkLimitZ: -2,
  hotspots: [ // 5–7 things to identify. pos is bay-local.
    { id: 'led-wall', label: 'LED volume', kind: 'virtual', pos: [0, 4, -9],
      text: 'One–two sentence explanation shown after the student answers.' },
  ],
  // kinds: 'physical' (real object on the stage floor), 'virtual' (only exists on the LED wall),
  //        'ai' (generated with AI tools), 'tech' (stage technology: LED panels, tracking, camera, lights, power)
  film: {
    duration: 30,                  // seconds this station occupies in the film
    shots: [                       // camera keyframes, bay-local, t in seconds from station start; smoothly interpolated
      { t: 0,  pos: [0, 1.7, 8.5], look: [0, 2.2, -8] },
      { t: 30, pos: [...], look: [...] },
    ],
    reveal: [ { t: 0, v: 0 }, { t: 6, v: 1 } ],     // transformation progress 0..1 over time (linear between keys)
    captions: [ { t: 1, d: 5, text: 'Caption sentence.' } ],  // narration lines, ≤ 110 chars each
  },
};

export function create(ctx) {
  // build everything into ctx.group (bay-local). Return:
  return {
    update(state) {},   // every frame while this bay is near; see state below
    dispose() {},       // optional
  };
}
```

`ctx` (provided by the core):

| field | what |
| --- | --- |
| `THREE` | the three namespace |
| `group` | THREE.Group already placed at the bay origin; add physical set objects here |
| `kit` | helpers, see below |
| `rng(seed)` | deterministic PRNG, returns a function giving 0..1 floats |
| `quality` | `'high'` or `'low'`. Halve particle/instance counts on low |
| `ui` | `{ controls: HTMLElement }`: an empty div shown in the station panel while this bay is active, for station-specific buttons/sliders (interactive mode only) |
| `renderer` | the WebGLRenderer (read only; don't change global state) |

`state` passed to `update`:

| field | what |
| --- | --- |
| `time` | global seconds (film time in film mode). **Visuals must be a pure function of `time`, `reveal` and `localTime`** so the film renders deterministically. Animate particles analytically (position = f(seed, time)), not by accumulating velocity. |
| `dt` | frame delta (only for non-essential smoothing) |
| `reveal` | 0..1 transformation progress (bare stage → full virtual world) |
| `localTime` | seconds since the station started (film) or since the visitor arrived (interactive) |
| `mode` | `'walk'` or `'film'` |
| `camera` | the main camera (world space) |
| `active` | true when this is the bay the visitor/film is in |

## Kit (js/kit.js)

- `kit.makeLEDVolume(opts)` → `vol`. A curved LED wall (+ optional ceiling) that works as a **camera-tracked portal**: it shows `vol.world` (a THREE.Scene, bay-local coordinates, placed by the kit) rendered from the main camera's viewpoint, so it has real parallax, exactly like an inner frustum on a real VP stage.
  - opts: `{ radius: 11, arcDeg: 150, height: 7, center: [0,0,1], ceiling: true, ceilingHeight: 7.2, revealMode: 'panels' | 'diffusion' | 'fade' }`
  - `vol.world`: put the virtual environment here (sky, terrain, buildings, crowds, virtual lights, `world.background`, `world.fog`). It is rendered on its own, so give it its own lights.
  - `vol.setReveal(v)`: 0 = panels off (dark glossy LED modules with seams), 1 = full world. `panels` mode switches modules on in a random order; `diffusion` resolves from noise and blocks, like an AI image generating; `fade` is a plain crossfade.
  - `vol.setSpill(color, intensity)`: colour of the PointLight the wall casts onto the physical set (interactive lighting, a key VP benefit). Scaled by reveal automatically.
  - `vol.update(state)`: call it from your station's update.
- `kit.makeCinemaCamera()` → Group: a cinema camera on a dolly with a tracking-marker bar on top (≈1.6 m tall). Face it along -z.
- `kit.makeLightPanel({ w, h, color, intensity })` → Group: a soft LED panel on a stand; `.userData.setOn(0..1)`.
- `kit.makeFresnel({ color })` → Group: a tungsten/HMI style fresnel lamp on a stand; `.userData.setOn(0..1)`.
- `kit.makeTrackingCeiling()` → Group: a truss with tracking cameras.
- `kit.canvasTexture(w, h, draw(ctx2d, w, h))` → CanvasTexture (sRGB).
- `kit.noiseTexture(size, seed)` → DataTexture with tileable noise for roughness/bump.
- `kit.label(text)` → a sprite with text (signage).
- `kit.mat.*`: shared PBR materials: `concrete, darkMetal, blackDrape, rubber, aluminium, glass, plywood`.
- `kit.ease(t)`, `kit.smooth(a,b,x)`, `kit.lerp(a,b,t)`.

## Budget and quality

- Target 60 fps on a laptop GPU. The film is rendered in **software WebGL**, so keep it modest: ≤ 200k triangles per bay, ≤ 3 lights per bay in `ctx.group` (lights affect the whole scene, so give them a `distance`), ≤ 4 lights in `vol.world`, no shadow maps except one optional `castShadow` light per bay, and ≤ 25k particles. Use InstancedMesh for crowds and debris.
- Photorealism comes from: PBR materials with roughness variation, fog/atmosphere in the world, emissive LED light spilling onto real props, a believable scale, film-like camera moves. Avoid flat, unlit colours.
- No external assets or network: build geometry procedurally and textures with canvas/noise.
- `meta.film.captions` text is the narration, so write it like a short documentary: concrete, plain, no hype.

## Station update loop (required)

In `update(state)`, call `vol.setReveal(state.reveal)` (or a shaped version of it) and `vol.update(state)` for every LED volume you create. The core does not do this for you. Physical set dressing that should "transform" with the stage (practical snow on the floor, water in the bay, extra props) should also follow `state.reveal`, so the toggle between **Bare stage** and **Virtual world** shows clearly what is real and what is on the wall.

Hotspots may set `filmT: [startSec, endSec]` (station-local) to control when their label appears in the film. The default is 42%–92% of the station's duration.

## Working rules for station authors

- Edit **only** your own `stations/<id>.js` (you may add `stations/<id>/` for helper modules). Do not change `js/`, `css/`, `index.html`, `vendor/` or other stations. If you need a core change, write it in `stations/<id>.notes.md` with the reason, and work around it meanwhile.
- `stations/_example.js` is a working reference.
- **Test by rendering frames headlessly.** Serve the folder and shoot film frames:
  ```
  cd vp-walkthrough && python3 -m http.server <your port> &
  PORT=<your port> node tools/shoot.mjs "mode=render" /path/out.png "s<index>+<seconds>"
  ```
  `s2+10` means stage index 2 (0-based), 10 s into its film segment. Look at the PNG with your image-reading tool. The script prints console errors, and a failing station falls back to a placeholder, so check for errors on every run.
  Software rendering is slow (seconds per frame), so shoot a handful of key moments: bare (reveal 0), mid-transform, full, and the closest camera position.
- Determinism: never use `Math.random()` at update time. Use `ctx.rng(seed)` at build time and analytic functions of `state.time` / `state.localTime` at update time.
