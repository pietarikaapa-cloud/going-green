// The studio hall: lobby, corridor and five bay shells.
import * as THREE from 'three';
import { mat, canvasTexture, rng, weather } from './kit.js';
import { loadPBR, loadTexture, loadHDR } from './assets.js';
import { people as makePeople } from './people.js';

export const BAY_SPACING = 30;
export const bayX = (i) => (i - 2) * BAY_SPACING;
export const HALL = { minX: -94, maxX: 112, minZ: -14, maxZ: 17, height: 12, corridorZ: 9 };
export const START = { pos: [-86, 1.65, 12.5], look: [-60, 1.9, 12.5] };

function drapeGeometry(length, height, folds) {
  const g = new THREE.PlaneGeometry(length, height, folds * 4, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setZ(i, Math.sin((x / length) * folds * Math.PI * 2) * 0.12);
  }
  g.computeVertexNormals();
  return g;
}

function signTexture(meta) {
  return canvasTexture(1024, 256, (c, w, h) => {
    c.fillStyle = '#0d0f11'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f3c63f'; c.fillRect(0, 0, 14, h);
    c.fillStyle = '#f3c63f'; c.font = '700 150px "Barlow Condensed", Arial, sans-serif';
    c.textBaseline = 'middle';
    c.fillText(String(meta.number).padStart(2, '0'), 48, h / 2 + 6);
    c.fillStyle = '#f1f1ec'; c.font = '700 64px "Barlow Condensed", Arial, sans-serif';
    c.fillText(meta.title, 290, h / 2 - 30);
    c.fillStyle = '#9aa29d'; c.font = '400 38px "Barlow Condensed", monospace';
    c.fillText(('STAGE ' + meta.number + ' · ' + (meta.subtitle || '')).slice(0, 46), 292, h / 2 + 44);
  });
}

export async function buildStudio(scene, metas) {
  const root = new THREE.Group();
  scene.add(root);
  const W = HALL.maxX - HALL.minX, cx = (HALL.maxX + HALL.minX) / 2;

  // floor: polished concrete, tiled
  const floorMat = mat.concrete.clone();
  floorMat.map = mat.concrete.map.clone(); floorMat.map.repeat.set(W / 4, (HALL.maxZ - HALL.minZ) / 4); floorMat.map.needsUpdate = true;
  floorMat.roughness = 0.32; floorMat.color.set(0x55585a);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, HALL.maxZ - HALL.minZ), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, (HALL.maxZ + HALL.minZ) / 2);
  floor.receiveShadow = true;
  root.add(floor);

  // walls (acoustic panels) and ceiling
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.92 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, HALL.height), wallMat);
  back.position.set(cx, HALL.height / 2, HALL.minZ); root.add(back);
  const front = back.clone(); front.rotation.y = Math.PI; front.position.z = HALL.maxZ; root.add(front);
  const endL = new THREE.Mesh(new THREE.PlaneGeometry(HALL.maxZ - HALL.minZ, HALL.height), wallMat);
  endL.rotation.y = Math.PI / 2; endL.position.set(HALL.minX, HALL.height / 2, (HALL.maxZ + HALL.minZ) / 2); root.add(endL);
  const endR = endL.clone(); endR.rotation.y = -Math.PI / 2; endR.position.x = HALL.maxX; root.add(endR);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, HALL.maxZ - HALL.minZ), new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, HALL.height, (HALL.maxZ + HALL.minZ) / 2); root.add(ceil);

  // corridor ceiling light strips (emissive; bloom does the glow)
  const stripMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff4e6, emissiveIntensity: 2.2 });
  for (let x = HALL.minX + 6; x < HALL.maxX - 2; x += 8) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(5, 0.06, 0.25), stripMat);
    s.position.set(x, HALL.height - 0.6, 12.5); root.add(s);
  }
  // corridor walkway tape
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0xf3c63f, roughness: 0.6, emissive: 0x302400, emissiveIntensity: 0.4 });
  for (const z of [9.6, 15.4]) {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(HALL.maxX - HALL.minX - 8, 0.08), tapeMat);
    t.rotation.x = -Math.PI / 2; t.position.set(cx, 0.003, z); root.add(t);
  }

  // hall lighting (global): soft fill + key
  const hemi = new THREE.HemisphereLight(0xc9d6ff, 0x2a2620, 0.6);
  root.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1de, 0.7);
  key.position.set(-30, 30, 40); root.add(key);

  // lobby: a small LED video wall showing a frame from stage one, with the studio name underneath
  const lobbyTex = canvasTexture(1536, 640, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h * 0.78);
    sky.addColorStop(0, '#08142e'); sky.addColorStop(0.55, '#1d3767'); sky.addColorStop(1, '#5d6f9e');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const r = rng(9);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(230,236,255,${0.25 + r() * 0.6})`; c.fillRect(r() * w, r() * h * 0.5, 1.6, 1.6); }
    // aurora: soft vertical rays along a wavy band
    c.globalCompositeOperation = 'lighter';
    for (let x = 0; x < w; x += 3) {
      const yb = h * (0.36 + 0.07 * Math.sin(x * 0.004 + 1.2) + 0.03 * Math.sin(x * 0.013));
      const k = Math.max(0, Math.sin(x * 0.0021 + 0.4)) * (0.55 + 0.45 * Math.sin(x * 0.031) ** 2);
      const g = c.createLinearGradient(0, yb - h * 0.3, 0, yb);
      g.addColorStop(0, 'rgba(120,60,200,0)'); g.addColorStop(0.6, `rgba(60,220,140,${0.16 * k})`); g.addColorStop(1, `rgba(120,255,170,${0.42 * k})`);
      c.fillStyle = g; c.fillRect(x, yb - h * 0.3, 3, h * 0.3);
    }
    c.globalCompositeOperation = 'source-over';
    // fells and a snowfield
    c.fillStyle = '#2b3a63';
    c.beginPath(); c.moveTo(0, h * 0.62);
    for (let x = 0; x <= w; x += 16) c.lineTo(x, h * (0.6 - 0.07 * Math.sin(x * 0.003 + 0.5) - 0.03 * Math.sin(x * 0.011)));
    c.lineTo(w, h); c.lineTo(0, h); c.fill();
    const snow = c.createLinearGradient(0, h * 0.62, 0, h);
    snow.addColorStop(0, '#8496c4'); snow.addColorStop(1, '#c9d3ee');
    c.fillStyle = snow; c.fillRect(0, h * 0.66, w, h);
    for (let i = 0; i < 46; i++) { // spruces
      const x = r() * w, s = 30 + r() * 70, y = h * (0.66 + r() * 0.08);
      c.fillStyle = '#1a2740'; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x - s * 0.22, y); c.lineTo(x + s * 0.22, y); c.fill();
      c.fillStyle = 'rgba(220,228,250,.8)'; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x - s * 0.08, y - s * 0.6); c.lineTo(x + s * 0.1, y - s * 0.62); c.fill();
    }
    // name band
    c.fillStyle = 'rgba(8,10,12,.78)'; c.fillRect(0, h * 0.78, w, h * 0.22);
    c.fillStyle = '#f3c63f'; c.fillRect(0, h * 0.78, 12, h * 0.22);
    c.fillStyle = '#f3c63f'; c.font = '700 34px "Barlow Condensed", monospace'; c.fillText('STUDIO 5 · VIRTUAL PRODUCTION', 44, h * 0.85);
    c.fillStyle = '#f1f1ec'; c.font = '800 66px "Barlow Condensed", Arial, sans-serif'; c.fillText('The Sustainable Set', 40, h * 0.955);
  });
  const lobbySign = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 5.5), new THREE.MeshBasicMaterial({ map: lobbyTex, toneMapped: false, color: 0xd8d8d8 }));
  lobbySign.position.set(-85.5, 4.6, -4.04);
  root.add(lobbySign);
  const lobbyFrame = new THREE.Mesh(new THREE.BoxGeometry(13.6, 5.9, 0.2), mat.darkMetal);
  lobbyFrame.position.set(-85.5, 4.6, -4.2); root.add(lobbyFrame);
  const lobbyWall = new THREE.Mesh(new THREE.BoxGeometry(18, HALL.height, 0.3), wallMat);
  lobbyWall.position.set(-85, HALL.height / 2, -4.3); root.add(lobbyWall);

  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xcfe0ff, emissiveIntensity: 0.9 });
  const bays = metas.map((meta, i) => {
    const origin = new THREE.Vector3(bayX(i), 0, 0);
    const shell = new THREE.Group(); shell.position.copy(origin); root.add(shell);
    // drapes at x = ±14
    const dg = drapeGeometry(21, 11, 14);
    for (const s of [-1, 1]) {
      const d = new THREE.Mesh(dg, mat.blackDrape);
      d.rotation.y = s * Math.PI / 2; d.position.set(s * 14, 5.5, -1.5);
      shell.add(d);
    }
    // header beam + sign
    const beam = new THREE.Mesh(new THREE.BoxGeometry(28.5, 1.4, 0.5), mat.darkMetal);
    beam.position.set(0, 10.6, 9); shell.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: signTexture(meta), toneMapped: false }));
    sign.position.set(0, 10.4, 9.3); shell.add(sign);
    // practical LED strips on the drape edges at the bay opening: rhythm and scale along the dark corridor
    for (const s of [-1, 1]) {
      if (i === metas.length - 1 && s > 0) continue; // the last one would stand in front of the exit in the closing shot
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 8.6, 0.05), edgeMat);
      strip.position.set(s * 13.76, 4.6, 8.85); shell.add(strip);
      const chan = new THREE.Mesh(new THREE.BoxGeometry(0.11, 8.7, 0.09), mat.darkMetal); // aluminium channel behind the strip
      chan.position.set(s * 13.8, 4.6, 8.82); shell.add(chan);
    }
    // floor mark where the visitor stands
    const mark = new THREE.Group();
    const a = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.06), mat.tape); a.rotation.x = -Math.PI / 2; mark.add(a);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.4), mat.tape); b.rotation.x = -Math.PI / 2; b.position.z = 0.2; mark.add(b);
    mark.position.set(0, 0.004, 5.5); shell.add(mark);
    // stage light over the threshold, so bare stages are readable
    const work = new THREE.Mesh(new THREE.BoxGeometry(3, 0.05, 0.3), stripMat);
    work.position.set(0, 9.6, 7.5); shell.add(work);
    return { index: i, meta, origin, shell };
  });

  // exit at the far end: next stage
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({
    map: canvasTexture(1024, 256, (c, w, h) => {
      c.fillStyle = '#0d0f11'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f3c63f'; c.font = '700 44px "Barlow Condensed", monospace'; c.fillText('NEXT →', 40, 80);
      c.fillStyle = '#f1f1ec'; c.font = '700 74px "Barlow Condensed", Arial, sans-serif'; c.fillText('Footprint calculator', 40, 190);
    }), toneMapped: false,
  }));
  exitSign.rotation.y = -Math.PI / 2; exitSign.position.set(HALL.maxX - 0.2, 5, 12.5); root.add(exitSign);
  // a real double studio door: steel frame, two painted leaves with vision panels and push bars, a lit EXIT box
  const door = new THREE.Group(); door.rotation.y = -Math.PI / 2; door.position.set(HALL.maxX, 0, 12.5); root.add(door);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.45, metalness: 0.3 });
  const frameD = mat.darkMetal;
  for (const [w, h, x, y] of [[0.14, 3.1, -1.37, 1.55], [0.14, 3.1, 1.37, 1.55], [2.88, 0.14, 0, 3.07]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.22), frameD); f.position.set(x, y, 0.08); door.add(f);
  }
  const glassM = new THREE.MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.08, metalness: 0.1, emissive: 0x3a3020, emissiveIntensity: 0.4 });
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.29, 2.98, 0.06), leafMat); leaf.position.set(sx * 0.655, 1.5, 0.05); door.add(leaf);
    const vp = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.9), glassM); vp.position.set(sx * 0.66, 1.85, 0.085); door.add(vp);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.0, 10), mat.aluminium); bar.rotation.z = Math.PI / 2; bar.position.set(sx * 0.62, 1.02, 0.15); door.add(bar);
    for (const bx of [0.12, 1.08]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.08), mat.aluminium); st.position.set(sx * bx, 1.02, 0.11); door.add(st); }
    const kick = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.25, 0.01), mat.aluminium); kick.position.set(sx * 0.655, 0.14, 0.085); door.add(kick);
  }
  const exitBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.08), new THREE.MeshBasicMaterial({ map: canvasTexture(256, 96, (c, w, h) => {
    c.fillStyle = '#0d8a3a'; c.fillRect(0, 0, w, h); c.fillStyle = '#eafff0'; c.font = '700 64px "Barlow Condensed", Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EXIT', w / 2, h / 2 + 3);
  }) }));
  exitBox.material.color.setScalar(1.6); exitBox.position.set(0, 3.45, 0.12); door.add(exitBox);
  const doorLight = new THREE.PointLight(0xffe7c8, 14, 7, 1.8); doorLight.position.set(HALL.maxX - 1.2, 3.6, 12.5); root.add(doorLight);

  // a few road cases and cable runs in the corridor for scale
  const r = rng(42);
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.6, metalness: 0.3 });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.7), caseMat);
    c.position.set(HALL.minX + 20 + i * 18 + r() * 4, 0.45, 16.3 - r() * 0.3); c.rotation.y = (r() - 0.5) * 0.2;
    root.add(c);
  }

  await dressStudio(scene, root, { floor, wallMat, W, cx, nBays: metas.length, lobbySign });
  return { root, bays, lights: { hemi, key } };
}

// Keep the visitor inside walkable space.
export function constrain(p, bays) {
  p.x = Math.min(HALL.maxX - 1, Math.max(HALL.minX + 1, p.x));
  p.z = Math.min(HALL.maxZ - 1, Math.max(HALL.minZ + 1, p.z));
  if (p.x < -77) { p.z = Math.max(p.z, -3.2); return p; }
  if (p.x < -73 && p.z < HALL.corridorZ) { p.z = HALL.corridorZ; return p; } // wall between lobby and stage 1
  if (p.z < HALL.corridorZ) {
    let best = bays[0], bd = Infinity;
    for (const b of bays) { const d = Math.abs(p.x - b.origin.x); if (d < bd) { bd = d; best = b; } }
    const lx = Math.min(12.5, Math.max(-12.5, p.x - best.origin.x));
    p.x = best.origin.x + lx;
    p.z = Math.max(p.z, best.meta.walkLimitZ ?? -2);
    // optional solid set pieces: meta.colliders = [{ x, z, w, d }] (bay-local boxes); push the visitor out (radius 0.35)
    for (const c of best.meta.colliders || []) {
      const dx = p.x - best.origin.x - c.x, dz = p.z - best.origin.z - c.z, hx = c.w / 2 + 0.35, hz = c.d / 2 + 0.35;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        if (hx - Math.abs(dx) < hz - Math.abs(dz)) p.x += (dx < 0 ? -1 : 1) * (hx - Math.abs(dx));
        else p.z += (dz < 0 ? -1 : 1) * (hz - Math.abs(dz));
      }
    }
  }
  return p;
}

export function bayAt(p, bays) {
  if (p.z > HALL.corridorZ - 0.5) return null;
  for (const b of bays) if (Math.abs(p.x - b.origin.x) < 13.5) return b;
  return null;
}

// ------------------------------------------------------------------ photoreal dressing (agent A)
// Real CC0 PBR textures (Poly Haven / ambientCG, see assets/CREDITS.md), an HDRI for reflections, lobby lighting
// and crew walking the corridor. Awaited by buildStudio, so it is all in place before window.__ready.
const TX = 'assets/textures/';
async function dressStudio(scene, root, { floor, wallMat, W, cx, nBays, lobbySign }) {
  // lobby LED screen: a photographic winter plate (Poly Haven stierberg_sunrise, CC0) under the studio name band
  try {
    const img = (await loadTexture('assets/textures/lobby/lobby_screen.jpg', { srgb: true, wrap: false })).image;
    lobbySign.material.map = canvasTexture(1536, 640, (c, w, h) => {
      c.drawImage(img, 0, 0, w, h);
      c.fillStyle = 'rgba(8,10,12,.8)'; c.fillRect(0, h * 0.78, w, h * 0.22);
      c.fillStyle = '#f3c63f'; c.fillRect(0, h * 0.78, 12, h * 0.22);
      c.fillStyle = '#f3c63f'; c.font = '600 36px "Barlow Condensed", Arial, sans-serif'; c.fillText('STUDIO 5 · VIRTUAL PRODUCTION', 44, h * 0.85);
      c.fillStyle = '#f1f1ec'; c.font = '800 76px "Barlow Condensed", Arial, sans-serif'; c.fillText('THE SUSTAINABLE SET', 40, h * 0.965);
    });
    lobbySign.material.color.setScalar(0.85); lobbySign.material.needsUpdate = true;
  } catch (e) { /* keep the drawn plate */ }
  // reception desk under the screen
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.8), mat.aluminium); deskTop.position.set(-83.4, 1.08, 1.5); root.add(deskTop);
  const deskBody = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.05, 0.7), new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.55, metalness: 0.2 }));
  deskBody.position.set(-83.4, 0.525, 1.55); root.add(deskBody);
  const deskGlow = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); deskGlow.position.set(-83.4, 0.06, 1.92); root.add(deskGlow);
  const mon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.03), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0x8fb0d0, emissiveIntensity: 0.5 }));
  mon.position.set(-82.8, 1.32, 1.3); mon.rotation.y = 0.5 + Math.PI; root.add(mon);
  const D = HALL.maxZ - HALL.minZ;
  const [floorMat, wall, drape, metal, alu, rubber, hdr] = await Promise.all([
    loadPBR(TX + 'concrete_floor_worn_001', { files: { map: 'concrete_floor_worn_001_diff_2k.jpg', normalMap: 'concrete_floor_worn_001_nor_gl_2k.jpg', roughnessMap: 'concrete_floor_worn_001_rough_2k.jpg' }, repeat: [W / 5, D / 5] }),
    loadPBR(TX + 'plastered_wall_04', { files: { map: 'plastered_wall_04_diff_1k.jpg', normalMap: 'plastered_wall_04_nor_gl_1k.jpg', roughnessMap: 'plastered_wall_04_rough_1k.jpg' }, repeat: [W / 6, 2] }),
    loadPBR(TX + 'Fabric030', { files: { map: 'Fabric030_1K-JPG_Color.jpg', normalMap: 'Fabric030_1K-JPG_NormalGL.jpg', roughnessMap: 'Fabric030_1K-JPG_Roughness.jpg' }, repeat: [12, 6] }),
    loadPBR(TX + 'Metal027', { files: { map: 'Metal027_1K-JPG_Color.jpg', normalMap: 'Metal027_1K-JPG_NormalGL.jpg', roughnessMap: 'Metal027_1K-JPG_Roughness.jpg' } }),
    loadPBR(TX + 'Metal009', { files: { map: 'Metal009_1K-JPG_Color.jpg', normalMap: 'Metal009_1K-JPG_NormalGL.jpg', roughnessMap: 'Metal009_1K-JPG_Roughness.jpg' } }),
    loadPBR(TX + 'Rubber004', { files: { map: 'Rubber004_1K-JPG_Color.jpg', normalMap: 'Rubber004_1K-JPG_NormalGL.jpg', roughnessMap: 'Rubber004_1K-JPG_Roughness.jpg' }, repeat: [3, 3] }),
    loadHDR('assets/hdri/empty_warehouse_01_1k.hdr').catch(() => null),
  ]);

  // HDRI reflections/IBL instead of the synthetic RoomEnvironment
  const pm = scene.userData.pmrem;
  if (hdr && pm) scene.environment = pm.fromEquirectangular(hdr).texture;

  // polished, sealed studio concrete: low roughness so practicals and LED walls reflect in it
  floorMat.color.set(0x56595c); floorMat.roughness = 0.6; floorMat.normalScale.set(0.6, 0.6); floorMat.envMapIntensity = 0.2; // the warehouse HDRI is bright: at grazing angles a stronger env turns the floor white
  // worn, patchy sheen and tone across the big floor so its texture never reads as a repeat
  weather(floorMat, { vary: 0.14, scale: 5, roughVary: 0.4 });
  floor.material = floorMat;
  // matt dark painted plaster on the hall walls
  for (const k of ['map', 'normalMap', 'roughnessMap']) wallMat[k] = wall[k];
  wallMat.color.set(0x34363a); wallMat.roughness = 1; wallMat.needsUpdate = true;
  // shared kit materials get real surfaces (props in every station use them)
  const upgrade = (m, src, color, extra = {}) => {
    for (const k of ['map', 'normalMap', 'roughnessMap']) m[k] = src[k];
    if (color !== undefined) m.color.set(color);
    Object.assign(m, extra); m.needsUpdate = true;
  };
  upgrade(mat.blackDrape, drape, 0x1c1c1f, { roughness: 1 });
  mat.blackDrape.normalScale.set(1.4, 1.4);
  upgrade(mat.darkMetal, metal, 0x9a9aa2, { roughness: 1, metalness: 0.55 });
  upgrade(mat.aluminium, alu, 0xd8dade, { roughness: 1, metalness: 0.95 });
  upgrade(mat.rubber, rubber, 0x8a8a8a, { roughness: 1 });

  // ---- lobby: the intro is filmed here, so light it like a real reception area
  const lobbyKey = new THREE.PointLight(0xffe2c4, 120, 24, 1.6); lobbyKey.position.set(-87, 8.5, 5); root.add(lobbyKey);
  const lobbyFill = new THREE.PointLight(0xdfe8ff, 55, 20, 1.6); lobbyFill.position.set(-78, 7, 13); root.add(lobbyFill);
  // recessed ceiling troffers (emissive; bloom does the glow) and their pools on the floor
  const trofMat = new THREE.MeshBasicMaterial({ color: 0xfff3e2 });
  trofMat.color.multiplyScalar(2.2);
  for (const [x, z] of [[-90, 2], [-86, 2], [-82, 2], [-90, 8], [-86, 8], [-82, 8], [-90, 14], [-86, 14], [-82, 14], [-78, 11], [-78, 15]]) {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), trofMat); t.rotation.x = Math.PI / 2; t.position.set(x, HALL.height - 0.02, z); root.add(t);
  }
  // soft light pools under the troffers: cheap fake volumetric shafts (additive cones)
  const shaftTex = canvasTexture(64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,240,220,0.5)'); g.addColorStop(1, 'rgba(255,240,220,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const s = c.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,1)'); s.addColorStop(0.5, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,1)');
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = s; c.fillRect(0, 0, w, h);
  });
  const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  for (const [x, z] of [[-86, 8], [-82, 14], [-90, 14]]) {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2.6, 11.5, 24, 1, true), shaftMat);
    cone.position.set(x, HALL.height / 2 - 0.2, z); root.add(cone);
  }
  // contact shadow under the road cases and drapes: dark soft blobs on the floor (cheap AO)
  const aoTex = canvasTexture(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const aoMat = new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  root.traverse((o) => {
    if (o.isMesh && o.geometry.type === 'BoxGeometry' && o.position.y > 0.3 && o.position.y < 0.5 && o.position.z > 15) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.3), aoMat); b.rotation.x = -Math.PI / 2; b.position.set(o.position.x, 0.006, o.position.z); root.add(b);
    }
  });

  // ---- crew: a receptionist, a runner and an operator walking the corridor (deterministic in time)
  const crew = await makePeople([
    { model: 'woman_crew', clip: 'idle', pos: [-81.55, 0, 1.75], rotY: -0.75, timeOffset: 0.7 },
    { model: 'man_crew', clip: 'walk' },
    { model: 'man_casual', clip: 'walk' },
    { model: 'man_old', clip: 'idle', pos: [-72.5, 0, 15.6], rotY: -2.3, timeOffset: 1.9 },
    // one crew member at each bay threshold, watching the stage (stage-left of the opening, clear of station props)
    ...Array.from({ length: nBays }, (_, i) => ({
      model: ['man_crew', 'woman_crew', 'man_casual', 'woman_casual', 'man_work', 'man_old'][i % 6], clip: 'idle',
      pos: [bayX(i) - 11.6 + (i % 2) * 0.6, 0, 8.1 - (i % 3) * 0.4], rotY: Math.PI - 0.55, timeOffset: i * 0.83,
    })),
  ]);
  crew.forEach((p) => root.add(p.root));
  const [, w1, w2] = crew;
  const X0 = HALL.minX + 3, X1 = HALL.maxX - 3, L = X1 - X0;
  const SPEED = 1.25, STRIDE = 1.33; // m/s; metres per walk cycle (matches the mocap so feet do not slide)
  const walkAt = (p, t, z, dir, off) => {
    const d = ((t * SPEED + off) % (2 * L) + 2 * L) % (2 * L);
    const fwd = d < L; const x = dir > 0 === fwd ? X0 + (d % L) : X1 - (d % L);
    p.root.position.set(x, 0, z);
    p.root.rotation.y = (dir > 0 === fwd) ? Math.PI / 2 : -Math.PI / 2;
    p.update((t * SPEED + off) / STRIDE * 1.033);
  };
  (scene.userData.onFrame || []).push((t) => {
    walkAt(w1, t, 13.9, 1, 4);         // walks into shot from the lobby during the intro
    walkAt(w2, t, 11.2, -1, 37);
    crew.forEach((p, i) => { if (i !== 1 && i !== 2) p.update(t); });
  });
}
