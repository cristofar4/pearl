// Capture the PEARL site as tall, stitched screens for the device mockups in the film.
// usage: node promo/capture.js [baseUrl]   (serve the repo root first, e.g. python3 -m http.server 8765)
const { chromium, devices } = require('playwright');
const path = require('path');
const { execFileSync } = require('child_process');
const base = process.argv[2] || 'http://127.0.0.1:8765/index.html';
const out = path.join(__dirname, 'screens');

async function stitch(ctx, name) {
  const p = await ctx.newPage();
  await p.goto(base);
  await p.waitForFunction(() => document.body.classList.contains('is-done'), null, { timeout: 15000 });
  await p.evaluate(() => document.fonts.ready);
  // show every scroll reveal up front, so no tile is caught mid-reveal
  await p.evaluate(() => document.querySelectorAll('[data-reveal], [data-split], #aboutMedia, main .label').forEach(e => e.classList.add('is-in')));
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  const vh = await p.evaluate(() => innerHeight);
  const files = [];
  for (let y = 0, k = 0; y < H; y += vh, k++) {
    const top = Math.min(y, H - vh);
    await p.evaluate(top => scrollTo(0, top), top);
    if (k === 1) await p.addStyleTag({ content: '.nav, .mnav, .cursor, .toast { display: none !important; }' });
    await p.waitForTimeout(700);
    const f = path.join(out, `${name}-${k}.png`);
    await p.screenshot({ path: f });
    files.push({ f, top });
  }
  await p.close();
  return { files, H, vh };
}

(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const d = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const m = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const res = { desktop: await stitch(d, 'desktop'), mobile: await stitch(m, 'mobile') };
  await browser.close();
  // stitch with Python/Pillow (tiles overlap only at the very end)
  for (const [name, r] of Object.entries(res)) {
    const spec = JSON.stringify(r);
    execFileSync('python3', ['-I', '-c', `
import json, sys
from PIL import Image
r = json.loads(sys.argv[1]); name = sys.argv[2]; out = sys.argv[3]
first = Image.open(r['files'][0]['f']); s = first.width / (1440 if name == 'desktop' else 390)
H = round(r['H'] * s); W = first.width
canvas = Image.new('RGB', (W, H))
for t in r['files']:
    canvas.paste(Image.open(t['f']).convert('RGB'), (0, round(t['top'] * s)))
canvas.save(f"{out}/{name}.webp", quality=90)
import os
for t in r['files']: os.remove(t['f'])
print(name, canvas.size)
`, spec, name, out], { stdio: 'inherit' });
  }
})();
