// Reference station: shows the full contract. Copy this file to start a new station.
import * as THREE from 'three';

export const meta = {
  id: 'example', number: 0,
  title: 'Example stage',
  subtitle: 'Reference implementation of the station contract',
  summary: 'A bare LED volume that reveals a simple dusk landscape. Use it as a starting point.',
  benefits: ['Shows the portal, spill light, hotspots and film keys working together.'],
  tools: ['LED volume', 'Real-time engine'],
  walkLimitZ: -2,
  hotspots: [
    { id: 'wall', label: 'LED volume', kind: 'tech', pos: [0, 5.5, -9], text: 'A curved wall of LED modules shows the virtual world.' },
    { id: 'hills', label: 'Hills', kind: 'virtual', pos: [-6, 2.2, -9.5], text: 'These hills only exist in the real-time scene shown on the wall.' },
    { id: 'rock', label: 'Foreground rock', kind: 'physical', pos: [2.5, 0.6, -3], text: 'A real prop on the stage floor, lit by the wall.' },
    { id: 'cam', label: 'Tracked cinema camera', kind: 'tech', pos: [-3, 1.6, 2], text: 'Markers on the camera let the wall redraw the scene from its point of view.' },
  ],
  film: {
    duration: 20,
    shots: [
      { t: 0, pos: [0, 1.7, 8.5], look: [0, 2.2, -8] },
      { t: 10, pos: [-2, 1.6, 4], look: [0, 2.4, -9] },
      { t: 20, pos: [3, 1.8, 2], look: [-2, 2.2, -9] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 2, v: 0 }, { t: 7, v: 1 }],
    captions: [{ t: 1, d: 5, text: 'A bare LED volume. In a few seconds it becomes a landscape.' }],
  },
};

export function create(ctx) {
  const { kit, group } = ctx;
  const vol = kit.makeLEDVolume({ revealMode: 'panels' });
  const w = vol.world;
  w.background = new THREE.Color(0x8fb4d9);
  w.fog = new THREE.Fog(0xb7c9dc, 30, 400);
  w.add(new THREE.HemisphereLight(0xdfe9ff, 0x4a4030, 1.2));
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.2); sun.position.set(-40, 30, -60); w.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800, 80, 80), new THREE.MeshStandardMaterial({ color: 0x55704a, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  const p = ground.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const d = Math.hypot(x, y); p.setZ(i, d > 14 ? Math.sin(x * 0.03) * Math.cos(y * 0.025) * 10 * Math.min(1, (d - 14) / 60) : 0); }
  ground.geometry.computeVertexNormals();
  w.add(ground);
  vol.setSpill(0xbcd2ff, 30);

  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 1), new THREE.MeshStandardMaterial({ color: 0x6b655c, roughness: 0.9 }));
  rock.position.set(2.5, 0.5, -3); rock.scale.y = 0.6; group.add(rock);
  const cam = kit.makeCinemaCamera(); cam.position.set(-3, 0, 2); cam.rotation.y = 0.2; group.add(cam);

  return {
    update(state) {
      vol.setReveal(state.reveal);
      vol.update(state);
    },
  };
}
