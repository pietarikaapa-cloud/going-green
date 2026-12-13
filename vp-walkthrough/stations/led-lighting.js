// Stage 5: LED lighting and cleaner power.
// A café window set in front of a golden-hour seafront on the LED wall, with two switchable lighting rigs
// (tungsten + HMI on a diesel generator, or LED panels + wall light on grid / battery) and a live power readout.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadTexture, loadGLTF } from '../js/assets.js';

// sourced CC0 scans and models (Poly Haven), see assets/CREDITS.md
const TXL = (id, kind, r) => loadTexture(`assets/textures/${id}/${id}_${kind}_1k.jpg`, { srgb: kind === 'diff', repeat: [r, r] }).catch(() => null);
const GLL = (id) => loadGLTF(`assets/models/${id}/${id}_1k.gltf`).catch(() => null);

// ---------- the numbers (approximate, shown on the readout) ----------
const RIGS = {
  conv: { name: 'Tungsten on location', detail: '3 × 2 kW fresnel + 2.5 kW HMI', kw: 3 * 2.0 + 2.7 },
  led: { name: 'LED on location', detail: '3 × LED soft panel', kw: 3 * 0.45 },
  // On the stage the wall is part of the lighting: 30 kW wall + 4 kW render computers and processors (the
  // same assumption as stage six), plus the air-conditioning a closed stage needs to remove that heat.
  stage: { name: 'LED stage', detail: '3 × LED panel + LED wall, computers, cooling', kw: 3 * 0.45 + 30 + 4, cooled: true },
};
const SOURCES = {
  diesel: { name: 'Diesel generator (location)', f: 0.3 * 2.69 },  // assumed 0.3 L per kWh × 2.69 kg CO2 per litre (US EPA: 10,180 g per US gallon)
  grid: { name: 'Grid, Great Britain 2024', f: 0.125 },  // NESO: GB grid averaged 125 g CO2/kWh in 2024
  world: { name: 'Grid, world average 2024', f: 0.473 }, // Ember (2025): world average 473 g CO2/kWh in 2024
  battery: { name: 'Battery, charged from grid', f: 0.125 / 0.9 }, // assumed 90 % round trip
};
const COP = 3; // air-conditioning: about 1 kW of electricity removes 3 kW of heat

function calc(kw, f, hours, dieselShare, cooled) {
  const heat = kw, cool = kw / COP, el = kw + (cooled ? cool : 0); // a closed stage pays for its cooling
  const kwh = el * hours;
  return { kw: el, kwh, co2: kwh * f, heat, cool, litres: kwh * 0.3 * dieselShare, hours };
}

export const meta = {
  id: 'led-lighting', number: 5,
  title: 'LED lighting and cleaner power',
  subtitle: 'Lamps, fuel and the wall',
  summary: 'A café window scene compared three ways: shot on location with tungsten fresnels and an HMI on a diesel generator, on location with LED panels, or on this LED stage, where the wall lights the set but draws far more power than the lamps. The readout shows the power, energy, emissions and heat of each for a shoot day, and keeps the lamp saving apart from the fuel saving.',
  benefits: [
    'LED panels turn more of their power into light and less into heat than tungsten lamps, so the set needs less power and less air-conditioning.',
    'LEDs dim and change colour at the fixture, so fewer gels, lamp changes and fixtures on the truck.',
    'On a virtual production stage the LED wall is also a light source: the sunset on the wall lights the set in matching colour. But the wall, its computers and the cooling they need draw far more than the lamps they replace.',
    'Mains power instead of a diesel generator cuts emissions per kWh: in this model about 0.81 kg CO₂ for diesel against 0.125 kg for the 2024 GB grid and 0.473 kg for the 2024 world average. How clean the stage is depends on its grid.',
  ],
  tools: [
    'LED volume and the render computers driving it (30 kW + 4 kW in this model, as in stage six)',
    'Tungsten fresnels (3 × 2 kW) and an HMI (2.5 kW, counted as 2.7 kW with its ballast)',
    'LED soft panels (3, counted as 0.45 kW each)',
    'Diesel generator (location only; studios run on house power) or grid power, with or without a battery unit',
  ],
  sources: [
    'NESO (2025) Britain\'s Electricity Explained: 2024 Review. GB grid average 125 g CO₂/kWh in 2024. neso.energy',
    'US EPA, Greenhouse gas emissions from a typical passenger vehicle: burning a US gallon of diesel emits 10,180 g CO₂ (≈2.69 kg per litre). epa.gov',
    'Ember (2025) Global Electricity Review 2025: world average 473 g CO₂/kWh in 2024. ember-energy.org',
    'Filmakademie Baden-Württemberg (2022) Green Screens, Green Pixels and Green Shooting: in its LED-wall production the wall used about a fifth of the energy, and pre- and post-production about two-thirds (checked via search excerpt). animationsinstitut.de',
    'Assumptions of this model, not measured figures: lamp wattages above, an LED wall of 30 kW with 4 kW of computers, a generator burning 0.3 L of diesel per kWh, a battery returning 90% of the energy put in, and air-conditioning moving 3 kW of heat per kW of electricity.',
  ],
  walkLimitZ: -1.5,
  hotspots: [
    { id: 'window', label: 'Café window flat', kind: 'physical', pos: [-2.85, 2.3, -4.5],
      text: 'A real timber wall with a window, built only as big as the shot needs. Through it, the LED wall supplies the view.' },
    { id: 'table', label: 'Table, chairs and lamp', kind: 'physical', pos: [0.4, 1.15, -3.2],
      text: 'Real props the actors touch. They are lit partly by the sunset on the LED wall, so the colours match.' },
    { id: 'sea', label: 'Golden-hour seafront', kind: 'virtual', pos: [-6.5, 3.6, -8.6],
      text: 'The promenade, sea and town exist only in the real-time scene. Golden hour lasts all day, so no reshoots chasing the sun.' },
    { id: 'tungsten', label: 'Tungsten fresnels and HMI', kind: 'tech', pos: [-3.7, 2.75, -0.6],
      text: 'Classic film lamps. A tungsten lamp turns most of its power into heat, so it is hot as well as bright.' },
    { id: 'ledpanel', label: 'LED soft panel', kind: 'tech', pos: [3.1, 3.0, 0.9],
      text: 'In this model each panel is counted at 0.45 kW against 2 kW for a tungsten fresnel. Colour and brightness are set at the panel.' },
    { id: 'generator', label: 'Stage power', kind: 'tech', pos: [10.6, 1.9, 3.2],
      text: 'A studio runs on house power: no generator is allowed inside a sound stage. A location shoot would park a diesel generator outside, and every litre burnt releases about 2.7 kg of CO₂ (US EPA).' },
    { id: 'battery', label: 'Battery power cart', kind: 'tech', pos: [-9.3, 1.6, 2.3],
      text: 'Stores grid electricity (125 g CO₂ per kWh on average in Great Britain in 2024, NESO) and runs the LED rig silently, with no exhaust.' },
  ],
  film: {
    duration: 32,
    shots: [
      { t: 0, pos: [0, 1.7, 8.5], look: [0, 2.2, -8] },
      { t: 7.5, pos: [1.6, 1.75, 6.2], look: [8.5, 2.1, -0.5] },
      { t: 16, pos: [-2.9, 1.75, 3.9], look: [-6.3, 1.9, 0.0] },
      { t: 24.5, pos: [1.9, 1.5, 0.3], look: [0.0, 1.25, -4.5] },
      { t: 32, pos: [0.9, 1.3, -1.0], look: [-0.3, 1.3, -5.0] },
    ],
    reveal: [{ t: 0, v: 0 }, { t: 1.5, v: 0 }, { t: 7, v: 1 }],
    captions: [
      { t: 1, d: 5.6, text: 'A café window set. Through the glass, a golden-hour seafront appears on the LED wall.' },
      { t: 7, d: 6, text: 'For comparison, the same scene shot on location: tungsten fresnels and an HMI, on a diesel generator outside.' },
      { t: 13.4, d: 6, text: 'Swap to LED panels on the same generator and the lighting energy falls by about 85%.' },
      { t: 19.8, d: 5.6, text: 'On the stage the wall lights the set, but with its computers and cooling it draws about 47 kW.' },
      { t: 25.8, d: 5.8, text: 'On Britain’s grid that day emits less than the diesel location. On a world-average grid, about three times more.' },
    ],
  },
};

// ---------- helpers ----------
const SUN_DIR = new THREE.Vector3(0.22, 0.05, -1).normalize();

function makeMerger() {
  const buckets = new Map();
  return {
    add(key, geo, { pos, rot, scale } = {}) {
      const g = geo.index ? geo : geo; // all built-in geometries used here are indexed
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(...(pos || [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))),
        new THREE.Vector3(...(scale || [1, 1, 1])));
      const c = g.clone(); c.applyMatrix4(m);
      for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
      c.clearGroups();
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(c);
      return c;
    },
    build(mats, parent, { shadow = true } = {}) {
      const out = {};
      for (const [k, list] of buckets) {
        const mesh = new THREE.Mesh(mergeGeometries(list), mats[k]);
        mesh.castShadow = shadow; mesh.receiveShadow = true;
        parent.add(mesh); out[k] = mesh;
      }
      buckets.clear();
      return out;
    },
  };
}

// planar UVs in metres (bay-local), for textures that must line up across pieces
function planarUV(geo, axes = 'xz', s = 1, flipV = false) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const a = axes[0] === 'x' ? p.getX(i) : p.getZ(i);
    const b = axes[1] === 'y' ? p.getY(i) : p.getZ(i);
    uv[i * 2] = a / s; uv[i * 2 + 1] = (flipV ? -b : b) / s;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function aimY(from, to) { return Math.atan2(-(to[0] - from[0]), -(to[2] - from[2])); }

// ---------- textures ----------
function texPaving(kit) {
  // 0.6 m slabs, 4×4 per tile -> tile = 2.4 m
  const t = kit.canvasTexture(1024, 1024, (c, w, h) => {
    const r = kit.rng(51);
    c.fillStyle = '#6e655a'; c.fillRect(0, 0, w, h);
    const n = 4, s = w / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const off = (j % 2) * s * 0.5;
      const v = 150 + r() * 40, warm = r() * 14;
      c.fillStyle = `rgb(${v + warm},${v - 4 + warm * 0.5},${v - 14})`;
      c.fillRect(((i * s + off) % w) + 3, j * s + 3, s - 6, s - 6);
    }
    // wrap the half-offset rows
    for (let j = 1; j < n; j += 2) {
      const v = 150 + r() * 40;
      c.fillStyle = `rgb(${v + 6},${v + 2},${v - 14})`;
      c.fillRect(3, j * s + 3, s * 0.5 - 6, s - 6);
    }
    for (let i = 0; i < 26000; i++) {
      const v = 90 + r() * 120;
      c.fillStyle = `rgba(${v},${v * 0.95},${v * 0.86},${0.05 + r() * 0.08})`;
      c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
    }
    for (let i = 0; i < 40; i++) { // stains
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 40 + r() * 90);
      g.addColorStop(0, 'rgba(60,50,40,0.10)'); g.addColorStop(1, 'rgba(60,50,40,0)');
      c.save(); c.translate(r() * w, r() * h); c.fillStyle = g; c.fillRect(-140, -140, 280, 280); c.restore();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function texPlaster(kit, base, seed) {
  const t = kit.canvasTexture(512, 512, (c, w, h) => {
    const r = kit.rng(seed);
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 20 + r() * 70);
      const l = r() < 0.5 ? '255,250,240' : '40,40,35';
      g.addColorStop(0, `rgba(${l},0.05)`); g.addColorStop(1, `rgba(${l},0)`);
      c.save(); c.translate(r() * w, r() * h); c.fillStyle = g; c.fillRect(-100, -100, 200, 200); c.restore();
    }
    for (let i = 0; i < 9000; i++) { const v = r() * 255; c.fillStyle = `rgba(${v},${v},${v},0.035)`; c.fillRect(r() * w, r() * h, 1, 1); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function texPanelling(kit) {
  // cream tongue-and-groove boards, 0.1 m each; tile = 1 m
  const t = kit.canvasTexture(512, 512, (c, w, h) => {
    const r = kit.rng(77);
    c.fillStyle = '#d8ccb2'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      const x = i * w / 10;
      const v = r() * 10 - 5;
      c.fillStyle = `rgb(${216 + v},${204 + v},${178 + v})`; c.fillRect(x + 2, 0, w / 10 - 4, h);
      c.fillStyle = 'rgba(70,55,35,0.45)'; c.fillRect(x, 0, 2, h);
      c.fillStyle = 'rgba(255,255,255,0.25)'; c.fillRect(x + 2, 0, 1, h);
    }
    for (let i = 0; i < 5000; i++) { const v = r() * 255; c.fillStyle = `rgba(${v},${v * 0.9},${v * 0.8},0.04)`; c.fillRect(r() * w, r() * h, 1, 2 + r() * 6); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function texFloorboards(kit) {
  // oak boards 0.14 m wide; tile = 1.12 m
  const t = kit.canvasTexture(1024, 1024, (c, w, h) => {
    const r = kit.rng(88);
    c.fillStyle = '#5a3b22'; c.fillRect(0, 0, w, h);
    const n = 8, bw = w / n;
    for (let i = 0; i < n; i++) {
      let y = -r() * h;
      while (y < h) {
        const len = h * (0.35 + r() * 0.5);
        const v = r() * 30 - 15;
        c.fillStyle = `rgb(${120 + v},${82 + v * 0.7},${50 + v * 0.4})`;
        c.fillRect(i * bw + 2, y + 2, bw - 4, len - 4);
        for (let k = 0; k < 18; k++) { // grain
          c.strokeStyle = `rgba(50,30,15,${0.06 + r() * 0.1})`; c.lineWidth = 1 + r() * 2;
          const gx = i * bw + 4 + r() * (bw - 8);
          c.beginPath(); c.moveTo(gx, y); c.bezierCurveTo(gx + r() * 6 - 3, y + len * 0.3, gx + r() * 6 - 3, y + len * 0.6, gx, y + len); c.stroke();
        }
        y += len;
      }
    }
    for (let i = 0; i < 40; i++) { // wear
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 60 + r() * 120);
      g.addColorStop(0, 'rgba(20,12,6,0.12)'); g.addColorStop(1, 'rgba(20,12,6,0)');
      c.save(); c.translate(r() * w, r() * h); c.fillStyle = g; c.fillRect(-200, -200, 400, 400); c.restore();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function texMarble(kit) {
  return kit.canvasTexture(512, 512, (c, w, h) => {
    const r = kit.rng(19);
    c.fillStyle = '#e9e5de'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(110,105,100,${0.08 + r() * 0.16})`; c.lineWidth = 0.6 + r() * 2.2;
      c.beginPath(); let x = r() * w, y = 0; c.moveTo(x, y);
      while (y < h) { x += (r() - 0.5) * 50; y += 20 + r() * 30; c.lineTo(x, y); }
      c.stroke();
    }
  });
}

function texLouvre(kit) {
  return kit.canvasTexture(512, 256, (c, w, h) => {
    const r = kit.rng(5);
    c.fillStyle = '#3d4a3c'; c.fillRect(0, 0, w, h);
    for (let y = 30; y < h - 30; y += 12) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(30, y, w * 0.55, 5); c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(30, y + 5, w * 0.55, 2); }
    c.fillStyle = '#2a2f2a'; c.fillRect(w * 0.68, 40, w * 0.25, h * 0.5);
    c.fillStyle = '#d9b81f'; c.fillRect(w * 0.7, 50, w * 0.21, 16);
    c.fillStyle = '#e6e6e0'; c.font = '700 20px "IBM Plex Mono", monospace'; c.fillText('60 kVA', w * 0.71, 100);
    c.fillStyle = '#c23'; c.beginPath(); c.arc(w * 0.8, h * 0.68, 12, 0, 7); c.fill();
    for (let i = 0; i < 4000; i++) { const v = r() * 255; c.fillStyle = `rgba(${v},${v},${v},0.04)`; c.fillRect(r() * w, r() * h, 2, 2); }
    c.fillStyle = 'rgba(20,15,10,0.35)'; c.fillRect(0, h - 26, w, 26);
  });
}

function texBattery(kit) {
  return kit.canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#1d2226'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const y = 20 + i * 122;
      c.fillStyle = '#2c3339'; c.fillRect(20, y, w - 40, 108);
      c.fillStyle = '#111'; c.fillRect(40, y + 30, 140, 50);
      c.fillStyle = '#7fd36a'; c.fillRect(46, y + 36, 110, 38);
      c.fillStyle = '#9aa29d'; c.font = '600 26px "IBM Plex Mono", monospace'; c.fillText(`LiFePO4 · ${i + 1}`, 210, y + 50);
      c.fillText('51.2 V · 10 kWh', 210, y + 84);
    }
  });
}

// ---------- readout screen ----------
function makeReadout(kit) {
  const W = 1280, H = 720;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const base = calc(RIGS.conv.kw, SOURCES.diesel.f, 10, 1, false);
  const SANS = '"Barlow Condensed", Arial, sans-serif', MONO = SANS;
  let lastKey = '';
  const fmt = (v, d) => (v < 10 ? v.toFixed(d) : Math.round(v).toString());
  function tile(x, y, w, h, label, value, unit, sub, accent) {
    c.fillStyle = '#141a1f'; c.fillRect(x, y, w, h);
    c.fillStyle = accent; c.fillRect(x, y, 8, h);
    c.fillStyle = '#9aa7ad'; c.font = `600 28px ${MONO}`; c.fillText(label, x + 34, y + 46);
    c.fillStyle = '#f4f2ea'; c.font = `800 112px ${SANS}`; c.fillText(value, x + 30, y + 160);
    const vw = c.measureText(value).width;
    c.fillStyle = '#c8cfcf'; c.font = `600 44px ${SANS}`; c.fillText(unit, x + 46 + vw, y + 160);
    if (sub) { c.fillStyle = '#9aa7ad'; c.font = `400 25px ${MONO}`; c.fillText(sub, x + 34, y + 200); }
  }
  function draw(v) {
    const key = [v.cooled, v.rigName, v.srcName, v.kw.toFixed(1), fmt(v.kwh, 1), fmt(v.co2, 1), v.heat.toFixed(1), v.hours, v.litres.toFixed(0)].join('|');
    if (key === lastKey) return;
    lastKey = key;
    c.fillStyle = '#0a0d10'; c.fillRect(0, 0, W, H);
    // header
    c.fillStyle = '#f3c63f'; c.fillRect(0, 0, W, 6);
    c.fillStyle = '#9aa7ad'; c.font = `600 26px ${MONO}`; c.fillText('Power for lighting this scene', 40, 52);
    c.fillStyle = '#f4f2ea'; c.font = `800 50px ${SANS}`; c.fillText(v.rigName, 40, 122);
    const rw = c.measureText(v.rigName).width;
    c.fillStyle = '#c8cfcf'; c.font = `400 30px ${SANS}`; c.fillText(v.rigDetail, 60 + rw, 120);
    c.fillStyle = v.diesel ? '#ff9a5a' : '#8fd67c'; c.font = `600 30px ${SANS}`;
    c.fillText(`Power: ${v.srcName}  ·  ${v.hours} h shoot day`, 40, 166);
    // tiles
    const hot = v.kw > 4;
    tile(40, 190, 590, 220, 'Electrical power', v.kw.toFixed(1), 'kW', `${v.rigShort}`, hot ? '#ff8a3d' : '#7fd36a');
    tile(650, 190, 590, 220, `Energy, ${v.hours}-hour day`, fmt(v.kwh, 1), 'kWh', v.diesel ? `≈ ${v.litres.toFixed(0)} litres of diesel` : 'from the grid', hot ? '#ff8a3d' : '#7fd36a');
    const ratio = v.co2 / Math.max(1e-6, base.co2 * v.hours / 10), cfrac = Math.min(1, ratio);
    tile(40, 425, 590, 220, 'CO₂ per day', fmt(v.co2, 1), 'kg', null, v.co2 > 20 ? '#ff6a3d' : '#7fd36a');
    // bar vs conventional + diesel
    c.fillStyle = '#263038'; c.fillRect(74, 616, 300, 14);
    c.fillStyle = ratio > 1 ? '#ff7a45' : '#7fd36a'; c.fillRect(74, 616, 300 * cfrac, 14);
    c.fillStyle = '#9aa7ad'; c.font = `400 22px ${MONO}`; c.fillText(ratio > 1.05 ? `${ratio.toFixed(1)} × tungsten + diesel on location` : `${Math.round(ratio * 100)}% of tungsten + diesel on location`, 74, 608);
    tile(650, 425, 590, 220, 'Heat into the room', v.heat.toFixed(1), 'kW', v.cooled ? `${v.cool.toFixed(1)} kW of cooling, counted above` : `would need about ${v.cool.toFixed(1)} kW of cooling indoors`, hot ? '#ff8a3d' : '#7fd36a');
    // assumptions
    c.fillStyle = '#7d898f'; c.font = `400 19px ${MONO}`;
    c.fillText('Model: LED panel 0.45 kW, fresnel 2 kW, HMI 2.7 kW, LED wall 30 kW + 4 kW computers, cooling at 1 kW per 3 kW of heat.', 40, 676);
    c.fillText('Diesel 0.3 L/kWh, 2.69 kg CO₂/L (US EPA). Grid 125 g/kWh GB 2024 (NESO), 473 g/kWh world 2024 (Ember).', 40, 704);
    tex.needsUpdate = true;
  }
  return { tex, draw };
}

// ---------- the station ----------
export async function create(ctx) {
  const { kit, group } = ctx;
  const low = ctx.quality === 'low';
  const R = ctx.rng(5005);
  const [plD, plN, pkD, pkN, bdD, bdN, bdR, setGL, cartGL, skyPlate] = await Promise.all([
    TXL('blue_plaster_weathered', 'diff', 1.1), TXL('blue_plaster_weathered', 'nor_gl', 1.1),
    TXL('white_planks_clean', 'diff', 1 / 1.8), TXL('white_planks_clean', 'nor_gl', 1 / 1.8),
    TXL('wood_floor_deck', 'diff', 1.12 / 1.8), TXL('wood_floor_deck', 'nor_gl', 1.12 / 1.8), TXL('wood_floor_deck', 'rough', 1.12 / 1.8),
    GLL('outdoor_table_chair_set_01'), GLL('CoffeeCart_01'),
    loadTexture('assets/hdri/belfast_sunset_puresky/belfast_sunset_puresky_2k_sky.jpg', { srgb: true, wrap: false }).catch(() => null),
  ]);

  // ===== LED volume and the virtual seafront =====
  const vol = kit.makeLEDVolume({ radius: 11, arcDeg: 150, height: 7, center: [0, 0, 1], ceiling: true, ceilingHeight: 7.2, revealMode: 'fade' });
  const world = vol.world;
  const paving = texPaving(kit);
  buildWorld(ctx, world, paving, { setGL, skyPlate });
  vol.spill.position.set(1.2, 2.6, -8.6); // the sunset on the wall lights the set from behind the window
  vol.spill.distance = 32; vol.spill.decay = 1.25; // softer falloff so the stage corners are not black (intensity below scaled to match near the café)
  vol.spill.distance = 20;

  // ===== materials =====
  const noise = kit.noiseTexture(256, 505, { contrast: 0.9 });
  const M = {
    paving: new THREE.MeshStandardMaterial({ map: paving, color: 0xbfb2a2, roughness: 0.82, roughnessMap: noise, metalness: 0 }),
    boards: bdD ? new THREE.MeshStandardMaterial({ map: bdD, normalMap: bdN, roughnessMap: bdR, color: 0xb8a490, roughness: 0.9, metalness: 0 })
      : new THREE.MeshStandardMaterial({ map: texFloorboards(kit), roughness: 0.55, roughnessMap: noise, metalness: 0 }),
    paint: plD ? new THREE.MeshStandardMaterial({ map: plD, normalMap: plN, color: 0xc4d4d0, roughness: 0.88, metalness: 0 })
      : new THREE.MeshStandardMaterial({ map: texPlaster(kit, '#5f817b', 33), roughness: 0.85, metalness: 0 }),
    panelling: pkD ? new THREE.MeshStandardMaterial({ map: pkD, normalMap: pkN, color: 0xf2ece0, roughness: 0.6, roughnessMap: noise, metalness: 0 })
      : new THREE.MeshStandardMaterial({ map: texPanelling(kit), roughness: 0.6, roughnessMap: noise, metalness: 0 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xe6dfcf, roughness: 0.45, roughnessMap: noise, metalness: 0 }),
    ply: kit.mat.plywood,
    timber: new THREE.MeshStandardMaterial({ color: 0x9c7a52, roughness: 0.85, roughnessMap: noise }),
    marble: new THREE.MeshStandardMaterial({ map: texMarble(kit), roughness: 0.22, metalness: 0 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x1a1a1b, roughness: 0.5, metalness: 0.7, roughnessMap: noise }),
    bentwood: new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.42, roughnessMap: noise, metalness: 0 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc39a55, roughness: 0.3, metalness: 1 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.2 }),
    sandbag: new THREE.MeshStandardMaterial({ color: 0x6b5a3e, roughness: 0.95, roughnessMap: noise }),
    planter: new THREE.MeshStandardMaterial({ color: 0x4a4f50, roughness: 0.7, roughnessMap: noise, metalness: 0.2 }),
    shrub: new THREE.MeshStandardMaterial({ color: 0x3c5a2c, roughness: 0.9, flatShading: true }),
    rubber: kit.mat.rubber,
    dark: kit.mat.darkMetal,
    alu: kit.mat.aluminium,
  };

  const mg = makeMerger();

  // ===== floor dressing: promenade paving between the window flat and the wall =====
  {
    const rad = 10.96, zFront = -4.75;
    const A = Math.acos((1 - zFront) / rad);
    const shape = new THREE.Shape();
    const pts = [];
    for (let i = 0; i <= 48; i++) { const a = -A + 2 * A * i / 48; pts.push([Math.sin(a) * rad, 1 - Math.cos(a) * rad]); }
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (const p of pts) shape.lineTo(p[0], -p[1]);
    const g = new THREE.ShapeGeometry(shape, 4);
    g.rotateX(-Math.PI / 2);
    planarUV(g, 'xz', 2.4, true);
    const m = new THREE.Mesh(g, M.paving); m.position.y = 0.006; m.receiveShadow = true; group.add(m);
    // kerb at the front edge of the dressing
    mg.add('paving', planarUV(new THREE.BoxGeometry(2 * Math.sin(A) * rad - 0.2, 0.035, 0.12).translate(0, 0.0175, zFront), 'xz', 2.4, true));
  }
  // café floorboards
  {
    const g = new THREE.PlaneGeometry(7.4, 3.8).rotateX(-Math.PI / 2).translate(0, 0.012, -2.75);
    planarUV(g, 'xz', 1.12, true);
    const m = new THREE.Mesh(g, M.boards); m.receiveShadow = true; group.add(m);
    mg.add('timber', new THREE.BoxGeometry(7.4, 0.03, 0.05).translate(0, 0.015, -0.86));
  }

  // ===== the window flat =====
  {
    const z = -4.65, T = 0.12, X0 = -3.5, X1 = 3.5, TOP = 3.2, wx0 = -2.2, wx1 = 2.2, sill = 0.92, head = 2.72;
    const piece = (x0, x1, y0, y1) => {
      mg.add('ply', new THREE.BoxGeometry(x1 - x0, y1 - y0, T).translate((x0 + x1) / 2, (y0 + y1) / 2, z - 0.002));
      const lowY = Math.min(y1, 1.05);
      if (y0 < lowY) mg.add('panelling', planarUV(new THREE.PlaneGeometry(x1 - x0, lowY - y0).translate((x0 + x1) / 2, (y0 + lowY) / 2, z + T / 2 + 0.001), 'xy', 1));
      if (y1 > 1.05) mg.add('paint', planarUV(new THREE.PlaneGeometry(x1 - x0, y1 - Math.max(y0, 1.05)).translate((x0 + x1) / 2, (Math.max(y0, 1.05) + y1) / 2, z + T / 2 + 0.001), 'xy', 2.2));
    };
    piece(X0, wx0, 0, TOP); piece(wx1, X1, 0, TOP); piece(wx0, wx1, 0, sill); piece(wx0, wx1, head, TOP);
    // chair rail, skirting, cornice, sill board, window frame
    const zf = z + T / 2;
    mg.add('trim', new THREE.BoxGeometry(X1 - X0, 0.05, 0.035).translate(0, 1.06, zf + 0.017));
    mg.add('trim', new THREE.BoxGeometry(X1 - X0, 0.14, 0.025).translate(0, 0.07, zf + 0.012));
    mg.add('trim', new THREE.BoxGeometry(X1 - X0 + 0.04, 0.12, 0.08).translate(0, TOP - 0.06, zf + 0.04));
    mg.add('trim', new THREE.BoxGeometry(wx1 - wx0 + 0.2, 0.045, 0.3).translate(0, sill + 0.02, zf + 0.06));
    const fw = 0.09; // frame members
    mg.add('trim', new THREE.BoxGeometry(wx1 - wx0, fw, T + 0.04).translate(0, head - fw / 2, z));
    mg.add('trim', new THREE.BoxGeometry(fw, head - sill, T + 0.04).translate(wx0 + fw / 2, (head + sill) / 2, z));
    mg.add('trim', new THREE.BoxGeometry(fw, head - sill, T + 0.04).translate(wx1 - fw / 2, (head + sill) / 2, z));
    for (const x of [-0.73, 0.73]) mg.add('trim', new THREE.BoxGeometry(0.06, head - sill, 0.08).translate(x, (head + sill) / 2, z));
    mg.add('trim', new THREE.BoxGeometry(wx1 - wx0, 0.05, 0.07).translate(0, 2.25, z)); // transom
    // flat bracing behind (stage carpentry, visible from the side)
    for (const x of [X0 + 0.3, X1 - 0.3]) {
      const len = 3.3;
      mg.add('timber', new THREE.BoxGeometry(0.07, len, 0.045), { pos: [x, 1.45, z - 1.0], rot: [-0.72, 0, 0] });
      mg.add('timber', new THREE.BoxGeometry(0.07, 0.045, 1.9).translate(x, 0.03, z - 1.0));
      mg.add('sandbag', new THREE.CapsuleGeometry(0.13, 0.32, 3, 8), { pos: [x, 0.13, z - 1.75], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.75] });
    }
    // glass with gold-leaf lettering (reads backwards from inside, as it should)
    const glassTex = kit.canvasTexture(1024, 512, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.save(); c.translate(w, 0); c.scale(-1, 1);
      c.fillStyle = 'rgba(214,170,80,0.95)'; c.font = 'italic 700 92px Georgia, serif'; c.textAlign = 'center';
      c.fillText('Harbour Café', w / 2, 140);
      c.font = '600 34px Georgia, serif'; c.fillText('COFFEE · CAKES · SINCE 1962', w / 2, 200);
      c.restore();
    });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: glassTex, transparent: true, opacity: 1, roughness: 0.05, metalness: 0, clearcoat: 1, depthWrite: false });
    glassMat.onBeforeCompile = (sh) => { // keep the glass itself almost clear, only the lettering opaque
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = max(gl_FragColor.a, 0.06);');
    };
    const glassGeo = new THREE.PlaneGeometry(wx1 - wx0 - 0.18, 1.3);
    const glass = new THREE.Mesh(glassGeo, glassMat); glass.position.set(0, 1.6, z + 0.005); glass.renderOrder = 2; group.add(glass);
    const clear = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0 - 0.18, head - 2.28 - 0.05), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.05, clearcoat: 1, depthWrite: false }));
    clear.position.set(0, (head + 2.28) / 2 - 0.02, z + 0.005); group.add(clear);
    // a framed print and a shelf on the wall
    const print = kit.canvasTexture(256, 340, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e9c48d'); g.addColorStop(0.55, '#d27a52'); g.addColorStop(0.56, '#2f5566'); g.addColorStop(1, '#1d3440');
      c.fillStyle = '#efe7d6'; c.fillRect(0, 0, w, h); c.fillStyle = g; c.fillRect(24, 24, w - 48, h - 90);
      c.fillStyle = '#f6e2b8'; c.beginPath(); c.arc(w / 2, 24 + (h - 90) * 0.5, 26, 0, 7); c.fill();
      c.fillStyle = '#2f3a3d'; c.font = '600 22px Georgia, serif'; c.textAlign = 'center'; c.fillText('SEASIDE · 1962', w / 2, h - 34);
    });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.66), new THREE.MeshStandardMaterial({ map: print, roughness: 0.4 }));
    pm.position.set(-2.85, 1.95, zf + 0.025); group.add(pm);
    mg.add('dark', new THREE.BoxGeometry(0.56, 0.72, 0.03).translate(-2.85, 1.95, zf + 0.008));
    mg.add('timber', new THREE.BoxGeometry(0.9, 0.03, 0.2).translate(2.85, 1.7, zf + 0.1));
    for (let i = 0; i < 3; i++) mg.add('ceramic', new THREE.CylinderGeometry(0.045, 0.04, 0.1, 14).translate(2.6 + i * 0.22, 1.765, zf + 0.1));
  }

  // ===== table, chairs, lamp =====
  const tableParts = (mgr, x, z, keyA = 'marble', keyB = 'iron') => {
    mgr.add(keyA, new THREE.CylinderGeometry(0.36, 0.36, 0.028, 40).translate(x, 0.74, z));
    mgr.add(keyB, new THREE.CylinderGeometry(0.34, 0.34, 0.02, 32).translate(x, 0.718, z));
    mgr.add(keyB, new THREE.CylinderGeometry(0.028, 0.034, 0.7, 12).translate(x, 0.37, z));
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      mgr.add(keyB, new THREE.BoxGeometry(0.05, 0.035, 0.32), { pos: [x + Math.sin(a) * 0.14, 0.02, z + Math.cos(a) * 0.14], rot: [0, a, 0] });
    }
  };
  const chairParts = (mgr, x, z, ry, key = 'bentwood') => {
    const add = (geo, pos, rot) => {
      const p = new THREE.Vector3(...pos).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
      mgr.add(key, geo, { pos: [x + p.x, p.y, z + p.z], rot: [rot ? rot[0] : 0, ry + (rot ? rot[1] : 0), rot ? rot[2] : 0] });
    };
    add(new THREE.CylinderGeometry(0.21, 0.21, 0.035, 28), [0, 0.46, 0]);
    add(new THREE.TorusGeometry(0.17, 0.012, 6, 28), [0, 0.3, 0], [Math.PI / 2, 0, 0]);
    for (const [lx, lz] of [[0.15, 0.15], [-0.15, 0.15], [0.15, -0.15], [-0.15, -0.15]]) add(new THREE.CylinderGeometry(0.014, 0.016, 0.46, 8), [lx * 1.05, 0.23, lz * 1.05], [lz * 0.15, 0, -lx * 0.15]);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.013, 0.013, 0.5, 8), [s * 0.16, 0.7, -0.17], [-0.12, 0, 0]);
    add(new THREE.TorusGeometry(0.16, 0.014, 6, 24, Math.PI), [0, 0.92, -0.2], [-0.12, 0, 0]);
    add(new THREE.TorusGeometry(0.12, 0.01, 6, 20, Math.PI), [0, 0.8, -0.19], [-0.12, 0, 0]);
  };
  const TX = 0.4, TZ = -3.25;
  tableParts(mg, TX, TZ);
  chairParts(mg, TX - 0.72, TZ + 0.05, Math.PI / 2 + 0.25);
  chairParts(mg, TX + 0.74, TZ - 0.08, -Math.PI / 2 - 0.15);
  // two actors at the café table between takes (standing either side of it, turned to each other)
  const actors = await kit.people([
    { model: 'woman_casual', clip: 'idle', pos: [TX - 1.2, 0, TZ + 0.35], rotY: 1.25, timeOffset: 0.9 },
    { model: 'man_coat', clip: 'idle', pos: [TX + 1.22, 0, TZ + 0.25], rotY: -1.3, tint: 0x6b5a48, timeOffset: 2.6 },
  ]);
  for (const a of actors) group.add(a.root);
  // tableware
  for (const [cx, cz] of [[TX - 0.17, TZ + 0.1], [TX + 0.2, TZ - 0.06]]) {
    mg.add('ceramic', new THREE.CylinderGeometry(0.075, 0.06, 0.012, 24).translate(cx, 0.761, cz));
    mg.add('ceramic', new THREE.CylinderGeometry(0.042, 0.032, 0.07, 18, 1, true).translate(cx, 0.8, cz));
    mg.add('ceramic', new THREE.TorusGeometry(0.02, 0.005, 6, 10, Math.PI), { pos: [cx + 0.045, 0.8, cz], rot: [0, 0, -Math.PI / 2] });
  }
  // lamp
  const LX = TX + 0.05, LZ = TZ - 0.2;
  mg.add('brass', new THREE.CylinderGeometry(0.06, 0.075, 0.025, 24).translate(LX, 0.766, LZ));
  mg.add('brass', new THREE.CylinderGeometry(0.009, 0.009, 0.3, 8).translate(LX, 0.92, LZ));
  const shadeMat = new THREE.MeshStandardMaterial({ color: 0xf0e2c4, roughness: 0.9, emissive: 0xffb466, emissiveIntensity: 0.9, side: THREE.DoubleSide });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.15, 0.17, 28, 1, true), shadeMat);
  shade.position.set(LX, 1.1, LZ); group.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.3) }));
  bulb.position.set(LX, 1.07, LZ); group.add(bulb);

  // ===== terrace props on the paving at the seam (real, with virtual copies continuing beyond) =====
  if (setGL) { // real outdoor table and two chairs (scan) on the terrace at the seam
    const o = setGL.scene; o.position.set(3.3, 0.006, -7.75); o.rotation.y = 0.35; o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); group.add(o);
  } else { tableParts(mg, 3.4, -7.7); chairParts(mg, 2.75, -7.6, Math.PI / 2); }
  if (cartGL) { // a coffee cart outside the café door
    const o = cartGL.scene; o.position.set(-3.5, 0.006, -6.9); o.rotation.y = 0.25; o.traverse((m) => { if (m.isMesh) m.castShadow = true; }); group.add(o);
  }
  for (const [px, pz] of [[-5.6, -7.6], [6.4, -6.6]]) {
    mg.add('planter', new THREE.BoxGeometry(1.2, 0.55, 0.55).translate(px, 0.275, pz));
    for (let i = 0; i < 9; i++) mg.add('shrub', new THREE.IcosahedronGeometry(0.22 + R() * 0.12, 0), { pos: [px - 0.45 + i * 0.11, 0.62 + R() * 0.2, pz + (R() - 0.5) * 0.25] });
  }

  // ===== lighting rigs =====
  const target = [TX, 1.0, TZ];
  const fixtures = { tungsten: [], hmi: null, panels: [] };
  const beamMat = (color) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uOp: { value: 0 }, uLen: { value: 4.5 } },
    vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV; uniform float uLen;
      void main(){ vT = clamp(-position.z / uLen, 0.0, 1.0); vec4 mv = modelViewMatrix * vec4(position,1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vT; varying vec3 vN; varying vec3 vV; uniform vec3 uColor; uniform float uOp;
      void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float a = uOp * pow(1.0 - vT, 1.4) * smoothstep(0.0, 0.08, vT) * edge; gl_FragColor = vec4(uColor * a, 1.0); }`,
  });
  function addFresnel(pos, aim, color, scale = 1, beamLen = 4.5, intensity = 7) {
    const f = kit.makeFresnel({ color, intensity, height: 2.2 * Math.min(scale, 1.15) });
    f.position.set(pos[0], 0, pos[2]);
    f.rotation.y = aimY(pos, aim);
    f.scale.setScalar(scale);
    const head = f.userData.head;
    const hy = head.position.y * scale;
    const d = Math.hypot(aim[0] - pos[0], aim[2] - pos[2]);
    head.rotation.x = -Math.atan2(hy - aim[1], d);
    const bm = beamMat(color);
    bm.uniforms.uLen.value = beamLen;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 1.25, beamLen, 24, 1, true).translate(0, -beamLen / 2, 0).rotateX(Math.PI / 2).translate(0, 0, -0.3), bm);
    head.add(cone);
    f.userData.beam = bm;
    group.add(f);
    return f;
  }
  fixtures.tungsten.push(addFresnel([-3.6, 0, -0.6], target, 0xffb36a));
  fixtures.tungsten.push(addFresnel([3.9, 0, 0.3], target, 0xffb36a));
  fixtures.tungsten.push(addFresnel([3.9, 0, -4.1], [TX, 1.2, TZ + 0.3], 0xffb36a, 0.9, 3.5));
  fixtures.hmi = addFresnel([-5.3, 0, -7.0], [0, 1.4, -4.6], 0xeef0ff, 1.3, 5.5, 9);

  function addPanel(pos, aim, h = 2.3) {
    const p = kit.makeLightPanel({ w: 1.2, h: 0.6, color: 0xffe4c4, intensity: 2.6, height: h });
    p.position.set(pos[0], 0, pos[2]);
    p.rotation.y = aimY(pos, aim);
    const head = p.userData.head;
    const d = Math.hypot(aim[0] - pos[0], aim[2] - pos[2]);
    head.rotation.x = -Math.atan2(head.position.y - aim[1], d) * 0.8;
    group.add(p);
    return p;
  }
  fixtures.panels.push(addPanel([-2.7, 0, 0.5], target));
  fixtures.panels.push(addPanel([3.1, 0, 0.9], target));
  fixtures.panels.push(addPanel([-4.3, 0, -3.6], [TX, 1.2, TZ], 2.0));

  // real lights (≤ 3 in the group incl. the wall spill): key (moves between rigs) + practical lamp
  const key = new THREE.SpotLight(0xffb36a, 100, 14, 0.5, 0.5, 2);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0008; key.shadow.camera.near = 0.5; key.shadow.camera.far = 14;
  key.target.position.set(...target);
  group.add(key, key.target);
  const lampLight = new THREE.PointLight(0xffa955, 0.12, 3.2, 2);
  lampLight.position.set(LX, 1.04, LZ); group.add(lampLight);
  const KEY_CONV = new THREE.Vector3(-3.6, 2.45, -0.6), KEY_LED = new THREE.Vector3(-2.7, 2.6, 0.5);
  const COL_CONV = new THREE.Color(0xffa95c), COL_LED = new THREE.Color(0xffdcb8);

  // ===== power: generator, battery cart, mains, distro, cables =====
  const GEN = [10.6, 0, 3.2];
  const gen = new THREE.Group(); gen.position.set(...GEN); gen.rotation.y = -Math.PI / 2; group.add(gen);
  {
    const louvre = texLouvre(kit);
    const canopy = new THREE.MeshStandardMaterial({ color: 0x6f8169, roughness: 0.55, roughnessMap: noise, metalness: 0.35 });
    const side = new THREE.MeshStandardMaterial({ map: louvre, color: 0xa8b3a4, roughness: 0.6, metalness: 0.3 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.45, 1.15), [canopy, canopy, canopy, canopy, side, canopy]);
    body.position.y = 0.85; body.castShadow = true; gen.add(body);
    gen.userData.body = body;
    const skid = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.12, 1.25), M.dark); skid.position.y = 0.06; gen.add(skid);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 12), M.dark); stack.position.set(-0.9, 1.78, -0.25); gen.add(stack);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.08, 12), M.dark); cap.position.set(-0.9, 2.03, -0.25); cap.rotation.z = 0.3; gen.add(cap);
    const drip = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.06, 1.4), new THREE.MeshStandardMaterial({ color: 0x202224, roughness: 0.3, metalness: 0.5 })); drip.position.y = 0.01; gen.add(drip);
    const sgn = kit.label('DIESEL GENERATOR', { size: 0.16 }); sgn.position.set(0, 1.75, 0.6); gen.add(sgn);
  }
  // No generator inside a sound stage: the stage runs on house power from a wall-mounted cabinet.
  gen.visible = false;
  const stageLedMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x58e070, emissiveIntensity: 2.5 });
  {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.9, 1.3), new THREE.MeshStandardMaterial({ color: 0x2f5fa0, roughness: 0.5, metalness: 0.3 }));
    cab.position.set(GEN[0] + 0.6, 0.95, GEN[2]); cab.castShadow = true; group.add(cab);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.3), stageLedMat); led.position.set(GEN[0] + 0.34, 1.6, GEN[2]); group.add(led);
    const sgn = kit.label('STAGE POWER 400 A', { size: 0.15 }); sgn.position.set(GEN[0] + 0.3, 2.15, GEN[2]); sgn.rotation.y = -Math.PI / 2; group.add(sgn);
  }
  const exhaust = new THREE.Vector3(-0.9, 2.08, -0.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2).add(new THREE.Vector3(...GEN)); // stack top, bay-local
  // exhaust plume (analytic particles)
  const NP = low ? 120 : 260;
  const plumeGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(NP * 3), seed = new Float32Array(NP), rnd = new Float32Array(NP * 3);
    for (let i = 0; i < NP; i++) { pos.set([exhaust.x, exhaust.y, exhaust.z], i * 3); seed[i] = i / NP + R() * 0.01; rnd.set([R(), R(), R()], i * 3); }
    plumeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    plumeGeo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    plumeGeo.setAttribute('rnd', new THREE.BufferAttribute(rnd, 3));
  }
  const plumeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uRun: { value: 1 }, uScale: { value: 360 } },
    vertexShader: `attribute float seed; attribute vec3 rnd; uniform float uTime; uniform float uRun; uniform float uScale; varying float vA; varying float vP;
      void main(){ float life = 3.4; float p = fract(seed + uTime / life); vP = p;
        vec3 o = position;
        o.x += (rnd.x - 0.5) * (0.12 + p * 0.9) + p * p * 1.4 - p * 0.3 + sin(uTime * 1.1 + rnd.y * 30.0) * 0.25 * p;
        o.y += p * 3.4 + (rnd.y - 0.5) * 0.1;
        o.z += (rnd.z - 0.5) * (0.12 + p * 0.9) - p * p * 0.8 + cos(uTime * 0.9 + rnd.x * 25.0) * 0.15 * p;
        vec4 mv = modelViewMatrix * vec4(o, 1.0);
        gl_PointSize = (0.12 + p * 1.1) * uScale / -mv.z;
        vA = smoothstep(0.0, 0.06, p) * pow(1.0 - p, 2.0) * uRun * 0.2;
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying float vP;
      void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); float a = smoothstep(0.5, 0.05, r) * vA;
        vec3 c = mix(vec3(0.05, 0.048, 0.045), vec3(0.16, 0.15, 0.145), vP);
        gl_FragColor = vec4(c, a); }`,
  });
  const plume = new THREE.Points(plumeGeo, plumeMat); plume.frustumCulled = false; plume.visible = false; group.add(plume);

  // battery cart
  const BAT = [-9.3, 0, 2.3];
  const bat = new THREE.Group(); bat.position.set(...BAT); bat.rotation.y = 1.0; group.add(bat);
  const batLedMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x58e070, emissiveIntensity: 0 });
  {
    const front = new THREE.MeshStandardMaterial({ map: texBattery(kit), roughness: 0.5, metalness: 0.2 });
    const shell = new THREE.MeshStandardMaterial({ color: 0x2a3034, roughness: 0.45, roughnessMap: noise, metalness: 0.5 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.8), [shell, shell, shell, shell, front, shell]);
    box.position.y = 0.82; box.castShadow = true; bat.add(box);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.9), M.dark); base.position.y = 0.18; bat.add(base);
    for (const [x, z] of [[-0.6, -0.33], [0.6, -0.33], [-0.6, 0.33], [0.6, 0.33]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), M.rubber); w.rotation.x = Math.PI / 2; w.position.set(x, 0.1, z); bat.add(w);
    }
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 16, Math.PI), M.alu); handle.position.set(0, 1.42, 0); bat.add(handle);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.01), batLedMat); strip.position.set(0, 1.36, 0.405); bat.add(strip);
    const sgn = kit.label('BATTERY · GRID CHARGED', { size: 0.13 }); sgn.position.set(0, 1.65, 0.3); bat.add(sgn);
  }
  // mains distribution box (grid connection) on a stand
  const mainsLedMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x58e070, emissiveIntensity: 0 });
  {
    const mb = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.25), new THREE.MeshStandardMaterial({ color: 0x2f5fa0, roughness: 0.5, metalness: 0.3 }));
    mb.position.set(-12.9, 1.2, 2.4); mb.rotation.y = Math.PI / 2; group.add(mb);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), M.dark); st.position.set(-12.95, 0.4, 2.4); group.add(st);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.05), mainsLedMat); led.position.set(-12.75, 1.45, 2.4); group.add(led);
    const sgn = kit.label('GRID 125 A', { size: 0.12 }); sgn.position.set(-12.6, 1.75, 2.4); group.add(sgn);
  }
  // distro box
  const DIS = [2.7, 0, 1.7];
  mg.add('dark', new THREE.BoxGeometry(0.6, 0.4, 0.45).translate(DIS[0], 0.2, DIS[2]));
  // cables (merged tubes on the floor)
  {
    const cable = (pts) => {
      const v = pts.map((p) => new THREE.Vector3(p[0], 0.025, p[1]));
      const curve = new THREE.CatmullRomCurve3(v, false, 'centripetal');
      mg.add('rubber', new THREE.TubeGeometry(curve, Math.max(12, Math.round(curve.getLength() * 3)), 0.018, 5, false));
    };
    cable([[9.9, 3.0], [7.5, 2.6], [4.5, 2.0], [DIS[0] + 0.3, DIS[2]]]);
    cable([[-8.7, 2.7], [-6.0, 3.0], [-3.0, 3.0], [0.5, 2.5], [DIS[0] - 0.3, DIS[2]]]);
    cable([[-12.8, 2.4], [-11.4, 2.9], [-9.9, 2.6]]);
    const to = (x, z, bend) => {
      const a = [DIS[0], DIS[2] - 0.2], mx = (a[0] + x) / 2, mz = (a[1] + z) / 2, dx = x - a[0], dz = z - a[1], L = Math.hypot(dx, dz);
      cable([a, [mx - dz / L * bend, mz + dx / L * bend], [x, z]]);
    };
    to(-3.5, -0.4, 0.4); to(3.8, 0.4, -0.3); to(3.8, -4.0, 0.3); to(-5.2, -6.8, 0.6);
    to(-2.6, 0.6, -0.3); to(3.0, 1.0, 0.2); to(-4.2, -3.4, 0.5);
  }

  // ===== readout screen on a rolling stand =====
  const readout = makeReadout(kit);
  {
    const s = new THREE.Group(); s.position.set(-6.5, 0, 0.4); s.rotation.y = 0.62; group.add(s);
    const SW = 2.3, SH = SW * 9 / 16, CY = 1.95;
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(SW + 0.08, SH + 0.08, 0.09), new THREE.MeshStandardMaterial({ color: 0x0d0e10, roughness: 0.35, metalness: 0.4 }));
    bezel.position.y = CY; bezel.castShadow = true; s.add(bezel);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: readout.tex, color: new THREE.Color(0.86, 0.86, 0.86) }));
    scr.position.set(0, CY, 0.047); s.add(scr);
    for (const x of [-0.5, 0.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, CY, 0.07), M.dark); p.position.set(x, CY / 2, -0.08); s.add(p); }
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.8), M.dark); base.position.set(0, 0.12, -0.08); s.add(base);
    for (const [x, z] of [[-0.68, -0.42], [0.68, -0.42], [-0.68, 0.26], [0.68, 0.26]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), M.rubber); w.rotation.x = Math.PI / 2; w.position.set(x, 0.05, z); s.add(w);
    }
  }

  // build merged meshes
  mg.build(M, group);
  // r160 ignores scene.environmentIntensity, so damp the room reflections on this station's own materials
  const shared = new Set(Object.values(kit.mat));
  group.traverse((o) => {
    if (!o.material || o === vol.group) return;
    for (const m of [].concat(o.material)) if (!shared.has(m) && 'envMapIntensity' in m) m.envMapIntensity = 0.2;
  });

  // ===== interactive controls (walk mode only) =====
  const ui = { rig: 'conv', source: 'diesel', hours: 10 };
  {
    const host = ctx.ui && ctx.ui.controls;
    if (host) {
      const row = (title, opts, keyName) => {
        const wrap = document.createElement('div');
        const lab = document.createElement('label'); lab.textContent = title; lab.id = `led-${keyName}-label`; wrap.appendChild(lab);
        wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-labelledby', lab.id);
        const btns = document.createElement('div'); btns.style.display = 'grid'; btns.style.gridTemplateColumns = `repeat(${opts.length}, 1fr)`; btns.style.gap = '6px';
        const list = opts.map(([val, text]) => {
          const b = document.createElement('button'); b.type = 'button'; b.textContent = text;
          b.addEventListener('click', () => { ui[keyName] = val; list.forEach((x) => x.setAttribute('aria-pressed', String(x === b))); });
          b.setAttribute('aria-pressed', String(ui[keyName] === val));
          btns.appendChild(b); return b;
        });
        wrap.appendChild(btns); host.appendChild(wrap);
      };
      row('Lighting', [['conv', 'Tungsten, location'], ['led', 'LED, location'], ['stage', 'LED stage + wall']], 'rig');
      row('Power source', [['diesel', 'Diesel (location)'], ['grid', 'GB grid'], ['world', 'World grid'], ['battery', 'Battery']], 'source');
      const lab = document.createElement('label');
      const span = document.createElement('span'); span.textContent = `Shoot day: ${ui.hours} h`;
      const sl = document.createElement('input'); sl.type = 'range'; sl.min = '4'; sl.max = '14'; sl.step = '1'; sl.value = String(ui.hours);
      sl.addEventListener('input', () => { ui.hours = +sl.value; span.textContent = `Shoot day: ${ui.hours} h`; });
      lab.append(span, sl); host.appendChild(lab);
    }
  }

  // ===== state =====
  const sm = { rig: 0, run: 1, bat: 0, grid: 0, vals: null };
  const tmpSize = new THREE.Vector2();
  const tgtVals = (rig, source, hours) => {
    const r = RIGS[rig], s = SOURCES[source];
    return calc(r.kw, s.f, hours, source === 'diesel' ? 1 : 0, !!r.cooled);
  };
  const lerpVals = (a, b, t) => { const o = {}; for (const k of Object.keys(a)) o[k] = a[k] + (b[k] - a[k]) * t; return o; };

  return {
    update(state) {
      const { time, mode } = state;
      vol.setReveal(state.reveal);
      actors.update(time);
      let rigMix, run, batOn, gridOn, vals, rigKey, srcKey;
      if (mode === 'film') {
        const lt = state.localTime;
        rigMix = kit.smooth(13.6, 15.6, lt);
        const m1 = kit.ease(kit.clamp01((lt - 14.0) / 3.0)), m2 = kit.ease(kit.clamp01((lt - 20.2) / 3.0)), m3 = kit.ease(kit.clamp01((lt - 26.2) / 3.0));
        run = 0; batOn = 0; gridOn = kit.smooth(20, 21, lt);
        vals = lerpVals(lerpVals(lerpVals(tgtVals('conv', 'diesel', 10), tgtVals('led', 'diesel', 10), m1), tgtVals('stage', 'grid', 10), m2), tgtVals('stage', 'world', 10), m3);
        rigKey = m2 > 0.5 ? 'stage' : m1 > 0.5 ? 'led' : 'conv'; srcKey = m3 > 0.5 ? 'world' : m2 > 0.5 ? 'grid' : 'diesel';
        vals.hours = 10;
      } else {
        const k = Math.min(1, (state.dt || 0.016) * 2.2);
        sm.rig += ((ui.rig !== 'conv' ? 1 : 0) - sm.rig) * k;
        sm.run += ((ui.source === 'diesel' ? 1 : 0) - sm.run) * k * 0.6;
        sm.bat += ((ui.source === 'battery' ? 1 : 0) - sm.bat) * k;
        sm.grid += ((ui.source !== 'diesel' ? 1 : 0) - sm.grid) * k;
        const tv = tgtVals(ui.rig, ui.source, ui.hours);
        sm.vals = sm.vals ? lerpVals(sm.vals, tv, Math.min(1, k * 1.4)) : tv;
        for (const kk of Object.keys(tv)) if (Math.abs(sm.vals[kk] - tv[kk]) < 0.02) sm.vals[kk] = tv[kk];
        vals = Object.assign({}, sm.vals, { hours: ui.hours });
        rigMix = sm.rig; run = sm.run; batOn = sm.bat; gridOn = sm.grid; rigKey = ui.rig; srcKey = ui.source;
      }
      const conv = 1 - rigMix;
      // fixtures
      const flick = 1 + 0.015 * Math.sin(time * 31.0) * Math.sin(time * 7.3);
      fixtures.tungsten.forEach((f) => { f.userData.setOn(conv * flick); f.userData.beam.uniforms.uOp.value = 0.085 * conv; });
      fixtures.hmi.userData.setOn(conv); fixtures.hmi.userData.beam.uniforms.uOp.value = 0.07 * conv;
      fixtures.panels.forEach((p) => p.userData.setOn(rigMix));
      // key light
      key.position.lerpVectors(KEY_CONV, KEY_LED, rigMix);
      key.color.copy(COL_CONV).lerp(COL_LED, rigMix);
      key.intensity = kit.lerp(24, 6, rigMix);
      key.angle = kit.lerp(0.42, 0.85, rigMix);
      key.penumbra = kit.lerp(0.45, 1.0, rigMix);
      // the wall as a light source: tuned up for the LED rig
      vol.setSpill(0xffad6e, kit.lerp(3, 10, rigMix) * 0.7);
      vol.update(state);
      world.userData.tick(time);
      // power units
      plumeMat.uniforms.uTime.value = time;
      plumeMat.uniforms.uRun.value = run * (0.45 + 0.55 * conv);
      ctx.renderer.getDrawingBufferSize(tmpSize);
      plumeMat.uniforms.uScale.value = tmpSize.y * 0.9;
      plume.visible = false; // the generator would be outside on location
      gen.userData.body.position.y = 0.85 + Math.sin(time * 87.0) * 0.0025 * run;
      batLedMat.emissiveIntensity = 2.2 * batOn * (0.85 + 0.15 * Math.sin(time * 2.0));
      mainsLedMat.emissiveIntensity = 2.5 * gridOn;
      // readout
      const r = RIGS[rigKey], s = SOURCES[srcKey];
      readout.draw({
        rigName: r.name, rigDetail: r.detail, rigShort: rigKey === 'conv' ? 'tungsten + HMI' : rigKey === 'led' ? 'LED panels' : 'panels, wall, computers, cooling', cooled: !!r.cooled,
        srcName: s.name, diesel: srcKey === 'diesel',
        kw: vals.kw, kwh: vals.kwh, co2: vals.co2, heat: vals.heat, cool: vals.cool, litres: vals.litres, hours: Math.round(vals.hours),
      });
    },
  };
}

// ---------- virtual world: golden-hour seafront ----------
const skyChunk = /* glsl */`
  uniform vec3 uSun; uniform sampler2D uPlate; uniform float uHasPlate, uPlateOff;
  float hsh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * vnoise(p); p *= 2.03; a *= 0.5; } return v; }
  vec3 skyCol(vec3 d){
    float h = max(d.y, 0.0);
    vec3 hor = vec3(0.62, 0.30, 0.13);
    vec3 mid = vec3(0.42, 0.27, 0.22);
    vec3 zen = vec3(0.07, 0.11, 0.24);
    vec3 c = mix(hor, mid, smoothstep(0.0, 0.12, h));
    c = mix(c, zen, smoothstep(0.08, 0.55, h));
    float g = max(dot(d, uSun), 0.0);
    c += vec3(1.0, 0.50, 0.18) * pow(g, 8.0) * 0.35 + vec3(1.0, 0.70, 0.40) * pow(g, 90.0) * 0.6;
    // streaky clouds lit from below
    vec2 q = d.xz / (h + 0.06);
    float cl = fbm(q * vec2(0.35, 1.4) + vec2(3.0, 0.0));
    cl = smoothstep(0.52, 0.78, cl) * smoothstep(0.015, 0.08, h) * smoothstep(0.6, 0.12, h);
    vec3 cc = mix(vec3(0.95, 0.42, 0.30), vec3(1.0, 0.78, 0.55), pow(g, 4.0));
    c = mix(c, cc * (0.38 + 0.5 * pow(g, 3.0)), cl * 0.85);
    if (uHasPlate > 0.5) {
      // photographed sunset sky (Poly Haven backplate), rotated so its sun sits where the scene's sun is
      float u = atan(d.x, -d.z) / 6.2831853 + 0.5 + uPlateOff;
      float v = 1.0 - (90.0 - degrees(asin(clamp(d.y, -1.0, 1.0)))) / 99.0;
      vec3 p = texture2D(uPlate, vec2(fract(u), clamp(v, 0.002, 0.998))).rgb;
      vec3 graded = p * vec3(1.05, 0.62, 0.42) * 0.85;
      c = mix(c, graded, 0.7 * smoothstep(0.0, 0.04, h));
    }
    return c;
  }`;

function buildWorld(ctx, world, paving, A = {}) {
  const { kit } = ctx;
  const R = ctx.rng(9191);
  // align the photographed sun with SUN_DIR: find the brightest column near the plate's horizon
  let plateOff = 0;
  if (A.skyPlate && A.skyPlate.image) {
    try {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const g = c.getContext('2d'); g.drawImage(A.skyPlate.image, 0, 0, 256, 64);
      const d = g.getImageData(0, 40, 256, 18).data; let best = 0, bx = 0;
      for (let x = 0; x < 256; x++) { let s = 0; for (let y = 0; y < 18; y++) { const i = (y * 256 + x) * 4; s += d[i] * 1.2 + d[i + 1] - d[i + 2] * 0.5; } if (s > best) { best = s; bx = x; } }
      plateOff = (bx + 0.5) / 256 - (Math.atan2(SUN_DIR.x, -SUN_DIR.z) / (Math.PI * 2) + 0.5);
    } catch (e) { plateOff = 0; }
  }
  const plateU = () => ({ uPlate: { value: A.skyPlate || null }, uHasPlate: { value: A.skyPlate ? 1 : 0 }, uPlateOff: { value: plateOff } });
  world.background = new THREE.Color(0x9c5a38);
  world.fog = new THREE.Fog(0xa86a48, 80, 1300);
  world.add(new THREE.HemisphereLight(0xffc6a0, 0x40303a, 1.7));
  const sun = new THREE.DirectionalLight(0xffa860, 3.2);
  sun.position.copy(SUN_DIR).multiplyScalar(200); world.add(sun);

  // sky dome
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: Object.assign({ uSun: { value: SUN_DIR.clone() } }, plateU()),
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: skyChunk + `varying vec3 vD;
      void main(){ vec3 d = normalize(vD); vec3 c = skyCol(d);
        float g = max(dot(d, uSun), 0.0); c += vec3(6.0, 4.2, 2.4) * smoothstep(0.99955, 0.99975, g);
        if (d.y < 0.0) c = mix(c, vec3(0.35, 0.24, 0.22), smoothstep(0.0, -0.05, d.y));
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.renderOrder = -1; world.add(sky);

  // sea
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: Object.assign({ uSun: { value: SUN_DIR.clone() }, uTime: { value: 0 } }, plateU()),
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: skyChunk + `uniform float uTime; varying vec3 vW;
      void main(){
        vec3 toC = cameraPosition - vW; float dist = length(toC); vec3 V = toC / dist;
        vec2 p = vW.xz;
        float fade = 1.0 / (1.0 + dist * 0.004);
        vec2 n = vec2(0.0);
        n += vec2(cos(p.x * 0.11 + uTime * 0.9), sin(p.y * 0.13 + uTime * 0.7)) * 0.05;
        n += vec2(cos(p.x * 0.37 - p.y * 0.21 + uTime * 1.6), sin(p.y * 0.41 + p.x * 0.17 + uTime * 1.3)) * 0.035;
        n += (vec2(vnoise(p * 0.6 + uTime * 0.4), vnoise(p * 0.6 - uTime * 0.37)) - 0.5) * 0.12;
        vec3 N = normalize(vec3(n.x * fade, 1.0, n.y * fade));
        vec3 Rf = reflect(-V, N); Rf.y = abs(Rf.y);
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 deep = vec3(0.03, 0.06, 0.08);
        vec3 c = mix(deep, skyCol(Rf), fr);
        float s = max(dot(Rf, uSun), 0.0);
        c += vec3(5.0, 3.0, 1.4) * pow(s, 260.0) * 1.2 + vec3(1.0, 0.55, 0.25) * pow(s, 18.0) * 0.25;
        vec3 fogC = vec3(0.55, 0.32, 0.20);
        c = mix(c, fogC, smoothstep(300.0, 2800.0, dist) * 0.85);
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  sea.position.y = -3.4; world.add(sea);
  world.userData.sea = sea;

  // promenade ground (same paving as the physical floor, aligned in bay-local metres)
  const pv = paving.clone(); pv.needsUpdate = true;
  const groundMat = new THREE.MeshStandardMaterial({ map: pv, color: 0xd8d0c4, roughness: 0.78, metalness: 0 });
  const ground = new THREE.Mesh(planarUV(new THREE.PlaneGeometry(900, 70, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 11), 'xz', 2.4, true), groundMat);
  world.add(ground);
  // sea wall face and coping
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: 0.9, map: pv });
  const wallF = new THREE.Mesh(planarUV(new THREE.BoxGeometry(900, 3.6, 0.6).translate(0, -1.8, -24.3), 'xy', 2.4), stone); world.add(wallF);
  const coping = new THREE.Mesh(new THREE.BoxGeometry(900, 0.18, 0.7).translate(0, 0.09, -24.0), new THREE.MeshStandardMaterial({ color: 0xbfb2a0, roughness: 0.7 })); world.add(coping);

  // railing: instanced posts + two long rails
  const iron = new THREE.MeshStandardMaterial({ color: 0x2b4a4c, roughness: 0.45, metalness: 0.6 });
  {
    const n = 240, posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1.05, 6), iron, n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { m.makeTranslation(-180 + i * 1.5, 0.7, -23.9); posts.setMatrixAt(i, m); }
    world.add(posts);
    for (const y of [1.2, 0.6]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 360, 6).rotateZ(Math.PI / 2).translate(0, y, -23.9), iron); world.add(r); }
  }
  // lamp posts with warm globes
  {
    const n = 24;
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 8).translate(0, 2.1, 0), iron, n);
    const globes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.0, 1.0) }), n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const x = -198 + i * 18; m.makeTranslation(x, 0, -22.8); poles.setMatrixAt(i, m); m.makeTranslation(x, 4.35, -22.8); globes.setMatrixAt(i, m); }
    world.add(poles, globes);
  }
  // terrace tables, chairs and planters continuing the real ones
  {
    const mg = makeMerger();
    const tmats = { marble: new THREE.MeshStandardMaterial({ color: 0xe7e2da, roughness: 0.25 }), iron: new THREE.MeshStandardMaterial({ color: 0x1a1a1b, roughness: 0.5, metalness: 0.7 }),
      planter: new THREE.MeshStandardMaterial({ color: 0x4a4f50, roughness: 0.7, metalness: 0.2 }), shrub: new THREE.MeshStandardMaterial({ color: 0x3c5a2c, roughness: 0.9, flatShading: true }),
      wood: new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.5 }) };
    const tables = [[-3.0, -14.5], [6.5, -13.5], [1.5, -18.5], [-8.5, -17.5], [11.5, -18.0], [-16, -14], [18, -12.5]];
    if (A.setGL) {
      const src = A.setGL.scene; src.updateMatrixWorld(true);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      src.traverse((o) => {
        if (!o.isMesh) return;
        const im = new THREE.InstancedMesh(o.geometry, o.material, tables.length);
        tables.forEach(([x, z], i) => { m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, i * 1.3), new THREE.Vector3(1, 1, 1)).multiply(o.matrixWorld); im.setMatrixAt(i, m4); });
        world.add(im);
      });
      tables.length = 0;
    }
    for (const [x, z] of tables) {
      mg.add('marble', new THREE.CylinderGeometry(0.36, 0.36, 0.028, 24).translate(x, 0.74, z));
      mg.add('iron', new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8).translate(x, 0.37, z));
      mg.add('iron', new THREE.CylinderGeometry(0.25, 0.25, 0.03, 16).translate(x, 0.015, z));
      for (const s of [-1, 1]) {
        const cx = x + s * 0.68, cz = z + (R() - 0.5) * 0.3;
        mg.add('wood', new THREE.CylinderGeometry(0.21, 0.21, 0.035, 16).translate(cx, 0.46, cz));
        for (const [lx, lz] of [[0.15, 0.15], [-0.15, 0.15], [0.15, -0.15], [-0.15, -0.15]]) mg.add('wood', new THREE.CylinderGeometry(0.015, 0.015, 0.46, 6).translate(cx + lx, 0.23, cz + lz));
        mg.add('wood', new THREE.TorusGeometry(0.16, 0.014, 6, 16, Math.PI), { pos: [cx + s * 0.2, 0.92, cz], rot: [0, Math.PI / 2, 0] });
        for (const zz of [-0.16, 0.16]) mg.add('wood', new THREE.CylinderGeometry(0.013, 0.013, 0.5, 6).translate(cx + s * 0.19, 0.7, cz + zz));
      }
    }
    for (const [x, z] of [[-12, -21.5], [-4, -21.5], [4, -21.5], [12, -21.5], [-22, -21.5], [22, -21.5], [-30, -21.5], [30, -21.5], [-40, -21.5], [40, -21.5]]) {
      mg.add('planter', new THREE.BoxGeometry(1.2, 0.55, 0.55).translate(x, 0.275, z));
      for (let i = 0; i < 7; i++) mg.add('shrub', new THREE.IcosahedronGeometry(0.24 + R() * 0.1, 0), { pos: [x - 0.45 + i * 0.15, 0.64 + R() * 0.18, z + (R() - 0.5) * 0.25] });
    }
    mg.build(tmats, world, { shadow: false });
  }
  // headland and far cliffs (displaced terrain, mostly below the sea)
  {
    const g = new THREE.PlaneGeometry(2400, 1400, 120, 70).rotateX(-Math.PI / 2).translate(0, 0, -760);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const hgt = (x, z) => {
      const d1 = Math.hypot((x + 230) / 230, (z + 330) / 150);
      const d2 = Math.hypot((x - 520) / 360, (z + 820) / 180);
      const d3 = Math.hypot((x + 700) / 400, (z + 700) / 260);
      let h = -12;
      if (d1 < 1) h = Math.max(h, 58 * Math.pow(1 - d1, 0.8) - 4);
      if (d2 < 1) h = Math.max(h, 85 * Math.pow(1 - d2, 0.7) - 4);
      if (d3 < 1) h = Math.max(h, 70 * Math.pow(1 - d3, 0.8) - 4);
      if (h > 0) h += (Math.sin(x * 0.05) * Math.cos(z * 0.07) + Math.sin(x * 0.13 + z * 0.09) * 0.5) * 3;
      return h;
    };
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), h = hgt(x, z);
      p.setY(i, h);
      const t = kit.clamp01(h / 60), rk = 0.5 + 0.5 * Math.sin(x * 0.07 + z * 0.05);
      col[i * 3] = 0.20 + 0.10 * t + rk * 0.05; col[i * 3 + 1] = 0.22 + 0.04 * t; col[i * 3 + 2] = 0.13;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    world.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })));
    // town on the headland
    const facade = kit.canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#bfae98'; c.fillRect(0, 0, w, h);
      const r = kit.rng(4);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const on = r() < 0.4;
        c.fillStyle = on ? '#ffcf7a' : '#3c3a3e'; c.fillRect(20 + x * 60, 24 + y * 58, 28, 32);
      }
    });
    const emiss = kit.canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      const r = kit.rng(4);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const on = r() < 0.4; if (on) { c.fillStyle = '#ffb860'; c.fillRect(20 + x * 60, 24 + y * 58, 28, 32); } }
    });
    const n = 150;
    const bm = new THREE.MeshStandardMaterial({ map: facade, emissiveMap: emiss, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.8 });
    const houses = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bm, n);
    const roofs = new THREE.InstancedMesh(new THREE.ConeGeometry(0.8, 0.5, 4).rotateY(Math.PI / 4).translate(0, 1.25, 0), new THREE.MeshStandardMaterial({ color: 0x6a3a2c, roughness: 0.8 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
    let k = 0, guard = 0;
    while (k < n && guard++ < 5000) {
      const x = -420 + R() * 360, z = -470 + R() * 260, h = hgt(x, z);
      if (h < 2 || h > 40) continue;
      const w = 7 + R() * 6, d = 7 + R() * 5, hh = 6 + R() * 8;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 0.6 - 0.3 + 0.4);
      s.set(w, hh, d); v.set(x, h - 1, z);
      m.compose(v, q, s); houses.setMatrixAt(k, m); roofs.setMatrixAt(k, m);
      k++;
    }
    houses.count = k; roofs.count = k;
    world.add(houses, roofs);
  }
  // pier on the right, with lights
  {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 260).translate(70, 1.2, -170), new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.85 }));
    world.add(deck);
    const n = 60;
    const legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.35, 6, 6), iron, n);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 2.3, 1.2) }), n);
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 3.6 : -3.6, z = -44 - Math.floor(i / 2) * 8.6;
      m.makeTranslation(70 + side, -1.8, z); legs.setMatrixAt(i, m);
      m.makeTranslation(70 + side, 4.0, z); bulbs.setMatrixAt(i, m);
    }
    world.add(legs, bulbs);
    const pav = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 6, 12).translate(70, 4.4, -305), new THREE.MeshStandardMaterial({ color: 0xd9d0c0, roughness: 0.7 }));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(70, 7.4, -305), new THREE.MeshStandardMaterial({ color: 0x5f7f86, roughness: 0.4, metalness: 0.5 }));
    world.add(pav, dome);
  }
  // a few gulls, animated analytically
  const gullN = 7;
  const gulls = new THREE.InstancedMesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0.1, 0, 0, 0, 0.08, 0, 0, -0.08, 0.5, 0.1, 0, 0, 0, -0.08, 0, 0, 0.08], 3)).computeVertexNormals(), new THREE.MeshBasicMaterial({ color: 0x2a2224, side: THREE.DoubleSide }), gullN);
  gulls.frustumCulled = false;
  const gseed = Array.from({ length: gullN }, () => [R(), R(), R()]);
  world.add(gulls);

  const gm = new THREE.Matrix4(), gq = new THREE.Quaternion(), gs = new THREE.Vector3(), gv = new THREE.Vector3(), ge = new THREE.Euler();
  world.userData.tick = (time) => {
    sea.material.uniforms.uTime.value = time;
    for (let i = 0; i < gullN; i++) {
      const [a, b, c] = gseed[i];
      const ang = time * (0.05 + a * 0.04) + b * 6.28;
      gv.set(-30 + Math.cos(ang) * (25 + c * 30), 18 + b * 14 + Math.sin(time * 0.6 + a * 9) * 1.5, -70 - c * 60 + Math.sin(ang) * 20);
      ge.set(0, -ang, Math.sin(time * 5 + a * 20) * 0.35);
      gq.setFromEuler(ge);
      const flap = 1 + 0.6 * Math.sin(time * 6 + a * 30);
      gs.set(1.3, flap, 1.3);
      gm.compose(gv, gq, gs); gulls.setMatrixAt(i, gm);
    }
    gulls.instanceMatrix.needsUpdate = true;
  };
}
