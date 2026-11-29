// First-person controls: drag to look, WASD / arrows to walk, on-screen pad on touch, glide to stations.
import * as THREE from 'three';
import { constrain } from './studio.js';

export function createWalker(camera, dom, bays) {
  const pos = camera.position;
  let yaw = 0, pitch = 0;
  const keys = new Set();
  const pad = { f: 0, r: 0 };
  let glide = null;
  let dragging = false, lx = 0, ly = 0, moved = 0;

  function lookAt(target) {
    const d = new THREE.Vector3().subVectors(target, pos);
    yaw = Math.atan2(-d.x, -d.z);
    pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  }

  dom.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; moved = 0; dom.setPointerCapture?.(e.pointerId); });
  dom.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    const s = e.pointerType === 'touch' ? 0.006 : 0.0042;
    yaw -= dx * s; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * s));
    if (moved > 4) glide = null;
  });
  const end = () => { dragging = false; };
  dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'q', 'e'].includes(k)) { keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); glide = null; }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), target = new THREE.Vector3(), move = new THREE.Vector3(), prev = new THREE.Vector3();

  return {
    get yaw() { return yaw; },
    lookAt,
    setPad(f, r) { pad.f = f; pad.r = r; if (f || r) glide = null; },
    glideTo(p, look, seconds = 3) {
      const to = new THREE.Vector3(...p);
      // route through the corridor (z 12.5) whenever a straight line would cross a bay drape (x = bay ± 14, z < 9)
      const lo = Math.min(pos.x, to.x), hi = Math.max(pos.x, to.x);
      const crosses = bays.some((b) => [-14, 14].some((s) => b.origin.x + s > lo - 0.5 && b.origin.x + s < hi + 0.5)) || (lo < -76 && hi > -77);
      const pts = [pos.clone()];
      if (crosses) { pts.push(new THREE.Vector3(pos.x, 1.65, 12.5), new THREE.Vector3(to.x, 1.65, 12.5)); }
      pts.push(to);
      const path = pts.filter((q, i) => i === 0 || q.distanceTo(pts[i - 1]) > 0.01);
      const lens = path.slice(1).map((q, i) => q.distanceTo(path[i]));
      const total = lens.reduce((a, b) => a + b, 0);
      glide = { path, lens, total, look: new THREE.Vector3(...look), t: 0, d: seconds };
    },
    stop() { glide = null; keys.clear(); pad.f = pad.r = 0; },
    get gliding() { return !!glide; },
    update(dt) {
      if (glide) {
        glide.t = Math.min(1, glide.t + dt / glide.d);
        const u = glide.t < 0.5 ? 2 * glide.t * glide.t : 1 - Math.pow(-2 * glide.t + 2, 2) / 2;
        const at = (s) => { // point at arc length s along the path
          s = Math.max(0, Math.min(glide.total, s));
          for (let i = 0; i < glide.lens.length; i++) {
            if (s <= glide.lens[i] || i === glide.lens.length - 1) return new THREE.Vector3().lerpVectors(glide.path[i], glide.path[i + 1], glide.lens[i] ? Math.min(1, s / glide.lens[i]) : 1);
            s -= glide.lens[i];
          }
          return glide.path[0].clone();
        };
        const s = u * glide.total;
        if (glide.total > 0) pos.copy(at(s));
        // look along the direction of travel, then toward the look target for the final stretch
        const last = glide.lens[glide.lens.length - 1] || 0;
        const final = glide.total - s < Math.min(last, 7) || glide.total < 0.05;
        const d = final ? new THREE.Vector3().subVectors(glide.look, pos) : at(s + 2).sub(pos);
        if (d.lengthSq() > 0.01) {
          const ty = Math.atan2(-d.x, -d.z), tp = final ? Math.atan2(d.y, Math.hypot(d.x, d.z)) : 0;
          let dy = ty - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          const k = 1 - Math.exp(-dt * 4);
          yaw += dy * k; pitch += (tp - pitch) * k;
        }
        if (glide.t >= 1) glide = null;
      } else {
        let f = 0, r = 0;
        if (keys.has('w') || keys.has('arrowup')) f += 1;
        if (keys.has('s') || keys.has('arrowdown')) f -= 1;
        if (keys.has('d')) r += 1;
        if (keys.has('a')) r -= 1;
        if (keys.has('arrowleft') || keys.has('q')) yaw += dt * 1.6;
        if (keys.has('arrowright') || keys.has('e')) yaw -= dt * 1.6;
        f += pad.f; r += pad.r;
        if (f || r) {
          const speed = (keys.has('shift') ? 7 : 3.2) * dt;
          fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
          right.set(Math.cos(yaw), 0, -Math.sin(yaw));
          move.set(0, 0, 0).addScaledVector(fwd, f * speed).addScaledVector(right, r * speed);
          prev.copy(pos).setY(1.65);
          // constrain() snaps to the nearest walkable region; a snap bigger than one step would be a jump
          // through a drape or the lobby wall, so try sliding along each axis, else stay put
          const ok = (dx, dz) => { pos.set(prev.x + dx, 1.65, prev.z + dz); constrain(pos, bays); return pos.distanceTo(prev) <= move.length() + 0.05; };
          if (!ok(move.x, move.z) && !ok(move.x, 0) && !ok(0, move.z)) pos.copy(prev);
        }
        pos.y = 1.65;
        constrain(pos, bays);
      }
      target.set(pos.x - Math.sin(yaw) * Math.cos(pitch), pos.y + Math.sin(pitch), pos.z - Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(target);
    },
  };
}
