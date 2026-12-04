// Render the PEARL film to a PNG sequence, frame-exact, with parallel headless browsers.
// 1. serve the repo root:  python3 -m http.server 8765
// 2. node promo/render.js --out /path/to/frames [--workers 3] [--from 0] [--to 1080]
// Then encode (see promo/README.md).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const out = path.resolve(arg('out', path.join(__dirname, 'frames')));
const workers = Number(arg('workers', 3));
const base = arg('url', 'http://127.0.0.1:8765/promo/film.html');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const probe = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await probe.goto(base);
  const { fps, duration } = await probe.evaluate(async () => { await PEARL_FILM.ready; return { fps: PEARL_FILM.fps, duration: PEARL_FILM.duration }; });
  await probe.close();
  const total = Math.round(fps * duration);
  const from = Number(arg('from', 0)), to = Math.min(total, Number(arg('to', total)));
  const n = to - from, size = Math.ceil(n / workers);
  const started = Date.now();
  let done = 0;

  async function work(a, b) {
    if (a >= b) return;
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    page.on('pageerror', e => console.error('page error:', e.message));
    await page.goto(base);
    await page.evaluate(() => PEARL_FILM.ready);
    for (let f = a; f < b; f++) {
      // the first frame of a run is posed with its predecessor, so motion blur sees real velocity
      if (f === a) await page.evaluate(f => PEARL_FILM.seek(f), f);
      else await page.evaluate(f => PEARL_FILM.render(f / PEARL_FILM.fps, f), f);
      await page.screenshot({ path: path.join(out, String(f).padStart(5, '0') + '.png') });
      done++;
      if (done % 30 === 0) {
        const s = (Date.now() - started) / 1000;
        console.log(`${done}/${n} frames, ${s.toFixed(0)}s, ~${(s / done * (n - done)).toFixed(0)}s left`);
      }
    }
    await page.close();
  }
  const jobs = [];
  for (let w = 0; w < workers; w++) jobs.push(work(from + w * size, Math.min(to, from + (w + 1) * size)));
  await Promise.all(jobs);
  await browser.close();
  console.log(`rendered ${n} frames to ${out} in ${((Date.now() - started) / 1000).toFixed(0)}s`);
})();
