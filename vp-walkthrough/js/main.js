// Boot: build the studio, load the five stations, run the walkthrough or the film.
import * as THREE from 'three';
import { createEngine } from './engine.js';
import { buildStudio, bayAt, START, HALL } from './studio.js';
import { makeKit, rng, ease } from './kit.js';
import { createWalker } from './walk.js';
import { createHotspots } from './hotspots.js';
import { buildTimeline } from './film.js';

export const STATION_FILES = ['lapland', 'snow-street', 'ai-crowd', 'flood', 'led-lighting', 'ai-impacts'];

const params = new URLSearchParams(location.search);
const RENDER = params.get('mode') === 'render';
const quality = params.get('quality') || 'high';
const $ = (id) => document.getElementById(id);

async function loadFonts() {
  try {
    await Promise.all(['600 20px "Schibsted Grotesk"', '800 20px "Schibsted Grotesk"', '400 20px "IBM Plex Mono"'].map((f) => document.fonts.load(f)));
  } catch (e) { /* fallback fonts are fine */ }
}

async function loadStation(file, number) {
  try {
    if (params.get('example')) { const m = await import('../stations/_example.js'); return { create: m.create, meta: Object.assign({}, m.meta, { id: file }) }; }
    return await import(`../stations/${file}.js`);
  } catch (err) {
    console.error(`Station ${file} failed to load`, err);
    return {
      meta: { id: file, number, title: `Stage ${number}`, subtitle: 'Not built yet', summary: 'This stage could not be loaded.', benefits: [], tools: [], hotspots: [], film: { duration: 8, shots: [{ t: 0, pos: [0, 1.7, 8], look: [0, 2, -8] }, { t: 8, pos: [0, 1.7, 6], look: [0, 2, -8] }], captions: [] } },
      create: () => ({ update() {} }),
    };
  }
}

async function boot() {
  if (RENDER) document.body.classList.add('render');
  await loadFonts();
  const canvas = $('view');
  const engine = createEngine(canvas, { quality, pixelRatio: RENDER ? 1 : undefined });
  const { scene, camera } = engine;

  const mods = await Promise.all(STATION_FILES.map((f, i) => loadStation(f, i + 1)));
  const metas = mods.map((m, i) => Object.assign({ number: i + 1, walkLimitZ: -2, hotspots: [], benefits: [], tools: [] }, m.meta, { number: i + 1 }));
  const studio = buildStudio(scene, metas);

  // create stations
  const uiHosts = [];
  const bays = await Promise.all(studio.bays.map(async (bay, i) => {
    const group = new THREE.Group();
    group.position.copy(bay.origin);
    scene.add(group);
    const controls = document.createElement('div');
    uiHosts.push(controls);
    const ctx = { THREE, group, origin: bay.origin.clone(), rng, quality, renderer: engine.renderer, ui: { controls } };
    ctx.kit = makeKit(ctx);
    let inst = { update() {} };
    // create() may be async (stations await sourced textures/models from js/assets.js)
    try { inst = (await mods[i].create(ctx)) || inst; } catch (err) { console.error(`Station ${metas[i].id} create() failed`, err); }
    return Object.assign(bay, { group, inst, ctx, reveal: 0, revealTarget: 0, enteredAt: 0, visited: false });
  }));
  scene.updateMatrixWorld(true);
  // r160 ignores scene.environmentIntensity: tone the studio reflections down per material instead.
  // Materials a station tuned itself (envMapIntensity != 1) are left alone.
  scene.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) if ((m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && m.envMapIntensity === 1 && !m.envMap) m.envMapIntensity = 0.25;
  });

  const timeline = buildTimeline(metas);
  const hotspots = createHotspots($('hotspots'), camera, { onProgress: () => updatePanelScore() });

  let W = 1, H = 1;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    if (RENDER) { W = +(params.get('w') || 1280); H = +(params.get('h') || 720); canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; }
    engine.resize(W, H);
  }
  window.addEventListener('resize', resize); resize();

  // house lights dim as the stage you are on comes alive (VP stages are dark, lit by the wall)
  function houseLights(activeIndex) {
    const r = bays[activeIndex]?.reveal ?? 0;
    studio.lights.hemi.intensity = 0.6 - 0.38 * r;
    studio.lights.key.intensity = 0.7 - 0.5 * r;
  }

  function updateStations(time, dt, mode, activeIndex, localTimes) {
    houseLights(activeIndex);
    bays.forEach((b, i) => {
      const near = Math.abs(camera.position.x - b.origin.x) < 46;
      if (!near && i !== activeIndex) return;
      const state = { time, dt, reveal: b.reveal, localTime: localTimes[i] ?? 0, mode, camera, active: i === activeIndex };
      try { b.inst.update(state); } catch (err) { if (!b.err) console.error(`Station ${metas[i].id} update() failed`, err); b.err = true; }
    });
  }

  // ---------- film ----------
  const capEl = $('captions'), titleEl = $('titlecard');
  let lastCap = '', lastTitle = '';
  function drawOverlays(t) {
    const caps = timeline.captionsAt(t).map((c) => c.text);
    const key = caps.join('|');
    if (key !== lastCap) { capEl.innerHTML = caps.map((c) => `<p>${c}</p>`).join(''); lastCap = key; }
    const tt = timeline.titlesAt(t)[0];
    const tkey = tt ? tt.title : '';
    if (tkey !== lastTitle) {
      lastTitle = tkey;
      titleEl.hidden = !tt;
      if (tt) titleEl.innerHTML = `<span class="tc-n">${tt.number > 0 ? 'STAGE ' + String(tt.number).padStart(2, '0') : tt.number < 0 ? 'STAGE 2 · NEXT' : 'A FILM ABOUT VIRTUAL PRODUCTION'}</span><span class="tc-t">${tt.title}</span><span class="tc-s">${tt.subtitle || ''}</span>`;
    }
  }

  function filmFrame(t, dt) {
    const { pos, look } = timeline.camAt(t);
    camera.position.copy(pos); camera.lookAt(look);
    const active = timeline.activeAt(t);
    const locals = bays.map((b, i) => Math.max(0, t - (timeline.segments[i]?.start ?? 0)));
    bays.forEach((b, i) => { b.reveal = timeline.revealAt(i, t); });
    updateStations(t, dt, 'film', active, locals);
    const ab = bays[active];
    hotspots.setMode('label');
    hotspots.setBay(ab || null);
    engine.render(t);
    hotspots.update(W, H, true, ab ? locals[active] : 0);
    drawOverlays(t);
  }

  if (RENDER) {
    $('intro').hidden = true;
    $('letterbox').hidden = false;
    window.__film = {
      duration: timeline.duration,
      captions: timeline.captions,
      segments: timeline.segments.map((x) => ({ start: x.start, end: x.end })),
      renderFrame(t) { filmFrame(t, 1 / 30); return true; },
    };
    // warm up: compile shaders by rendering each station once
    for (const s of timeline.segments) filmFrame(s.start + 10, 1 / 30);
    window.__ready = true;
    return;
  }

  // ---------- interactive ----------
  const walker = createWalker(camera, canvas, bays);
  camera.position.set(...START.pos);
  walker.lookAt(new THREE.Vector3(...START.look));

  // intro list + station bar
  $('intro-stations').innerHTML = metas.map((m) => `<li><b>${String(m.number).padStart(2, '0')}</b><span><strong>${m.title}</strong>, ${m.subtitle || ''}</span></li>`).join('');
  $('stations').innerHTML = metas.map((m, i) => `<button type="button" data-i="${i}"><b>${m.number}</b>${m.title}</button>`).join('') + '<button type="button" data-i="end"><b>→</b>Next stage</button>';

  let mode = 'menu';
  let filmT = 0, filmPaused = false;
  let identify = true;
  let current = null;
  let time = 0;

  function show(id, on) { $(id).hidden = !on; }
  // where the visitor was when they left the walk (menu, film, end), so they come back to the same spot
  let savedPose = null;
  function leaveWalk() {
    if (mode === 'walk') savedPose = { pos: camera.position.clone(), look: camera.getWorldDirection(new THREE.Vector3()).add(camera.position) };
    walker.stop(); hotspots.closeCard();
  }
  function startWalk() {
    const p = savedPose || { pos: new THREE.Vector3(...START.pos), look: new THREE.Vector3(...START.look) };
    if (p.pos.x > HALL.maxX - 8 && p.pos.z > 9) { p.pos.x = HALL.maxX - 10; p.look.set(HALL.maxX - 42, 1.9, p.pos.z); } // not straight back into the exit
    camera.position.copy(p.pos).setY(1.65); walker.lookAt(p.look); walker.stop();
    mode = 'walk'; show('intro', false); show('end', false); show('hud', true); show('filmbar', false); show('letterbox', false);
    capEl.innerHTML = ''; lastCap = ''; titleEl.hidden = true; lastTitle = '';
    hotspots.setMode('quiz'); hotspots.setBay(null); current = null;
    $('hotspots').hidden = !identify;
  }
  function startFilm() {
    leaveWalk();
    mode = 'film'; filmT = 0; filmPaused = false;
    show('intro', false); show('end', false); show('hud', false); show('filmbar', true); show('letterbox', true);
    $('film-scrub').max = timeline.duration.toFixed(1);
    $('btn-film-pause').textContent = 'Pause';
    $('hotspots').hidden = false;
  }
  function showEnd() {
    leaveWalk();
    mode = 'end'; show('hud', false); show('filmbar', false); show('letterbox', false); show('end', true);
    capEl.innerHTML = ''; titleEl.hidden = true; lastCap = ''; lastTitle = '';
    $('end-score').innerHTML = metas.map((m) => {
      const p = hotspots.progress(m);
      return `<span>${String(m.number).padStart(2, '0')} ${m.title}: ${p.done ? `${p.right}/${p.total} identified correctly` : 'not tried yet'}</span>`;
    }).join('');
  }

  $('btn-walk').addEventListener('click', startWalk);
  $('btn-film').addEventListener('click', startFilm);
  $('btn-back').addEventListener('click', startWalk);
  $('btn-menu').addEventListener('click', () => { leaveWalk(); mode = 'menu'; show('hud', false); show('intro', true); $('btn-walk').focus(); });
  $('btn-identify').addEventListener('click', (e) => {
    identify = !identify; e.currentTarget.setAttribute('aria-pressed', identify); e.currentTarget.textContent = `Identify: ${identify ? 'on' : 'off'}`;
    $('hotspots').hidden = !identify; hotspots.closeCard();
  });
  $('btn-film-exit').addEventListener('click', startWalk);
  $('btn-film-pause').addEventListener('click', (e) => { filmPaused = !filmPaused; e.currentTarget.textContent = filmPaused ? 'Play' : 'Pause'; });
  $('film-scrub').addEventListener('input', (e) => { filmT = +e.target.value; });

  $('stations').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    // glide time grows with distance (corridor route), 2 s for a short hop up to 8 s across the hall
    const secs = (x) => Math.min(8, 2 + Math.abs(camera.position.x - x) / 25);
    if (b.dataset.i === 'end') { walker.glideTo([HALL.maxX - 4, 1.65, 12.5], [HALL.maxX, 2, 12.5], secs(HALL.maxX - 4)); return; }
    const i = +b.dataset.i;
    const o = bays[i].origin;
    walker.glideTo([o.x, 1.65, 5.5], [o.x, 2.4, -10], secs(o.x));
  });

  $('btn-collapse').addEventListener('click', (e) => {
    const c = $('panel').classList.toggle('collapsed');
    e.currentTarget.textContent = c ? 'Show info' : 'Hide info'; e.currentTarget.setAttribute('aria-expanded', String(!c));
  });
  if (window.innerWidth < 640) { $('panel').classList.add('collapsed'); $('btn-collapse').textContent = 'Show info'; $('btn-collapse').setAttribute('aria-expanded', 'false'); }

  // reveal toggle
  $('btn-bare').addEventListener('click', () => { if (current) current.revealTarget = 0; syncToggle(); });
  $('btn-world').addEventListener('click', () => { if (current) current.revealTarget = 1; syncToggle(); });
  function syncToggle() {
    const on = current && current.revealTarget > 0.5;
    $('btn-bare').setAttribute('aria-pressed', !on); $('btn-world').setAttribute('aria-pressed', !!on);
  }

  function updatePanelScore() {
    if (!current) return;
    const p = hotspots.progress(current.meta);
    $('p-score').textContent = p.total ? `Identified ${p.done} of ${p.total} · ${p.right} correct` : '';
    const btn = $('stations').querySelector(`[data-i="${current.index}"]`);
    if (btn) btn.classList.toggle('done', p.total > 0 && p.done === p.total);
  }

  function enterBay(b) {
    current = b;
    $('stations').querySelectorAll('button').forEach((x) => x.setAttribute('aria-current', String(x.dataset.i == (b ? b.index : -1))));
    hotspots.setBay(b);
    show('panel', !!b);
    if (!b) return;
    const m = b.meta;
    $('p-eyebrow').textContent = `Stage ${String(m.number).padStart(2, '0')}`;
    $('p-title').textContent = m.title; $('p-sub').textContent = m.subtitle || '';
    $('p-summary').textContent = m.summary || '';
    $('p-benefits').innerHTML = (m.benefits || []).map((x) => `<li>${x}</li>`).join('');
    $('p-tools').innerHTML = (m.tools || []).map((x) => `<li>${x}</li>`).join('');
    const host = $('p-controls'); host.replaceChildren(uiHosts[b.index]);
    if (!b.visited) { b.visited = true; b.enteredAt = time; setTimeout(() => { if (current === b && b.revealTarget === 0) { b.revealTarget = 1; syncToggle(); } }, 1400); }
    syncToggle(); updatePanelScore();
  }

  // touch pad
  $('pad').querySelectorAll('button').forEach((btn) => {
    const on = () => walker.setPad(+(btn.dataset.f || 0), +(btn.dataset.r || 0));
    const off = () => walker.setPad(0, 0);
    btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off); btn.addEventListener('pointerleave', off); btn.addEventListener('pointercancel', off);
  });

  const clock = new THREE.Clock();
  $('loading').textContent = 'Ready.';
  $('btn-walk').disabled = false; $('btn-film').disabled = false;
  window.__app = { bays, timeline, walker, startFilm, startWalk, camera, setFilmTime: (t) => { filmT = t; } };

  function loop() {
    const dt = Math.min(0.05, clock.getDelta());
    time += dt;
    if (mode === 'film') {
      if (!filmPaused) filmT += dt;
      if (filmT >= timeline.duration) { showEnd(); }
      else {
        filmFrame(filmT, dt);
        $('film-scrub').value = filmT.toFixed(1);
        $('film-time').textContent = `${Math.floor(filmT / 60)}:${String(Math.floor(filmT % 60)).padStart(2, '0')}`;
      }
    } else {
      if (mode === 'walk') walker.update(dt);
      else { // menu / end: slow drift
        camera.position.set(-86 + Math.sin(time * 0.05) * 2, 2.2, 13);
        camera.lookAt(-60, 2.5, 0);
      }
      const b = mode === 'walk' ? bayAt(camera.position, bays) : null;
      if (mode === 'walk' && b !== current) enterBay(b);
      if (mode === 'walk' && camera.position.x > HALL.maxX - 6 && camera.position.z > 9) showEnd();
      bays.forEach((x) => {
        const sp = dt / 3.5; // seconds for a full transform
        x.reveal += Math.max(-sp, Math.min(sp, x.revealTarget - x.reveal));
      });
      const ai = current ? current.index : -1;
      updateStations(time, dt, 'walk', ai, bays.map((x) => time - x.enteredAt));
      engine.render(time);
      hotspots.update(W, H, mode === 'walk' && identify, 0);
    }
    requestAnimationFrame(loop);
  }
  loop();
}

boot().catch((e) => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = 'The studio could not start: ' + e.message; });
