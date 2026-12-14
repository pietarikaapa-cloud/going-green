// Film timeline: one continuous camera path through the studio, with captions and title cards.
import * as THREE from 'three';
import { START, bayX } from './studio.js';

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// Camera path: a C1-continuous cubic Hermite spline over time (velocity never jumps at a key). Tangents are the mean of
// the neighbouring segment velocities, limited to 3x the slower one so a slow shot next to a fast transit does not
// bulge or overshoot; the first and last key of each run start and stop at rest.
function hermite(p0, m0, p1, m1, u, span, out) {
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  return out.set(
    h00 * p0.x + h10 * span * m0.x + h01 * p1.x + h11 * span * m1.x,
    h00 * p0.y + h10 * span * m0.y + h01 * p1.y + h11 * span * m1.y,
    h00 * p0.z + h10 * span * m0.z + h01 * p1.z + h11 * span * m1.z,
  );
}
function tangents(run, field) {
  const n = run.length, out = [];
  const vel = (a, b) => b[field].clone().sub(a[field]).divideScalar(Math.max(1e-4, b.t - a.t));
  for (let k = 0; k < n; k++) {
    if (k === 0 || k === n - 1) { out.push(new THREE.Vector3()); continue; }
    const a = vel(run[k - 1], run[k]), b = vel(run[k], run[k + 1]);
    const m = a.clone().add(b).multiplyScalar(0.5);
    const lim = 3 * Math.min(a.length(), b.length());
    if (m.length() > lim) m.setLength(lim);
    out.push(m);
  }
  return out;
}

const INTRO = 15, TRANSIT = 4, OUTRO = 19;

export const filmFx = { fade: 0 };

export function buildTimeline(metas) {
  const keys = [];      // { t, pos: Vector3, look: Vector3, cut?: true }
  const captions = [];  // { t, d, text }
  const titles = [];    // { t, d, number, title, subtitle }
  const segments = [];  // { index, start, end }
  const fades = [];     // { t, d }: black at t, fading out over d on each side
  let t = 0;

  // intro: low in the lobby under the big LED sign, then rise and turn down the corridor towards stage one
  keys.push({ t: 0, pos: v3([-91.0, 1.1, 10.8]), look: v3([-86.4, 4.3, -4]) });
  keys.push({ t: 5.6, pos: v3([-89.4, 1.8, 9.6]), look: v3([-84.0, 4.3, -4]) });
  keys.push({ t: 10.6, pos: v3([-85.6, 3.4, 13.6]), look: v3([-66, 3.4, 6.5]) });
  keys.push({ t: INTRO, pos: v3([-80.0, 2.9, 13.2]), look: v3([-62, 2.6, 2]) });
  captions.push({ t: 0.8, d: 4.6, text: 'Everything in this film was rendered in a 3D engine built with Claude.' });
  captions.push({ t: 5.6, d: 4.8, text: 'It shows what a virtual production stage can do, and where it could save energy on a shoot.' });
  captions.push({ t: 10.6, d: 4.6, text: 'It also asks what virtual production and AI tools emit in their own right.' });
  titles.push({ t: 0.3, d: 4.4, number: 0, title: 'The Sustainable Set', subtitle: 'A walkthrough of a virtual production studio' });
  t = INTRO;

  // time-share a transit so the camera moves and turns at an even rate: [from, ...via, to] ({pos, look}) -> times
  // between t0 and t1. Each leg costs its length plus 12 m per radian of turn, so a big swing is not crammed into a short hop.
  const pace = (pts, t0, t1) => {
    const d = []; let tot = 0;
    const dir = (q) => q.look.clone().sub(q.pos).setY(0).normalize();
    for (let k = 1; k < pts.length; k++) { const x = pts[k].pos.distanceTo(pts[k - 1].pos) + 12 * dir(pts[k]).angleTo(dir(pts[k - 1])); d.push(x); tot += x; }
    let acc = 0; const out = [];
    for (let k = 1; k < pts.length - 1; k++) { acc += d[k - 1]; out.push(t0 + (t1 - t0) * acc / tot); }
    return out;
  };

  let prevEnd = keys[keys.length - 1];
  metas.forEach((meta, i) => {
    const o = new THREE.Vector3(bayX(i), 0, 0);
    const f = meta.film || {};
    const shots = (f.shots && f.shots.length) ? f.shots : [{ t: 0, pos: [0, 1.7, 8.5], look: [0, 2.2, -8] }, { t: 20, pos: [0, 1.7, 4], look: [0, 2.5, -9] }];
    const dur = f.duration || 26;
    const first = v3(shots[0].pos).add(o);
    // transit: out of the previous bay to the corridor, along it, and in through this bay's opening
    const via = [];
    if (i > 0) {
      const p = bayX(i - 1);
      via.push({ pos: new THREE.Vector3(p + 4.0, 2.4, 12.8), look: new THREE.Vector3(p + 22, 2.6, 10.5) }); // clears props at the bay front
    }
    via.push({ pos: new THREE.Vector3(o.x - 5.5, 1.85, 12.6), look: new THREE.Vector3(o.x + 1.5, 2.4, -4) });
    const times = pace([prevEnd, ...via, { pos: first, look: v3(shots[0].look).add(o) }], t, t + TRANSIT);
    via.forEach((x, k) => keys.push({ t: times[k], pos: x.pos, look: x.look }));
    t += TRANSIT;
    const start = t;
    shots.forEach((s) => keys.push({ t: start + s.t, pos: v3(s.pos).add(o), look: v3(s.look).add(o) }));
    (f.captions || []).forEach((c) => captions.push({ t: start + c.t, d: c.d, text: c.text }));
    // the title lands as the camera arrives and clears before the wall starts to change
    titles.push({ t: start - 1.4, d: 3.6, number: meta.number, title: meta.title, subtitle: meta.subtitle });
    segments.push({ index: i, start, end: start + dur, reveal: f.reveal || [{ t: 0, v: 0 }, { t: 6, v: 1 }] });
    t += dur;
    prevEnd = { pos: v3(shots[shots.length - 1].pos).add(o), look: v3(shots[shots.length - 1].look).add(o) };
  });

  // outro, one continuous move (no cut): back out of the last stage, crane up over its opening to see the whole lit
  // volume, then drift along the corridor and turn to the exit and the next task. Look targets step round the turn.
  const last = bayX(metas.length - 1);
  const outro = [
    [2.8, [last + 0.6, 2.4, 10.6], [last - 0.5, 2.8, -6]],
    [7.4, [last + 1.5, 6.4, 14.6], [last - 0.5, 1.6, -4]],
    [11.4, [last + 6.5, 6.8, 15.2], [last - 2.0, 1.8, -3]],
    [14.0, [last + 8.0, 5.0, 14.4], [last + 10, 3.0, -6]],
    [16.4, [last + 8.0, 3.6, 13.4], [last + 24, 3.8, 6]],
    [OUTRO, [last + 10.0, 3.2, 14.6], [last + 22, 4.2, 12.5]],
  ];
  outro.forEach(([dt, p, l]) => keys.push({ t: t + dt, pos: v3(p), look: v3(l) }));
  captions.push({ t: t + 2.8, d: 5.6, text: 'The trip to Lapland, the snow machines, the bussed-in extras and the flooded set all drop out of the shoot.' });
  captions.push({ t: t + 8.6, d: 5.8, text: 'But the walls, render nodes and AI models carry a footprint of their own, and the next step is to put numbers on it.' });
  titles.push({ t: t + 14.6, d: OUTRO - 14.6, number: -1, title: 'Next: calculate the footprint', subtitle: 'How much energy, water and carbon did the digital tools in this film use?' });
  const duration = t + OUTRO;
  keys.sort((a, b) => a.t - b.t);
  // shots: runs of keys between cuts; the spline never interpolates across a cut
  const runs = [];
  keys.forEach((k, n) => { if (n === 0 || k.cut) runs.push([]); runs[runs.length - 1].push(k); });

  // aim is splined as a view direction, not as a look-at point, so the camera turns at an even rate however near or
  // far each key's target is,
  // as yaw/pitch angles (yaw unwrapped along each run), so turns go the short way at an even angular speed
  keys.forEach((k) => { const d = k.look.clone().sub(k.pos).normalize(); k.dir = new THREE.Vector3(Math.atan2(d.x, -d.z), Math.asin(d.y), 0); });
  runs.forEach((r) => r.forEach((k, n) => { if (n) { const prev = r[n - 1].dir.x; while (k.dir.x - prev > Math.PI) k.dir.x -= 2 * Math.PI; while (k.dir.x - prev < -Math.PI) k.dir.x += 2 * Math.PI; } }));
  const tans = runs.map((r) => ({ pos: tangents(r, 'pos'), dir: tangents(r, 'dir') }));
  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  function camAt(time) {
    time = Math.min(Math.max(time, 0), duration);
    let ri = 0;
    runs.forEach((r, n) => { if (r[0].t <= time) ri = n; });
    const run = runs[ri], tg = tans[ri], n = run.length;
    let k = 0;
    while (k < n - 2 && run[k + 1].t <= time) k++;
    const b = run[k], c = run[Math.min(n - 1, k + 1)];
    const span = Math.max(1e-4, c.t - b.t);
    const u = Math.min(1, Math.max(0, (time - b.t) / span));
    hermite(b.pos, tg.pos[k], c.pos, tg.pos[Math.min(n - 1, k + 1)], u, span, pos);
    hermite(b.dir, tg.dir[k], c.dir, tg.dir[Math.min(n - 1, k + 1)], u, span, look);
    const yaw = look.x, pitch = look.y;
    look.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(10).add(pos);
    filmFx.fade = fadeAt(time);
    return { pos, look };
  }

  function fadeAt(time) {
    let f = 0;
    for (const x of fades) f = Math.max(f, 1 - Math.min(1, Math.abs(time - x.t) / x.d));
    if (time < 0.6) f = Math.max(f, 1 - time / 0.6);             // fade up from black
    if (time > duration - 1.2) f = Math.max(f, (time - (duration - 1.2)) / 1.2); // and out at the end
    return Math.min(1, f * 1.15);
  }

  function revealAt(i, time) {
    const s = segments[i];
    if (!s) return 0;
    if (time < s.start) return 0;
    const lt = time - s.start;
    const keysR = s.reveal;
    if (lt <= keysR[0].t) return keysR[0].v;
    for (let k = 0; k < keysR.length - 1; k++) {
      const A = keysR[k], B = keysR[k + 1];
      if (lt <= B.t) return A.v + (B.v - A.v) * ((lt - A.t) / Math.max(1e-4, B.t - A.t));
    }
    return time > s.end + 8 ? 1 : keysR[keysR.length - 1].v;
  }

  function activeAt(time) {
    for (const s of segments) if (time >= s.start - 2 && time <= s.end + 2) return s.index;
    return -1;
  }

  const at = (list, time) => list.filter((c) => time >= c.t && time < c.t + c.d);

  return { duration, keys, captions, titles, segments, fades, camAt, fadeAt, revealAt, activeAt, captionsAt: (x) => at(captions, x), titlesAt: (x) => at(titles, x), START };
}
