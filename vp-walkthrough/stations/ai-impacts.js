// Stage 6 · The Displaced Shoot: where the energy, water and materials behind VP and AI tools actually land.
// The LED volume dissolves from a generated film backdrop into a hyperscale data hall, out to its cooling plant and
// substation, then to a globe of the places the footprint is displaced to. A footprint ledger (UI + in-world screens)
// turns the production's digital tools into kWh, litres and kgCO2e under different grids.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadPBR, loadHDR, loadGLTF, loadTexture } from '../js/assets.js';

// ---------------------------------------------------------------- figures (all sourced; estimates are marked)
// Grid carbon intensity (gCO2/kWh, approximate annual averages) and an on-site cooling-water assumption (WUE, L/kWh)
// for a data centre in that place. WUE values are illustrative estimates by climate/cooling type, not site data.
export const GRIDS = [
  { id: 'norway', name: 'Norway', kind: 'hydro', g: 30, wue: 0.2 },
  { id: 'uk', name: 'Great Britain', kind: 'wind, gas, nuclear', g: 125, wue: 0.4 },
  { id: 'ireland', name: 'Ireland', kind: 'gas, wind', g: 260, wue: 0.4 },
  { id: 'virginia', name: 'N. Virginia', kind: 'PJM: gas, coal, nuclear', g: 350, wue: 1.0 },
  { id: 'coal', name: 'Coal-heavy grid', kind: 'e.g. Poland, S. Africa', g: 750, wue: 1.8 },
];
const PUE = [1.1, 1.2, 1.6]; // hyperscale (≈1.1) … industry average 1.56 (Uptime Institute 2024)
// Per-unit IT energy [low, central, high] in kWh. 'cloud' tools run in a data centre (PUE + cooling water applied),
// 'studio' tools run on the stage's own grid.
export const TOOLS = [
  { id: 'img', label: 'AI crowd variations', unit: 'images', min: 0, max: 2000, step: 50, def: 500, where: 'cloud', kwh: [0.001, 0.0029, 0.0115],
    note: '≈2.9 kWh per 1,000 images on average, up to ≈11 kWh for the largest model (Luccioni et al. 2023). Estimate.' },
  { id: 'vid', label: 'AI video kept on screen', unit: 's', min: 0, max: 120, step: 5, def: 30, where: 'cloud', kwh: [0.04, 0.75, 4],
    note: '≈1 kWh per 5 s clip for an open video model (Hugging Face / MIT Tech Review 2025), × ~4 takes per kept shot. Wide estimate.' },
  { id: 'txt', label: 'Chatbot queries (scripts, schedules)', unit: 'queries', min: 0, max: 5000, step: 100, def: 1000, where: 'cloud', kwh: [0.0002, 0.0003, 0.003],
    note: '0.24 Wh median Gemini prompt (Google 2025) to ≈3 Wh (de Vries 2023). Estimate.' },
  { id: 'led', label: 'LED volume shoot days (8 h)', unit: 'days', min: 0, max: 20, step: 1, def: 1, where: 'studio', kwh: [400, 700, 1200],
    note: '≈350 m² of LED at ≈250 W/m² average plus processors and brain bar. Estimate from panel specs.' },
  { id: 'rnd', label: 'Cloud render farm', unit: 'GPU node-h', min: 0, max: 2000, step: 25, def: 200, where: 'cloud', kwh: [0.4, 0.7, 1.5],
    note: 'A loaded GPU render node draws ≈0.4–1.5 kW. Estimate.' },
  { id: 'sto', label: 'Cloud storage (rushes + backups)', unit: 'TB-months', min: 0, max: 200, step: 2, def: 24, where: 'cloud', kwh: [0.5, 1.5, 4],
    note: 'Drives, servers and three replicas. Rough estimate.' },
];
const CAR_KG_PER_KM = 0.17; // average petrol car (UK DESNZ conversion factors 2024: ≈0.16–0.17 kgCO2e/km)
const HOME_KWH_DAY = 2700 / 365; // Ofgem typical UK household: 2,700 kWh a year

export function ledger(values, studioId, dcId) {
  const st = GRIDS.find((g) => g.id === studioId) || GRIDS[1];
  const dc = GRIDS.find((g) => g.id === dcId) || GRIDS[3];
  const rows = TOOLS.map((t) => {
    const n = values[t.id] ?? t.def;
    const grid = t.where === 'cloud' ? dc : st;
    const e = [0, 1, 2].map((k) => n * t.kwh[k] * (t.where === 'cloud' ? PUE[k] : 1));
    return { t, n, kwh: e, co2: e.map((x) => x * grid.g / 1000), water: t.where === 'cloud' ? e[1] * grid.wue : 0 };
  });
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const tot = {
    kwh: [0, 1, 2].map((k) => sum((r) => r.kwh[k])),
    co2: [0, 1, 2].map((k) => sum((r) => r.co2[k])),
    water: sum((r) => r.water),
  };
  tot.carKm = tot.co2[1] / CAR_KG_PER_KM; tot.homeDays = tot.kwh[1] / HOME_KWH_DAY; tot.bottles = tot.water / 0.5;
  return { rows, tot, st, dc };
}

const fmt = (x) => (x >= 100 ? Math.round(x).toLocaleString('en-GB') : x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x.toFixed(3));

// in-film ledger: the default production, with the data-centre grid stepping through locations at one beat
const FILM_GRID_STEPS = [[0, 'virginia'], [39.6, 'norway'], [41.2, 'uk'], [42.6, 'virginia'], [44.0, 'coal']];
// locations on the wall over the film segment (seconds from the segment start)
const LOCS = ['backdrop', 'hall', 'plant', 'globe'];
const FILM_LOC = [[0, 0], [11.5, 1], [25.5, 2], [45.0, 3]];

export const meta = {
  id: 'ai-impacts', number: 6,
  title: 'The Displaced Shoot',
  subtitle: 'Where the power, water and minerals go',
  summary: 'The LED wall and the AI tools do not remove a film\'s footprint, they move it: into data centres, onto grids, into cooling water, chip fabs, mines and e-waste sites. Follow it out of the stage, then fill in the footprint ledger for this production and change where the computing runs.',
  benefits: [
    'The same computing job emits roughly 25 times more CO₂ on a coal-heavy grid than on Norway\'s hydro grid: where you render matters.',
    'Per output, AI video uses far more energy than images, and images far more than text (Luccioni et al. 2023): generate fewer, better-chosen takes.',
    'Data centres used about 415 TWh in 2024, around 1.5% of world electricity, heading for about 945 TWh by 2030 (IEA, Energy and AI, 2025).',
    'Keeping hardware longer and recycling it properly cuts embodied carbon and e-waste (62 Mt of e-waste in 2022, Global E-waste Monitor 2024).',
  ],
  tools: ['LED volume (≈350 m², ≈700 kWh per 8 h day, estimate)', 'On-set render nodes', 'AI image generation (crowds, backdrops)', 'AI video generation', 'Chatbot / LLM queries', 'Cloud render farm', 'Cloud storage'],
  sources: [
    'IEA (2025) Energy and AI. Data centres ≈415 TWh in 2024 (≈1.5% of global electricity); ≈945 TWh projected for 2030.',
    'Luccioni, Jernite & Strubell (2023) Power Hungry Processing: Watts Driving the Cost of AI Deployment? (image generation ≈2.9 kWh per 1,000 inferences on average; text generation ≈0.05 kWh per 1,000).',
    'Hugging Face AI Energy Score / MIT Technology Review (May 2025) "We did the math on AI\'s energy footprint" (≈3.4 MJ ≈ 0.94 kWh for one 5 s video clip with an open model).',
    'Google (Aug 2025) Measuring the environmental impact of AI inference: median Gemini text prompt ≈0.24 Wh, ≈0.26 mL water. de Vries (2023) Joule: ≈3 Wh per LLM request (upper estimate).',
    'Li, Yang, Islam & Ren (2023) Making AI Less Thirsty: GPT-3 training ≈700,000 L of on-site freshwater evaporated (estimate); a 500 mL bottle per ~10–50 responses.',
    'Patterson et al. (2021, 2022): GPT-3 training ≈1,287 MWh; inference ≈60% of Google\'s ML energy 2019–2021.',
    'Uptime Institute Global Data Center Survey 2024: average PUE 1.56.',
    'CSO Ireland (2024) Data Centres Metered Electricity Consumption 2023: 21% of all metered electricity.',
    'EPRI (2024) Powering Intelligence: data centres ≈25% of Virginia\'s electricity in 2023.',
    'Global E-waste Monitor 2024 (ITU/UNITAR): 62 Mt generated in 2022, 22.3% documented as collected and recycled.',
    'USGS Mineral Commodity Summaries 2024: DR Congo ≈70% of mined cobalt; China ≈98% of primary gallium.',
    'Grid intensities: NESO (GB 2024 ≈125 g/kWh), Ember / EirGrid (Ireland ≈250–280), PJM (≈350), Ember (Norway ≈30; coal-heavy grids 650–900). Approximate.',
  ],
  walkLimitZ: -2,
  hotspots: [
    { id: 'led-wall', label: 'LED volume', kind: 'tech', pos: [0, 6.3, -9.4], filmT: [2, 9],
      text: 'About 1,400 LED modules. At typical brightness the wall, its processors and the brain bar can draw several hundred kWh in an 8-hour day (estimate).' },
    { id: 'ai-backdrop', label: 'Generated desert backdrop', kind: 'ai', pos: [-4.5, 2.6, -9.6], filmT: [7, 11.2],
      text: 'An image model made this plate. Each generated image used a few watt-hours in a data centre; hundreds of variations add up.' },
    { id: 'server-aisle', label: 'Hyperscale data hall', kind: 'virtual', pos: [2.4, 2.4, -9.9], filmT: [13, 22],
      text: 'Only on the wall: a cold aisle between rows of GPU servers. Real halls like this hold tens of thousands of servers and draw tens to hundreds of MW.' },
    { id: 'ledger', label: 'Footprint ledger display', kind: 'physical', pos: [6.3, 2.1, 0.6], filmT: [22.5, 28],
      text: 'A real screen on the stage floor. It totals the production\'s digital tools in kWh, litres and kgCO₂e, for the grid you choose.' },
    { id: 'cooling', label: 'Cooling towers and substation', kind: 'virtual', pos: [5.5, 3.2, -9.6], filmT: [29, 38],
      text: 'Only on the wall. Evaporative cooling towers reject the servers\' heat by evaporating water; the substation feeds the site from the grid.' },
    { id: 'render-nodes', label: 'On-set render nodes', kind: 'tech', pos: [-9.1, 1.9, 0.4], filmT: [51.5, 56.5],
      text: 'Real GPU servers that draw the wall in real time. Their chips carry embodied carbon from mining, fabs and shipping before they are switched on.' },
    { id: 'drives', label: 'Shuttle drives', kind: 'physical', pos: [-4.7, 0.75, 1.1], filmT: [52, 57],
      text: 'Hard drives carrying the day\'s footage. Every copy kept in the cloud is stored, replicated and cooled for as long as it is kept.' },
  ],
  film: {
    duration: 62,
    shots: [
      { t: 0, pos: [0, 1.75, 8.6], look: [0, 2.6, -8] },
      { t: 6, pos: [-1.0, 1.7, 6.6], look: [-0.7, 2.8, -9] },
      { t: 12, pos: [0.15, 1.68, 5.3], look: [0.05, 2.25, -10] },
      { t: 18.5, pos: [0.0, 1.62, 3.5], look: [0, 2.1, -10] },
      { t: 24, pos: [2.0, 1.7, 3.8], look: [6.2, 1.85, 0.6] },
      { t: 28.5, pos: [1.4, 1.8, 4.6], look: [3.5, 2.6, -6] },
      { t: 33, pos: [0.6, 1.85, 4.2], look: [1.5, 3.4, -10] },
      { t: 39, pos: [-2.2, 1.75, 3.2], look: [-3.0, 3.1, -10] },
      { t: 45, pos: [-0.6, 1.75, 4.4], look: [-0.5, 3.6, -10] },
      { t: 50.5, pos: [-2.6, 1.7, 3.6], look: [-6.5, 2.2, -4] },
      { t: 55, pos: [-4.4, 1.65, 3.6], look: [-8.6, 1.35, -0.4] },
      { t: 62, pos: [-0.4, 1.95, 6.4], look: [0, 3.4, -10] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 1.2, v: 0 }, { t: 5.6, v: 1 }],
    captions: [
      { t: 1.0, d: 5.2, text: 'Stage six follows the power. Every image on these walls was computed on a machine somewhere.' },
      { t: 6.4, d: 5.0, text: 'This desert was generated by an AI image model. Now follow the electricity it used.' },
      { t: 12.0, d: 5.6, text: 'Into a data centre. In 2024 they used about 415 TWh, roughly 1.5% of the world\'s electricity (IEA).' },
      { t: 17.8, d: 5.2, text: 'The IEA expects that to more than double, to about 945 TWh by 2030, with AI the main driver.' },
      { t: 23.2, d: 5.8, text: 'Rough estimates per task: a chatbot answer 0.3 Wh, an image 3 Wh, five seconds of AI video about 1 kWh.' },
      { t: 29.2, d: 5.2, text: 'Servers turn all of that into heat. Cooling towers often remove it by evaporating fresh water.' },
      { t: 34.6, d: 5.0, text: 'Training GPT-3 is estimated to have evaporated about 700,000 litres on site (Li et al., 2023).' },
      { t: 39.8, d: 5.0, text: 'Same job, different grid: on coal-heavy power it emits about 25 times more CO₂ than on Norway\'s hydro.' },
      { t: 45.2, d: 5.6, text: 'Where it lands: data centres used 21% of Ireland\'s metered electricity in 2023, about a quarter of Virginia\'s.' },
      { t: 51.0, d: 5.4, text: 'Their chips need mined cobalt, copper and gallium. In 2022 the world produced 62 million tonnes of e-waste.' },
      { t: 56.6, d: 5.6, text: 'The footprint does not vanish. It is displaced: to grids, water, mines and e-waste sites far from the set.' },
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
function drawLedger(c, W, H, L, { title = 'FOOTPRINT LEDGER', hl = null } = {}) {
  const s = W / 1280;
  c.fillStyle = '#07090b'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#f4c430'; c.fillRect(0, 0, 10 * s, H);
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#f4c430'; c.font = `700 ${34 * s}px ${FONT}`; c.fillText(title, 40 * s, 52 * s);
  c.fillStyle = '#9aa29d'; c.font = `500 ${26 * s}px ${FONT}`;
  c.fillText(`STUDIO GRID: ${L.st.name.toUpperCase()} · ${L.st.g} g/kWh     DATA CENTRE: ${L.dc.name.toUpperCase()} · ${L.dc.g} g/kWh`, 40 * s, 88 * s);
  const max = Math.max(1, ...L.rows.map((r) => r.co2[1]));
  L.rows.forEach((r, i) => {
    const y = 128 * s + i * 58 * s;
    c.fillStyle = '#eeece4'; c.font = `600 ${27 * s}px ${FONT}`;
    c.fillText(`${r.t.label}`, 40 * s, y + 24 * s);
    c.fillStyle = '#9aa29d'; c.font = `500 ${22 * s}px ${FONT}`;
    c.fillText(`${fmt(r.n)} ${r.t.unit} · ${fmt(r.kwh[1])} kWh${r.water ? ` · ${fmt(r.water)} L` : ''}`, 40 * s, y + 48 * s);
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
  big(40 * s, fmt(L.tot.kwh[1]), 'kWh', `range ${fmt(L.tot.kwh[0])}–${fmt(L.tot.kwh[2])} · ≈${fmt(L.tot.homeDays)} UK home-days`);
  big(470 * s, fmt(L.tot.water), 'L', `cooling water · ≈${fmt(L.tot.bottles)} bottles`);
  big(860 * s, fmt(L.tot.co2[1]), 'kgCO₂e', `≈${fmt(L.tot.carKm)} km by petrol car`);
  c.fillStyle = '#5d625f'; c.font = `500 ${19 * s}px ${FONT}`;
  c.fillText('ESTIMATES · operational energy only, embodied hardware carbon not included · sources in the stage panel', 40 * s, H - 16 * s);
  if (hl) { c.strokeStyle = '#f4c430'; c.lineWidth = 4 * s; c.strokeRect(2 * s, 2 * s, W - 4 * s, H - 4 * s); }
}

// rack-front material: canvas albedo + an LED emissive map that blinks per server, per instance, from uTime
function rackMaterials(uTime) {
  const U = 42;
  const front = canvasTex(256, 1024, (c, w, h) => {
    c.fillStyle = '#0d0f11'; c.fillRect(0, 0, w, h);
    const r = mulberry(5);
    let u = 1;
    while (u < U - 1) {
      const n = r() < 0.7 ? 2 : r() < 0.5 ? 1 : 4; // 2U GPU servers mostly
      const y0 = h - (u + n) * (h / U), hh = n * (h / U) - 2;
      c.fillStyle = r() < 0.15 ? '#1b1e21' : '#16181b'; c.fillRect(14, y0, w - 28, hh);
      c.fillStyle = '#0a0b0c';
      for (let x = 40; x < w - 50; x += 7) for (let y = y0 + 4; y < y0 + hh - 3; y += 6) c.fillRect(x + ((y / 6) % 2) * 3, y, 3, 3); // mesh grille
      c.fillStyle = '#2c3034'; c.fillRect(14, y0, 18, hh); c.fillRect(w - 32, y0, 18, hh); // ears
      u += n;
    }
    c.fillStyle = '#26292c'; c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h);
  });
  const leds = canvasTex(256, 1024, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    for (let u = 1; u < U - 1; u++) {
      const y = h - (u + 0.5) * (h / U);
      c.fillStyle = '#39ff8a'; c.fillRect(w - 46, y - 2, 5, 4);
      c.fillStyle = u % 3 ? '#4fb6ff' : '#ffb03a'; c.fillRect(w - 38, y - 2, 5, 4);
      c.fillStyle = '#39ff8a'; c.fillRect(22, y - 1, 4, 3);
    }
  });
  const m = new THREE.MeshStandardMaterial({ map: front, emissive: 0xffffff, emissiveMap: leds, emissiveIntensity: 2.4, roughness: 0.55, metalness: 0.4 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vInstP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 ip = vec3(0.0);\n#ifdef USE_INSTANCING\nip = instanceMatrix[3].xyz;\n#endif\nvInstP = ip + modelMatrix[3].xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vInstP;\nuniform float uTime;')
      .replace('#include <emissivemap_fragment>', `
        #ifdef USE_EMISSIVEMAP
          vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
          vec2 cell = floor(vEmissiveMapUv * vec2(8.0, 42.0));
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
function plumeMaterial(uTime, color = 0xe8e4dc) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTime, uColor: { value: new THREE.Color(color) }, uScale: { value: 900 } },
    vertexShader: `
      attribute vec4 aSeed; // x,z jitter, phase, speed
      uniform float uTime; uniform float uScale; varying float vA;
      void main() {
        float ph = fract(aSeed.z + uTime * aSeed.w);
        vec3 p = position + vec3(aSeed.x * (0.4 + ph * 3.0) + ph * ph * 9.0, ph * 22.0, aSeed.y * (0.4 + ph * 3.0) - ph * 2.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uScale * (1.6 + ph * 7.0) / -mv.z;
        vA = smoothstep(0.0, 0.08, ph) * (1.0 - ph) * 0.42;
      }`,
    fragmentShader: `
      uniform vec3 uColor; varying float vA;
      void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; float a = (1.0 - r); if (a <= 0.0) discard; gl_FragColor = vec4(uColor, a * a * vA); }`,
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

function lattice(h, w0, w1) {
  // a steel lattice pylon from thin boxes (merged)
  const parts = [];
  const leg = (x, z) => { const g = new THREE.BoxGeometry(0.18, h, 0.18); const lean = (w0 - w1) / 2 / h; g.translate(0, h / 2, 0); const m = new THREE.Matrix4().makeShear(0, 0, -Math.sign(x) * lean, -Math.sign(z) * lean, 0, 0); g.applyMatrix4(m); g.translate(x, 0, z); return g; };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(leg(sx * w0 / 2, sz * w0 / 2));
  for (let k = 0; k < 8; k++) { // cross bracing
    const y = h * (k + 0.5) / 9, wd = w0 + (w1 - w0) * y / h;
    for (const rz of [0, Math.PI / 2]) for (const f of [-1, 1]) { const g = new THREE.BoxGeometry(wd * 1.3, 0.08, 0.08); g.rotateZ(k % 2 ? 0.7 : -0.7); g.translate(0, y, f * wd / 2); g.rotateY(rz); parts.push(g); }
  }
  for (const y of [h * 0.72, h * 0.86, h]) { const g = new THREE.BoxGeometry(w1 * 4.2, 0.22, 0.3); g.translate(0, y, 0); parts.push(g); }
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
  const sel = { studio: 'uk', dc: 'virginia' };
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
  const queueTex = canvasTex(640, 360, (c, w, h) => {
    c.fillStyle = '#07090b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#6fc3ff'; c.font = `700 26px ${FONT}`; c.fillText('GENERATION QUEUE · crowd_v3', 20, 36);
    const r = mulberry(3);
    for (let i = 0; i < 24; i++) { const x = 20 + (i % 8) * 76, y = 56 + Math.floor(i / 8) * 96; const g = c.createLinearGradient(x, y, x, y + 86); g.addColorStop(0, `hsl(${25 + r() * 20},45%,${40 + r() * 20}%)`); g.addColorStop(1, `hsl(${200 + r() * 30},20%,${20 + r() * 15}%)`); c.fillStyle = g; c.fillRect(x, y, 68, 86); for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(20,15,12,${0.4 + r() * 0.4})`; c.beginPath(); c.arc(x + 8 + r() * 52, y + 50 + r() * 26, 4 + r() * 4, 0, 7); c.fill(); } }
  });
  const powerTex = canvasTex(640, 360, (c, w, h) => {
    c.fillStyle = '#07090b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f4c430'; c.font = `700 26px ${FONT}`; c.fillText('VOLUME POWER · kW', 20, 36);
    c.strokeStyle = '#26292c'; for (let y = 80; y < h; y += 50) { c.beginPath(); c.moveTo(20, y); c.lineTo(w - 20, y); c.stroke(); }
    c.strokeStyle = '#f4c430'; c.lineWidth = 3; c.beginPath();
    for (let x = 20; x < w - 20; x += 4) { const v = 0.55 + 0.25 * Math.sin(x * 0.02) + 0.08 * Math.sin(x * 0.13); c.lineTo(x, h - 30 - v * 220); } c.stroke();
    c.fillStyle = '#eeece4'; c.font = `800 54px ${FONT}`; c.fillText('92 kW', w - 190, 92);
  });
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
  {
    const L = locs[1];
    const Z0 = -10.4, Z1 = -96, rackW = 0.6, rackD = 1.2, rackH = 2.3;
    const floorTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#9aa0a4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5e6367'; c.lineWidth = 4; c.strokeRect(0, 0, w, h); });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(60 / 0.6, 100 / 0.6);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 100), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, metalness: 0.1 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -55); L.add(floor);
    const perfTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#7d8388'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a2e31'; for (let x = 16; x < w; x += 14) for (let y = 16; y < h; y += 14) { c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fill(); } c.strokeStyle = '#4c5155'; c.lineWidth = 6; c.strokeRect(0, 0, w, h); });
    perfTex.wrapS = perfTex.wrapT = THREE.RepeatWrapping; perfTex.repeat.set(3, (Z0 - Z1) / 0.6);
    const perfM = new THREE.MeshStandardMaterial({ map: perfTex, roughness: 0.5, metalness: 0.3 });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(60, 100), new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.9 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 5.6, -55); L.add(ceil);
    const aisles = [-12, -6, 0, 6, 12];
    const nPer = Math.floor((Z0 - Z1) / rackW);
    const rackG = new THREE.BoxGeometry(rackW, rackH, rackD); rackG.translate(0, rackH / 2, 0);
    // a rack's front is its +z face; rotate so fronts face the cold aisle
    const racks = new THREE.InstancedMesh(rackG, rackMats, aisles.length * 2 * nPer);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    aisles.forEach((c) => {
      for (const side of [-1, 1]) for (let k = 0; k < nPer; k++) {
        const z = Z0 - rackW / 2 - k * rackW, x = c + side * (0.9 + rackD / 2);
        q.setFromAxisAngle(up, side < 0 ? Math.PI / 2 : -Math.PI / 2);
        racks.setMatrixAt(n++, m4.compose(new THREE.Vector3(x, 0, z), q, sc));
      }
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.8, Z0 - Z1), perfM); strip.rotation.x = -Math.PI / 2; strip.position.set(c, 0.004, (Z0 + Z1) / 2); L.add(strip);
    });
    racks.instanceMatrix.needsUpdate = true; L.add(racks);
    // hot-aisle containment: roof panels + end doors between rows, overhead cable trays, light strips over cold aisles
    const glassM = new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.15, metalness: 0.5, transparent: true, opacity: 0.85 });
    const trayM = new THREE.MeshStandardMaterial({ color: 0xd8a51c, roughness: 0.5, metalness: 0.2 });
    const lightM = new THREE.MeshBasicMaterial({ color: 0xdfeeff });
    const steelM = new THREE.MeshStandardMaterial({ color: 0x3a3f44, roughness: 0.5, metalness: 0.7 });
    const hotLabel = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#b8321e'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `700 40px ${FONT}`; c.fillText('HOT AISLE 45°C', 14, 46); });
    const parts = { glass: [], tray: [], light: [], steel: [] };
    [-9, -3, 3, 9].forEach((hx) => {
      parts.glass.push(new THREE.BoxGeometry(1.8, 0.04, Z0 - Z1).translate(hx, rackH + 0.1, (Z0 + Z1) / 2));
      parts.glass.push(new THREE.BoxGeometry(1.8, rackH, 0.05).translate(hx, rackH / 2, Z0 + 0.05));
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), new THREE.MeshBasicMaterial({ map: hotLabel })); tag.position.set(hx, rackH - 0.25, Z0 + 0.09); L.add(tag);
      parts.steel.push(new THREE.BoxGeometry(0.5, 0.35, Z0 - Z1).translate(hx, 3.3, (Z0 + Z1) / 2)); // busway / duct
    });
    aisles.forEach((c) => {
      for (const s of [-1, 1]) parts.tray.push(new THREE.BoxGeometry(0.5, 0.08, Z0 - Z1).translate(c + s * 1.5, rackH + 0.55, (Z0 + Z1) / 2));
      parts.light.push(new THREE.BoxGeometry(0.16, 0.05, Z0 - Z1).translate(c, 4.3, (Z0 + Z1) / 2));
      for (let z = Z0 - 3; z > Z1; z -= 6) parts.steel.push(new THREE.BoxGeometry(0.04, 1.8, 0.04).translate(c + 1.5, 4.0, z), new THREE.BoxGeometry(0.04, 1.8, 0.04).translate(c - 1.5, 4.0, z));
    });
    L.add(new THREE.Mesh(mergeGeometries(parts.glass), glassM), new THREE.Mesh(mergeGeometries(parts.tray), trayM), new THREE.Mesh(mergeGeometries(parts.light), lightM), new THREE.Mesh(mergeGeometries(parts.steel), steelM));
    // displays: one hanging over the central cold aisle, three on the end wall
    const hang = new THREE.Group(); hang.position.set(0, 3.5, -19); L.add(hang);
    const hb = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.58, 0.08), steelM); hang.add(hb);
    const hs = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4625), screenMat(ledgerTex, 1.0)); hs.position.z = 0.045; hang.add(hs);
    for (const sx of [-1, 1]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6), steelM); rod.position.set(sx * 1.1, 1.6, 0); hang.add(rod); }
    const endWall = new THREE.Mesh(new THREE.PlaneGeometry(60, 5.6), new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.8 })); endWall.position.set(0, 2.8, Z1 - 0.5); L.add(endWall);
    [-14, 0, 14].forEach((x) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.5), screenMat(ledgerTex, 1.1)); s.position.set(x, 3.4, Z1 - 0.4); L.add(s); });
    locLook.push({ bg: new THREE.Color(0x1a2430), bgInt: 1, fog: new THREE.FogExp2(0x1e2a36, 0.016), hemi: [0xcfe0ff, 0x5a6470, 2.4], sun: [0xe6f0ff, 1.6, [4, 30, 18]] });
  }

  // ---------------- 2 · outside: cooling towers with vapour plumes, chillers, water pipes, substation and pylons
  {
    const L = locs[2];
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), yard || new THREE.MeshStandardMaterial({ color: 0x7a7670, roughness: 0.9 }));
    if (yard) { yard.map.repeat.set(140, 140); yard.normalMap.repeat.set(140, 140); yard.roughnessMap.repeat.set(140, 140); yard.color.set(0xd2ccc2); }
    ground.rotation.x = -Math.PI / 2; L.add(ground);
    // data-hall building (left)
    const fac = facade || new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.5 });
    const fac2 = fac.clone(); // per-face repeats
    [fac, fac2].forEach((m, k) => { if (m.map) ['map', 'normalMap', 'roughnessMap'].forEach((s) => { m[s] = m[s].clone(); m[s].repeat.set(k ? 18 : 30, 4); m[s].needsUpdate = true; }); });
    const roofM = new THREE.MeshStandardMaterial({ color: 0x5c6064, roughness: 0.8, metalness: 0.3 });
    const bld = new THREE.Mesh(new THREE.BoxGeometry(64, 15, 110), [fac, fac, roofM, roofM, fac2, fac2]);
    bld.position.set(-40, 7.5, -95); L.add(bld);
    const bandM = new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.6 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(64.2, 1.2, 110.2), bandM); band.position.set(-40, 15, -95); L.add(band);
    // big screen on the facade showing the ledger
    const bill = new THREE.Mesh(new THREE.PlaneGeometry(14, 7.875), screenMat(ledgerTex, 1.2)); bill.position.set(-26, 7.6, -39.9); L.add(bill);
    // rooftop chillers
    const chG = new THREE.BoxGeometry(2.4, 1.8, 9); chG.translate(0, 0.9, 0);
    const fanTex = canvasTex(128, 512, (c, w, h) => { c.fillStyle = '#4a4f54'; c.fillRect(0, 0, w, h); for (let y = 64; y < h; y += 128) { c.fillStyle = '#1b1e21'; c.beginPath(); c.arc(64, y, 54, 0, 7); c.fill(); c.strokeStyle = '#5a6066'; c.lineWidth = 3; for (let a = 0; a < 5; a++) { c.beginPath(); c.moveTo(64, y); c.lineTo(64 + Math.cos(a * 1.26) * 50, y + Math.sin(a * 1.26) * 50); c.stroke(); } } });
    const chM = [new THREE.MeshStandardMaterial({ color: 0x8c9196, roughness: 0.5, metalness: 0.6 })]; chM.push(chM[0], new THREE.MeshStandardMaterial({ map: fanTex, roughness: 0.6, metalness: 0.5 }), chM[0], chM[0], chM[0]);
    const nCh = low ? 18 : 36;
    const chillers = new THREE.InstancedMesh(chG, chM, nCh);
    for (let i = 0; i < nCh; i++) chillers.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-68 + (i % 18) * 3.2, 15.6, -52 - Math.floor(i / 18) * 12));
    L.add(chillers);
    // mechanical-draft cooling towers (right) with plumes
    const twM = new THREE.MeshStandardMaterial({ color: 0x9da3a8, roughness: 0.7, metalness: 0.2 });
    const louvreTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#6b7176'; c.fillRect(0, 0, w, h); c.fillStyle = '#2b3034'; for (let y = 0; y < h; y += 12) c.fillRect(0, y, w, 6); });
    louvreTex.wrapS = louvreTex.wrapT = THREE.RepeatWrapping; louvreTex.repeat.set(2, 1);
    const louvM = new THREE.MeshStandardMaterial({ map: louvreTex, roughness: 0.8, metalness: 0.3 });
    const plumeSrc = [];
    const nT = low ? 4 : 6;
    for (let i = 0; i < nT; i++) {
      const x = 10 + i * 8.4, z = -58;
      const body = new THREE.Mesh(new THREE.BoxGeometry(8, 7, 8), twM); body.position.set(x, 4.5, z); L.add(body);
      const louv = new THREE.Mesh(new THREE.BoxGeometry(8.05, 2.6, 8.05), louvM); louv.position.set(x, 1.3, z); L.add(louv);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.3, 2.6, 24, 1, true), twM); stack.position.set(x, 9.3, z); L.add(stack);
      plumeSrc.push([x, 10.4, z]);
    }
    L.add(plumePoints(plumeMaterial(uTime), plumeSrc, low ? 70 : 140, mulberry(77)));
    // water: big supply/return pipes from towers to the building, plus a storage tank
    const pipeM = pipeTex ? new THREE.MeshStandardMaterial({ map: pipeTex[0], normalMap: pipeTex[1], roughnessMap: pipeTex[2], metalness: 0.5, color: 0x7fa6c4 }) : new THREE.MeshStandardMaterial({ color: 0x4a7aa0, roughness: 0.4, metalness: 0.5 });
    const pipeParts = [];
    for (const [y, dz] of [[1.4, 0], [1.4, 1.6]]) {
      const a = new THREE.CylinderGeometry(0.55, 0.55, 54, 20, 1); a.rotateZ(Math.PI / 2); a.translate(17, y, -46 + dz); pipeParts.push(a);
      for (let x = -8; x < 44; x += 6) pipeParts.push(new THREE.BoxGeometry(0.3, y, 1.8).translate(x, y / 2, -46 + 0.8));
    }
    const riser = new THREE.CylinderGeometry(0.55, 0.55, 8, 20); riser.translate(-8, 5, -46); pipeParts.push(riser);
    L.add(new THREE.Mesh(mergeGeometries(pipeParts.map((g) => g.toNonIndexed())), pipeM));
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 12, 40), new THREE.MeshStandardMaterial({ color: 0xc9ccc8, roughness: 0.45, metalness: 0.5 })); tank.position.set(52, 6, -88); L.add(tank);
    // substation: transformers, gantries, fence
    const trM = plate || new THREE.MeshStandardMaterial({ color: 0x6f7a74, roughness: 0.5, metalness: 0.6 });
    if (plate) plate.color.set(0x8a948e);
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(4.2, 4, 3), trM); t.position.set(2 + i * 7, 2, -84); L.add(t);
      for (let k = 0; k < 3; k++) { const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.4 })); ins.position.set(2 + i * 7 - 1.2 + k * 1.2, 4.9, -84); L.add(ins); }
    }
    const gantry = lattice(14, 1.6, 1.0);
    const pylonM = new THREE.MeshStandardMaterial({ color: 0x8e9499, roughness: 0.55, metalness: 0.7 });
    [[-1, -92], [22, -92]].forEach(([x, z]) => { const g = new THREE.Mesh(gantry, pylonM); g.position.set(x, 0, z); L.add(g); });
    const pylonG = lattice(38, 6, 1.6);
    const pyl = [[40, -130], [100, -170], [170, -215], [250, -265], [340, -320], [-30, -170], [-60, -260], [-95, -350]];
    const pylons = new THREE.InstancedMesh(pylonG, pylonM, pyl.length);
    pyl.forEach(([x, z], i) => { const a = i < 5 ? -0.6 : 0.33; pylons.setMatrixAt(i, new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, z)); });
    L.add(pylons);
    // conductors: catenaries between pylons (and into the substation)
    const wireM = new THREE.LineBasicMaterial({ color: 0x2a2c2e });
    const chains = [[[22, -92], ...pyl.slice(0, 5)], [[-1, -92], ...pyl.slice(5)]];
    chains.forEach((ch) => {
      for (const off of [-6.5, 0, 6.5]) for (const hy of [27, 32.5]) {
        const pts = [];
        for (let k = 0; k < ch.length - 1; k++) {
          const [ax, az] = ch[k], [bx, bz] = ch[k + 1];
          const ha = k === 0 ? 12 : hy + 0.5, hb = hy + 0.5;
          const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len;
          for (let s = 0; s <= 16; s++) { const u = s / 16; pts.push(new THREE.Vector3(ax + dx * u + nx * off * (k === 0 ? u : 1), ha + (hb - ha) * u - Math.sin(u * Math.PI) * len * 0.03, az + dz * u + nz * off * (k === 0 ? u : 1))); }
        }
        L.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireM));
      }
    });
    locLook.push({ bg: sky, bgInt: 0.75, fog: new THREE.Fog(0xb8a898, 90, 700), hemi: [0xffe0c4, 0x4a4440, 0.9], sun: [0xffc890, 2.6, [70, 32, 90]] });
  }

  // ---------------- 3 · where it lands: a globe with arcs from the studio to the places the footprint goes
  const SITES = [
    { name: 'IRELAND', note: 'data centres: 21% of electricity (2023)', lon: -6.3, lat: 53.3, c: '#f4c430' },
    { name: 'N. VIRGINIA', note: 'data centres: ~25% of state electricity', lon: -77.5, lat: 39.0, c: '#f4c430' },
    { name: 'ARIZONA', note: 'cooling water in a drought region', lon: -112, lat: 33.4, c: '#6fc3ff' },
    { name: 'CHILE', note: 'copper and lithium; data-centre water disputes', lon: -70.6, lat: -23.6, c: '#ff8a5c' },
    { name: 'DR CONGO', note: '~70% of mined cobalt', lon: 25.5, lat: -10.7, c: '#ff8a5c' },
    { name: 'GHANA', note: 'e-waste: Agbogbloshie, Accra', lon: -0.2, lat: 5.6, c: '#c47cff' },
    { name: 'NORWAY', note: 'hydro power ≈ 30 g CO₂/kWh', lon: 8.5, lat: 60.5, c: '#5fe09a' },
    { name: 'TAIWAN', note: 'chip fabs: ultrapure water, power', lon: 121, lat: 24, c: '#6fc3ff' },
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
    const labelTex = (s) => canvasTex(640, 150, (c, w, h) => {
      c.fillStyle = 'rgba(6,8,10,0.82)'; c.fillRect(0, 0, w, h); c.fillStyle = s.c; c.fillRect(0, 0, 10, h);
      c.fillStyle = s.c; c.font = `800 64px ${FONT}`; c.fillText(s.name, 28, 66);
      c.fillStyle = '#eeece4'; c.font = `500 40px ${FONT}`; c.fillText(s.note, 28, 120);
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
      spr.scale.set(8.5, 2.0, 1); spr.center.set(0, 0.5); spr.position.copy(p).multiplyScalar(1.09); globe.add(spr);
    });
    // stars
    const sp = [], r = mulberry(31);
    for (let i = 0; i < (low ? 800 : 1600); i++) { const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(300); if (v.z < 60) sp.push(v.x, Math.abs(v.y) * 0.9 - 20, v.z); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    L.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xbfd0ff, size: 1.3, sizeAttenuation: false, fog: false })));
    locLook.push({ bg: new THREE.Color(0x020409), bgInt: 1, fog: null, hemi: [0x8090b0, 0x101010, 0.4], sun: [0xffffff, 0.5, [0, 20, 10]] });
  }
  vol.setSpill(0xffd2a0, 26);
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
  buildControls();
  function buildControls() {
    const host = ctx.ui && ctx.ui.controls;
    if (!host) return;
    if (!document.getElementById('aii-style')) {
      const st = document.createElement('style'); st.id = 'aii-style';
      st.textContent = `
        .aii { display: grid; gap: 10px; }
        .aii h4 { margin: 4px 0 0; font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: var(--dim, #aaa); font-weight: 600; }
        .aii .aii-row { display: flex; flex-wrap: wrap; gap: 6px; }
        .aii .aii-row button { flex: 1 1 auto; min-width: 0; padding: 6px 8px; font-size: 13px; }
        .aii label.aii-sl { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: baseline; }
        .aii label.aii-sl input { grid-column: 1 / -1; width: 100%; accent-color: var(--tape, #f4c430); }
        .aii label.aii-sl output { color: var(--text, #eee); font-variant-numeric: tabular-nums; text-transform: none; letter-spacing: 0; }
        .aii .aii-tot { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; border: 1px solid var(--line-2, #555); padding: 8px; }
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
    det.innerHTML = `<summary>How these numbers are made, and sources</summary><ul>${TOOLS.map((t) => `<li><b>${t.label}:</b> ${t.note}</li>`).join('')}<li>Cloud tools are multiplied by a data-centre PUE of 1.2 (range 1.1–1.6) and use the cooling-water rate assumed for that location (estimate). Embodied carbon of the hardware is not included.</li>${meta.sources.map((s) => `<li>${s}</li>`).join('')}</ul>`;
    root.appendChild(det);
    function render() {
      const L = ledger(values, sel.studio, sel.dc);
      totals.innerHTML = `<div><b>${fmt(L.tot.kwh[1])}</b><small>kWh (${fmt(L.tot.kwh[0])}–${fmt(L.tot.kwh[2])})</small></div><div><b>${fmt(L.tot.water)}</b><small>litres cooling water</small></div><div><b>${fmt(L.tot.co2[1])}</b><small>kgCO₂e (${fmt(L.tot.co2[0])}–${fmt(L.tot.co2[2])})</small></div>`;
      const top = [...L.rows].sort((a, b) => b.co2[1] - a.co2[1])[0];
      note.textContent = `≈ ${fmt(L.tot.carKm)} km in a petrol car, or ${fmt(L.tot.homeDays)} days of a UK home's electricity. Biggest line: ${top.t.label.toLowerCase()}. Estimates, not measurements.`;
    }
    render();
    host.appendChild(root);
  }

  // ================================================================ update
  const camLocal = new THREE.Vector3();
  return {
    update(state) {
      uTime.value = state.time;
      let dip = 1, loc;
      if (state.mode === 'film') {
        const t = state.localTime;
        loc = 0; for (const [ts, i] of FILM_LOC) if (t >= ts) loc = i;
        for (const [ts] of FILM_LOC.slice(1)) dip = Math.min(dip, 1 - 0.82 * (1 - smooth(0, DIP, Math.abs(t - ts))));
        let g = 'virginia'; for (const [ts, id] of FILM_GRID_STEPS) if (t >= ts) g = id;
        refreshLedger(Object.fromEntries(TOOLS.map((x) => [x.id, x.def])), 'uk', g);
      } else {
        const now = performance.now() / 1000;
        loc = now < walkSwitchAt ? walkFrom : walkLoc;
        dip = 1 - 0.82 * (1 - smooth(0, DIP, Math.abs(now - walkSwitchAt)));
        refreshLedger(values, sel.studio, sel.dc);
      }
      showLoc(loc); // film: a pure function of localTime, whether or not this bay is the active one
      vol.setReveal(state.reveal * dip);
      vol.update(state);
      // gentle motion in each place: a slow dolly down the aisle, drifting plumes, a turning globe
      const t = state.time;
      locs[1].position.z = Math.sin(t * 0.05) * 3 + (state.mode === 'film' ? Math.min(Math.max(state.localTime - 11.5, 0), 14) * 0.45 - 3 : 0);
      locs[2].position.x = Math.sin(t * 0.03) * 3;
      if (state.mode === 'film') {
        const u = smooth(45, 62, state.localTime);
        globe.rotation.set(0.28, -Math.PI / 2 + THREE.MathUtils.degToRad(70 - 105 * u), 0);
      } else globe.rotation.set(0.28, -Math.PI / 2 + THREE.MathUtils.degToRad(40 * Math.sin(t * 0.06) + 10), 0);
      void camLocal;
    },
  };
}
