# Round 2 — photoreal, faster, more interactive, plus the AI-impacts chapter

Read SPEC.md first (station contract, kit, testing). Each agent owns specific files; edit others' files only with
small surgical changes, re-reading the file right before each edit (others are working in parallel).

Client feedback to address:
- Must look PHOTOREALISTIC. Source real material: CC0 PBR textures, HDRIs and models from Poly Haven
  (api.polyhaven.com / dl.polyhaven.org — reachable now) and ambientCG. No blocky heads / mannequins.
- Transits into each location quicker; more fluent camera movement; immersive detail and motion in all scenes.
- Still "too Claude-like": new typography (not Schibsted/Plex/Inter/Space Grotesk), a less generic UI, and
  much more interactive.
- Known issues: intro corridor dark ~10 s; mannequins simple; markers under HUD/panel can't be tapped;
  flood barrier walkable-through.
- NEW: a chapter on the impacts of AI in specific detail (energy, water, carbon, hardware/minerals, e-waste,
  where it is displaced to), in the film and in the interactive walkthrough.

## Ownership
| agent | owns |
|---|---|
| A · look & people | js/engine.js, js/studio.js, js/kit.js, js/assets.js (new), assets/ (new, with assets/CREDITS.md), people in every station |
| B · scenes | stations/lapland.js, snow-street.js, ai-crowd.js, flood.js, led-lighting.js (environments, props, motion, flood barrier collision); NOT the people (A) |
| C · UI & interaction | index.html, css/, fonts/, js/hotspots.js, js/walk.js, UI parts of js/main.js |
| D · AI impacts + film | stations/ai-impacts.js (new 6th stage), js/film.js (timeline incl. faster transits, new chapter), STATION_FILES/film parts of js/main.js, tools/ |

## Shared asset pipeline (A builds it first; B and D use it)
- Assets live under `assets/` (textures/, hdri/, models/), downloaded at sensible sizes (1k–2k textures,
  1k–2k HDRIs, glTF/GLB models). Total repo weight for assets: aim < 60 MB, single files < 20 MB.
- `js/assets.js` exports async loaders with caching: `loadTexture(path, {srgb, repeat})`, `loadPBR(folder, opts)`
  → MeshStandardMaterial with map/normal/roughness(/ao/displacement), `loadHDR(path)`, `loadGLTF(path)` (clone-safe),
  `preload([...])`. Stations call them from `create(ctx)`; `create` may be async (main.js awaits it).
- Render must stay deterministic (film frames are pure functions of time). Animation mixers: set time explicitly
  from `state.time`, never accumulate dt.
- Performance: the film renders in software WebGL (SwiftShader). Keep a frame ≤ ~3 s at 1280x720 in render mode.
  Interactive mode should stay smooth on a laptop GPU.

## Done means
Screenshots of your areas look clearly better (check them yourself, compare before/after), no console errors,
`node --check` passes, the walkthrough still works end to end. Do NOT commit; report what changed.
