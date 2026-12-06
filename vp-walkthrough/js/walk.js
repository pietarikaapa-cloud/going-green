// First-person controls: drag to look, WASD / arrows to walk, on-screen pad on touch, glide to stations.
// Walking eases in and out (velocity follows the input with an exponential response) and carries a very small head
// bob, which is off when the visitor prefers reduced motion.
import * as THREE from 'three';
import { constrain } from './studio.js';

const EYE = 1.65;

export function createWalker(camera, dom, bays) {
  const pos = camera.position;
  let yaw = 0, pitch = 0, yawRate = 0;
  const keys = new Set();
  const pad = { f: 0, r: 0 };
  let glide = null;
  let dragging = false, lx = 0, ly = 0, moved = 0;
  const vel = new THREE.Vector2();          // ground velocity, m/s (x, z)
  let bobPhase = 0, bobAmp = 0;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');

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
    if (moved > 4 && glide) { glide.onDone?.(false); glide = null; }
  });
  const end = () => { dragging = false; };
  dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
  const cancelGlide = () => { if (glide) { glide.onDone?.(false); glide = null; } };
  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'q', 'e'].includes(k)) {
      if (!enabled) return;
      keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); if (k !== 'shift') cancelGlide();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), target = new THREE.Vector3(), prev = new THREE.Vector3(), want = new THREE.Vector2();
  let enabled = true;

  // smootherstep: zero velocity and acceleration at both ends
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);

  return {
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    get speed() { return vel.length(); },
    lookAt,
    set enabled(v) { enabled = v; if (!v) keys.clear(); },
    setPad(f, r) { pad.f = f; pad.r = r; if (f || r) cancelGlide(); },
    // glide along the corridor to p, ending up looking at look. opts.onDone(arrived) fires at the end or on cancel.
    glideTo(p, look, seconds = 2.5, opts = {}) {
      cancelGlide();
      const to = new THREE.Vector3(...p);
      const from = pos.clone().setY(to.y);
      // route through the corridor (z 12.5) whenever a straight line would cross a bay drape (x = bay ± 14, z < 9)
      const lo = Math.min(from.x, to.x), hi = Math.max(from.x, to.x);
      const crosses = bays.some((b) => [-14, 14].some((s) => b.origin.x + s > lo - 0.5 && b.origin.x + s < hi + 0.5)) || (lo < -76 && hi > -77);
      const pts = [from];
      if (crosses) {
        // round the corners: ease into the corridor a little ahead of the turn instead of a hard 90°
        const dir = Math.sign(to.x - from.x) || 1;
        if (from.z < 11) pts.push(new THREE.Vector3(from.x, to.y, Math.min(11.2, from.z + 4)));
        pts.push(new THREE.Vector3(from.x + dir * 2.5, to.y, 12.5), new THREE.Vector3(to.x - dir * 2.5, to.y, 12.5));
        if (to.z < 11) pts.push(new THREE.Vector3(to.x, to.y, Math.min(11.2, to.z + 4)));
      }
      pts.push(to);
      const path = pts.filter((q, i) => i === 0 || q.distanceTo(pts[i - 1]) > 0.01);
      const curve = path.length > 2 ? new THREE.CatmullRomCurve3(path, false, 'centripetal', 0.5) : new THREE.LineCurve3(path[0], path[path.length - 1] || path[0]);
      const total = curve.getLength();
      const startY = pos.y;
      glide = { curve, total, look: new THREE.Vector3(...look), t: 0, d: Math.max(0.35, seconds), startY, endY: to.y, onDone: opts.onDone };
      vel.set(0, 0);
    },
    stop() { cancelGlide(); keys.clear(); pad.f = pad.r = 0; vel.set(0, 0); yawRate = 0; },
    get gliding() { return !!glide; },
    update(dt) {
      if (glide) {
        glide.t = Math.min(1, glide.t + dt / glide.d);
        const u = ease(glide.t);
        const s = Math.min(1, u);
        if (glide.total > 0.01) pos.copy(glide.curve.getPointAt(s));
        pos.y = glide.startY + (glide.endY - glide.startY) * u;
        // look along the direction of travel, then turn toward the look target over the last part of the glide
        const ahead = glide.total > 0.01 ? glide.curve.getPointAt(Math.min(1, s + 2.5 / glide.total)).sub(pos) : new THREE.Vector3();
        const toLook = new THREE.Vector3().subVectors(glide.look, pos);
        const blend = THREE.MathUtils.smoothstep(glide.t, 0.45, 0.85);
        const ty0 = ahead.lengthSq() > 0.01 ? Math.atan2(-ahead.x, -ahead.z) : Math.atan2(-toLook.x, -toLook.z);
        const ty1 = Math.atan2(-toLook.x, -toLook.z);
        let dty = ty1 - ty0; dty = Math.atan2(Math.sin(dty), Math.cos(dty));
        const ty = ty0 + dty * blend;
        const tp = Math.atan2(toLook.y, Math.hypot(toLook.x, toLook.z)) * blend;
        let dy = ty - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const k = glide.t >= 1 ? 1 : 1 - Math.exp(-dt * 7);
        yaw += dy * k; pitch += (tp - pitch) * k;
        if (glide.t >= 1) { const g = glide; glide = null; g.onDone?.(true); }
        bobAmp *= Math.exp(-dt * 6);
      } else if (!enabled) {
        // held in place (camera view): only the look direction changes
        bobAmp = 0; vel.set(0, 0);
      } else {
        let f = 0, r = 0, turn = 0;
        if (keys.has('w') || keys.has('arrowup')) f += 1;
        if (keys.has('s') || keys.has('arrowdown')) f -= 1;
        if (keys.has('d')) r += 1;
        if (keys.has('a')) r -= 1;
        if (keys.has('arrowleft') || keys.has('q')) turn += 1;
        if (keys.has('arrowright') || keys.has('e')) turn -= 1;
        f += pad.f; r += pad.r;
        // eased turning
        yawRate += (turn * 1.7 - yawRate) * (1 - Math.exp(-dt * 9));
        yaw += yawRate * dt;
        // eased walking: velocity follows the input, faster to start than to stop so it feels responsive, never abrupt
        const top = keys.has('shift') ? 7 : 3.2;
        const len = Math.hypot(f, r) || 1;
        fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        right.set(Math.cos(yaw), 0, -Math.sin(yaw));
        want.set((fwd.x * f + right.x * r) / len * top, (fwd.z * f + right.z * r) / len * top);
        const accel = (f || r) ? 7 : 5.5;
        vel.x += (want.x - vel.x) * (1 - Math.exp(-dt * accel));
        vel.y += (want.y - vel.y) * (1 - Math.exp(-dt * accel));
        if (vel.lengthSq() < 1e-5) vel.set(0, 0);
        if (vel.x || vel.y) {
          const mx = vel.x * dt, mz = vel.y * dt, step = Math.hypot(mx, mz);
          prev.copy(pos).setY(EYE);
          // constrain() snaps to the nearest walkable region; a snap bigger than one step would be a jump
          // through a drape or the lobby wall, so try sliding along each axis, else stay put
          const ok = (dx, dz) => { pos.set(prev.x + dx, EYE, prev.z + dz); constrain(pos, bays); return pos.distanceTo(prev) <= step + 0.05; };
          if (ok(mx, mz)) { /* free */ } else if (ok(mx, 0)) vel.y *= 0.5; else if (ok(0, mz)) vel.x *= 0.5; else { pos.copy(prev); vel.set(0, 0); }
          bobPhase += pos.distanceTo(prev) * Math.PI * 2 / 1.45; // ~one bob per stride
        }
        pos.y = EYE;
        constrain(pos, bays);
        const sp = Math.min(1, vel.length() / 3.2);
        bobAmp += (sp - bobAmp) * (1 - Math.exp(-dt * 5));
      }
      // very subtle head bob (2 cm), only while walking, none with reduced motion
      if (!reduce?.matches && bobAmp > 0.001 && !glide && enabled) {
        pos.y = EYE + Math.abs(Math.sin(bobPhase * 0.5)) * 0.02 * bobAmp - 0.01 * bobAmp;
      }
      target.set(pos.x - Math.sin(yaw) * Math.cos(pitch), pos.y + Math.sin(pitch), pos.z - Math.cos(yaw) * Math.cos(pitch));
      camera.lookAt(target);
    },
  };
}
