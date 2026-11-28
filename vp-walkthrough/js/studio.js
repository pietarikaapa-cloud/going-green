// The studio hall: lobby, corridor and five bay shells.
import * as THREE from 'three';
import { mat, canvasTexture, rng } from './kit.js';

export const BAY_SPACING = 30;
export const bayX = (i) => (i - 2) * BAY_SPACING;
export const HALL = { minX: -94, maxX: 82, minZ: -14, maxZ: 17, height: 12, corridorZ: 9 };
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
    c.fillStyle = '#f3c63f'; c.font = '700 150px "Schibsted Grotesk", Arial, sans-serif';
    c.textBaseline = 'middle';
    c.fillText(String(meta.number).padStart(2, '0'), 48, h / 2 + 6);
    c.fillStyle = '#f1f1ec'; c.font = '700 64px "Schibsted Grotesk", Arial, sans-serif';
    c.fillText(meta.title, 290, h / 2 - 30);
    c.fillStyle = '#9aa29d'; c.font = '400 38px "IBM Plex Mono", monospace';
    c.fillText(('STAGE ' + meta.number + ' · ' + (meta.subtitle || '')).slice(0, 46), 292, h / 2 + 44);
  });
}

export function buildStudio(scene, metas) {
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

  // lobby
  const lobbySign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({
    map: canvasTexture(1024, 256, (c, w, h) => {
      c.fillStyle = '#0d0f11'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f3c63f'; c.font = '700 40px "IBM Plex Mono", monospace'; c.fillText('STUDIO 5 · VIRTUAL PRODUCTION', 40, 70);
      c.fillStyle = '#f1f1ec'; c.font = '800 92px "Schibsted Grotesk", Arial, sans-serif'; c.fillText('The Sustainable Set', 36, 180);
    }), toneMapped: false,
  }));
  lobbySign.position.set(-85.5, 5.5, -4.1);
  root.add(lobbySign);
  const lobbyWall = new THREE.Mesh(new THREE.BoxGeometry(18, HALL.height, 0.3), wallMat);
  lobbyWall.position.set(-85, HALL.height / 2, -4.3); root.add(lobbyWall);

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
      c.fillStyle = '#f3c63f'; c.font = '700 44px "IBM Plex Mono", monospace'; c.fillText('NEXT →', 40, 80);
      c.fillStyle = '#f1f1ec'; c.font = '700 74px "Schibsted Grotesk", Arial, sans-serif'; c.fillText('Footprint calculator', 40, 190);
    }), toneMapped: false,
  }));
  exitSign.rotation.y = -Math.PI / 2; exitSign.position.set(HALL.maxX - 0.2, 5, 12.5); root.add(exitSign);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.6), new THREE.MeshStandardMaterial({ color: 0x111, emissive: 0xf3c63f, emissiveIntensity: 0.25 }));
  door.rotation.y = -Math.PI / 2; door.position.set(HALL.maxX - 0.1, 1.8, 12.5); root.add(door);

  // a few road cases and cable runs in the corridor for scale
  const r = rng(42);
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.6, metalness: 0.3 });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.7), caseMat);
    c.position.set(HALL.minX + 20 + i * 18 + r() * 4, 0.45, 16.3 - r() * 0.3); c.rotation.y = (r() - 0.5) * 0.2;
    root.add(c);
  }

  return { root, bays, lights: { hemi, key } };
}

// Keep the visitor inside walkable space.
export function constrain(p, bays) {
  p.x = Math.min(HALL.maxX - 1, Math.max(HALL.minX + 1, p.x));
  p.z = Math.min(HALL.maxZ - 1, Math.max(HALL.minZ + 1, p.z));
  if (p.x < -77) { p.z = Math.max(p.z, -3.2); return p; }
  if (p.z < HALL.corridorZ) {
    let best = bays[0], bd = Infinity;
    for (const b of bays) { const d = Math.abs(p.x - b.origin.x); if (d < bd) { bd = d; best = b; } }
    const lx = Math.min(12.5, Math.max(-12.5, p.x - best.origin.x));
    p.x = best.origin.x + lx;
    p.z = Math.max(p.z, best.meta.walkLimitZ ?? -2);
  }
  return p;
}

export function bayAt(p, bays) {
  if (p.z > HALL.corridorZ - 0.5) return null;
  for (const b of bays) if (Math.abs(p.x - b.origin.x) < 13.5) return b;
  return null;
}
