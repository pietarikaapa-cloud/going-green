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

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), target = new THREE.Vector3();

  return {
    get yaw() { return yaw; },
    lookAt,
    setPad(f, r) { pad.f = f; pad.r = r; if (f || r) glide = null; },
    glideTo(p, look, seconds = 3) {
      glide = { from: pos.clone(), to: new THREE.Vector3(...p), look: new THREE.Vector3(...look), t: 0, d: seconds, yaw0: yaw, pitch0: pitch };
      // route through the corridor when changing bays
      const via = new THREE.Vector3((pos.x + glide.to.x) / 2, 1.65, 12.5);
      glide.via = Math.abs(pos.x - glide.to.x) > 14 ? via : null;
    },
    get gliding() { return !!glide; },
    update(dt) {
      if (glide) {
        glide.t = Math.min(1, glide.t + dt / glide.d);
        const u = glide.t < 0.5 ? 2 * glide.t * glide.t : 1 - Math.pow(-2 * glide.t + 2, 2) / 2;
        if (glide.via) {
          // quadratic bezier through the corridor
          const a = glide.from, b = glide.via, c = glide.to;
          pos.set(
            (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * b.x + u * u * c.x,
            (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * b.y + u * u * c.y,
            (1 - u) * (1 - u) * a.z + 2 * (1 - u) * u * b.z + u * u * c.z,
          );
        } else pos.lerpVectors(glide.from, glide.to, u);
        // turn toward travel direction first, then toward the look target
        const d = new THREE.Vector3().subVectors(u > 0.6 ? glide.look : glide.to, pos);
        if (d.lengthSq() > 0.01) {
          const ty = Math.atan2(-d.x, -d.z), tp = u > 0.6 ? Math.atan2(d.y, Math.hypot(d.x, d.z)) : 0;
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
          pos.addScaledVector(fwd, f * speed).addScaledVector(right, r * speed);
        }
        pos.y = 1.65;
        constrain(pos, bays);
      }
      target.set(pos.x - Math.sin(yaw) * Math.cos(pitch), pos.y + Math.sin(pitch), pos.z - Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(target);
    },
  };
}
