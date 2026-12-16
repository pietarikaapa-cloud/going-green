
## Stage environments (agent B: lapland, snow-street, ai-crowd, flood, led-lighting)
All from Poly Haven (https://polyhaven.com), licence CC0 1.0 (public domain). 1k glTF/JPG sets; JPGs re-encoded (quality 80–88) to save space.

Textures (diff / nor_gl / rough, 1k):
- snow_02 — https://polyhaven.com/a/snow_02 (Lapland snow dressing, virtual snowfield, spruces)
- pine_bark — https://polyhaven.com/a/pine_bark (Lapland log)
- medieval_red_brick — https://polyhaven.com/a/medieval_red_brick (snow street terrace + garden wall)
- roof_slates_03 — https://polyhaven.com/a/roof_slates_03 (snow street roofs)
- asphalt_02 — https://polyhaven.com/a/asphalt_02 (snow street road, AI-crowd road)
- dirty_concrete — https://polyhaven.com/a/dirty_concrete (AI-crowd facades and pavements, normals)
- concrete_debris — https://polyhaven.com/a/concrete_debris (AI-crowd rubble)
- cobblestone_floor_001 — https://polyhaven.com/a/cobblestone_floor_001 (flood quay + bay floor)
- blue_plaster_weathered — https://polyhaven.com/a/blue_plaster_weathered (café wall)
- white_planks_clean — https://polyhaven.com/a/white_planks_clean (café panelling)
- wood_floor_deck — https://polyhaven.com/a/wood_floor_deck (café floor)

Models (glTF, 1k textures):
- Lantern_01 — https://polyhaven.com/a/Lantern_01 (Lapland storm lantern)
- barrel_stove, old_tyre, trashbag, cardboard_box_01 — https://polyhaven.com/a/barrel_stove etc. (AI-crowd fire drums, junk)
- plastic_crate_01, wooden_crate_01 — https://polyhaven.com/a/plastic_crate_01 etc. (flood debris)
- outdoor_table_chair_set_01, CoffeeCart_01 — https://polyhaven.com/a/outdoor_table_chair_set_01 etc. (café terrace)

Sky backplates (derived: top 55 % of the 2k HDR, tone-mapped to an 8-bit JPG):
- kloppenheim_07_puresky — https://polyhaven.com/a/kloppenheim_07_puresky (snow street night sky, flood storm sky)
- belfast_sunset_puresky — https://polyhaven.com/a/belfast_sunset_puresky (LED-lighting seafront sunset)

## Stage 6 · The Displaced Shoot (stations/ai-impacts.js)
All CC0 from Poly Haven (polyhaven.com), downloaded at 1k:
- HDRI: `hdri/industrial_sunset_02_puresky_1k.hdr` (Industrial Sunset 02 Pure Sky)
- Textures: `textures/corrugated_iron_02`, `textures/concrete_floor_02`, `textures/metal_plate`
- Models: `models/power_box_01` (Power Box 01), `models/modular_industrial_pipes_01` (textures reused on the cooling-water pipes)
- `textures/world_land/land_mask_2k.png`: land mask rasterised from Natural Earth 1:110m land (public domain) via the world-atlas package (ISC).

## Studio look + people (agent A: js/studio.js, js/kit.js, js/people.js)
Textures (CC0, recompressed JPG):
- concrete_floor_worn_001 (2k diff / nor_gl / rough) — https://polyhaven.com/a/concrete_floor_worn_001 — studio floor (Poly Haven, CC0)
- plastered_wall_04 (1k) — https://polyhaven.com/a/plastered_wall_04 — hall walls (Poly Haven, CC0)
- Fabric030 (1k Color/NormalGL/Roughness) — https://ambientcg.com/view?id=Fabric030 — black stage drapes (ambientCG, CC0)
- Metal027 (512) — https://ambientcg.com/view?id=Metal027 — black powder-coated metal: stands, frames, truss (ambientCG, CC0)
- Metal009 (512) — https://ambientcg.com/view?id=Metal009 — brushed aluminium (ambientCG, CC0)
- Rubber004 (512) — https://ambientcg.com/view?id=Rubber004 — rubber: cables, wheels, kicks (ambientCG, CC0)
- textures/lobby/lobby_screen.jpg (1536x640 crop, 235 KB) — https://polyhaven.com/a/stierberg_sunrise (tonemapped preview of the HDRI) — lobby LED screen photo (Poly Haven, CC0)
HDRI:
- hdri/empty_warehouse_01_1k.hdr — https://polyhaven.com/a/empty_warehouse_01 — studio reflections / IBL (Poly Haven, CC0)
People:
- models/people/people.glb (8 rigged, clothed characters with walk + idle clips, ~10.8 MB, 1024 px body and clothing
  textures) built by
  models/people/_build/build.py from:
  - MakeHuman base mesh, morph targets, skeleton, skins, eyes, brows, lashes, hair and clothes: CC0 1.0
    (Data Collection AB, Joel Palmius, Jonas Hauquier; community packs by Margaret Toigo and others), taken as data
    from the npm package ara3d-data 1.3.0 (https://www.npmjs.com/package/ara3d-data, CC0; see its assets/LICENSE.txt).
    No ara3d code is used.
  - Walk cycle (Soldier.glb "Walk") and idle (Xbot.glb "idle") from the three.js r160 examples
    (https://github.com/mrdoob/three.js/tree/r160/examples/models/gltf), originally Adobe Mixamo animations;
    Mixamo content is royalty-free for use in projects (not for resale as standalone assets). Retargeted offline
    onto the MakeHuman skeleton; the source .glb files are not shipped.
  - build.py repairs a corrupt morph-target vertex beside the right eye (it pulled a sliver down the face) by
    replacing outlier deltas with their neighbours' mean. js/people.js relaxes the retargeted pose at runtime (legs
    under the hips, arms at the sides, breathing) and gives skin, cloth, hair and eyes physically based materials.
  - Casting: all eight film figures and the six game figures wear comparable business suits; clothing and roles
    are not tied to ethnicity.
  - _build/roster-game.json builds the six figures used in the Going Green island game (resources/going-green/people/).

## Film 1, stage 3 (rainy street): extra CC0 models (stations/ai-crowd.js)
All from Poly Haven (https://polyhaven.com), licence CC0 1.0 (public domain), downloaded as 1k glTF through the Poly Haven API.
- Modular Urban Apartments Facade (James Ray Cock) — https://polyhaven.com/a/modular_urban_apartments_facade — wall, window, fascia, cornice and crown modules assembled into the facades of the nearer buildings
- Rollershutter Door (MP) — https://polyhaven.com/a/rollershutter_door — closed shops (clean and graffiti versions)
- Covered Car (MP) — https://polyhaven.com/a/covered_car — parked cars under weather covers (replace the box cars)
- Exterior Aircon Unit (Monsta3D) — https://polyhaven.com/a/exterior_aircon_unit — units on the upper floors
- Metal Trash Can (GurJas Studios) — https://polyhaven.com/a/metal_trash_can — dustbins at the kerb
- Utility Box 01 (James Ray Cock) — https://polyhaven.com/a/utility_box_01 — street cabinets at the kerb
- Water Manhole Cover (Raunox) — https://polyhaven.com/a/water_manhole_cover — covers in the road
The shop interiors (shelves, bottles, counters) are drawn procedurally in code; nothing is AI-generated.
