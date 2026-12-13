// Walkthrough UI: the stage monitor (transform fader, element switches, station controls, quiz, power meter),
// the director's monitor (camera view), "spot it" rounds, viewfinder HUD and the off-centre projection that keeps
// the picture centred in the space the UI leaves free.
import * as THREE from 'three';
import { KINDS } from './hotspots.js';

const $ = (id) => document.getElementById(id);
const reduceMQ = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const phoneMQ = window.matchMedia?.('(max-width: 760px)');

// set while the walkthrough is running; the per-stage overrides below are inert in the film and in render mode
const G = { walk: false };
export function setWalking(on) { G.walk = on; document.body.classList.toggle('walking', on); }

// ---------------------------------------------------------------------------------------------------------------
// Per-stage registry, set up before a station's create(): it wraps the kit factories so the UI can find the stage's
// LED volumes, cinema camera and light fixtures, and gives stations a small API on ctx.ui:
//   ctx.ui.controls                       (unchanged) a div for station-specific buttons / sliders
//   ctx.ui.addLayer({ id, label, kind, objects, set, on })
//                                         adds a switch to "Switch elements". kind: 'ai' | 'virtual' | 'physical' | 'fx' | ...
//                                         objects are hidden (layer 31) when switched off, and/or set(on) is called.
//                                         Returns isOn() so the station can read the switch in update().
//   ctx.ui.isOn(id)                       state of a layer switch (built-ins: 'wall', 'lights', 'particles'); always true outside the walkthrough
//   ctx.ui.power = { kw, note }           write a number to kw to drive the power meter for this stage yourself (null: built-in estimate)
// ---------------------------------------------------------------------------------------------------------------
export function prepareStageCtx(ctx) {
  const reg = { cams: [], fixtures: [], vols: [], layers: [], lights: [], particles: [], on: { wall: true, lights: true, particles: true }, power: { kw: null, note: null }, applied: false };
  const k = ctx.kit;
  const wrap = (name, fn) => {
    if (typeof k[name] !== 'function') return;
    const orig = k[name];
    k[name] = (...a) => { const g = orig(...a); try { fn(g); } catch (e) { /* registry is best effort */ } return g; };
  };
  wrap('makeCinemaCamera', (g) => reg.cams.push(g));
  const fixture = (g) => {
    const set = g.userData && g.userData.setOn;
    if (typeof set !== 'function') return;
    const f = { g, set, last: 1 };
    g.userData.setOn = (v) => { f.last = v; set(reg.on.lights || !G.walk ? v : 0); };
    reg.fixtures.push(f);
  };
  wrap('makeLightPanel', fixture); wrap('makeFresnel', fixture);
  wrap('makeLEDVolume', (v) => reg.vols.push(v));
  ctx.ui = ctx.ui || {};
  Object.assign(ctx.ui, {
    addLayer({ id, label, kind = 'other', objects = [], set = null, on = true } = {}) {
      const layer = { id: id || `layer${reg.layers.length}`, label: label || id, kind, objects, set, on };
      reg.layers.push(layer);
      return () => layer.on || !G.walk;
    },
    isOn(id) {
      if (!G.walk) return true;
      if (id in reg.on) return reg.on[id];
      const l = reg.layers.find((x) => x.id === id); return l ? l.on : true;
    },
    power: reg.power,
  });
  return reg;
}

// after create(): find the stage's own lights and particle systems
export function collectStage(bay, reg) {
  const spills = new Set(reg.vols.map((v) => v.spill));
  bay.group.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && !spills.has(o)) reg.lights.push({ l: o, i: o.intensity }); });
  for (const root of [bay.group, ...reg.vols.map((v) => v.world)]) {
    root.traverse((o) => { if (o.isPoints || (o.isLineSegments && o.material && o.material.isShaderMaterial)) reg.particles.push(o); });
  }
}

const setLayer = (objs, on) => objs.forEach((o) => o.traverse?.((c) => { if (on) c.layers.enable(0); else c.layers.set(31); }));

// called around each station update(); overrides apply only in the walkthrough
export function preUpdate(reg) {
  if (!reg) return;
  for (const x of reg.lights) if (x.zeroed) { x.l.intensity = x.i; x.zeroed = false; }
  const want = G.walk;
  if (reg.applied && !want) { setLayer(reg.particles, true); reg.layers.forEach((l) => { setLayer(l.objects, true); l.set?.(true); }); reg.fixtures.forEach((f) => f.set(f.last)); reg.applied = false; }
}
export function postUpdate(reg) {
  if (!reg || !G.walk) return;
  if (!reg.applied) { // re-apply switches after the film or the menu
    setLayer(reg.particles, reg.on.particles);
    reg.layers.forEach((l) => { setLayer(l.objects, l.on); l.set?.(l.on); });
    reg.fixtures.forEach((f) => f.set(reg.on.lights ? f.last : 0));
    reg.applied = true;
  }
  if (!reg.on.lights) for (const x of reg.lights) { x.i = x.l.intensity; x.l.intensity = 0; x.zeroed = true; }
  if (!reg.on.wall) for (const v of reg.vols) { v.reveal = 0; v.material.uniforms.uReveal.value = 0; if (v.spill) v.spill.intensity = 0; }
}

// ---------------------------------------------------------------------------------------------------------------
// rough on-stage power model (kW) for the meter; emission factors match stations/led-lighting.js
// kg CO2 per kWh: GB grid 2024 average (NESO, 125 g), the same through a battery at an assumed 90 % round trip, and a
// generator assumed to burn 0.3 L of diesel per kWh at 2.69 kg CO2 per litre (US EPA)
const FACTORS = { grid: 0.125, battery: 0.139, diesel: 0.81 };
const WALL_KW = 30;      // assumption for the model: a large LED volume at full output (not a measured figure)
const RENDER_KW = 4;     // render nodes, media servers, tracking, processors while the wall is live
const IDLE_KW = 0.8;     // processors and tracking with the wall dark
const COOL = 1 / 3;      // air-conditioning: about 1 kW of electricity removes 3 kW of heat (as in stations/led-lighting.js)
const METER_MAX_KG = 400; // full scale of the meter, kg CO2e per 10-hour day

const pad2 = (n) => String(Math.floor(n)).padStart(2, '0');
export const timecode = (t, fps = 25) => `${pad2(t / 3600)}:${pad2((t / 60) % 60)}:${pad2(t % 60)}:${pad2((t % 1) * fps)}`;

export function createUI({ camera, walker, hotspots, bays, metas, regs, baseFov }) {
  const panel = $('panel'), wipe = $('wipe'), toastEl = $('toast'), banner = $('spot-banner');
  let current = null, source = 'grid', score = 0;
  let camView = null; // { back: {pos, look}, bay }
  let fovTarget = baseFov, fov = baseFov;
  const off = { L: 0, R: 0, T: 0, B: 0 };
  let occluders = [], occTick = 0;
  let dragging = false;

  // range inputs show their fill via --p
  const fill = (el) => { const min = +el.min || 0, max = +el.max || 100; el.style.setProperty('--p', `${((+el.value - min) / (max - min || 1)) * 100}%`); };
  document.addEventListener('input', (e) => { if (e.target.matches?.('input[type="range"]')) fill(e.target); }, true);
  const fillAll = (root) => root.querySelectorAll('input[type="range"]').forEach(fill);

  // ---------- toast ----------
  let toastTimer = 0;
  function toast(html, cls = '', ms = 3200) {
    toastEl.innerHTML = html; toastEl.className = `toast show ${cls}`;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.className = 'toast'; }, ms);
  }

  function addScore(n) {
    score += n; $('score-n').textContent = score;
    const s = $('score'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump');
  }

  // ---------- transform fader ----------
  wipe.addEventListener('pointerdown', () => { dragging = true; });
  window.addEventListener('pointerup', () => { dragging = false; });
  wipe.addEventListener('input', () => { if (!current) return; current.revealTarget = +wipe.value / 100; current.revealFast = true; syncEnds(); });
  wipe.addEventListener('change', () => { dragging = false; });
  $('btn-bare').addEventListener('click', () => { if (current) { current.revealTarget = 0; current.revealFast = false; syncEnds(); } });
  $('btn-world').addEventListener('click', () => { if (current) { current.revealTarget = 1; current.revealFast = false; syncEnds(); } });
  function syncEnds() {
    const t = current ? current.revealTarget : 0;
    $('btn-bare').setAttribute('aria-pressed', String(t < 0.01)); $('btn-world').setAttribute('aria-pressed', String(t > 0.99));
  }

  // ---------- element switches ----------
  const layersEl = $('layers');
  function key(label, sub, pressed, onClick, cls = '') {
    const b = document.createElement('button'); b.type = 'button'; b.className = `key ${cls}`;
    b.innerHTML = `${label}${sub ? `<small>${sub}</small>` : ''}`;
    if (pressed !== null) b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', () => onClick(b));
    return b;
  }
  function buildLayers(b) {
    layersEl.replaceChildren();
    const reg = regs[b.index];
    const toggle = (id, label, sub) => key(label, sub, reg.on[id], (el) => {
      reg.on[id] = !reg.on[id]; el.setAttribute('aria-pressed', String(reg.on[id])); reg.applied = false;
      if (id === 'wall' && !reg.on.wall && b.revealTarget > 0) toast('<b>Wall off</b>Everything still standing is real: props, floor, people, lights.', '', 3600);
    });
    if (reg.vols.length) layersEl.append(toggle('wall', 'LED wall', 'The virtual world'));
    if (reg.fixtures.length || reg.lights.length) layersEl.append(toggle('lights', 'Stage lights', 'Practical fixtures'));
    if (reg.particles.length) layersEl.append(toggle('particles', 'Particles & FX', 'Snow, rain, dust'));
    reg.layers.forEach((l) => layersEl.append(key(l.label, l.kind === 'ai' ? 'Made with AI' : l.kind === 'virtual' ? 'On the wall' : l.kind === 'physical' ? 'On the floor' : '', l.on, (el) => {
      l.on = !l.on; el.setAttribute('aria-pressed', String(l.on)); reg.applied = false;
    })));
    layersEl.append(key('Director’s monitor', 'See the shot through the tracked camera', null, () => toggleCamView(), 'action'));
  }

  // ---------- camera view (director's monitor) ----------
  const tmpV = new THREE.Vector3();
  function camPose(b) {
    const reg = regs[b.index];
    const cam = reg.cams[0];
    if (cam) {
      cam.updateWorldMatrix(true, false);
      const pos = cam.localToWorld(new THREE.Vector3(0, 1.47, -0.66));
      const ahead = cam.localToWorld(new THREE.Vector3(0, 1.47, -10.66));
      // aim at the middle of the wall rather than dead level
      ahead.y += 1.2;
      return { pos, look: ahead };
    }
    return { pos: b.origin.clone().add(new THREE.Vector3(0, 1.5, 7)), look: b.origin.clone().add(new THREE.Vector3(0, 2.6, -10)) };
  }
  function toggleCamView(force) {
    const on = force ?? !camView;
    if (on && !camView && current) {
      const b = current;
      const back = { pos: camera.position.clone().setY(1.65), look: camera.getWorldDirection(tmpV).clone().multiplyScalar(5).add(camera.position) };
      const p = camPose(b);
      camView = { back, bay: b };
      walker.enabled = false;
      walker.glideTo([p.pos.x, p.pos.y, p.pos.z], [p.look.x, p.look.y, p.look.z], reduceMQ?.matches ? 0.35 : 1.3);
      fovTarget = 30;
      $('camview').hidden = false;
      if (b.revealTarget < 1) { b.revealTarget = 1; b.revealFast = false; syncEnds(); }
    } else if (!on && camView) {
      const { back } = camView;
      camView = null;
      fovTarget = baseFov;
      $('camview').hidden = true;
      walker.glideTo([back.pos.x, 1.65, back.pos.z], [back.look.x, back.look.y, back.look.z], reduceMQ?.matches ? 0.3 : 0.9, { onDone: () => { walker.enabled = true; } });
    }
  }
  $('btn-cam-exit').addEventListener('click', () => toggleCamView(false));

  // ---------- quiz: identify / spot it ----------
  let spot = null; // { queue: [kind...], i, tries, right }
  const qId = $('q-identify'), qSpot = $('q-spot');
  function setQuizMode(m) {
    qId.setAttribute('aria-pressed', String(m === 'identify')); qSpot.setAttribute('aria-pressed', String(m === 'spot'));
    if (m === 'spot') startSpot(); else stopSpot();
  }
  qId.addEventListener('click', () => setQuizMode('identify'));
  qSpot.addEventListener('click', () => setQuizMode('spot'));
  function spotPrompt() {
    const k = spot.queue[spot.i];
    banner.innerHTML = `Spot it ${spot.i + 1}/${spot.queue.length}: find something ${k === 'physical' ? 'real on the stage floor' : k === 'virtual' ? 'that is only on the LED wall' : k === 'ai' ? 'that would be made with AI' : 'that is stage technology'}<small>Tap a marker. First try scores a point.</small>`;
    banner.hidden = false;
    $('quiz-hint').textContent = 'Find the marker that matches the yellow prompt. Wrong guesses tell you what you picked.';
  }
  function startSpot() {
    if (!current) return;
    const kinds = [...new Set((current.meta.hotspots || []).map((h) => h.kind))].filter((k) => KINDS[k]);
    if (!kinds.length) { toast('<b>No markers</b>This stage has nothing to spot yet.'); setQuizMode('identify'); return; }
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    spot = { queue: kinds.slice(0, 3), i: 0, tries: 0, right: 0 };
    if (!identifyOn()) setMarkers(true);
    hotspots.setPicker((h, it) => {
      const want = spot.queue[spot.i];
      it.el.classList.add('is-picked');
      if (h.kind === want) {
        if (spot.tries === 0) { spot.right++; addScore(1); }
        toast(`<b>Yes${spot.tries === 0 ? ' · +1' : ''}</b>${h.label}. ${h.text}`, 'ok', 5200);
        spot.i++; spot.tries = 0;
        if (spot.i >= spot.queue.length) {
          const r = spot.right, n = spot.queue.length;
          setTimeout(() => { if (!spot) return; banner.innerHTML = `Round complete: ${r}/${n} first time<small>Pick “Spot it” again for a new round.</small>`; setTimeout(() => setQuizMode('identify'), 2600); }, 600);
        } else spotPrompt();
      } else {
        spot.tries++;
        toast(`<b>Not that one</b>${h.label} is ${KINDS[h.kind]?.short.toLowerCase() || h.kind}. Try another marker.`, 'no', 3600);
      }
    });
    spotPrompt();
  }
  function stopSpot() {
    spot = null; hotspots.setPicker(null); banner.hidden = true;
    document.querySelectorAll('.hs.is-picked').forEach((e) => e.classList.remove('is-picked'));
    $('quiz-hint').textContent = 'Tap a numbered marker in the scene and say what it is. Keys 1–4 answer.';
  }

  // markers on/off (top bar)
  let markers = true;
  const identifyOn = () => markers;
  function setMarkers(on) {
    markers = on; const b = $('btn-identify');
    b.setAttribute('aria-pressed', String(on)); b.innerHTML = `Markers: <b>${on ? 'on' : 'off'}</b>`;
    $('hotspots').hidden = !on; hotspots.closeCard();
    if (!on && spot) setQuizMode('identify');
  }
  $('btn-identify').addEventListener('click', () => setMarkers(!markers));

  // power source
  document.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => {
    source = b.dataset.src;
    document.querySelectorAll('[data-src]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (source === 'diesel') toast('<b>Diesel</b>For comparison only: a sound stage runs on house power, and generators stay outside on location. In this model diesel emits about six times the CO₂ per kWh of the 2024 GB grid.', 'no', 4200);
  }));

  // collapse / expand (bottom sheet on phones)
  const collapseBtn = $('btn-collapse');
  function setCollapsed(c) {
    panel.classList.toggle('collapsed', c);
    collapseBtn.setAttribute('aria-expanded', String(!c));
    $('collapse-t').textContent = c ? (phoneMQ?.matches ? 'More: switches, quiz, power' : 'Show controls') : (phoneMQ?.matches ? 'Less' : 'Hide controls');
  }
  collapseBtn.addEventListener('click', () => setCollapsed(!panel.classList.contains('collapsed')));
  setCollapsed(!!phoneMQ?.matches);

  // ---------- stage in / out ----------
  function enterBay(b, uiHost) {
    if (camView) toggleCamView(false);
    if (spot) setQuizMode('identify');
    current = b;
    document.querySelectorAll('#stations button').forEach((x) => x.setAttribute('aria-current', String(x.dataset.i == (b ? b.index : -1))));
    panel.classList.toggle('no-bay', !b);
    panel.querySelectorAll('.mod, .prose').forEach((el) => { el.hidden = !b && !el.classList.contains('prose'); });
    if (!b) {
      $('p-eyebrow').textContent = 'Corridor';
      $('p-title').textContent = 'Studio floor'; $('p-sub').textContent = 'Walk into a stage, or pick one from the strip.';
      $('p-summary').textContent = 'Every stage starts bare. Inside, drag the fader to bring up the virtual world, switch parts of the set on and off, and identify what is real.';
      $('slug').innerHTML = 'Corridor';
      $('mod-sources').hidden = true;
      return;
    }
    const m = b.meta;
    b.takes = (b.takes || 0) + 1;
    $('p-eyebrow').textContent = `Stage ${m.number} of ${metas.length}`;
    $('p-title').textContent = m.title; $('p-sub').textContent = m.subtitle || '';
    $('p-summary').textContent = m.summary || '';
    $('p-benefits').innerHTML = (m.benefits || []).map((x) => `<li>${x}</li>`).join('');
    $('p-tools').innerHTML = (m.tools || []).map((x) => `<li>${x}</li>`).join('');
    $('p-sources').innerHTML = (m.sources || []).map((x) => `<li>${x}</li>`).join('');
    $('mod-sources').hidden = !(m.sources && m.sources.length);
    $('p-controls').replaceChildren(uiHost);
    $('slug').innerHTML = `<b>Stage ${m.number}</b>${m.title}`;
    buildLayers(b);
    fillAll(panel);
    syncEnds();
    const note = regs[b.index].power.note;
    $('pw-note').textContent = note || 'A rough model, not a measurement: about 30 kW for the LED wall at full output, plus render computers, lights and the air-conditioning to remove their heat. Preparation days, AI, cloud rendering and making the hardware are extra: stage 6 follows them.';
  }

  function updateScore(b) {
    if (!b) return;
    const p = hotspots.progress(b.meta);
    if (b === current) $('p-score').textContent = p.total ? `${p.done}/${p.total} · ${p.right} right` : '';
    const btn = document.querySelector(`#stations [data-i="${b.index}"]`);
    if (btn) {
      btn.style.setProperty('--done', `${p.total ? (p.done / p.total) * 100 : 0}%`);
      btn.setAttribute('aria-label', `Stage ${b.meta.number}: ${b.meta.title}${p.total ? `, ${p.done} of ${p.total} identified` : ''}`);
    }
  }

  // ---------- per frame ----------
  let lastKw = -1, lastTarget = -1;
  function powerFrame() {
    if (!current) return;
    const reg = regs[current.index];
    let kw;
    if (typeof reg.power.kw === 'number') kw = reg.power.kw;
    else {
      const wall = reg.vols.length ? reg.vols.reduce((a, v) => a + v.reveal * (v.material.uniforms.uBright?.value ?? 1), 0) / reg.vols.length : 0;
      const live = reg.on.wall ? wall : 0;
      const lights = reg.on.lights ? Math.max(1.5, 0.45 * (reg.fixtures.length + reg.lights.length)) : 0;
      kw = (WALL_KW * live + (live > 0.02 ? RENDER_KW : IDLE_KW) + lights) * (1 + COOL); // the stage must remove that heat
    }
    if (Math.abs(kw - lastKw) < 0.05) return;
    lastKw = kw;
    const kg = kw * 10 * FACTORS[source];
    $('pw-kw').textContent = `${kw.toFixed(kw < 10 ? 1 : 0)} kW`;
    $('pw-co2').textContent = `≈ ${kg < 10 ? kg.toFixed(1) : Math.round(kg)} kg`;
    $('pw-bar').style.width = `${Math.min(100, kg / METER_MAX_KG * 100)}%`;
  }
  // re-evaluate after a source change too
  document.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => { lastKw = -1; }));

  function applyProjection(dt, W, H) {
    const phone = !!phoneMQ?.matches;
    const t = { L: 0, R: 0, T: 0, B: 0 };
    if (G.walk) {
      const top = document.querySelector('.topbar')?.offsetHeight || 0;
      if (phone) {
        t.T = top + ($('stations').offsetHeight || 0);
        t.B = panel.hidden ? 0 : panel.offsetHeight;
        document.documentElement.style.setProperty('--sheet-h', `${t.B}px`);
      } else {
        t.T = top; t.B = 60;
        t.R = panel.hidden ? 0 : panel.offsetWidth + 20;
      }
    }
    const k = 1 - Math.exp(-dt * 6);
    for (const s of ['L', 'R', 'T', 'B']) off[s] += (t[s] - off[s]) * k;
    fov += (fovTarget - fov) * (1 - Math.exp(-dt * 4));
    const dx = off.R - off.L, dy = off.B - off.T;
    const fw = W + Math.abs(dx), fh = H + Math.abs(dy);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * fh / H));
    camera.aspect = fw / fh;
    camera.setViewOffset(fw, fh, dx > 0 ? dx : 0, dy > 0 ? dy : 0, W, H);
  }

  function resetProjection(W, H) {
    off.L = off.R = off.T = off.B = 0; fov = fovTarget = baseFov;
    camera.clearViewOffset(); camera.fov = baseFov; camera.aspect = W / H; camera.updateProjectionMatrix();
    if (camView) { camView = null; $('camview').hidden = true; walker.enabled = true; }
  }

  function frame(dt, time, W, H) { // eslint-disable-line no-unused-vars
    applyProjection(dt, W, H);
    // markers under the UI are hidden (so the visible ones can always be tapped)
    if (++occTick % 4 === 0 || !occluders.length) {
      occluders = [...document.querySelectorAll('[data-occlude]')].filter((e) => e.offsetParent !== null || e.classList.contains('hs-card') && !e.hidden).map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
    }
    // fader follows the live transform unless the student is dragging it
    if (current && !dragging) {
      const v = Math.round(current.reveal * 100);
      if (+wipe.value !== v) { wipe.value = v; fill(wipe); }
    }
    if (current) { const t = current.revealTarget; if (t !== lastTarget) { lastTarget = t; syncEnds(); } }
    $('wipe-out').textContent = `${current ? Math.round(current.reveal * 100) : 0}%`;
    powerFrame();
    if (camView && current !== camView.bay) toggleCamView(false);
    return occluders;
  }

  window.addEventListener('keydown', (e) => {
    if (!G.walk || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input,textarea,select,.hs-card')) return;
    if ((e.key === 'c' || e.key === 'C') && current) { e.preventDefault(); toggleCamView(); }
    if (e.key === 'Escape' && camView) { e.preventDefault(); toggleCamView(false); }
  });

  return {
    enterBay, updateScore, frame, resetProjection, toast, addScore, setMarkers,
    get markers() { return markers; },
    get camView() { return !!camView; },
    exitCamView: () => toggleCamView(false),
    stopSpot: () => { if (spot) setQuizMode('identify'); },
  };
}
