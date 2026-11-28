// Usage: node tools/shoot.mjs <url-query> <out.png> [filmTime] [w] [h]
// Renders one film frame (render mode) and saves a screenshot. Prints console errors.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const { chromium } = pw;
const [,, query = 'mode=render', out = 'shot.png', t = '30', w = '1280', h = '720'] = process.argv;
const port = process.env.PORT || 8790;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const errs = [];
p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
await p.goto(`http://localhost:${port}/index.html?${query}&w=${w}&h=${h}`);
await p.waitForFunction(() => window.__ready === true, null, { timeout: 240000 });
const t0 = Date.now();
// time may be absolute seconds ("42.5") or station-relative ("s2+10" = stage index 2, 10 s in)
const resolved = await p.evaluate((tt) => {
  const m = /^s(\d)\+([\d.]+)$/.exec(tt);
  const time = m ? window.__film.segments[+m[1]].start + +m[2] : +tt;
  window.__film.renderFrame(time); return time;
}, String(t));
const ms = Date.now() - t0;
await p.screenshot({ path: out, timeout: 240000 });
console.log(JSON.stringify({ out, t: resolved, frameMs: ms, duration: await p.evaluate(() => window.__film.duration) }));
if (errs.length) console.log(errs.slice(0, 15).join('\n'));
await b.close();
