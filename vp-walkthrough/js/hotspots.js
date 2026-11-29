// "What is what": markers over the set. In the walkthrough they are a quiz; in the film they are labels.
import * as THREE from 'three';

export const KINDS = {
  physical: { name: 'Real prop on the stage', short: 'Physical' },
  virtual: { name: 'Only on the LED wall', short: 'Virtual' },
  ai: { name: 'Generated with AI', short: 'AI-generated' },
  tech: { name: 'Stage technology', short: 'Stage tech' },
};

export function createHotspots(layer, camera, { onProgress } = {}) {
  let bay = null, items = [], mode = 'quiz', open = null;
  const answers = {}; // stationId -> { hotspotId: { kind, correct } }
  const v = new THREE.Vector3();

  const card = document.createElement('div');
  card.className = 'hs-card'; card.hidden = true;
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Identify this');
  // the card lives on <body> (not inside the marker layer) so it stacks above the station panel
  document.body.appendChild(card);

  function closeCard(refocus) {
    const was = open;
    card.hidden = true; open = null; items.forEach((it) => { it.el.classList.remove('is-open'); it.el.setAttribute('aria-expanded', 'false'); });
    if (refocus && was && !was.el.hidden) was.el.focus();
  }
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.preventDefault(); closeCard(true); } });

  function showCard(it) {
    open = it;
    items.forEach((x) => { x.el.classList.toggle('is-open', x === it); x.el.setAttribute('aria-expanded', String(x === it)); });
    const st = answers[bay.meta.id] || {};
    const a = st[it.h.id];
    if (a) {
      card.innerHTML = `<p class="hs-kind ${a.correct ? 'ok' : 'no'}">${a.correct ? 'Correct' : 'Not quite'} · ${KINDS[it.h.kind]?.short || it.h.kind}</p>
        <h4>${it.h.label}</h4><p>${it.h.text}</p><button type="button" class="hs-close">Close</button>`;
    } else {
      card.innerHTML = `<p class="hs-q">What is this?</p><div class="hs-opts">${Object.entries(KINDS).map(([k, x]) =>
        `<button type="button" data-kind="${k}">${x.name}</button>`).join('')}</div><button type="button" class="hs-close">Close</button>`;
    }
    card.hidden = false;
    // keep keyboard users in the card: move focus to its first choice (or Close once answered)
    if (document.activeElement === it.el || card.contains(document.activeElement)) card.querySelector(a ? '.hs-close' : '[data-kind]')?.focus();
  }

  card.addEventListener('click', (e) => {
    if (e.target.closest('.hs-close')) { closeCard(true); return; }
    const b = e.target.closest('[data-kind]');
    if (!b || !open) return;
    const id = bay.meta.id;
    answers[id] = answers[id] || {};
    answers[id][open.h.id] = { kind: b.dataset.kind, correct: b.dataset.kind === open.h.kind };
    open.el.classList.add(answers[id][open.h.id].correct ? 'is-right' : 'is-wrong');
    open.el.setAttribute('aria-label', `Hotspot ${items.indexOf(open) + 1}: ${open.h.label}, ${answers[id][open.h.id].correct ? 'correct' : 'not quite'}`);
    showCard(open);
    onProgress?.(progress(bay.meta));
  });

  function progress(meta) {
    const st = answers[meta.id] || {};
    const total = (meta.hotspots || []).length;
    const done = Object.keys(st).length;
    const right = Object.values(st).filter((a) => a.correct).length;
    return { id: meta.id, total, done, right };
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
      el.type = 'button'; el.className = 'hs';
      el.innerHTML = `<span class="hs-dot">${i + 1}</span><span class="hs-label">${h.label}</span>`;
      el.setAttribute('aria-label', mode !== 'quiz' ? h.label : st[h.id] ? `Hotspot ${i + 1}: ${h.label}, ${st[h.id].correct ? 'correct' : 'not quite'}` : `Hotspot ${i + 1}: identify this`);
      el.setAttribute('aria-expanded', 'false');
      if (st[h.id]) el.classList.add(st[h.id].correct ? 'is-right' : 'is-wrong');
      el.addEventListener('click', (e) => { e.stopPropagation(); open === items[i] ? closeCard() : showCard(items[i]); });
      layer.appendChild(el);
      items.push({ h, el, world: new THREE.Vector3(...h.pos).add(b.origin) });
    });
  }

  return {
    answers, progress, setBay, closeCard,
    setMode(m) { if (m !== mode) closeCard(); mode = m; layer.dataset.mode = m; },
    update(w, h, visible, filmLocal) {
      for (const it of items) {
        let show = visible;
        if (mode === 'label' && bay) {
          const dur = bay.meta.film?.duration || 26;
          const [a, b] = it.h.filmT || [dur * 0.42, dur * 0.92];
          show = show && filmLocal >= a && filmLocal <= b;
        }
        v.copy(it.world).project(camera);
        const dist = camera.position.distanceTo(it.world);
        const onScreen = v.z < 1 && v.x > -1.05 && v.x < 1.05 && v.y > -1.05 && v.y < 1.05 && dist < 30;
        // film labels stay inside the picture: clear of the letterbox bars and the caption band
        const sy = (1 - v.y) / 2;
        const inFrame = mode !== 'label' || (sy > 0.1 && sy < 0.78 && v.x > -0.92 && v.x < 0.95);
        it.el.hidden = !(show && onScreen && inFrame);
        if (!it.el.hidden) {
          // labels on the right half sit to the left of their marker so they never run off screen
          const flip = v.x > 0.35;
          it.el.classList.toggle('flip', flip);
          it.el.style.transform = `translate(${((v.x + 1) / 2 * w).toFixed(1)}px, ${((1 - v.y) / 2 * h).toFixed(1)}px)${flip ? ' translateX(calc(-100% + 26px))' : ''}`;
        }
      }
      if (open && open.el.hidden) closeCard();
    },
  };
}
