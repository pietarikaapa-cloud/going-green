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

const INTRO = 14, TRANSIT = 6, OUTRO = 22;

export function buildTimeline(metas) {
  const keys = [];      // { t, pos: Vector3, look: Vector3 }
  const captions = [];  // { t, d, text }
  const titles = [];    // { t, d, number, title, subtitle }
  const segments = [];  // { index, start, end }
  let t = 0;

  // intro: lobby, slow push toward the corridor
  keys.push({ t: 0, pos: v3([-89, 2.4, 14.5]), look: v3([-85, 4.6, -4]) });
  keys.push({ t: 5, pos: v3([-87, 2.1, 13.5]), look: v3([-84, 4.2, -4]) });
  keys.push({ t: 10, pos: v3([-82, 1.8, 12.5]), look: v3([-60, 2.2, 6]) });
  captions.push({ t: 0.8, d: 4.8, text: 'This is a virtual production studio. Five stages, five ways of making a film with less travel, waste and power.' });
  captions.push({ t: 6, d: 5.5, text: 'Each stage starts bare. Watch what is real, what is on the LED wall, and what was generated with AI.' });
  titles.push({ t: 0.3, d: 4.5, number: 0, title: 'The Sustainable Set', subtitle: 'A walkthrough of a virtual production studio' });
  t = INTRO;

  metas.forEach((meta, i) => {
    const o = new THREE.Vector3(bayX(i), 0, 0);
    const f = meta.film || {};
    const shots = (f.shots && f.shots.length) ? f.shots : [{ t: 0, pos: [0, 1.7, 8.5], look: [0, 2.2, -8] }, { t: 20, pos: [0, 1.7, 4], look: [0, 2.5, -9] }];
    const dur = f.duration || 26;
    // transit along the corridor to the bay entrance
    const first = v3(shots[0].pos).add(o);
    keys.push({ t: t + TRANSIT * 0.55, pos: new THREE.Vector3(o.x - 4, 1.75, 12.4), look: new THREE.Vector3(o.x, 2.4, 0) });
    t += TRANSIT;
    const start = t;
    shots.forEach((s) => keys.push({ t: start + s.t, pos: v3(s.pos).add(o), look: v3(s.look).add(o) }));
    (f.captions || []).forEach((c) => captions.push({ t: start + c.t, d: c.d, text: c.text }));
    titles.push({ t: start + 0.2, d: 3.6, number: meta.number, title: meta.title, subtitle: meta.subtitle });
    segments.push({ index: i, start, end: start + dur, reveal: f.reveal || [{ t: 0, v: 0 }, { t: 6, v: 1 }] });
    t += dur;
    // step back out to the corridor
    keys.push({ t: t + TRANSIT * 0.4, pos: new THREE.Vector3(o.x + 3, 1.75, 12.2), look: new THREE.Vector3(o.x + 20, 2.2, 6) });
    void first;
  });

  // outro: crane up over the corridor, look back across the five lit stages
  t += TRANSIT * 0.5;
  keys.push({ t: t + 4, pos: v3([70, 4, 14]), look: v3([20, 3, -2]) });
  keys.push({ t: t + 12, pos: v3([74, 8.5, 15.5]), look: v3([-10, 3, -4]) });
  keys.push({ t: t + OUTRO, pos: v3([77, 9.5, 15.8]), look: v3([-30, 2.5, -6]) });
  captions.push({ t: t + 1, d: 6, text: 'No flights to Lapland, no snow machines on a city street, no extras bussed in, no flooded set to dry out.' });
  captions.push({ t: t + 7.5, d: 6, text: 'But the LED walls, render computers and AI models all use power too. That is the next question.' });
  titles.push({ t: t + 14, d: OUTRO - 14, number: -1, title: 'Next: calculate the footprint', subtitle: 'How much energy did the digital tools in this film use?' });
  const duration = t + OUTRO;
  keys.sort((a, b) => a.t - b.t);

  const pos = new THREE.Vector3(), look = new THREE.Vector3();
  function camAt(time) {
    time = Math.min(Math.max(time, 0), duration);
    let k = 0;
    while (k < keys.length - 2 && keys[k + 1].t <= time) k++;
    const a = keys[Math.max(0, k - 1)], b = keys[k], c = keys[Math.min(keys.length - 1, k + 1)], d = keys[Math.min(keys.length - 1, k + 2)];
    const span = Math.max(1e-4, c.t - b.t);
    let u = Math.min(1, Math.max(0, (time - b.t) / span));
    u = u * u * (3 - 2 * u) * 0.35 + u * 0.65; // slight ease, keeps motion continuous
    catmull(a.pos, b.pos, c.pos, d.pos, u, pos);
    catmull(a.look, b.look, c.look, d.look, u, look);
    return { pos, look };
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

  return { duration, keys, captions, titles, segments, camAt, revealAt, activeAt, captionsAt: (x) => at(captions, x), titlesAt: (x) => at(titles, x), START };
}
