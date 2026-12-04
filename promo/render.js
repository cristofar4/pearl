// Render the PEARL film to a PNG sequence, frame-exact, with parallel headless browsers.
// 1. serve the repo root:  python3 -m http.server 8765
// 2. node promo/render.js --out /path/to/frames [--workers 3] [--from 0] [--to 1080] [--samples auto|N]
// Then encode (see promo/README.md).
//
// Real motion blur: each output frame is the average of several sub-frames spread across a
// 180-degree shutter, blended in linear light the way a camera sensor integrates it. The film says
// how many sub-frames each frame needs (more on the whips and impacts), and how much chromatic
// fringe the lens shows on its hardest hits.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const out = path.resolve(arg('out', path.join(__dirname, 'frames')));
const workers = Number(arg('workers', 3));
const base = arg('url', 'http://127.0.0.1:8765/promo/film.html');
const samplesArg = arg('samples', 'auto');
fs.mkdirSync(out, { recursive: true });
const LAUNCH = { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] };

/* ---------------- a small PNG codec (8-bit RGB/RGBA, non-interlaced) ---------------- */
const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
function decodePNG(buf) {
  let p = 8, w = 0, h = 0, bpp = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bpp = data[9] === 6 ? 4 : data[9] === 2 ? 3 : 0;
      if (data[8] !== 8 || !bpp || data[12] !== 0) throw new Error('unsupported PNG layout');
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], s = y * (stride + 1) + 1, d = y * stride, u = d - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[d + x - bpp] : 0, b = y ? px[u + x] : 0;
      let v = raw[s + x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const c = x >= bpp && y ? px[u + x - bpp] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[d + x] = v;
    }
  }
  return { w, h, bpp, px };
}
function chunk(type, data) {
  const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(zlib.crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgb) {
  const stride = w * 3, raw = Buffer.alloc(h * (stride + 1));
  for (let y = 0; y < h; y++) {
    const o = y * (stride + 1), s = y * stride;
    raw[o] = 1; // Sub filter
    for (let x = 0; x < stride; x++) raw[o + 1 + x] = rgb[s + x] - (x >= 3 ? rgb[s + x - 3] : 0);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 4 })), chunk('IEND', Buffer.alloc(0))]);
}

/* ---------------- linear light ---------------- */
const TO_LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
const LUT_N = 65535;
const TO_SRGB = new Uint8Array(LUT_N + 1).map((_, i) => { const l = i / LUT_N, c = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055; return Math.round(c * 255); });

function accumulate(acc, img) {
  const { px, bpp } = img, n = acc.length / 3;
  for (let i = 0, j = 0, k = 0; i < n; i++, j += bpp, k += 3) {
    acc[k] += TO_LIN[px[j]]; acc[k + 1] += TO_LIN[px[j + 1]]; acc[k + 2] += TO_LIN[px[j + 2]];
  }
}

// radial chromatic fringe: red pushed out, blue pulled in, `amount` px at the corners
function fringe(acc, w, h, amount) {
  const cx = w / 2, cy = h / 2, k = amount / Math.hypot(cx, cy);
  const src = Float32Array.from(acc);
  const sample = (ch, x, y) => {
    x = Math.min(w - 1.001, Math.max(0, x)); y = Math.min(h - 1.001, Math.max(0, y));
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * w + x0) * 3 + ch;
    return (src[i] * (1 - fx) + src[i + 3] * fx) * (1 - fy) + (src[i + w * 3] * (1 - fx) + src[i + w * 3 + 3] * fx) * fy;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy, i = (y * w + x) * 3;
      acc[i] = sample(0, cx + dx * (1 - k), cy + dy * (1 - k));
      acc[i + 2] = sample(2, cx + dx * (1 + k * 0.6), cy + dy * (1 + k * 0.6));
    }
  }
}

function resolve(acc, n) {
  const rgb = Buffer.alloc(acc.length), s = LUT_N / n;
  for (let i = 0; i < acc.length; i++) rgb[i] = TO_SRGB[Math.min(LUT_N, Math.round(acc[i] * s))];
  return rgb;
}

/* ---------------- render ---------------- */
(async () => {
  const probeBrowser = await chromium.launch(LAUNCH);
  const probe = await probeBrowser.newPage({ viewport: { width: 1920, height: 1080 } });
  await probe.goto(base);
  const { fps, duration } = await probe.evaluate(async () => { await PEARL_FILM.ready; return { fps: PEARL_FILM.fps, duration: PEARL_FILM.duration }; });
  await probeBrowser.close();
  const total = Math.round(fps * duration);
  const from = Number(arg('from', 0)), to = Math.min(total, Number(arg('to', total)));
  const n = to - from;
  const started = Date.now();
  let next = from, done = 0, subframes = 0;

  async function work() {
    // one browser per worker, so each gets its own GPU process
    const browser = await chromium.launch(LAUNCH);
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    page.on('pageerror', e => console.error('page error:', e.message));
    await page.goto(base);
    await page.evaluate(() => PEARL_FILM.ready);
    const cdp = await page.context().newCDPSession(page);
    const shoot = async () => Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64');
    let acc = null;
    for (;;) {
      const f = next++;
      if (f >= to) break;
      const plan = await page.evaluate(f => ({ n: PEARL_FILM.samples(f), shutter: PEARL_FILM.shutter, ca: PEARL_FILM.lens(f / PEARL_FILM.fps).ca }), f);
      const N = samplesArg === 'auto' ? plan.n : Math.max(1, Number(samplesArg));
      const file = path.join(out, String(f).padStart(5, '0') + '.png');
      if (N === 1 && plan.ca < 0.25) {
        await page.evaluate(f => PEARL_FILM.render(f / PEARL_FILM.fps, f), f);
        fs.writeFileSync(file, await shoot());
      } else {
        let w = 0, h = 0;
        for (let k = 0; k < N; k++) {
          // sub-frames centred on the frame's instant, spread across the open shutter
          const t = (f + ((k + 0.5) / N - 0.5) * plan.shutter) / fps;
          await page.evaluate(([t, f]) => PEARL_FILM.render(t, f), [t, f]);
          const img = decodePNG(await shoot());
          if (!acc || acc.length !== img.w * img.h * 3) acc = new Float32Array(img.w * img.h * 3);
          if (k === 0) acc.fill(0);
          w = img.w; h = img.h;
          accumulate(acc, img);
        }
        if (plan.ca >= 0.25) fringe(acc, w, h, plan.ca);
        fs.writeFileSync(file, encodePNG(w, h, resolve(acc, N)));
      }
      subframes += N;
      done++;
      if (done % 30 === 0) {
        const s = (Date.now() - started) / 1000;
        console.log(`${done}/${n} frames (${subframes} sub-frames), ${s.toFixed(0)}s, ~${(s / done * (n - done)).toFixed(0)}s left`);
      }
    }
    await browser.close();
  }
  await Promise.all(Array.from({ length: workers }, work));
  console.log(`rendered ${n} frames (${subframes} sub-frames) to ${out} in ${((Date.now() - started) / 1000).toFixed(0)}s`);
})();
