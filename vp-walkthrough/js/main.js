// Boot: build the studio, load the six stations, run the walkthrough or the film.
import * as THREE from 'three';
import { createEngine } from './engine.js';
import { buildStudio, bayAt, START, HALL } from './studio.js';
import { makeKit, rng, ease } from './kit.js';
import { createWalker } from './walk.js';
import { createHotspots } from './hotspots.js';
import { buildTimeline } from './film.js';
import { createUI, prepareStageCtx, collectStage, preUpdate, postUpdate, setWalking, timecode } from './ui.js';

export const STATION_FILES = ['lapland', 'snow-street', 'ai-crowd', 'flood', 'led-lighting', 'ai-impacts'];

const params = new URLSearchParams(location.search);
const RENDER = params.get('mode') === 'render';
const quality = params.get('quality') || 'high';
const $ = (id) => document.getElementById(id);

async function loadFonts() {
  try {
    await Promise.all(['500 20px "Barlow Condensed"', '600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"', '800 20px "Barlow Condensed"',
      '400 20px "Newsreader"', 'italic 400 20px "Newsreader"', '500 20px "Newsreader"',
      // legacy names still used by canvas signage (aliased to Barlow Condensed in css/app.css)
      '600 20px "Schibsted Grotesk"', '700 20px "Schibsted Grotesk"', '400 20px "IBM Plex Mono"'].map((f) => document.fonts.load(f)));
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
  // interactive walkthrough and live film: a brighter, flatter picture so the sets read clearly next to the UI.
  // The rendered film (mode=render) keeps the grade it was rendered with.
  if (!RENDER) { engine.renderer.toneMappingExposure = 1.15; engine.film.uniforms.uVignette.value = 0.1; }

  const mods = await Promise.all(STATION_FILES.map((f, i) => loadStation(f, i + 1)));
  const metas = mods.map((m, i) => Object.assign({ number: i + 1, walkLimitZ: -2, hotspots: [], benefits: [], tools: [] }, m.meta, { number: i + 1 }));
  const studio = await buildStudio(scene, metas);

  // create stations
  const uiHosts = [];
  const regs = []; // per-stage UI registry (js/ui.js): LED volumes, cinema camera, fixtures, layer switches
  const bays = await Promise.all(studio.bays.map(async (bay, i) => {
    const group = new THREE.Group();
    group.position.copy(bay.origin);
    scene.add(group);
    const controls = document.createElement('div');
    uiHosts.push(controls);
    const ctx = { THREE, group, origin: bay.origin.clone(), rng, quality, renderer: engine.renderer, ui: { controls } };
    ctx.kit = makeKit(ctx);
    regs[i] = prepareStageCtx(ctx);
    let inst = { update() {} };
    // create() may be async (stations await sourced textures/models from js/assets.js)
    try { inst = (await mods[i].create(ctx)) || inst; } catch (err) { console.error(`Station ${metas[i].id} create() failed`, err); }
    collectStage({ group }, regs[i]);
    return Object.assign(bay, { group, inst, ctx, reveal: 0, revealTarget: 0, enteredAt: 0, visited: false });
  }));
  scene.updateMatrixWorld(true);
  // r160 ignores scene.environmentIntensity: tone the studio reflections down per material instead.
  // Materials a station tuned itself (envMapIntensity != 1) are left alone.
  scene.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) if ((m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && m.envMapIntensity === 1 && !m.envMap) m.envMapIntensity = 0.25;
  });

  if (!RENDER) { bays[0].reveal = 1; bays[0].revealTarget = 1; } // the start screen looks into stage 1 with its wall lit
  const timeline = buildTimeline(metas);
  const hotspots = createHotspots($('hotspots'), camera, {
    onProgress: () => updatePanelScore(),
    onAnswer: (a) => { if (!ui) return; if (a.correct) ui.addScore(1); ui.toast(a.correct ? `<b>Correct · +1</b>${a.h.label}` : `<b>Not quite</b>${a.h.label}: read why in the card.`, a.correct ? 'ok' : 'no', 2400); },
  });
  let ui = null; // walkthrough UI (js/ui.js), created below in interactive mode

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
    const dim = RENDER ? 1 : 0.55; // house lights dim less outside the rendered film
    studio.lights.hemi.intensity = 0.6 - 0.38 * r * dim;
    studio.lights.key.intensity = 0.7 - 0.5 * r * dim;
  }

  function updateStations(time, dt, mode, activeIndex, localTimes) {
    houseLights(activeIndex);
    bays.forEach((b, i) => {
      const near = Math.abs(camera.position.x - b.origin.x) < 46;
      if (!near && i !== activeIndex) return;
      const state = { time, dt, reveal: b.reveal, localTime: localTimes[i] ?? 0, mode, camera, active: i === activeIndex };
      try { preUpdate(regs[i]); b.inst.update(state); postUpdate(regs[i]); } catch (err) { if (!b.err) console.error(`Station ${metas[i].id} update() failed`, err); b.err = true; }
    });
  }

  // ---------- film ----------
  const capEl = $('captions'), titleEl = $('titlecard');
  let lastCap = '', lastTitle = '';
  function drawOverlays(t) {
    const caps = timeline.captionsAt(t).map((c) => c.text);
    const key = caps.join('|');
    if (key !== lastCap) { capEl.innerHTML = caps.map((c) => `<p><span>${c}</span></p>`).join(''); lastCap = key; }
    const tt = timeline.titlesAt(t)[0];
    const tkey = tt ? tt.title : '';
    if (tkey !== lastTitle) {
      lastTitle = tkey;
      titleEl.hidden = !tt;
      // clapper-slate title card: sticks, a row of slate fields, the title and a subtitle
      if (tt) {
        // the rendered film keeps its clapper-slate fields; the live film uses a plain stage number
        const fields = !RENDER ? (tt.number > 0 ? [`Stage ${tt.number} of ${metas.length}`] : [])
          : tt.number > 0 ? [`Scene ${String(tt.number).padStart(2, '0')}`, 'Take 1', 'The Sustainable Set']
          : tt.number < 0 ? ['Next', 'Footprint calculator'] : ['Prod.', 'A film about virtual production'];
        titleEl.innerHTML = `<div class="tc-sticks"></div><div class="tc-board"><div class="tc-n">${fields.map((f) => `<span>${f}</span>`).join('')}</div><div class="tc-t">${tt.title}</div><div class="tc-s">${tt.subtitle || ''}</div></div>`;
      }
    }
    // on-screen display in the letterbox bars: scene slug and timecode (a pure function of film time)
    const ai = timeline.activeAt(t), m = metas[ai];
    const scene = m ? `SC ${String(m.number).padStart(2, '0')} · ${m.title.toUpperCase()}` : '';
    if (!RENDER) return; // the burnt-in slug and timecode belong to the rendered film only
    if (osd.scene.textContent !== scene) osd.scene.textContent = scene;
    osd.tc.innerHTML = `<b>●</b>${timecode(t)}`;
  }
  const osd = { scene: $('osd-scene'), tc: $('osd-tc') };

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
      timeline, // QA: camAt(t) for path checks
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
  ui = createUI({ camera, walker, hotspots, bays, metas, regs, baseFov: camera.fov });

  // intro slate + stage strip
  $('intro-maxkey').textContent = String(Math.min(9, metas.length));
  $('intro-stations').innerHTML = metas.map((m) => `<li><b>${m.number}</b><span><strong>${m.title}</strong><span>${m.subtitle || ''}</span></span></li>`).join('');
  $('stations').innerHTML = metas.map((m, i) => `<button type="button" data-i="${i}" aria-label="Stage ${m.number}: ${m.title}"><b>Stage ${m.number}</b><span>${m.title}</span><i></i></button>`).join('')
    + '<button type="button" data-i="end"><b>Next</b><span>Count the cost</span></button>';

  let mode = 'menu';
  let filmT = 0, filmPaused = false;
  let current = null;
  let time = 0, walkStart = 0;

  function show(id, on) { $(id).hidden = !on; }
  // where the visitor was when they left the walk (menu, film, end), so they come back to the same spot
  let savedPose = null;
  function leaveWalk() {
    if (mode === 'walk') {
      if (ui.camView) ui.exitCamView();
      savedPose = { pos: camera.position.clone(), look: camera.getWorldDirection(new THREE.Vector3()).add(camera.position) };
    }
    ui.stopSpot();
    walker.stop(); walker.enabled = true; hotspots.closeCard();
    setWalking(false); ui.resetProjection(W, H);
  }
  function startWalk() {
    if (!bays[0].visited) { bays[0].reveal = 0; bays[0].revealTarget = 0; } // stage 1 still starts bare on the walk
    const p = savedPose || { pos: new THREE.Vector3(...START.pos), look: new THREE.Vector3(...START.look) };
    if (p.pos.x > HALL.maxX - 8 && p.pos.z > 9) { p.pos.x = HALL.maxX - 10; p.look.set(HALL.maxX - 42, 1.9, p.pos.z); } // not straight back into the exit
    camera.position.copy(p.pos).setY(1.65); walker.lookAt(p.look); walker.stop(); walker.enabled = true;
    mode = 'walk'; setWalking(true); walkStart = time;
    show('intro', false); show('end', false); show('hud', true); show('filmbar', false); show('letterbox', false);
    capEl.innerHTML = ''; lastCap = ''; titleEl.hidden = true; lastTitle = '';
    hotspots.setMode('quiz'); hotspots.setBay(null); current = null;
    show('panel', true); ui.enterBay(null);
    $('hotspots').hidden = !ui.markers;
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
      return `<span><b>${m.number}. ${m.title}</b><em>${p.done ? `${p.right}/${p.total} correct` : 'not tried'}</em></span>`;
    }).join('');
    $('btn-back').focus();
  }

  $('btn-walk').addEventListener('click', startWalk);
  $('btn-film').addEventListener('click', startFilm);
  $('btn-back').addEventListener('click', startWalk);
  $('btn-menu').addEventListener('click', () => { leaveWalk(); mode = 'menu'; show('hud', false); show('intro', true); $('btn-walk').focus(); });
  $('btn-film-exit').addEventListener('click', startWalk);
  $('btn-film-pause').addEventListener('click', (e) => { filmPaused = !filmPaused; e.currentTarget.textContent = filmPaused ? 'Play' : 'Pause'; });
  $('film-scrub').addEventListener('input', (e) => { filmT = +e.target.value; });

  // glide to a stage: quicker than walking, ~1.3 s for a hop next door, at most ~4.5 s across the hall
  const glideSecs = (x) => Math.min(4.5, 1.3 + Math.abs(camera.position.x - x) / 42);
  function glideToStage(i) {
    if (ui.camView) ui.exitCamView();
    if (i === 'end') { walker.glideTo([HALL.maxX - 4, 1.65, 12.5], [HALL.maxX, 2, 12.5], glideSecs(HALL.maxX - 4)); return; }
    const o = bays[i].origin;
    walker.glideTo([o.x, 1.65, 5.5], [o.x, 2.4, -10], glideSecs(o.x));
  }
  $('stations').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    glideToStage(b.dataset.i === 'end' ? 'end' : +b.dataset.i);
  });
  window.addEventListener('keydown', (e) => {
    if (mode !== 'walk' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input,textarea,select,.hs-card')) return;
    const n = +e.key;
    if (n >= 1 && n <= Math.min(9, bays.length)) { e.preventDefault(); glideToStage(n - 1); }
  });

  function updatePanelScore() { ui?.updateScore(current); }

  function enterBay(b) {
    current = b;
    hotspots.setBay(b);
    ui.enterBay(b, b ? uiHosts[b.index] : null);
    if (!b) return;
    if (!b.visited) { b.visited = true; b.enteredAt = time; setTimeout(() => { if (current === b && b.revealTarget === 0) b.revealTarget = 1; }, 1200); }
    updatePanelScore();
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
  if (!RENDER && params.get('mode') === 'film') startFilm(); // deep link from The Displacement Machine site: open straight into the film
  window.__app = { bays, timeline, walker, startFilm, startWalk, camera, ui, hotspots, regs, glideToStage, setFilmTime: (t) => { filmT = t; } };

  function loop() {
    const dt = Math.min(0.05, clock.getDelta());
    time += dt;
    if (mode === 'film') {
      if (!filmPaused) filmT += dt;
      if (filmT >= timeline.duration) { showEnd(); }
      else {
        filmFrame(filmT, dt);
        $('film-scrub').value = filmT.toFixed(1);
        $('film-scrub').style.setProperty('--p', `${(filmT / timeline.duration) * 100}%`);
        $('film-time').textContent = `${Math.floor(filmT / 60)}:${String(Math.floor(filmT % 60)).padStart(2, '0')}`;
      }
    } else {
      if (mode === 'walk') walker.update(dt);
      else { // menu / end: a slow drift in front of stage 1 with its wall lit, framed to the right of the start board
        const o = bays[0].origin;
        if (!bays[0].visited) bays[0].revealTarget = 1;
        camera.position.set(o.x - 3.2 + Math.sin(time * 0.05) * 0.6, 1.8, 9.2);
        camera.lookAt(o.x + 2.6, 2.7, -8);
      }
      const b = mode === 'walk' ? bayAt(camera.position, bays) : null;
      if (mode === 'walk' && b !== current) enterBay(b);
      if (mode === 'walk' && camera.position.x > HALL.maxX - 6 && camera.position.z > 9) showEnd();
      bays.forEach((x) => {
        // the fader drives the stage directly while dragged; the buttons and the auto-reveal take ~2.4 s
        const sp = dt / (x.revealFast ? 0.3 : 2.4);
        x.reveal += Math.max(-sp, Math.min(sp, x.revealTarget - x.reveal));
      });
      const ai = current ? current.index : -1;
      let occ = [];
      if (mode === 'walk') occ = ui.frame(dt, time - walkStart, W, H);
      updateStations(time, dt, 'walk', ai, bays.map((x) => time - x.enteredAt));
      engine.render(time);
      hotspots.update(W, H, mode === 'walk' && ui.markers, 0, occ);
    }
    requestAnimationFrame(loop);
  }
  loop();
}

boot().catch((e) => { console.error(e); const l = document.getElementById('loading'); if (l) l.textContent = 'The studio could not start: ' + e.message; });
