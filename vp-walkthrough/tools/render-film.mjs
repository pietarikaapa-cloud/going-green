// Render the film to MP4 in software WebGL.
// Usage: node tools/render-film.mjs [--fps 24] [--w 1280] [--h 720] [--workers 2] [--from 0] [--to <duration>] [--out film/the-sustainable-set.mp4]
//        [--q "&msaa=0&aa=fxaa"]  extra URL parameters for the page (engine render knobs: msaa, aa, rt, rtmsaa, bloom)
// Needs a static server on PORT (default 8790) serving this folder, and ffmpeg on PATH.
import { createRequire } from 'module';
import { mkdirSync, existsSync, readdirSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { join, dirname } from 'path';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const fps = +arg('fps', 24), W = +arg('w', 1280), H = +arg('h', 720), workers = +arg('workers', 2);
const port = process.env.PORT || 8790;
const out = arg('out', 'film/the-sustainable-set.mp4');
// render mode already defaults to FXAA without MSAA (about half the software-render time of 4x MSAA); add knobs here if needed
const RENDER_DEFAULTS = '';
const frameDir = arg('frames', `film/frames-${W}x${H}-${fps}`); // per format, so frames from another resolution are never reused
mkdirSync(frameDir, { recursive: true }); mkdirSync(dirname(out), { recursive: true });
const extra = arg('q', RENDER_DEFAULTS);
const url = `http://localhost:${port}/index.html?mode=render&w=${W}&h=${H}${extra}`;
const launch = () => pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function openPage(b) {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.error('pageerror', e.message));
  await p.goto(url);
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 600000 });
  return p;
}

const probe = await launch();
const pp = await openPage(probe);
const duration = await pp.evaluate(() => window.__film.duration);
const captions = await pp.evaluate(() => window.__film.captions);
await probe.close();
const from = +arg('from', 0), to = Math.min(+arg('to', duration), duration);
const first = Math.round(from * fps), last = Math.round(to * fps);
console.log(`film ${duration.toFixed(1)} s → frames ${first}..${last - 1} at ${fps} fps, ${W}x${H}, ${workers} workers ${extra}`);

// subtitles file alongside the video
const ts = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x.toFixed(3).padStart(6, '0').replace('.', ',')}`; };
writeFileSync(out.replace(/\.mp4$/, '.srt'), captions.map((c, i) => `${i + 1}\n${ts(c.t)} --> ${ts(c.t + c.d)}\n${c.text}\n`).join('\n'));

const todo = [];
for (let f = first; f < last; f++) if (!existsSync(join(frameDir, `f${String(f).padStart(5, '0')}.jpg`))) todo.push(f);
console.log(`${todo.length} frames to render (${last - first - todo.length} already done)`);
let done = 0; const t0 = Date.now();
async function worker(k) {
  const b = await launch(); const p = await openPage(b);
  for (let i = k; i < todo.length; i += workers) {
    const f = todo[i];
    await p.evaluate((t) => window.__film.renderFrame(t), f / fps);
    await p.screenshot({ path: join(frameDir, `f${String(f).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 93 });
    done++;
    if (done % 24 === 0) { const el = (Date.now() - t0) / 1000; console.log(`${done}/${todo.length} frames, ${(el / done).toFixed(2)} s/frame, ~${Math.round((todo.length - done) * el / done / 60)} min left`); }
  }
  await b.close();
}
await Promise.all(Array.from({ length: workers }, (_, k) => worker(k)));

if (arg('encode', '1') === '1' && first === 0 && last >= Math.round(duration * fps) - 1) {
  const n = readdirSync(frameDir).filter((x) => x.endsWith('.jpg')).length;
  console.log(`encoding ${n} frames → ${out}`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(frameDir, 'f%05d.jpg'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', String(arg('crf', '26')), '-tune', 'grain', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'inherit' });
  console.log('done:', out);
}
