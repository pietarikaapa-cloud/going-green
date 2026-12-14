// "What is what": markers over the set. In the walkthrough they are a quiz (identify, or "spot it" when a picker is set);
// in the film they are colour-coded labels.
import * as THREE from 'three';

export const KINDS = {
  physical: { name: 'Real prop on the stage', short: 'Physical', hint: 'You could touch it' },
  virtual: { name: 'Only on the LED wall', short: 'On the wall', hint: 'Pixels behind the set' },
  ai: { name: 'Generated with AI', short: 'AI-generated', hint: 'Made by a model' },
  tech: { name: 'Stage technology', short: 'Stage tech', hint: 'Kit that makes VP work' },
};

export function createHotspots(layer, camera, { onProgress, onAnswer, filmPath } = {}) {
  // film labels appear once: each gets the first stretch of its time window in which the camera path keeps it in the
  // picture, worked out from the path itself (a pure function of time, so parallel render workers agree)
  const scratch = new THREE.PerspectiveCamera();
  const windows = new Map(); // key -> Map(hotspot id -> [t0, t1] | null)
  const pv = new THREE.Vector3();
  function inPicture(world, cam) {
    pv.copy(world).project(cam);
    const dist = cam.position.distanceTo(world);
    const sy = (1 - pv.y) / 2;
    return pv.z < 1 && dist < 30 && sy > 0.1 && sy < 0.78 && pv.x > -0.92 && pv.x < 0.95;
  }
  function filmWindows() {
    const key = `${bay.meta.id}|${camera.aspect.toFixed(3)}|${camera.fov}`;
    if (windows.has(key)) return windows.get(key);
    const out = new Map();
    const dur = bay.meta.film?.duration || 26;
    scratch.fov = camera.fov; scratch.aspect = camera.aspect; scratch.near = camera.near; scratch.far = camera.far; scratch.updateProjectionMatrix();
    for (const it of items) {
      const [a, b] = it.h.filmT || [dur * 0.42, dur * 0.92];
      let run = null, best = null;
      for (let t = a; t <= b + 1e-6; t += 0.1) {
        const { pos, look } = filmPath(bay, t);
        scratch.position.copy(pos); scratch.lookAt(look); scratch.updateMatrixWorld(); scratch.matrixWorldInverse.copy(scratch.matrixWorld).invert();
        if (inPicture(it.world, scratch)) { run = run || [t, t]; run[1] = t; }
        else if (run) { if (run[1] - run[0] >= 1.6) { best = run; break; } run = null; }
      }
      if (!best && run && run[1] - run[0] >= 1.6) best = run;
      out.set(it.h.id, best ? [best[0] + 0.15, best[1] - 0.15] : null);
    }
    windows.set(key, out);
    return out;
  }
  let bay = null, items = [], mode = 'quiz', open = null, picker = null;
  const answers = {}; // stationId -> { hotspotId: { kind, correct } }
  const v = new THREE.Vector3();

  const card = document.createElement('div');
  card.className = 'hs-card'; card.hidden = true;
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Identify this');
  card.dataset.occlude = '';
  // the card lives on <body> (not inside the marker layer) so it stacks above the stage monitor
  document.body.appendChild(card);

  function closeCard(refocus) {
    const was = open;
    card.hidden = true; open = null; items.forEach((it) => { it.el.classList.remove('is-open'); it.el.setAttribute('aria-expanded', 'false'); });
    if (refocus && was && !was.el.hidden) was.el.focus();
  }
  window.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); closeCard(true); return; }
    // 1-4 answer while the question is showing
    const b = /^[1-4]$/.test(e.key) && card.querySelectorAll('[data-kind]')[+e.key - 1];
    if (b) { e.preventDefault(); e.stopPropagation(); b.click(); }
  }, true);

  const nextOpen = () => items.find((x) => !x.el.hidden && !(answers[bay?.meta.id] || {})[x.h.id]);

  function showCard(it, focus) {
    open = it;
    items.forEach((x) => { x.el.classList.toggle('is-open', x === it); x.el.setAttribute('aria-expanded', String(x === it)); });
    const st = answers[bay.meta.id] || {};
    const a = st[it.h.id];
    const n = items.indexOf(it) + 1;
    card.classList.toggle('ok', !!a && a.correct); card.classList.toggle('no', !!a && !a.correct);
    if (a) {
      const nx = nextOpen();
      card.innerHTML = `<div class="hs-top"><span>Marker ${n} of ${items.length}</span><span>${a.correct ? '+1' : ''}</span></div>
        <p class="hs-kind ${a.correct ? 'ok' : 'no'}">${a.correct ? 'Correct' : 'Not quite'} · ${KINDS[it.h.kind]?.short || it.h.kind}${a.correct ? '' : ` <em>(you said ${KINDS[a.kind]?.short || a.kind})</em>`}</p>
        <h4>${it.h.label}</h4><p>${it.h.text}</p>
        <div class="intro-actions">${nx ? `<button type="button" class="hs-close" data-next="${items.indexOf(nx)}">Next marker →</button>` : ''}<button type="button" class="hs-close" data-close>Close</button></div>`;
    } else {
      card.innerHTML = `<div class="hs-top"><span>Marker ${n} of ${items.length}</span><span>Press 1–4</span></div><p class="hs-q">What is this?</p><div class="hs-opts">${Object.entries(KINDS).map(([k, x], i) =>
        `<button type="button" data-kind="${k}"><span>${x.name}</span><small>${i + 1} · ${x.hint}</small></button>`).join('')}</div><button type="button" class="hs-close" data-close>Close</button>`;
    }
    card.hidden = false;
    // keep keyboard users in the card: move focus to its first choice (or the next step once answered)
    if (focus || document.activeElement === it.el || card.contains(document.activeElement)) card.querySelector(a ? '.hs-close' : '[data-kind]')?.focus();
  }

  function record(it, kind) {
    const id = bay.meta.id;
    answers[id] = answers[id] || {};
    const first = !answers[id][it.h.id];
    if (first) answers[id][it.h.id] = { kind, correct: kind === it.h.kind };
    const a = answers[id][it.h.id];
    it.el.classList.remove('is-right', 'is-wrong');
    it.el.classList.add(a.correct ? 'is-right' : 'is-wrong');
    it.el.setAttribute('aria-label', `Marker ${items.indexOf(it) + 1}: ${it.h.label}, ${a.correct ? 'correct' : 'not quite'}`);
    if (first) onAnswer?.({ correct: a.correct, h: it.h, meta: bay.meta, via: 'identify' });
    onProgress?.(progress(bay.meta));
  }

  card.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { closeCard(true); return; }
    const nx = e.target.closest('[data-next]');
    if (nx) { showCard(items[+nx.dataset.next], true); return; }
    const b = e.target.closest('[data-kind]');
    if (!b || !open) return;
    record(open, b.dataset.kind);
    showCard(open, true);
  });

  function progress(meta) {
    const st = answers[meta.id] || {};
    const total = (meta.hotspots || []).length;
    const done = Object.keys(st).length;
    const right = Object.values(st).filter((a) => a.correct).length;
    return { id: meta.id, total, done, right };
  }

  function label(i, h, st) {
    if (mode !== 'quiz') return `${h.label} (${KINDS[h.kind]?.short || h.kind})`;
    return st[h.id] ? `Marker ${i + 1}: ${h.label}, ${st[h.id].correct ? 'correct' : 'not quite'}` : `Marker ${i + 1}: identify this`;
  }

  function setBay(b) {
    if (b === bay) return;
    closeCard();
    items.forEach((it) => it.el.remove());
    items = [];
    bay = b;
    if (!b) return;
    const st = answers[b.meta.id] || {};
    (b.meta.hotspots || []).forEach((h, i) => {
      const el = document.createElement('button');
      el.type = 'button'; el.className = `hs k-${h.kind}`;
      el.innerHTML = `<span class="hs-dot">${i + 1}</span><span class="hs-label"><small>${KINDS[h.kind]?.short || h.kind}</small>${h.label}</span>`;
      el.setAttribute('aria-label', label(i, h, st));
      el.setAttribute('aria-expanded', 'false');
      if (st[h.id]) el.classList.add(st[h.id].correct ? 'is-right' : 'is-wrong');
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const it = items[i];
        if (picker) { picker(it.h, it, (kind) => record(it, kind)); return; }
        open === it ? closeCard() : showCard(it, e.detail === 0);
      });
      layer.appendChild(el);
      items.push({ h, el, world: new THREE.Vector3(...h.pos).add(b.origin) });
    });
  }

  // film labels: where two labels overlap, move the lower one's text down (its marker stays on the object)
  function separateLabels() {
    const shown = items.filter((it) => !it.el.hidden).map((it) => {
      const lab = it.el.querySelector('.hs-label');
      lab.style.transform = '';
      const r = lab.getBoundingClientRect();
      return { lab, l: r.left, r: r.right, t: r.top, b: r.bottom, dy: 0 };
    }).sort((a, b) => a.t - b.t);
    const placed = [];
    for (const s of shown) {
      for (let pass = 0; pass < 4; pass++) {
        const o = placed.find((p) => s.l < p.r + 6 && s.r > p.l - 6 && s.t + s.dy < p.b + p.dy + 4 && s.b + s.dy > p.t + p.dy - 4);
        if (!o) break;
        s.dy = o.b + o.dy + 4 - s.t;
      }
      if (s.dy) s.lab.style.transform = `translateY(${s.dy.toFixed(1)}px)`;
      placed.push(s);
    }
  }

  const hit = (x, y, rects) => rects.some((r) => x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14);

  return {
    answers, progress, setBay, closeCard,
    get bay() { return bay; },
    get items() { return items; },
    // "spot it": while a picker is set, a tap on a marker calls picker(hotspot, item, record) instead of opening the card
    setPicker(fn) { picker = fn; closeCard(); if (fn) layer.dataset.spot = '1'; else delete layer.dataset.spot; },
    setMode(m) { if (m !== mode) closeCard(); mode = m; layer.dataset.mode = m; },
    // occluders: DOMRects of UI covering the picture; markers under them are hidden so the visible ones can always be tapped
    update(w, h, visible, filmLocal, occluders = []) {
      for (const it of items) {
        let show = visible;
        if (mode === 'label' && bay) {
          if (filmPath) { const wdw = filmWindows().get(it.h.id); show = show && !!wdw && filmLocal >= wdw[0] && filmLocal <= wdw[1]; }
          else {
            const dur = bay.meta.film?.duration || 26;
            const [a, b] = it.h.filmT || [dur * 0.42, dur * 0.92];
            show = show && filmLocal >= a && filmLocal <= b;
          }
        }
        v.copy(it.world).project(camera);
        const dist = camera.position.distanceTo(it.world);
        const onScreen = v.z < 1 && v.x > -1.05 && v.x < 1.05 && v.y > -1.05 && v.y < 1.05 && dist < 30;
        // film labels stay inside the picture: clear of the letterbox bars and the caption band
        const sy = (1 - v.y) / 2;
        const inFrame = mode !== 'label' || (sy > 0.1 && sy < 0.78 && v.x > -0.92 && v.x < 0.95);
        const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h;
        const covered = mode === 'quiz' && it !== open && hit(px, py, occluders);
        it.el.hidden = !(show && onScreen && inFrame && !covered);
        if (!it.el.hidden) {
          // labels on the right half sit to the left of their marker so they never run off screen
          const flip = v.x > 0.35;
          it.el.classList.toggle('flip', flip);
          it.el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)${flip && mode === 'label' ? ' translateX(calc(-100% + 34px))' : ''}`;
        }
      }
      if (mode === 'label') separateLabels();
      if (open && open.el.hidden) closeCard();
    },
  };
}
