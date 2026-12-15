// Stage 6 · The Displaced Shoot: where the energy, water and materials behind VP and AI tools actually land.
// The LED volume dissolves from a generated film backdrop into a hyperscale data hall, out to its cooling plant and
// substation, then to a globe of the places the footprint is displaced to. A footprint ledger (UI + in-world screens)
// turns the production's digital tools into kWh, litres and kgCO2e under different grids.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadPBR, loadHDR, loadGLTF, loadTexture } from '../js/assets.js';

// ---------------------------------------------------------------- figures
// Every figure below is from a named source (listed in meta.sources and shown in the stage panel). Where the ledger
// needs a number no source gives (LED wall load, render-node draw), it is marked as an assumption for the exercise.
// Grid carbon intensity, gCO2(e)/kWh, annual averages:
export const GRIDS = [
  { id: 'norway', name: 'Norway', kind: 'hydro', g: 30 },          // Electricity Maps, Grid in review 2025: Norway 2024 ≈ 30 (production-based)
  { id: 'uk', name: 'Great Britain', kind: 'wind, gas, nuclear', g: 125 }, // NESO, Britain's Electricity Explained: 2024 Review
  { id: 'ireland', name: 'Ireland', kind: 'gas, wind', g: 224 },   // EPA Ireland: power generation 2024
  { id: 'coal', name: 'Poland', kind: 'mostly coal', g: 662 },     // Ember, via Statista: Poland 2023
];
// PUE: Google fleet average 2025 (1.09) and the industry average from the Uptime Institute 2025 survey (1.54), both as given
// on datacenters.google/efficiency. Applied only to tools whose figure is IT energy alone (total: false).
const PUE = [1.09, 1.54, 1.54];
// Per-unit energy [low, central, high] in kWh. 'cloud' tools run in a data centre (PUE applied unless the source figure
// already includes data-centre overhead: total: true), 'studio' tools run on the stage's own grid.
export const TOOLS = [
  { id: 'img', label: 'AI crowd and backdrop images', unit: 'images', min: 0, max: 2000, step: 50, def: 500, where: 'cloud', kwh: [0.00145, 0.0029, 0.0058],
    note: 'About 2.9 kWh per 1,000 generated images, the average measured by Luccioni, Jernite & Strubell (2024). Low and high are half and double that (our spread).' },
  { id: 'vid', label: 'AI video generated', unit: 's', min: 0, max: 120, step: 5, def: 30, where: 'cloud', total: true, kwh: [0.095, 0.19, 0.38],
    note: 'About 3.4 MJ (0.94 kWh) for one 5-second clip from an open video model, cooling and other overhead included (MIT Technology Review, May 2025), so ≈0.19 kWh per second. Low and high are half and double. No PUE is added.' },
  { id: 'txt', label: 'Chatbot questions (scripts, schedules)', unit: 'questions', min: 0, max: 5000, step: 100, def: 1000, where: 'cloud', total: true, kwh: [0.00024, 0.0003, 0.003],
    note: 'From 0.24 Wh, a median Gemini text prompt with data-centre overhead included (Google 2025, a company self-report), through about 0.3 Wh, an estimate for a GPT-4o query (Epoch AI 2025), up to ≈3 Wh, the older estimate quoted by de Vries (2023). No PUE is added.' },
  { id: 'led', label: 'LED volume shoot days (8 h)', unit: 'days', min: 0, max: 20, step: 1, def: 1, where: 'studio', kwh: [136, 272, 544],
    note: 'Assumption for this exercise, not a measured figure: a large LED wall drawing about 30 kW at full output plus 4 kW for its render computers and processors, so about 270 kWh in an 8-hour day (the same assumption as the power meter). Low and high are half and double. Not included: the air-conditioning a closed stage needs to remove the wall\'s heat, which stage five counts at about a third more. Ask a stage for its metered figure, cooling included.' },
  { id: 'prep', extra: true, label: 'LED stage prep days (pre-light, content build)', unit: 'days', min: 0, max: 60, step: 1, def: 0, where: 'studio', kwh: [105, 210, 420],
    note: 'Assumption for this exercise, not a measured figure: a day of pre-light, colour calibration and standby with the wall and its computers at about half load (≈136 kWh), four GPU workstations building the virtual scenes (≈22 kWh) and the cooling for both (≈53 kWh). Low and high are half and double. Wall content is built and tested over weeks before the shoot: in the Filmakademie Baden-Württemberg\'s 2022 LED-wall production, pre- and post-production used about two-thirds of the energy and the wall itself about a fifth (checked via search excerpt).' },
  { id: 'rnd', label: 'Cloud render farm', unit: 'GPU node-hours', min: 0, max: 2000, step: 25, def: 200, where: 'cloud', kwh: [0.4, 0.7, 1.5],
    note: 'Assumption for this exercise: a busy GPU render node drawing 0.4 to 1.5 kW. Check the rating of the machines you hire.' },
];
const HOME_KWH_DAY = 2500 / 365; // Ofgem typical medium household electricity use from 1 July 2026: 2,500 kWh a year

export function ledger(values, studioId, dcId) {
  const st = GRIDS.find((g) => g.id === studioId) || GRIDS[1];
  const dc = GRIDS.find((g) => g.id === dcId) || GRIDS[2];
  const rows = TOOLS.map((t) => {
    const n = values[t.id] ?? t.def;
    const grid = t.where === 'cloud' ? dc : st;
    const e = [0, 1, 2].map((k) => n * t.kwh[k] * (t.where === 'cloud' && !t.total ? PUE[k] : 1));
    return { t, n, kwh: e, co2: e.map((x) => x * grid.g / 1000) };
  });
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const tot = {
    kwh: [0, 1, 2].map((k) => sum((r) => r.kwh[k])),
    co2: [0, 1, 2].map((k) => sum((r) => r.co2[k])),
  };
  tot.homeDays = tot.kwh[1] / HOME_KWH_DAY;
  return { rows, tot, st, dc };
}

const fmt = (x) => (x >= 100 ? Math.round(x).toLocaleString('en-GB') : x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x.toFixed(3));

// in-film ledger: the default production, with the data-centre grid stepping through locations at one beat
const FILM_GRID_STEPS = [[0, 'ireland'], [24.8, 'norway'], [26.4, 'uk'], [27.8, 'ireland'], [29.2, 'coal']];
// locations on the wall over the film segment (seconds from the segment start)
const LOCS = ['backdrop', 'hall', 'plant', 'globe'];
const FILM_LOC = [[0, 0], [6.5, 1], [15.1, 2], [30.4, 3]];

export const meta = {
  id: 'ai-impacts', number: 6,
  title: 'The Displaced Shoot',
  subtitle: 'Where the power, water and minerals go',
  summary: 'The LED wall and the AI tools do not remove a film\'s footprint. They move it into data centres, onto power grids, into cooling water, mines and e-waste. Follow it out of the stage, then use the footprint ledger to estimate this production\'s use and change where the computing runs.',
  benefits: [
    'Where you compute matters: the same job emits about 20 times more CO₂ on Poland\'s coal-heavy grid (662 g/kWh) than on Norway\'s hydro grid (about 30 g/kWh).',
    'Generating images costs far more energy than classifying text or images: about 2.9 kWh per 1,000 generated images on average (Luccioni et al. 2024). Generate fewer, better-chosen takes.',
    'Data centres used about 485 TWh in 2025, 17% more than in 2024. The IEA projects about 950 TWh by 2030, around 3% of the world\'s electricity.',
    'Keeping hardware longer and recycling it properly matters: the world produced 62 million tonnes of e-waste in 2022, and only 22.3% was documented as collected and recycled.',
  ],
  tools: ['LED volume', 'On-set render nodes', 'AI image generation (crowds, backdrops)', 'AI video generation', 'Chatbot questions', 'Cloud render farm'],
  sources: [
    'IEA (2026) Key Questions on Energy and AI, executive summary (16 April): data centres ≈485 TWh in 2025 (+17% on 2024), ≈950 TWh in 2030 (≈3% of global electricity). iea.org/reports/key-questions-on-energy-and-ai',
    'Luccioni, Jernite & Strubell (2024, preprint 2023) Power Hungry Processing: Watts Driving the Cost of AI Deployment? ACM FAccT. Image generation ≈2.9 kWh per 1,000 inferences. arxiv.org/abs/2311.16863',
    'O\'Donnell & Crownhart (20 May 2025) We did the math on AI\'s energy footprint. Here\'s the story you haven\'t heard. MIT Technology Review: ≈3.4 MJ for a 5-second clip from an open video model, counting cooling and other overhead. technologyreview.com',
    'You (7 Feb 2025) How much energy does ChatGPT use? Epoch AI, Gradient Updates: roughly 0.3 Wh for a typical GPT-4o query (an estimate). epoch.ai',
    'Elsworth et al. (Google, Aug 2025) Measuring the environmental impact of delivering AI at Google scale: median Gemini text prompt 0.24 Wh including data-centre overhead (0.10 Wh active chips only). A company self-report. arxiv.org/abs/2508.15734',
    'de Vries (2023) The growing energy footprint of artificial intelligence. Joule 7(10): about 3 Wh per LLM interaction (estimate quoted from Alphabet).',
    'Li, Yang, Islam & Ren (2023) Making AI Less "Thirsty", accepted by Communications of the ACM. Training GPT-3 in Microsoft\'s US data centres could use 5.4 million litres of water in total, including ≈700,000 L evaporated on site (estimate). arxiv.org/abs/2304.03271',
    'Google, Data centre efficiency: fleet PUE 1.09 in 2025, and the Uptime Institute 2025 Global Data Center Survey average of 1.54, as quoted there. datacenters.google/efficiency',
    'CSO Ireland (2026) Data Centres Metered Electricity Consumption 2025: 23% of all metered electricity in 2025 (22% in 2024). cso.ie',
    'EPRI (2024) Powering Intelligence: data centres about a quarter of Virginia\'s electricity consumption in 2023. epri.com',
    'Baldé et al. (2024) Global E-waste Monitor 2024, ITU/UNITAR: 62 million tonnes in 2022, 22.3% documented as collected and recycled. itu.int',
    'USGS (2026) Mineral Commodity Summaries, Cobalt: DR Congo ≈73% of world mined cobalt. pubs.usgs.gov',
    'USGS (2026) Mineral Commodity Summaries, Gallium: gallium arsenide and gallium nitride are used to make integrated circuits, which took 73% of US gallium consumption. pubs.usgs.gov',
    'Grid intensity: NESO (2025) Britain\'s Electricity Explained: 2024 Review, 125 g/kWh; EPA Ireland (2026) Ireland\'s Final Greenhouse Gas Emissions 1990–2024, 224 g/kWh in 2024; Electricity Maps, Grid in Review 2025: Norway, about 30 g/kWh in 2024 (production-based); Ember (2024) European Electricity Review, Poland 662 g/kWh in 2023.',
    'Ofgem (2026) Review of typical domestic consumption values, decision: a medium household uses 2,500 kWh of electricity a year, from 1 July 2026. ofgem.gov.uk',
  ],
  walkLimitZ: -2,
  hotspots: [
    { id: 'led-wall', label: 'LED volume', kind: 'tech', pos: [0, 6.3, -9.4], filmT: [1.1, 5.1],
      text: 'The wall, its processors and the render computers at the brain bar run all shoot day. Ask the stage for its metered use; the ledger lets you try different figures.' },
    { id: 'ai-backdrop', label: 'Generated desert backdrop', kind: 'ai', pos: [-4.5, 2.6, -9.6], filmT: [4.0, 6.3],
      text: 'On a real stage a plate like this could come from an image model. On average a generated image takes about 3 Wh in a data centre (Luccioni et al. 2024), so hundreds of variations add up.' },
    { id: 'server-aisle', label: 'Hyperscale data hall', kind: 'virtual', pos: [2.4, 2.4, -9.9], filmT: [7.2, 12.6],
      text: 'Only on the wall: an aisle between rows of GPU servers. This is where the electricity for generated images, video and chatbot answers is used.' },
    { id: 'ledger', label: 'Footprint ledger display', kind: 'physical', pos: [6.3, 2.1, 0.6], filmT: [12.4, 15.0],
      text: 'A real screen on the stage floor. It totals the production\'s digital tools in kWh and kgCO₂e, for the grid you choose.' },
    { id: 'cooling', label: 'Cooling towers and substation', kind: 'virtual', pos: [5.5, 3.2, -9.6], filmT: [18.6, 24.6],
      text: 'Only on the wall. Evaporative cooling towers reject the servers\' heat by evaporating water; the substation feeds the site from the grid.' },
    { id: 'render-nodes', label: 'On-set render nodes', kind: 'tech', pos: [-9.1, 1.9, 0.4], filmT: [37.1, 42.0],
      text: 'Real GPU servers that draw the wall in real time. Their chips carry embodied carbon from mining, fabs and shipping before they are switched on.' },
    { id: 'drives', label: 'Shuttle drives', kind: 'physical', pos: [-4.7, 0.75, 1.1], filmT: [37.6, 42.5],
      text: 'Hard drives carrying the day\'s footage. Every copy kept in the cloud is stored, replicated and cooled for as long as it is kept.' },
  ],
  film: {
    duration: 49,
    shots: [
      { t: 0, pos: [0, 1.75, 8.6], look: [0, 2.6, -8] },
      { t: 3.4, pos: [-1.0, 1.7, 6.6], look: [-0.7, 2.8, -9] },
      { t: 6.8, pos: [0.1, 1.66, 3.9], look: [0.05, 2.2, -10] },
      { t: 10.3, pos: [0.0, 1.6, 0.9], look: [0, 2.0, -10] },
      { t: 13.6, pos: [2.0, 1.7, 3.8], look: [6.2, 1.85, 0.6] },
      { t: 18.1, pos: [1.4, 1.8, 4.6], look: [3.5, 2.6, -6] },
      { t: 21, pos: [0.6, 1.85, 4.2], look: [1.5, 3.4, -10] },
      { t: 24.5, pos: [-2.2, 1.75, 3.2], look: [-3.0, 3.1, -10] },
      { t: 30.4, pos: [-0.6, 1.75, 4.4], look: [-0.5, 3.6, -10] },
      { t: 36.1, pos: [-2.6, 1.7, 3.6], look: [-6.5, 2.2, -4] },
      { t: 40.7, pos: [-4.4, 1.65, 3.6], look: [-8.6, 1.35, -0.4] },
      { t: 49, pos: [-0.4, 1.95, 6.4], look: [0, 3.4, -10] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 1, v: 0 }, { t: 5, v: 1 }],
    captions: [
      { t: 1, d: 5.6, text: 'Stage six follows the power. A desert like this one might come from an AI image model running on a machine somewhere.' },
      { t: 6.8, d: 5.8, text: 'That machine sits in a data centre. Data centres used about 485 TWh in 2025, and the IEA expects about 950 TWh by 2030.' },
      { t: 12.8, d: 5.8, text: 'Each task has its cost: about 0.24–0.3 Wh for a chatbot answer, 3 Wh for an image, around 1 kWh for five seconds of AI video.' },
      { t: 18.8, d: 6, text: 'Almost all of it ends up as heat, often carried off by evaporating water: an estimated 700,000 litres on site to train GPT-3.' },
      { t: 25, d: 5.4, text: 'Where the job runs matters: on Poland\'s coal-heavy grid it emits about 20 times more CO₂ than in Norway.' },
      { t: 30.6, d: 5.8, text: 'And the load lands somewhere: data centres used 23% of Ireland\'s metered electricity in 2025, and about a quarter of Virginia\'s in 2023.' },
      { t: 36.6, d: 5.6, text: 'The hardware needs mined cobalt, copper and gallium, and in 2022 the world produced 62 million tonnes of e-waste.' },
      { t: 42.4, d: 5.8, text: 'The footprint doesn\'t leave the production. It moves to grids, water, mines and e-waste sites far from the set.' },
    ],
  },
};

// ---------------------------------------------------------------- helpers
const FONT = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.redraw = (fn) => { fn(g, w, h); t.needsUpdate = true; };
  return t;
}

// the ledger as a screen graphic (shared by the stage monitor, the brain-bar screen and the data-centre displays)
function drawLedger(c, W, H, L, { title = 'Footprint ledger', hl = null } = {}) {
  const s = W / 1280;
  c.fillStyle = '#07090b'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#f4c430'; c.fillRect(0, 0, 10 * s, H);
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#f4c430'; c.font = `700 ${34 * s}px ${FONT}`; c.fillText(title, 40 * s, 52 * s);
  c.fillStyle = '#9aa29d'; c.font = `500 ${26 * s}px ${FONT}`;
  c.fillText(`Studio grid: ${L.st.name}, ${L.st.g} g/kWh     Data centre grid: ${L.dc.name}, ${L.dc.g} g/kWh`, 40 * s, 88 * s);
  const shownRows = L.rows.filter((r) => !(r.t.extra && !r.n)); // extra lines appear only once used
  const max = Math.max(1, ...shownRows.map((r) => r.co2[1]));
  shownRows.forEach((r, i) => {
    const y = 128 * s + i * 58 * s;
    c.fillStyle = '#eeece4'; c.font = `600 ${27 * s}px ${FONT}`;
    c.fillText(`${r.t.label}`, 40 * s, y + 24 * s);
    c.fillStyle = '#9aa29d'; c.font = `500 ${22 * s}px ${FONT}`;
    c.fillText(`${fmt(r.n)} ${r.t.unit} · ${fmt(r.kwh[1])} kWh`, 40 * s, y + 48 * s);
    const bx = 560 * s, bw = 520 * s;
    c.fillStyle = '#1a1d20'; c.fillRect(bx, y + 14 * s, bw, 24 * s);
    c.fillStyle = r.t.where === 'cloud' ? '#6fc3ff' : '#f4c430';
    c.fillRect(bx, y + 14 * s, Math.max(2, bw * r.co2[1] / max), 24 * s);
    c.fillStyle = '#eeece4'; c.font = `700 ${28 * s}px ${FONT}`; c.textAlign = 'right';
    c.fillText(`${fmt(r.co2[1])} kg`, 1240 * s, y + 36 * s); c.textAlign = 'left';
  });
  const y0 = 128 * s + 6 * 58 * s + 18 * s;
  c.fillStyle = '#2a2d30'; c.fillRect(40 * s, y0 - 6 * s, 1200 * s, 2 * s);
  const big = (x, v, u, sub) => {
    c.fillStyle = '#eeece4'; c.font = `800 ${74 * s}px ${FONT}`; c.fillText(v, x, y0 + 74 * s);
    const w = c.measureText(v).width;
    c.fillStyle = '#f4c430'; c.font = `700 ${30 * s}px ${FONT}`; c.fillText(u, x + w + 8 * s, y0 + 74 * s);
    c.fillStyle = '#9aa29d'; c.font = `500 ${22 * s}px ${FONT}`; c.fillText(sub, x, y0 + 104 * s);
  };
  big(40 * s, fmt(L.tot.kwh[1]), 'kWh', `range ${fmt(L.tot.kwh[0])}–${fmt(L.tot.kwh[2])} · ${fmt(L.tot.homeDays)} days of a UK home`);
  big(640 * s, fmt(L.tot.co2[1]), 'kgCO₂e', `range ${fmt(L.tot.co2[0])}–${fmt(L.tot.co2[2])}`);
  c.fillStyle = '#5d625f'; c.font = `500 ${19 * s}px ${FONT}`;
  c.fillText('Estimates of electricity use only. Making the hardware is not included. Sources are listed in the stage panel.', 40 * s, H - 16 * s);
  if (hl) { c.strokeStyle = '#f4c430'; c.lineWidth = 4 * s; c.strokeRect(2 * s, 2 * s, W - 4 * s, H - 4 * s); }
}

// rack-front material: canvas albedo + an LED emissive map that blinks per server, per instance, from uTime
function rackMaterials(uTime) {
  // a 42U rack front drawn like a photo of a GPU hall: top-of-rack switches with port rows, 4U GPU servers with
  // honeycomb grilles and drive sleds, 1U blanking panels, handles and asset tags. LEDs go to a separate emissive map.
  const U = 42, W = 512, H = 2048, uh = H / U;
  const r = mulberry(5);
  const units = [];
  let u = 0;
  units.push({ u: U - 2, n: 1, type: 'switch' }, { u: U - 3, n: 1, type: 'switch' }, { u: U - 4, n: 1, type: 'patch' });
  while (u < U - 6) {
    const pick = r();
    const n = pick < 0.62 ? 4 : pick < 0.82 ? 2 : 1;
    if (u + n > U - 5) break;
    units.push({ u, n, type: n === 1 ? (r() < 0.6 ? 'blank' : 'pdu') : n === 2 ? 'cpu' : 'gpu', shade: r() });
    u += n;
  }
  const yOf = (x) => H - (x.u + x.n) * uh;
  const front = canvasTex(W, H, (c) => {
    c.fillStyle = '#08090a'; c.fillRect(0, 0, W, H);
    for (const x of units) {
      const y0 = yOf(x) + 2, hh = x.n * uh - 4;
      const g = c.createLinearGradient(0, y0, 0, y0 + hh);
      const base = x.type === 'blank' ? 30 : x.type === 'switch' ? 34 : 24 + (x.shade ?? 0.5) * 8;
      g.addColorStop(0, `rgb(${base + 14},${base + 16},${base + 19})`); g.addColorStop(1, `rgb(${base},${base + 1},${base + 3})`);
      c.fillStyle = g; c.fillRect(22, y0, W - 44, hh);
      c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(22, y0, W - 44, 2);
      if (x.type === 'gpu' || x.type === 'cpu') {
        // honeycomb grille
        const gx0 = 70, gx1 = x.type === 'gpu' ? W - 70 : W * 0.55, gy0 = y0 + 8, gy1 = y0 + hh - 8;
        c.fillStyle = '#050506';
        for (let yy = gy0, row = 0; yy < gy1; yy += 7, row++) for (let xx = gx0 + (row % 2) * 4; xx < gx1; xx += 8) { c.beginPath(); c.arc(xx, yy, 2.6, 0, 6.3); c.fill(); }
        if (x.type === 'cpu') { // 2.5" drive sleds
          for (let k = 0; k < 8; k++) { const dx = W * 0.57 + k * 22; c.fillStyle = '#3a3e43'; c.fillRect(dx, y0 + 6, 18, hh - 12); c.fillStyle = '#141618'; c.fillRect(dx + 3, y0 + 10, 12, hh - 26); }
        } else {
          c.fillStyle = '#c9ced2'; c.fillRect(W / 2 - 40, y0 + hh / 2 - 9, 80, 18); // asset tag
          c.fillStyle = '#2a2e33'; for (let k = 0; k < 9; k++) c.fillRect(W / 2 - 34 + k * 8, y0 + hh / 2 - 6, 3, 12);
        }
        c.fillStyle = '#4a5056'; c.fillRect(30, y0 + 6, 16, hh - 12); c.fillRect(W - 46, y0 + 6, 16, hh - 12); // handles
      } else if (x.type === 'switch') {
        c.fillStyle = '#050607';
        for (let k = 0; k < 32; k++) { const px = 60 + k * 12.5; c.fillRect(px, y0 + 8, 10, 12); c.fillRect(px, y0 + 26, 10, 12); }
        c.fillStyle = '#1d5fb8'; for (let k = 0; k < 18; k++) { c.fillRect(64 + k * 22, y0 + 40, 3, 8); } // fibre boots
      } else if (x.type === 'patch') {
        c.fillStyle = '#d8b02a'; for (let k = 0; k < 24; k++) c.fillRect(60 + k * 16, y0 + 10, 10, 26);
      } else if (x.type === 'pdu') {
        c.fillStyle = '#101214'; for (let k = 0; k < 12; k++) c.fillRect(70 + k * 30, y0 + 12, 18, 22);
      }
    }
    // rails and rack frame
    c.fillStyle = '#1e2124'; c.fillRect(0, 0, 22, H); c.fillRect(W - 22, 0, 22, H);
    c.fillStyle = '#0d0e10'; for (let y = 0; y < H; y += uh / 3) { c.fillRect(8, y + 2, 6, 6); c.fillRect(W - 14, y + 2, 6, 6); }
    c.fillStyle = '#16181a'; c.fillRect(0, 0, W, 18); c.fillRect(0, H - 18, W, 18);
  });
  const leds = canvasTex(W, H, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    for (const x of units) {
      const y0 = yOf(x) + 2, hh = x.n * uh - 4;
      if (x.type === 'gpu' || x.type === 'cpu') {
        c.fillStyle = '#3dff8f'; c.fillRect(W - 62, y0 + 10, 6, 5);
        c.fillStyle = '#5ab8ff'; c.fillRect(W - 62, y0 + 20, 6, 5);
        if (x.type === 'cpu') for (let k = 0; k < 8; k++) { c.fillStyle = k % 3 ? '#3dff8f' : '#5ab8ff'; c.fillRect(W * 0.57 + k * 22 + 6, y0 + hh - 13, 6, 4); }
        else { c.fillStyle = '#ffb23d'; c.fillRect(54, y0 + 10, 5, 5); }
      } else if (x.type === 'switch') {
        for (let k = 0; k < 32; k++) { const px = 60 + k * 12.5; c.fillStyle = k % 5 ? '#3dff8f' : '#ffb23d'; c.fillRect(px + 1, y0 + 4, 4, 3); c.fillRect(px + 5, y0 + 39, 4, 3); }
      } else if (x.type === 'pdu') {
        c.fillStyle = '#ff4a3a'; c.fillRect(W - 90, y0 + 14, 30, 16);
      }
    }
  });
  const m = new THREE.MeshStandardMaterial({ map: front, emissive: 0xffffff, emissiveMap: leds, emissiveIntensity: 3.0, roughness: 0.45, metalness: 0.5 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vInstP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 ip = vec3(0.0);\n#ifdef USE_INSTANCING\nip = instanceMatrix[3].xyz;\n#endif\nvInstP = ip + modelMatrix[3].xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInstP;\nuniform float uTime;')
      .replace('#include <emissivemap_fragment>', `
        #ifdef USE_EMISSIVEMAP
          vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
          vec2 cell = floor(vEmissiveMapUv * vec2(40.0, 126.0));
          float hh = fract(sin(dot(cell + floor(vInstP.xz * 3.1), vec2(12.9898, 78.233))) * 43758.5453);
          float blink = step(0.3, fract(hh * 17.3 + uTime * (0.4 + hh * 3.0)));
          totalEmissiveRadiance *= emissiveColor.rgb * mix(0.15, 1.0, blink);
        #endif`);
  };
  const back = canvasTex(256, 1024, (c, w, h) => {
    c.fillStyle = '#121416'; c.fillRect(0, 0, w, h);
    const r = mulberry(8);
    for (let i = 0; i < 70; i++) { c.strokeStyle = ['#1f6fd1', '#e0b020', '#1b1b1b', '#c33', '#2a8'][Math.floor(r() * 5)]; c.lineWidth = 2 + r() * 3; c.beginPath(); const x = 30 + r() * 190; c.moveTo(x, 0); c.bezierCurveTo(x + r() * 40 - 20, h * 0.3, x + r() * 40 - 20, h * 0.7, x + r() * 30 - 15, h); c.stroke(); }
    c.fillStyle = '#26292c'; c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h);
  });
  const backM = new THREE.MeshStandardMaterial({ map: back, roughness: 0.7, metalness: 0.2 });
  const side = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.5, metalness: 0.3 });
  // BoxGeometry face order: +x, -x, +y, -y, +z (front), -z (back)
  return [side, side, side, side, m, backM];
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// rising vapour plumes, analytic in time
function plumeMaterial(uTime, color = 0xe8e4dc, rise = 22, grow = 1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime, uColor: { value: new THREE.Color(color) }, uScale: { value: 900 * grow }, uRise: { value: rise }, uGrow: { value: grow } },
    vertexShader: `
      attribute vec4 aSeed; // x,z jitter, phase, speed
      uniform float uTime; uniform float uScale; uniform float uRise; uniform float uGrow; varying float vA; varying float vS;
      void main() {
        float ph = fract(aSeed.z + uTime * aSeed.w);
        float up = 1.0 - (1.0 - ph) * (1.0 - ph);   // fast off the fan, slowing as it cools and spreads
        float spread = (0.7 + ph * 5.5) * uGrow;
        vec3 p = position + vec3(aSeed.x * spread + ph * ph * 14.0 * uGrow, up * uRise, aSeed.y * spread - ph * 3.0 * uGrow);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uScale * (2.4 + ph * 10.0) / -mv.z;
        vA = smoothstep(0.0, 0.14, ph) * pow(1.0 - ph, 1.4) * 0.24;
        vS = 0.5 + 0.5 * fract(aSeed.x * 17.0 + aSeed.y * 31.0);
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vA; varying float vS;
      void main() {
        vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; float a = 1.0 - r; if (a <= 0.0) discard;
        float shade = mix(0.74, 1.04, smoothstep(0.9, 0.1, gl_PointCoord.y)) * mix(0.92, 1.0, vS); // lit from above, grey underneath
        gl_FragColor = vec4(uColor * shade, a * a * a * vA);
      }`,
  });
}
function plumePoints(mat, sources, perSource, r) {
  const pos = [], seed = [];
  sources.forEach(([x, y, z]) => { for (let i = 0; i < perSource; i++) { pos.push(x, y, z); seed.push(r() - 0.5, r() - 0.5, r(), 0.07 + r() * 0.05); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  const p = new THREE.Points(g, mat); p.frustumCulled = false; return p;
}

// lon/lat → position on a three.js SphereGeometry of radius R (matches its UV mapping)
function lonLat(lon, lat, R) {
  const phi = (lon + 180) / 360 * Math.PI * 2, cl = Math.cos(lat * Math.PI / 180);
  return new THREE.Vector3(-Math.cos(phi) * cl * R, Math.sin(lat * Math.PI / 180) * R, Math.sin(phi) * cl * R);
}

function lattice(h, w0, w1, arm = w1 * 2.1, insulators = false) {
  // a steel lattice pylon from thin boxes (merged)
  const parts = [];
  const leg = (x, z) => { const g = new THREE.BoxGeometry(0.18, h, 0.18); const lean = (w0 - w1) / 2 / h; g.translate(0, h / 2, 0); const m = new THREE.Matrix4().makeShear(0, 0, -Math.sign(x) * lean, -Math.sign(z) * lean, 0, 0); g.applyMatrix4(m); g.translate(x, 0, z); return g; };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(leg(sx * w0 / 2, sz * w0 / 2));
  for (let k = 0; k < 8; k++) { // cross bracing
    const y = h * (k + 0.5) / 9, wd = w0 + (w1 - w0) * y / h;
    for (const rz of [0, Math.PI / 2]) for (const f of [-1, 1]) { const g = new THREE.BoxGeometry(wd * 1.3, 0.08, 0.08); g.rotateZ(k % 2 ? 0.7 : -0.7); g.translate(0, y, f * wd / 2); g.rotateY(rz); parts.push(g); }
  }
  for (const y of [h * 0.72, h * 0.86, h]) {
    const g = new THREE.BoxGeometry(arm * 2, 0.22, 0.3); g.translate(0, y, 0); parts.push(g);
    for (const sx of [-1, 1]) { const b2 = new THREE.BoxGeometry(arm * 0.9, 0.12, 0.12); b2.rotateZ(sx * 0.5); b2.translate(sx * arm * 0.45, y - arm * 0.22, 0); parts.push(b2); } // arm struts
    if (insulators && y < h) for (const sx of [-1, 1]) { // glass-disc insulator strings
      for (let k = 0; k < 7; k++) { const d = new THREE.CylinderGeometry(0.16, 0.16, 0.06, 8); d.translate(sx * (arm - 0.4), y - 0.25 - k * 0.2, 0); parts.push(d); }
      const rod = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 4); rod.translate(sx * (arm - 0.4), y - 0.8, 0); parts.push(rod);
    }
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

// ---------------------------------------------------------------- station
export async function create(ctx) {
  const { kit, group, quality } = ctx;
  const low = quality === 'low';
  const uTime = { value: 0 };
  const rng = ctx.rng(606);
  try { await Promise.all(['600 30px "Barlow Condensed"', '700 30px "Barlow Condensed"', '800 30px "Barlow Condensed"'].map((f) => document.fonts.load(f))); } catch (e) { /* fallback font */ }

  // assets (CC0, Poly Haven): HDRI sky, corrugated facade, concrete yard, pipe textures, a wall-mount power box
  const [sky, facade, yard, plate, powerBox, pipeTex] = await Promise.all([
    loadHDR('assets/hdri/industrial_sunset_02_puresky_1k.hdr').catch(() => null),
    loadPBR('assets/textures/corrugated_iron_02', { files: { map: 'corrugated_iron_02_diff_1k.jpg', normalMap: 'corrugated_iron_02_nor_gl_1k.jpg', roughnessMap: 'corrugated_iron_02_arm_1k.jpg' }, repeat: [1, 1], metalness: 0.15, color: 0xd8dde2 }).catch(() => null),
    loadPBR('assets/textures/concrete_floor_02', { files: { map: 'concrete_floor_02_diff_1k.jpg', normalMap: 'concrete_floor_02_nor_gl_1k.jpg', roughnessMap: 'concrete_floor_02_arm_1k.jpg' }, repeat: [60, 60] }).catch(() => null),
    loadPBR('assets/textures/metal_plate', { files: { map: 'metal_plate_diff_1k.jpg', normalMap: 'metal_plate_nor_gl_1k.jpg', roughnessMap: 'metal_plate_arm_1k.jpg' }, repeat: [2, 2], metalness: 0.7 }).catch(() => null),
    loadGLTF('assets/models/power_box_01/power_box_01_1k.gltf').catch(() => null),
    Promise.all(['diff', 'nor_gl', 'arm'].map((k) => loadTexture(`assets/models/modular_industrial_pipes_01/textures/modular_industrial_pipes_01_group01_${k}_1k.jpg`, { srgb: k === 'diff', repeat: [1, 8] }))).catch(() => null),
  ]);
  const landMask = await loadTexture('assets/textures/world_land/land_mask_2k.png', { wrap: false }).catch(() => null);

  // ---------------- ledger state (UI writes, displays read)
  const values = Object.fromEntries(TOOLS.map((t) => [t.id, t.def]));
  const sel = { studio: 'uk', dc: 'ireland' };
  const ledgerTex = canvasTex(1280, 720, (c, w, h) => drawLedger(c, w, h, ledger(values, sel.studio, sel.dc)));
  let ledgerKey = '';
  function refreshLedger(v, s, d) {
    const key = JSON.stringify([v, s, d]);
    if (key === ledgerKey) return;
    ledgerKey = key;
    ledgerTex.userData.redraw((c, w, h) => drawLedger(c, w, h, ledger(v, s, d)));
  }
  const screenMat = (tex, k = 1) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(k, k, k) });

  // ================================================================ physical stage
  const vol = kit.makeLEDVolume({ radius: 11, arcDeg: 150, height: 7, revealMode: 'diffusion' });
  const W = vol.world;

  // render-node racks (real GPU servers on the stage floor), sharing the data-hall rack material
  const rackMats = rackMaterials(uTime);
  const rackGeo = new THREE.BoxGeometry(0.6, 2.0, 1.1);
  rackGeo.translate(0, 1.0, 0);
  for (let i = 0; i < 2; i++) {
    const r = new THREE.Mesh(rackGeo, rackMats);
    r.position.set(-9.35 + i * 0.05, 0, 0.9 - i * 0.62); r.rotation.y = Math.PI / 2 - 0.12; // fronts face the stage
    group.add(r);
  }
  // brain bar: desk + three monitors (ledger, generation queue, power graph)
  const desk = new THREE.Group(); desk.position.set(-6.4, 0, 3.3); desk.rotation.y = 0.35; group.add(desk);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 0.85), kit.mat.darkMetal); top.position.y = 0.76; desk.add(top);
  for (const sx of [-1.2, 1.2]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 0.75), kit.mat.darkMetal); l.position.set(sx, 0.38, 0); desk.add(l); }
  // two crew at the brain bar (desk-local): one checking the wall past the monitors, one turned to talk to them
  const crew = await kit.people([
    { model: 'man_crew', clip: 'idle', pos: [-0.1, 0, -1.25], rotY: Math.PI + 0.5, timeOffset: 0.3 },
    { model: 'woman_crew', clip: 'idle', pos: [0.85, 0, -1.05], rotY: -0.9, timeOffset: 1.9 },
  ]);
  for (const c of crew) desk.add(c.root);
  const aiScreens = []; // AI-generated content on stage (for the UI's AI layer switch)
  // the two side monitors are switched off (no invented read-outs); the middle one shows the footprint ledger
  const offTex = canvasTex(64, 36, (c, w, h) => { c.fillStyle = '#050607'; c.fillRect(0, 0, w, h); });
  const queueTex = offTex, powerTex = offTex;
  [[queueTex, -0.82], [ledgerTex, 0], [powerTex, 0.82]].forEach(([tex, x], i) => {
    const m = new THREE.Group(); m.position.set(x, 0.79, -0.18); m.rotation.y = (1 - i) * 0.22; desk.add(m);
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.44, 0.035), kit.mat.darkMetal); bezel.position.y = 0.38; m.add(bezel);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.394), screenMat(tex, 0.85)); scr.position.set(0, 0.38, 0.019); m.add(scr);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.05), kit.mat.darkMetal); st.position.y = 0.09; m.add(st);
  });
  // the footprint ledger: a large screen on a rolling stand, stage right, angled to the mark
  const ledgerStand = new THREE.Group(); ledgerStand.position.set(6.3, 0, 0.6); ledgerStand.rotation.y = -0.96; group.add(ledgerStand);
  { const b = new THREE.Mesh(new THREE.BoxGeometry(2.56, 1.5, 0.08), kit.mat.darkMetal); b.position.y = 2.05; ledgerStand.add(b);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(2.48, 1.395), screenMat(ledgerTex, 0.9)); s.position.set(0, 2.05, 0.045); ledgerStand.add(s);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 10), kit.mat.aluminium); p.position.y = 0.7; ledgerStand.add(p);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.7), kit.mat.darkMetal); base.position.y = 0.08; ledgerStand.add(base); }
  const screenGlow = new THREE.PointLight(0x9fc8ff, 1.6, 6, 2); screenGlow.position.set(5.6, 2.1, 1.4); group.add(screenGlow);
  // power distribution box on a scaffold post (Poly Haven power_box_01)
  { const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.08), kit.mat.aluminium); post.position.set(-8.3, 0.9, -1.2); group.add(post);
    if (powerBox) { const pb = powerBox.scene; pb.scale.setScalar(1.7); pb.position.set(-8.3, 1.25, -1.12); group.add(pb); } }
  // shuttle drives in an open road case
  { const caseG = new THREE.Group(); caseG.position.set(-4.7, 0, 1.1); caseG.rotation.y = 0.4; group.add(caseG);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.42, 0.55), new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.55, metalness: 0.3 })); body.position.y = 0.21; caseG.add(body);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.55), body.material); lid.position.set(0, 0.62, -0.3); lid.rotation.x = -1.35; caseG.add(lid);
    const foam = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.02, 0.5), new THREE.MeshStandardMaterial({ color: 0x222326, roughness: 1 })); foam.position.y = 0.42; caseG.add(foam);
    for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.14), kit.mat.aluminium); d.position.set(-0.28 + i * 0.112, 0.48, 0.02); caseG.add(d);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, 0.005), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x39ff8a : 0x4fb6ff })); led.position.set(-0.28 + i * 0.112, 0.53, 0.092); caseG.add(led); } }
  // cable runs on the floor
  { const cm = kit.mat.rubber;
    const runs = [
      [[-9.0, 0, 0.6], [-8.2, 0, 1.8], [-7.2, 0, 2.7], [-6.4, 0, 2.9]],
      [[-9.0, 0, 0.3], [-8.6, 0, -0.6], [-8.3, 0, -1.2]],
      [[-6.0, 0, 3.0], [-3.5, 0, 2.4], [1.0, 0, 1.2], [4.8, 0, 0.9], [6.2, 0, 0.6]],
      [[-9.2, 0, 0.0], [-9.6, 0, -1.0], [-10.0, 0, -1.6]],
    ];
    runs.forEach((pts, k) => { const curve = new THREE.CatmullRomCurve3(pts.map(([x, , z]) => new THREE.Vector3(x, 0.025 + k * 0.004, z))); group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.022, 6), cm)); }); }
  const camRig = kit.makeCinemaCamera(); camRig.position.set(2.8, 0, 3.6); camRig.rotation.y = 0.15; group.add(camRig);

  // ================================================================ virtual: shared lights
  const hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1); W.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.position.set(-40, 30, -60); W.add(sun); W.add(sun.target);
  const locs = LOCS.map(() => { const g = new THREE.Group(); g.visible = false; W.add(g); return g; });
  const locLook = [];
  const plumes = {};

  // ---------------- 0 · generated film backdrop: desert at golden hour
  {
    const L = locs[0];
    const sand = new THREE.MeshStandardMaterial({ color: 0xc89a66, roughness: 0.95 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200, 160, 160), sand);
    ground.rotation.x = -Math.PI / 2;
    const p = ground.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), d = Math.hypot(x, y);
      const dune = Math.sin(x * 0.045 + Math.sin(y * 0.02) * 2) * 2.4 + Math.sin(x * 0.011 - y * 0.017) * 6 + Math.sin(x * 0.13 + y * 0.05) * 0.35;
      p.setZ(i, dune * smooth(14, 60, d) - 0.05);
    }
    ground.geometry.computeVertexNormals(); L.add(ground);
    // mesas: eroded buttes, radius a periodic function of angle (no seam), banded strata in vertex colour
    const rockM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    [[-120, -330, 46, 1.8], [-40, -420, 70, 2.6], [90, -360, 38, 1.4], [210, -420, 60, 1.9], [-260, -300, 30, 2.4]].forEach(([x, z, h, w], k) => {
      const g = new THREE.CylinderGeometry(h * w * 0.5, h * w * 0.62, h, 64, 14); const gp = g.attributes.position;
      const col = [];
      for (let i = 0; i < gp.count; i++) {
        const px = gp.getX(i), py = gp.getY(i), pz = gp.getZ(i), a = Math.atan2(pz, px), yn = py / h + 0.5;
        const rr = Math.hypot(px, pz);
        if (rr < 1e-3) { col.push(0.62, 0.36, 0.22); continue; }
        const f = 1 + 0.13 * Math.sin(3 * a + k) + 0.07 * Math.sin(7 * a + 2 * k) + 0.035 * Math.sin(17 * a + yn * 6) + 0.06 * Math.round(Math.sin(yn * 9 + a) * 2) / 2
          + (yn < 0.25 ? (0.25 - yn) * 1.4 : 0); // talus apron at the foot
        gp.setX(i, px * f); gp.setZ(i, pz * f);
        const band = 0.5 + 0.5 * Math.sin(yn * 38 + Math.sin(a * 2) * 0.6);
        col.push(0.55 + 0.12 * band, 0.31 + 0.07 * band, 0.2 + 0.04 * band);
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals(); const m = new THREE.Mesh(g, rockM); m.position.set(x, h / 2 - 1, z); L.add(m);
    });
    locLook.push({ bg: sky, bgInt: 0.9, fog: new THREE.Fog(0xd8b08a, 80, 900), hemi: [0xffe6c8, 0x6a4a30, 1.0], sun: [0xffc58a, 2.6, [-60, 22, -120]] });
  }

  // ---------------- 1 · hyperscale data hall: cold aisles, hot-aisle containment, overhead trays and the ledger displays
  // Built in a sub-group whose origin sits at the wall; scaled 1.4x so the aisle fills the wall from the stage mark
  // (the same picture as standing a few metres into a real aisle). Lit by blue-white strips with fake floor reflections.
  const hall = new THREE.Group();
  {
    const L = locs[1];
    L.add(hall); hall.scale.setScalar(1.4); hall.position.z = -10.3;
    const Z0 = -0.2, Z1 = -62, rackW = 0.6, rackD = 1.2, rackH = 2.3, CEIL = 5.2;
    const LEN = Z0 - Z1, ZC = (Z0 + Z1) / 2;
    // floor: 600 mm raised-floor tiles, glossy, a little see-through so mirrored light strips read as reflections
    const tile = canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#8d9397'; c.fillRect(0, 0, w, h);
      const r = mulberry(12); for (let i = 0; i < 3000; i++) { const v = 120 + r() * 40; c.fillStyle = `rgba(${v},${v + 3},${v + 6},0.08)`; c.fillRect(r() * w, r() * h, 2, 2); }
      c.strokeStyle = '#3b4044'; c.lineWidth = 6; c.strokeRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 2; c.strokeRect(5, 5, w - 10, h - 10);
    });
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(44 / 0.6, LEN / 0.6);
    const floorM = new THREE.MeshStandardMaterial({ map: tile, roughness: 0.16, metalness: 0.05, transparent: true, opacity: 0.84, envMapIntensity: 0.6 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(44, LEN), floorM); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, ZC); hall.add(floor);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(44, LEN), new THREE.MeshBasicMaterial({ color: 0x05070a })); under.rotation.x = -Math.PI / 2; under.position.set(0, -6, ZC); hall.add(under);
    const perfTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#8a9095'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f2326'; for (let x = 18; x < w - 8; x += 11) for (let y = 18; y < h - 8; y += 11) { c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); } c.strokeStyle = '#3b4044'; c.lineWidth = 6; c.strokeRect(0, 0, w, h); });
    perfTex.wrapS = perfTex.wrapT = THREE.RepeatWrapping; perfTex.repeat.set(3, LEN / 0.6);
    const perfM = new THREE.MeshStandardMaterial({ map: perfTex, roughness: 0.3, metalness: 0.3, transparent: true, opacity: 0.88 });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(44, LEN), new THREE.MeshStandardMaterial({ color: 0x262b31, roughness: 0.9 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, CEIL, ZC); hall.add(ceil);
    const aisles = [-12, -6, 0, 6, 12];
    const nPer = Math.floor(LEN / rackW);
    const rackG = new THREE.BoxGeometry(rackW, rackH, rackD); rackG.translate(0, rackH / 2, 0);
    const racks = new THREE.InstancedMesh(rackG, rackMats, aisles.length * 2 * nPer);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    aisles.forEach((c) => {
      for (const side of [-1, 1]) for (let k = 0; k < nPer; k++) {
        const z = Z0 - rackW / 2 - k * rackW, x = c + side * (0.9 + rackD / 2);
        q.setFromAxisAngle(up, side < 0 ? Math.PI / 2 : -Math.PI / 2);
        racks.setMatrixAt(n++, m4.compose(new THREE.Vector3(x, 0, z), q, sc));
      }
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.8, LEN), perfM); strip.rotation.x = -Math.PI / 2; strip.position.set(c, 0.004, ZC); hall.add(strip);
    });
    racks.instanceMatrix.needsUpdate = true; hall.add(racks);
    const glassM = new THREE.MeshStandardMaterial({ color: 0x2a3540, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.55 });
    const frameM = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.35, metalness: 0.8 });
    const trayM = new THREE.MeshStandardMaterial({ color: 0xe3ad1e, roughness: 0.45, metalness: 0.1 });
    const ladderM = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.5, metalness: 0.6 });
    const busM = new THREE.MeshStandardMaterial({ color: 0x5d646b, roughness: 0.35, metalness: 0.85 });
    const tapM = new THREE.MeshStandardMaterial({ color: 0xd2661e, roughness: 0.5, metalness: 0.2 });
    const lightM = new THREE.MeshBasicMaterial({ color: 0xe8f2ff, toneMapped: false });
    const hotLabel = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#b8321e'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `700 40px ${FONT}`; c.fillText('HOT AISLE', 14, 46); });
    const P = { glass: [], frame: [], tray: [], ladder: [], bus: [], tap: [], light: [], mirror: [] };
    [-9, -3, 3, 9].forEach((hx) => { // hot-aisle containment: glass roof and doors, framing
      P.glass.push(new THREE.BoxGeometry(1.8, 0.03, LEN).translate(hx, rackH + 0.12, ZC));
      P.glass.push(new THREE.BoxGeometry(1.7, rackH - 0.1, 0.03).translate(hx, rackH / 2, Z0 + 0.06));
      for (let z = Z0; z > Z1; z -= 2.4) P.frame.push(new THREE.BoxGeometry(1.9, 0.05, 0.05).translate(hx, rackH + 0.15, z));
      P.frame.push(new THREE.BoxGeometry(0.06, rackH, 0.06).translate(hx - 0.86, rackH / 2, Z0 + 0.07), new THREE.BoxGeometry(0.06, rackH, 0.06).translate(hx + 0.86, rackH / 2, Z0 + 0.07));
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshBasicMaterial({ map: hotLabel })); tag.position.set(hx, rackH - 0.3, Z0 + 0.1); hall.add(tag);
      // busway with orange tap-off boxes over each row of racks
      for (const s of [-1, 1]) {
        P.bus.push(new THREE.BoxGeometry(0.22, 0.32, LEN).translate(hx + s * 1.5, 3.05, ZC));
        for (let z = Z0 - 0.6; z > Z1; z -= 1.8) P.tap.push(new THREE.BoxGeometry(0.3, 0.36, 0.42).translate(hx + s * 1.5, 2.72, z));
      }
    });
    aisles.forEach((c) => {
      for (const s of [-1, 1]) { // yellow fibre trays and black power ladders above the rack fronts
        P.tray.push(new THREE.BoxGeometry(0.45, 0.1, LEN).translate(c + s * 1.35, rackH + 0.75, ZC));
        P.ladder.push(new THREE.BoxGeometry(0.04, 0.1, LEN).translate(c + s * 1.35 - 0.3, rackH + 1.25, ZC), new THREE.BoxGeometry(0.04, 0.1, LEN).translate(c + s * 1.35 + 0.3, rackH + 1.25, ZC));
        for (let z = Z0; z > Z1; z -= 0.6) P.ladder.push(new THREE.BoxGeometry(0.6, 0.03, 0.04).translate(c + s * 1.35, rackH + 1.22, z));
        for (let z = Z0 - 1.5; z > Z1; z -= 3) P.ladder.push(new THREE.BoxGeometry(0.03, CEIL - rackH - 0.7, 0.03).translate(c + s * 1.35, (CEIL + rackH + 0.7) / 2, z));
      }
      for (const lx of [-0.5, 0.5]) { // twin light lines over the cold aisle, and their mirror images below the glossy floor
        P.light.push(new THREE.BoxGeometry(0.09, 0.04, LEN).translate(c + lx, CEIL - 0.6, ZC));
        P.mirror.push(new THREE.BoxGeometry(0.09, 0.04, LEN).translate(c + lx, -(CEIL - 0.6), ZC));
      }
    });
    for (let z = Z0 - 3; z > Z1; z -= 6) P.ladder.push(new THREE.BoxGeometry(44, 0.5, 0.3).translate(0, CEIL - 0.25, z)); // roof beams
    const mk = (parts, m) => hall.add(new THREE.Mesh(mergeGeometries(parts), m));
    mk(P.glass, glassM); mk(P.frame, frameM); mk(P.tray, trayM); mk(P.ladder, ladderM); mk(P.bus, busM); mk(P.tap, tapM); mk(P.light, lightM);
    hall.add(new THREE.Mesh(mergeGeometries(P.mirror), new THREE.MeshBasicMaterial({ color: 0x7088a8, toneMapped: false })));
    // cold-aisle light pools on the floor (additive)
    const poolTex = canvasTex(64, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(150,190,255,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    const poolM = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
    aisles.forEach((c) => { const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, LEN), poolM); pl.rotation.x = -Math.PI / 2; pl.position.set(c, 0.01, ZC); hall.add(pl); });
    // heat shimmer above the hot aisles (very faint, warm, animated)
    const hazeM = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime },
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vP;
        void main(){ float n = sin(vP.z * 3.1 + uTime * 2.3 + sin(vUv.y * 9.0 + uTime) * 2.0) * sin(vP.z * 1.3 - uTime * 1.7 + vUv.y * 5.0);
          float a = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.5, vUv.y) * (0.5 + 0.5 * n) * 0.05; gl_FragColor = vec4(1.0, 0.62, 0.35, a); }`,
    });
    [-9, -3, 3, 9].forEach((hx) => { const hz = new THREE.Mesh(new THREE.PlaneGeometry(LEN, 1.4), hazeM); hz.rotation.y = Math.PI / 2; hz.position.set(hx, rackH + 0.9, ZC); hall.add(hz); });
    // displays: one hanging over the central cold aisle, three on the end wall
    const hang = new THREE.Group(); hang.position.set(0, 3.35, -8.5); hall.add(hang);
    hang.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.18, 0.07), busM));
    const hs = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), screenMat(ledgerTex, 1.0)); hs.position.z = 0.04; hang.add(hs);
    for (const sx of [-1, 1]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 6), busM); rod.position.set(sx * 0.8, 1.2, 0); hang.add(rod); }
    const endWall = new THREE.Mesh(new THREE.PlaneGeometry(44, CEIL), new THREE.MeshStandardMaterial({ color: 0x2c3137, roughness: 0.8 })); endWall.position.set(0, CEIL / 2, Z1 - 0.4); hall.add(endWall);
    [-12, 0, 12].forEach((x) => { const sc2 = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.15), screenMat(ledgerTex, 1.1)); sc2.position.set(x, 2.6, Z1 - 0.3); hall.add(sc2); });
    locLook.push({ bg: new THREE.Color(0x1b2633), bgInt: 1, fog: new THREE.FogExp2(0x22303f, 0.018), hemi: [0xd6e6ff, 0x606a78, 2.6], sun: [0xe6f0ff, 1.4, [4, 30, 18]], env: 'room' });
  }

  // ---------------- 2 · outside: cell-type cooling towers with plumes, chillers, water pipes, substation, pylons, and a
  // power station's hyperboloid tower on the horizon. Lit by the sky HDRI (image-based lighting) and a low sun.
  {
    const L = locs[2];
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), yard || new THREE.MeshStandardMaterial({ color: 0x7a7670, roughness: 0.9 }));
    if (yard) { yard.map.repeat.set(140, 140); yard.normalMap.repeat.set(140, 140); yard.roughnessMap.repeat.set(140, 140); yard.color.set(0xd8cfc2); yard.envMapIntensity = 0.3; }
    ground.rotation.x = -Math.PI / 2; L.add(ground);
    // data-hall building (left)
    const fac = facade || new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.5 });
    const fac2 = fac.clone(); const fac3 = fac.clone();
    [[fac, 30, 4], [fac2, 18, 4], [fac3, 3, 2]].forEach(([m, rx, ry]) => { if (m.map) ['map', 'normalMap', 'roughnessMap'].forEach((s) => { m[s] = m[s].clone(); m[s].repeat.set(rx, ry); m[s].needsUpdate = true; }); });
    const roofM = new THREE.MeshStandardMaterial({ color: 0x5c6064, roughness: 0.8, metalness: 0.3 });
    // weathering: colour variation, rain run-off under the parapet and dirt splashed up from the yard
    if (yard) kit.weather(yard, { vary: 0.22, scale: 14, roughVary: 0.3 });
    for (const m of [fac, fac2]) kit.weather(m, { vary: 0.1, scale: 9, grime: 0.55, grimeY: 0, grimeH: 2.2, streaks: 0.28, streakTop: 14.4 });
    kit.weather(fac3, { vary: 0.08, scale: 5, grime: 0.4, grimeY: 3.6, grimeH: 1.2, streaks: 0.2, streakTop: 7.8 });
    kit.weather(roofM, { vary: 0.15, scale: 8 });
    const bld = new THREE.Mesh(new THREE.BoxGeometry(64, 15, 110), [fac, fac, roofM, roofM, fac2, fac2]);
    bld.position.set(-40, 7.5, -95); L.add(bld);
    const bandM = new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.6 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(64.2, 1.2, 110.2), bandM); band.position.set(-40, 15, -95); L.add(band);
    for (let x = -66; x < -14; x += 10) { const d = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.5, metalness: 0.6 })); d.position.set(x, 2.1, -39.95); L.add(d); } // loading doors
    const bill = new THREE.Mesh(new THREE.PlaneGeometry(14, 7.875), screenMat(ledgerTex, 1.2)); bill.position.set(-26, 8.2, -39.85); L.add(bill);
    // rooftop chillers
    const chG = new THREE.BoxGeometry(2.4, 1.8, 9); chG.translate(0, 0.9, 0);
    const fanTex = canvasTex(128, 512, (c, w, h) => { c.fillStyle = '#4a4f54'; c.fillRect(0, 0, w, h); for (let y = 64; y < h; y += 128) { c.fillStyle = '#1b1e21'; c.beginPath(); c.arc(64, y, 54, 0, 7); c.fill(); c.strokeStyle = '#5a6066'; c.lineWidth = 3; for (let a = 0; a < 5; a++) { c.beginPath(); c.moveTo(64, y); c.lineTo(64 + Math.cos(a * 1.26) * 50, y + Math.sin(a * 1.26) * 50); c.stroke(); } } });
    const chM = [new THREE.MeshStandardMaterial({ color: 0x8c9196, roughness: 0.5, metalness: 0.6 })]; chM.push(chM[0], new THREE.MeshStandardMaterial({ map: fanTex, roughness: 0.6, metalness: 0.5 }), chM[0], chM[0], chM[0]);
    const nCh = low ? 18 : 36;
    const chillers = new THREE.InstancedMesh(chG, chM, nCh);
    for (let i = 0; i < nCh; i++) chillers.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-68 + (i % 18) * 3.2, 15.6, -52 - Math.floor(i / 18) * 12));
    L.add(chillers);
    // cell-type mechanical-draft cooling towers: louvred air inlets all round, cased upper body, flared fan stacks, rails
    const louvreTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#7b8287'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { const g = c.createLinearGradient(0, y, 0, y + 16); g.addColorStop(0, '#c3c8cc'); g.addColorStop(0.45, '#8a9095'); g.addColorStop(0.5, '#1d2124'); g.addColorStop(1, '#2b3034'); c.fillStyle = g; c.fillRect(0, y, w, 16); } for (let x = 0; x < w; x += 64) { c.fillStyle = '#5a6066'; c.fillRect(x, 0, 6, h); } });
    louvreTex.wrapS = louvreTex.wrapT = THREE.RepeatWrapping; louvreTex.repeat.set(3, 1.5);
    const louvM = new THREE.MeshStandardMaterial({ map: louvreTex, roughness: 0.6, metalness: 0.4 });
    const caseM = fac3;
    const deckM = new THREE.MeshStandardMaterial({ color: 0x6e757b, roughness: 0.7, metalness: 0.4 });
    const stackG = new THREE.LatheGeometry([[2.7, 0], [2.75, 0.4], [2.9, 1.4], [3.2, 2.4], [3.45, 2.9], [3.5, 3.0]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
    const stackM = new THREE.MeshStandardMaterial({ color: 0xa9b0b6, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
    const railM = new THREE.MeshStandardMaterial({ color: 0xe0b42a, roughness: 0.5, metalness: 0.3 });
    const plumeSrc = [];
    const nT = low ? 4 : 6, X0 = 8, CW = 8.2;
    const louv = new THREE.Mesh(new THREE.BoxGeometry(nT * CW, 3.4, 8.2), louvM); louv.position.set(X0 + (nT - 1) * CW / 2, 1.9, -58); L.add(louv);
    const body = new THREE.Mesh(new THREE.BoxGeometry(nT * CW, 4.2, 8.2), caseM); body.position.set(X0 + (nT - 1) * CW / 2, 5.7, -58); L.add(body);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(nT * CW + 0.4, 0.3, 8.6), deckM); deck.position.set(X0 + (nT - 1) * CW / 2, 7.95, -58); L.add(deck);
    const basin = new THREE.Mesh(new THREE.BoxGeometry(nT * CW + 0.6, 0.4, 8.8), new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: 0.9 })); basin.position.set(X0 + (nT - 1) * CW / 2, 0.2, -58); L.add(basin);
    const railParts = [];
    for (let i = 0; i < nT; i++) {
      const x = X0 + i * CW;
      const st = new THREE.Mesh(stackG, stackM); st.position.set(x, 8.1, -58); L.add(st);
      plumeSrc.push([x, 11.0, -58]);
    }
    for (const z of [-62.1, -53.9]) { railParts.push(new THREE.BoxGeometry(nT * CW, 0.05, 0.05).translate(X0 + (nT - 1) * CW / 2, 9.15, z)); for (let x = X0 - CW / 2; x <= X0 + (nT - 0.5) * CW; x += 1.6) railParts.push(new THREE.BoxGeometry(0.05, 1.1, 0.05).translate(x, 8.6, z)); }
    for (let k = 0; k < 18; k++) railParts.push(new THREE.BoxGeometry(0.5, 0.04, 0.04).translate(X0 - CW / 2 - 0.3, 0.4 + k * 0.45, -55)); // ladder rungs
    railParts.push(new THREE.BoxGeometry(0.04, 8.3, 0.04).translate(X0 - CW / 2 - 0.3, 4.2, -55.25), new THREE.BoxGeometry(0.04, 8.3, 0.04).translate(X0 - CW / 2 - 0.3, 4.2, -54.75));
    L.add(new THREE.Mesh(mergeGeometries(railParts), railM));
    L.add(plumes.cells = plumePoints(plumeMaterial(uTime, 0xe6e8ea, 20, 1.15), plumeSrc, low ? 110 : 220, mulberry(77)));
    // the grid: a power station's natural-draft cooling tower (hyperboloid) far off, with its own plume
    const hyp = []; for (let k = 0; k <= 16; k++) { const y = k / 16 * 120, a = 26, b = 70, y0 = 85; hyp.push(new THREE.Vector2(a * Math.sqrt(1 + ((y - y0) / b) ** 2), y)); }
    const ndM = new THREE.MeshStandardMaterial({ color: 0xb9b4aa, roughness: 0.9, side: THREE.DoubleSide });
    [[150, -620], [235, -660]].forEach(([x, z]) => { const t = new THREE.Mesh(new THREE.LatheGeometry(hyp, 48), ndM); t.position.set(x, 0, z); L.add(t); });
    L.add(plumes.station = plumePoints(plumeMaterial(uTime, 0xf0ece6, 90, 3.0), [[150, 118, -620], [235, 118, -660]], low ? 60 : 110, mulberry(78)));
    // water: supply/return pipes with flanges and supports, risers into the hall and the tower basin, valves, a tank
    const pipeM = pipeTex ? new THREE.MeshStandardMaterial({ map: pipeTex[0], normalMap: pipeTex[1], roughnessMap: pipeTex[2], metalness: 0.5, color: 0x7fa6c4 }) : new THREE.MeshStandardMaterial({ color: 0x4a7aa0, roughness: 0.4, metalness: 0.5 });
    const pipeParts = [], flangeParts = [];
    for (const [y, dz] of [[1.6, 0], [1.6, 1.6]]) {
      const a = new THREE.CylinderGeometry(0.5, 0.5, 54, 24, 1); a.rotateZ(Math.PI / 2); a.translate(17, y, -46 + dz); pipeParts.push(a);
      for (let x = -9; x < 44; x += 4) { const f = new THREE.CylinderGeometry(0.62, 0.62, 0.12, 24); f.rotateZ(Math.PI / 2); f.translate(x, y, -46 + dz); flangeParts.push(f); }
      for (let x = -8; x < 44; x += 6) { flangeParts.push(new THREE.BoxGeometry(0.25, y - 0.4, 0.25).translate(x, (y - 0.4) / 2, -46 + dz), new THREE.BoxGeometry(0.3, 0.12, 1.2).translate(x, y - 0.46, -46 + dz)); }
      const ri = new THREE.CylinderGeometry(0.5, 0.5, 9, 24); ri.translate(-8.5, 1.6 + 4.5, -46 + dz); pipeParts.push(ri);
      const el = new THREE.TorusGeometry(0.8, 0.5, 12, 16, Math.PI / 2); el.rotateY(Math.PI); el.translate(-7.7, 2.4, -46 + dz); pipeParts.push(el);
      const dn = new THREE.CylinderGeometry(0.5, 0.5, 10.4, 24); dn.rotateX(Math.PI / 2); dn.translate(44, y, -46 + dz - 5.2); pipeParts.push(dn);
    }
    for (const x of [20, 32]) for (const dz of [0, 1.6]) { const v = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 8); v.translate(x, 2.6, -46 + dz); flangeParts.push(v); const w = new THREE.TorusGeometry(0.35, 0.05, 6, 16); w.rotateX(Math.PI / 2); w.translate(x, 3.2, -46 + dz); flangeParts.push(w); }
    L.add(new THREE.Mesh(mergeGeometries(pipeParts.map((g) => g.toNonIndexed())), pipeM));
    L.add(new THREE.Mesh(mergeGeometries(flangeParts.map((g) => g.toNonIndexed())), new THREE.MeshStandardMaterial({ color: 0x3f5f78, roughness: 0.4, metalness: 0.7 })));
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 12, 40), new THREE.MeshStandardMaterial({ color: 0xc9ccc8, roughness: 0.45, metalness: 0.5 })); tank.position.set(56, 6, -88); L.add(tank);
    // substation: transformers with radiators and bushings, gantries, chain-link fence
    const trM = plate || new THREE.MeshStandardMaterial({ color: 0x6f7a74, roughness: 0.5, metalness: 0.6 });
    if (plate) plate.color.set(0x8a948e);
    const finM = new THREE.MeshStandardMaterial({ color: 0x75807a, roughness: 0.5, metalness: 0.6 });
    const bushM = new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.35 });
    for (let i = 0; i < 3; i++) {
      const x0 = 3 + i * 8;
      const t = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4, 3), trM); t.position.set(x0, 2.2, -86); L.add(t);
      const fins = []; for (let k = 0; k < 10; k++) fins.push(new THREE.BoxGeometry(0.05, 3.2, 1.0).translate(x0 - 1.8 + k * 0.4, 2.0, -84.0));
      L.add(new THREE.Mesh(mergeGeometries(fins), finM));
      const bush = []; for (let k = 0; k < 3; k++) for (let d = 0; d < 6; d++) { const g = new THREE.CylinderGeometry(0.26 - (d % 2) * 0.08, 0.26 - (d % 2) * 0.08, 0.3, 10); g.translate(x0 - 1.2 + k * 1.2, 4.4 + d * 0.3, -86); bush.push(g); }
      L.add(new THREE.Mesh(mergeGeometries(bush), bushM));
    }
    const gantry = lattice(14, 1.6, 1.0, 4, true);
    const pylonM = new THREE.MeshStandardMaterial({ color: 0x8e9499, roughness: 0.55, metalness: 0.7 });
    [[-2, -96], [26, -96]].forEach(([x, z]) => { const g = new THREE.Mesh(gantry, pylonM); g.position.set(x, 0, z); L.add(g); });
    const fenceTex = canvasTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(190,196,200,1)'; c.lineWidth = 2.5; for (let k = -h; k < w; k += 16) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); c.beginPath(); c.moveTo(k + h, 0); c.lineTo(k, h); c.stroke(); } });
    fenceTex.wrapS = fenceTex.wrapT = THREE.RepeatWrapping;
    const fenceParts = [], posts = [];
    const fence = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), g = new THREE.PlaneGeometry(len, 2.6);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 1.2, uv.getY(i) * 2.6 / 1.2);
      g.rotateY(-Math.atan2(z1 - z0, x1 - x0)); g.translate((x0 + x1) / 2, 1.3, (z0 + z1) / 2); fenceParts.push(g);
      for (let s = 0; s <= len; s += 3) posts.push(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 6).translate(x0 + (x1 - x0) * s / len, 1.45, z0 + (z1 - z0) * s / len));
    };
    fence(-7, -76, 32, -76); fence(-7, -76, -7, -100); fence(32, -76, 32, -100);
    L.add(new THREE.Mesh(mergeGeometries(fenceParts), new THREE.MeshStandardMaterial({ map: fenceTex, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 })));
    L.add(new THREE.Mesh(mergeGeometries(posts), pylonM));
    // transmission line: lattice pylons with insulator strings, conductors hanging from the strings
    const H = 38, ARM = 7;
    const pylonG = lattice(H, 6, 1.6, ARM, true);
    const pyl = [[40, -130], [100, -170], [170, -215], [250, -265], [340, -320], [-30, -170], [-60, -260], [-95, -350]];
    const pylons = new THREE.InstancedMesh(pylonG, pylonM, pyl.length);
    const ang = pyl.map((p, i) => { const prev = i === 0 ? [26, -96] : i === 5 ? [-2, -96] : pyl[i - 1]; return Math.atan2(-(p[1] - prev[1]), p[0] - prev[0]) + Math.PI / 2; });
    pyl.forEach(([x, z], i) => pylons.setMatrixAt(i, new THREE.Matrix4().makeRotationY(ang[i]).setPosition(x, 0, z)));
    L.add(pylons);
    const wireM = new THREE.LineBasicMaterial({ color: 0x2a2c2e });
    const chains = [[[26, -96], ...pyl.slice(0, 5)], [[-2, -96], ...pyl.slice(5)]];
    chains.forEach((ch, ci) => {
      for (const off of [-(ARM - 0.4), ARM - 0.4]) for (const hy of [H * 0.72 - 1.55, H * 0.86 - 1.55]) {
        const pts = [];
        for (let k = 0; k < ch.length - 1; k++) {
          const [ax, az] = ch[k], [bx, bz] = ch[k + 1];
          const ha = k === 0 ? 12.4 : hy, hb = hy;
          const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len;
          const oa = k === 0 ? off * 4 / ARM : off;
          for (let s = 0; s <= 16; s++) { const u = s / 16, o = oa + (off - oa) * u; pts.push(new THREE.Vector3(ax + dx * u + nx * o, ha + (hb - ha) * u - Math.sin(u * Math.PI) * len * 0.03, az + dz * u + nz * o)); }
        }
        L.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
      }
      void ci;
    });
    locLook.push({ bg: sky, bgInt: 0.75, fog: new THREE.Fog(0xb8a898, 90, 900), hemi: [0xffe0c4, 0x4a4440, 0.5], sun: [0xffc890, 2.4, [70, 32, 90]], env: 'sky' });
  }

  // ---------------- 3 · where it lands: a globe with arcs from the studio to the places the footprint goes
  const SITES = [
    { name: 'Ireland', note: 'data centres: 23% of metered electricity, 2025 (CSO)', lon: -6.3, lat: 53.3, c: '#f4c430' },
    { name: 'Virginia', note: 'data centres: about a quarter of electricity use, 2023 (EPRI)', lon: -77.5, lat: 39.0, c: '#f4c430' },
    { name: 'DR Congo', note: 'about 73% of mined cobalt (USGS)', lon: 25.5, lat: -10.7, c: '#ff8a5c' },
    { name: 'Norway', note: 'hydro power, about 30 g CO₂/kWh', lon: 8.5, lat: 60.5, c: '#5fe09a' },
  ];
  const HOME = { lon: -0.4, lat: 51.5 }; // a UK studio
  const globe = new THREE.Group();
  {
    const L = locs[3];
    const R = 12;
    globe.position.set(0, 5.2, -42); L.add(globe);
    const gm = new THREE.ShaderMaterial({
      uniforms: { tLand: { value: landMask }, uHas: { value: landMask ? 1 : 0 } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D tLand; uniform float uHas; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){
          float land = uHas > 0.5 ? texture2D(tLand, vUv).r : 0.0;
          float coast = clamp(fwidth(land) * 3.0, 0.0, 1.0);
          vec2 g = abs(fract(vUv * vec2(24.0, 12.0) + 0.5) - 0.5) / fwidth(vUv * vec2(24.0, 12.0));
          float grid = 1.0 - min(min(g.x, g.y), 1.0);
          vec3 L = normalize(vec3(-0.4, 0.5, 0.8));
          float dif = 0.35 + 0.65 * max(dot(vN, L), 0.0);
          vec3 col = mix(vec3(0.012, 0.03, 0.06), vec3(0.16, 0.19, 0.18), land) * dif;
          col += vec3(0.25, 0.45, 0.6) * grid * 0.12 + vec3(0.5, 0.75, 0.9) * coast * 0.35;
          float rim = pow(1.0 - max(dot(vN, vV), 0.0), 3.0);
          col += vec3(0.25, 0.5, 1.0) * rim * 0.8;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    globe.add(new THREE.Mesh(new THREE.SphereGeometry(R, 96, 48), gm));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 64, 32), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV; void main(){ float r = pow(max(dot(-vN, vV), 0.0), 2.0); gl_FragColor = vec4(vec3(0.2, 0.45, 1.0) * r * 0.9, 1.0); }`,
    }));
    L.add(halo); halo.position.copy(globe.position);
    // arcs with a travelling pulse
    const arcM = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime, uColor: { value: new THREE.Color() } },
      vertexShader: `varying float vU; void main(){ vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying float vU; void main(){ float p = fract(vU * 1.5 - uTime * 0.35); float a = 0.35 + 1.6 * smoothstep(0.75, 1.0, p) * smoothstep(1.0, 0.97, p); gl_FragColor = vec4(uColor * a, 1.0); }`,
    });
    const home = lonLat(HOME.lon, HOME.lat, R);
    const pin = (v, col, s = 0.22) => { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); m.position.copy(v).multiplyScalar(1.005); globe.add(m); };
    pin(home, 0xffffff, 0.28);
    const labelTex = (s) => canvasTex(900, 150, (c, w, h) => {
      c.fillStyle = 'rgba(6,8,10,0.82)'; c.fillRect(0, 0, w, h); c.fillStyle = s.c; c.fillRect(0, 0, 10, h);
      c.fillStyle = s.c; c.font = `800 64px ${FONT}`; c.fillText(s.name, 28, 66);
      c.fillStyle = '#eeece4'; c.font = `500 34px ${FONT}`; c.fillText(s.note, 28, 120);
    });
    SITES.forEach((s) => {
      const p = lonLat(s.lon, s.lat, R);
      const col = new THREE.Color(s.c);
      pin(p, col);
      const pts = [];
      for (let k = 0; k <= 64; k++) { const u = k / 64; const v = home.clone().normalize().lerp(p.clone().normalize(), u).normalize(); const ang = home.angleTo(p); pts.push(v.multiplyScalar(R * (1.003 + Math.sin(u * Math.PI) * (0.06 + ang * 0.12)))); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.07, 5), arcM.clone());
      tube.material.uniforms.uColor.value = col; tube.material.uniforms.uTime = uTime; globe.add(tube);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(s), toneMapped: false, depthTest: true }));
      spr.scale.set(12, 2.0, 1); spr.center.set(0, 0.5); spr.position.copy(p).multiplyScalar(1.09); globe.add(spr);
    });
    // stars
    const sp = [], r = mulberry(31);
    for (let i = 0; i < (low ? 800 : 1600); i++) { const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(300); if (v.z < 60) sp.push(v.x, Math.abs(v.y) * 0.9 - 20, v.z); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    L.add(plumes.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbfd0ff, size: 1.3, sizeAttenuation: false, fog: false })));
    locLook.push({ bg: new THREE.Color(0x020409), bgInt: 1, fog: null, hemi: [0x8090b0, 0x101010, 0.4], sun: [0xffffff, 0.5, [0, 20, 10]] });
  }
  vol.setSpill(0xffd2a0, 26);
  // image-based lighting per place: the sky HDRI outside, a neutral room probe in the hall (gives the glossy floor sheen)
  {
    const pm = new THREE.PMREMGenerator(ctx.renderer);
    const envs = { sky: sky ? pm.fromEquirectangular(sky).texture : null, room: pm.fromScene(new RoomEnvironment(ctx.renderer), 0.04).texture };
    pm.dispose();
    locs.forEach((g, i) => {
      const e = envs[locLook[i].env];
      if (!e) return;
      g.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach((m) => { if (m.isMeshStandardMaterial && !m.envMap) { m.envMap = e; m.envMapIntensity = locLook[i].env === 'sky' ? (m === yard ? 0.3 : 0.9) : Math.min(m.envMapIntensity, 0.6); m.needsUpdate = true; } }); });
    });
  }
  const spillCol = [0xffc890, 0xa8c8ff, 0xffc8a0, 0x7090ff];

  // ================================================================ location switching (a diffusion "re-generation" between places)
  let shown = -1;
  function showLoc(i) {
    if (i === shown) return;
    shown = i;
    locs.forEach((g, k) => { g.visible = k === i; });
    const lk = locLook[i];
    W.background = lk.bg || new THREE.Color(0x202020); W.backgroundIntensity = lk.bgInt;
    W.fog = lk.fog;
    hemi.color.set(lk.hemi[0]); hemi.groundColor.set(lk.hemi[1]); hemi.intensity = lk.hemi[2];
    sun.color.set(lk.sun[0]); sun.intensity = lk.sun[1]; sun.position.set(...lk.sun[2]);
    vol.setSpill(spillCol[i], i === 3 ? 14 : 26);
  }
  showLoc(0);
  // walk-mode switching: a dip in the wall's reveal while the place changes
  let walkLoc = 0, walkFrom = 0, walkSwitchAt = -99;
  const DIP = 1.1; // seconds each side of the switch

  // ================================================================ interactive controls
  // UI switches (js/ui.js): the generated backdrop and the generation-queue screen form the AI layer; particles and
  // stage lights follow the built-in switches. All of these are always on in the film.
  const ui = ctx.ui || {};
  if (typeof ui.addLayer === 'function') ui.addLayer({ id: 'ai', label: 'AI layer', kind: 'ai', objects: [locs[0], ...aiScreens] });
  const isOn = (id) => (typeof ui.isOn === 'function' ? ui.isOn(id) : true);
  buildControls();
  function buildControls() {
    const host = ctx.ui && ctx.ui.controls;
    if (!host) return;
    if (!document.getElementById('aii-style')) {
      const st = document.createElement('style'); st.id = 'aii-style';
      st.textContent = `
        .aii { display: grid; gap: 10px; }
        .aii h4 { margin: 4px 0 0; font-size: 15px; letter-spacing: 0; color: var(--text, #eee); font-weight: 600; }
        .aii .aii-row { display: flex; flex-wrap: wrap; gap: 6px; }
        .aii .aii-row button { flex: 1 1 auto; min-width: 0; padding: 6px 8px; font-size: 13px; }
        .aii label.aii-sl { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: baseline; }
        .aii label.aii-sl input { grid-column: 1 / -1; width: 100%; accent-color: var(--tape, #f4c430); }
        .aii label.aii-sl output { color: var(--text, #eee); font-variant-numeric: tabular-nums; text-transform: none; letter-spacing: 0; }
        .aii .aii-tot { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; border: 1px solid var(--line-2, #555); padding: 8px; }
        .aii .aii-tot b { display: block; font-size: 22px; line-height: 1; color: var(--text, #eee); font-variant-numeric: tabular-nums; }
        .aii .aii-tot small { display: block; font-size: 11px; color: var(--dim, #aaa); margin-top: 3px; }
        .aii .aii-note { font-size: 12px; color: var(--dim, #aaa); margin: 0; line-height: 1.35; }
        .aii details { font-size: 12px; color: var(--dim, #aaa); }
        .aii details li { margin: 0 0 4px; }`;
      document.head.appendChild(st);
    }
    const root = document.createElement('div'); root.className = 'aii';
    const mkRow = (title, items, get, set) => {
      const h = document.createElement('h4'); h.textContent = title;
      const row = document.createElement('div'); row.className = 'aii-row'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', title);
      const btns = items.map(([id, label]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => { set(id); sync(); }); row.appendChild(b); return [id, b]; });
      const sync = () => btns.forEach(([id, b]) => b.setAttribute('aria-pressed', String(get() === id)));
      sync(); root.append(h, row); return sync;
    };
    mkRow('Follow the footprint', [[0, 'Film set'], [1, 'Data hall'], [2, 'Cooling & power'], [3, 'Where it lands']], () => walkLoc, (i) => {
      if (i === walkLoc) return; walkFrom = shown; walkLoc = i; walkSwitchAt = performance.now() / 1000 + DIP;
    });
    const h = document.createElement('h4'); h.textContent = 'Footprint ledger: what did this production use?'; root.appendChild(h);
    const totals = document.createElement('div'); totals.className = 'aii-tot'; totals.setAttribute('aria-live', 'polite');
    TOOLS.forEach((t) => {
      const l = document.createElement('label'); l.className = 'aii-sl';
      const name = document.createElement('span'); name.textContent = t.label;
      const out = document.createElement('output');
      const inp = document.createElement('input'); inp.type = 'range'; inp.min = t.min; inp.max = t.max; inp.step = t.step; inp.value = t.def;
      inp.title = t.note;
      const upd = () => { values[t.id] = +inp.value; out.textContent = `${(+inp.value).toLocaleString('en-GB')} ${t.unit}`; render(); };
      inp.addEventListener('input', upd);
      l.append(name, out, inp); root.appendChild(l);
      out.textContent = `${t.def.toLocaleString('en-GB')} ${t.unit}`;
    });
    const syncSt = mkRow('Studio grid (LED wall)', GRIDS.map((g) => [g.id, g.name]), () => sel.studio, (id) => { sel.studio = id; render(); });
    const syncDc = mkRow('Data-centre grid (AI, render, storage)', GRIDS.map((g) => [g.id, g.name]), () => sel.dc, (id) => { sel.dc = id; render(); });
    void syncSt; void syncDc;
    root.appendChild(totals);
    const note = document.createElement('p'); note.className = 'aii-note'; root.appendChild(note);
    const det = document.createElement('details');
    det.innerHTML = `<summary>How these numbers are made, and sources</summary><ul>${TOOLS.map((t) => `<li><b>${t.label}:</b> ${t.note}</li>`).join('')}<li>Generated images and the render farm are multiplied by a data-centre PUE (overhead for cooling and power): 1.54, the industry average in the Uptime Institute 2025 survey, or 1.09, Google\'s fleet, for the low case. The video and chatbot figures already include that overhead, so no PUE is added to them. Making the hardware is not included.</li>${meta.sources.map((s) => `<li>${s}</li>`).join('')}</ul>`;
    root.appendChild(det);
    function render() {
      const L = ledger(values, sel.studio, sel.dc);
      totals.innerHTML = `<div><b>${fmt(L.tot.kwh[1])}</b><small>kWh (${fmt(L.tot.kwh[0])}–${fmt(L.tot.kwh[2])})</small></div><div><b>${fmt(L.tot.co2[1])}</b><small>kgCO₂e (${fmt(L.tot.co2[0])}–${fmt(L.tot.co2[2])})</small></div>`;
      const top = [...L.rows].sort((a, b) => b.co2[1] - a.co2[1])[0];
      note.textContent = `About ${fmt(L.tot.homeDays)} days of a typical UK home's electricity. Biggest line: ${top.t.label.toLowerCase()}. Estimates, not measurements.`;
    }
    render();
    host.appendChild(root);
  }

  // ================================================================ update
  const camLocal = new THREE.Vector3();
  return {
    update(state) {
      uTime.value = state.time;
      crew.update(state.time);
      let dip = 1, loc;
      if (state.mode === 'film') {
        const t = state.localTime;
        loc = 0; for (const [ts, i] of FILM_LOC) if (t >= ts) loc = i;
        for (const [ts] of FILM_LOC.slice(1)) dip = Math.min(dip, 1 - 0.82 * (1 - smooth(0, DIP, Math.abs(t - ts))));
        let g = 'ireland'; for (const [ts, id] of FILM_GRID_STEPS) if (t >= ts) g = id;
        refreshLedger(Object.fromEntries(TOOLS.map((x) => [x.id, x.def])), 'uk', g);
      } else {
        const now = performance.now() / 1000;
        loc = now < walkSwitchAt ? walkFrom : walkLoc;
        dip = 1 - 0.82 * (1 - smooth(0, DIP, Math.abs(now - walkSwitchAt)));
        refreshLedger(values, sel.studio, sel.dc);
      }
      showLoc(loc); // film: a pure function of localTime, whether or not this bay is the active one
      const fx = isOn('particles');
      for (const k of ['cells', 'station', 'stars']) if (plumes[k]) plumes[k].visible = fx;
      screenGlow.intensity = isOn('lights') ? 1.6 : 0;
      vol.setReveal(state.reveal * dip);
      vol.update(state);
      // gentle motion in each place: a slow dolly down the aisle, drifting plumes, a turning globe
      const t = state.time;
      locs[1].position.z = state.mode === 'film' ? -3.2 + smooth(6.5, 15.1, state.localTime) * 3.0 : -1.6 + Math.sin(t * 0.05) * 1.2; // a slow dolly down the aisle
      locs[2].position.x = Math.sin(t * 0.03) * 3;
      if (state.mode === 'film') {
        const u = smooth(30.4, 49, state.localTime);
        globe.rotation.set(0.28, -Math.PI / 2 + THREE.MathUtils.degToRad(70 - 105 * u), 0);
      } else globe.rotation.set(0.28, -Math.PI / 2 + THREE.MathUtils.degToRad(40 * Math.sin(t * 0.06) + 10), 0);
      void camLocal;
    },
  };
}
