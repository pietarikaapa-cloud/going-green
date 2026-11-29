// Film timeline: one continuous camera path through the studio, with captions and title cards.
import * as THREE from 'three';
import { START, bayX } from './studio.js';

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

function catmull(p0, p1, p2, p3, t, out) {
  const t2 = t * t, t3 = t2 * t;
  return out.set(
    0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  );
}

const INTRO = 13, TRANSIT = 7, OUTRO = 30;

// Post effects driven by the film clock (fade to black at a cut). camAt() sets it, the engine consumes it once per
// rendered frame, so the walkthrough (which never calls camAt) always renders unfaded.
export const filmFx = { fade: 0 };

export function buildTimeline(metas) {
  const keys = [];      // { t, pos: Vector3, look: Vector3, cut?: true }
  const captions = [];  // { t, d, text }
  const titles = [];    // { t, d, number, title, subtitle }
  const segments = [];  // { index, start, end }
  const fades = [];     // { t, d }: black at t, fading out over d on each side
  let t = 0;

  // intro: low in the lobby under the big LED sign, then rise and turn down the corridor towards stage one
  keys.push({ t: 0, pos: v3([-91.0, 1.0, 11.0]), look: v3([-86.6, 4.3, -4]) });
  keys.push({ t: 4.5, pos: v3([-89.6, 1.4, 8.6]), look: v3([-85.4, 4.5, -4]) });
  keys.push({ t: 8.5, pos: v3([-87.0, 4.4, 14.6]), look: v3([-66, 3.8, 8.5]) });
  keys.push({ t: INTRO, pos: v3([-79.5, 3.0, 13.4]), look: v3([-62, 2.6, 2]) });
  captions.push({ t: 1.0, d: 5.0, text: 'This is a virtual production studio. Five stages, five ways of making a film with less travel, waste and power.' });
  captions.push({ t: 6.6, d: 5.6, text: 'Each stage starts bare. Watch what is real, what is on the LED wall, and what was generated with AI.' });
  titles.push({ t: 0.3, d: 5.0, number: 0, title: 'The Sustainable Set', subtitle: 'A walkthrough of a virtual production studio' });
  t = INTRO;

  // time-share a transit so the camera moves at an even speed: [from, ...via, to] -> times between t0 and t1
  const pace = (pts, t0, t1) => {
    const d = []; let tot = 0;
    for (let k = 1; k < pts.length; k++) { const x = pts[k].distanceTo(pts[k - 1]); d.push(x); tot += x; }
    let acc = 0; const out = [];
    for (let k = 1; k < pts.length - 1; k++) { acc += d[k - 1]; out.push(t0 + (t1 - t0) * acc / tot); }
    return out;
  };

  let prevEnd = { pos: keys[keys.length - 1].pos };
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
      via.push({ pos: new THREE.Vector3(p + 3.0, 2.15, 11.2), look: new THREE.Vector3(p + 16, 2.3, 9.5) }); // clears props at the bay front
    }
    via.push({ pos: new THREE.Vector3(o.x - 4.2, 1.8, 11.8), look: new THREE.Vector3(o.x + 0.5, 2.4, -2) });
    const times = pace([prevEnd.pos, ...via.map((x) => x.pos), first], t, t + TRANSIT);
    via.forEach((x, k) => keys.push({ t: times[k], pos: x.pos, look: x.look }));
    t += TRANSIT;
    const start = t;
    shots.forEach((s) => keys.push({ t: start + s.t, pos: v3(s.pos).add(o), look: v3(s.look).add(o) }));
    (f.captions || []).forEach((c) => captions.push({ t: start + c.t, d: c.d, text: c.text }));
    // the title lands as the camera arrives and clears before the wall starts to change
    titles.push({ t: start - 1.4, d: 3.6, number: meta.number, title: meta.title, subtitle: meta.subtitle });
    segments.push({ index: i, start, end: start + dur, reveal: f.reveal || [{ t: 0, v: 0 }, { t: 6, v: 1 }] });
    t += dur;
    prevEnd = { pos: v3(shots[shots.length - 1].pos).add(o) };
  });

  // outro: pull back out of stage five, cut through black, then track the corridor past all five lit stages
  // (portals and bay lights follow the camera) and settle looking back into stage five under the closing title
  const last = bayX(metas.length - 1);
  keys.push({ t: t + 2.6, pos: new THREE.Vector3(last + 1.0, 2.3, 9.0), look: new THREE.Vector3(last - 0.5, 2.6, -6) });
  const cut = t + 2.8;
  fades.push({ t: cut, d: 0.7 });
  const track = [
    [0, [-79, 3.4, 15.2], [-66, 2.6, -2]],
    [4, [-66, 3.3, 15.4], [-54, 2.6, -4]],
    [8, [-36, 3.3, 15.4], [-24, 2.6, -4]],
    [12, [-6, 3.3, 15.4], [6, 2.6, -4]],
    [16, [24, 3.3, 15.4], [36, 2.6, -4]],
    [20, [54, 3.3, 15.4], [66, 2.6, -4]],
    [23.8, [67.6, 2.7, 15.5], [60, 3.3, -1.5]],
    [OUTRO - 2.8, [69.6, 2.6, 15.7], [59, 3.6, -0.5]],  // past the last stage, looking back into it
  ];
  track.forEach(([dt, p, l], k) => keys.push({ t: cut + dt, pos: v3(p), look: v3(l), cut: k === 0 }));
  captions.push({ t: cut + 1.2, d: 7.0, text: 'No flights to Lapland, no snow machines on a city street, no extras bussed in, no flooded set to dry out.' });
  captions.push({ t: cut + 9.0, d: 7.0, text: 'But the LED walls, render computers and AI models all use power too. That is the next question.' });
  titles.push({ t: cut + 22.2, d: OUTRO - 2.8 - 22.2, number: -1, title: 'Next: calculate the footprint', subtitle: 'How much energy did the digital tools in this film use?' });
  const duration = t + OUTRO;
  keys.sort((a, b) => a.t - b.t);
  // shots: runs of keys between cuts; the spline never interpolates across a cut
  const runs = [];
  keys.forEach((k, n) => { if (n === 0 || k.cut) runs.push([]); runs[runs.length - 1].push(k); });

  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  function camAt(time) {
    time = Math.min(Math.max(time, 0), duration);
    let run = runs[0];
    for (const r of runs) if (r[0].t <= time) run = r;
    const n = run.length;
    let k = 0;
    while (k < n - 2 && run[k + 1].t <= time) k++;
    const a = run[Math.max(0, k - 1)], b = run[k], c = run[Math.min(n - 1, k + 1)], d = run[Math.min(n - 1, k + 2)];
    const span = Math.max(1e-4, c.t - b.t);
    let u = Math.min(1, Math.max(0, (time - b.t) / span));
    u = u * u * (3 - 2 * u) * 0.35 + u * 0.65; // slight ease, keeps motion continuous
    catmull(a.pos, b.pos, c.pos, d.pos, u, pos);
    catmull(a.look, b.look, c.look, d.look, u, look);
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
