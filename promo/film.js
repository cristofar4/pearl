/* PEARL promo film.
   Every frame is a pure function of time: render(t) poses the whole stage for that instant,
   so the film can be rendered frame by frame (and in parallel) with no drift.
   Scenes: genesis (liquid pearls -> PEARL) / More than makeup / Luxury in every shade /
   A studio for every look / Book a session / the site on a laptop and a phone / end card. */
(function () {
  'use strict';

  var FPS = 30, DURATION = 36;
  var W = 1920, H = 1080;

  /* ---------------- math + easing ---------------- */
  function clamp(v, a, b) { return Math.min(b === undefined ? 1 : b, Math.max(a === undefined ? 0 : a, v)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function bezier(x1, y1, x2, y2) {
    function bx(s) { return 3 * x1 * s * (1 - s) * (1 - s) + 3 * x2 * s * s * (1 - s) + s * s * s; }
    function by(s) { return 3 * y1 * s * (1 - s) * (1 - s) + 3 * y2 * s * s * (1 - s) + s * s * s; }
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var lo = 0, hi = 1, s = x;
      for (var i = 0; i < 26; i++) { s = (lo + hi) / 2; if (bx(s) < x) lo = s; else hi = s; }
      return by(s);
    };
  }
  var E = {
    out: bezier(0.16, 1, 0.3, 1),          // the site's signature ease
    io: bezier(0.76, 0, 0.24, 1),          // the site's in-out
    soft: bezier(0.45, 0, 0.2, 1),
    inC: function (k) { return k * k * k; },
    outC: function (k) { return 1 - Math.pow(1 - k, 3); },
    inQ: function (k) { return k * k * k * k; },
    outQ: function (k) { return 1 - Math.pow(1 - k, 4); },
    back: function (k) { var c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
    spring: function (k) { return k >= 1 ? 1 : 1 - Math.exp(-6.5 * k) * Math.cos(11 * k); }
  };
  function bump(t, c, w) { var d = (t - c) / w; return Math.exp(-d * d); }
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // piecewise keys [[t, v...], ...] eased between
  function keys(K, t, ease) {
    if (t <= K[0][0]) return K[0].slice(1);
    for (var i = 1; i < K.length; i++) {
      if (t <= K[i][0]) {
        var a = K[i - 1], b = K[i], k = (ease || E.io)((t - a[0]) / (b[0] - a[0]));
        return a.slice(1).map(function (v, j) { return lerp(v, b[j + 1], k); });
      }
    }
    return K[K.length - 1].slice(1);
  }

  function $(s) { return document.querySelector(s); }
  function $$(s) { return [].slice.call(document.querySelectorAll(s)); }
  function css(el, o) { for (var k in o) el.style[k] = o[k]; }
  function show(el, on) { el.style.visibility = on ? 'visible' : 'hidden'; }

  /* ---------------- text: split into letters ---------------- */
  $$('[data-split]').forEach(function (el) {
    var grad = !!el.closest('.grad-chars');
    var txt = el.textContent;
    el.textContent = '';
    el._ch = Array.from(txt).map(function (c, i) {
      var s = document.createElement('span');
      s.className = 'ch' + (grad ? ' grad' : '');
      s.textContent = c;
      el.appendChild(s);
      return s;
    });
  });
  function chars(sel) { return $(sel)._ch; }

  // pose a list of letters: fn(span, progress, index)
  function letters(list, t, start, stagger, dur, ease, fn) {
    for (var i = 0; i < list.length; i++) {
      var a = start + i * stagger;
      fn(list[i], (ease || E.out)(seg(t, a, a + dur)), i);
    }
  }
  function riseBlur(s, q, dy, blur, rot) {
    s.style.opacity = clamp(q * 1.4).toFixed(3);
    s.style.transform = 'translate3d(0,' + ((1 - q) * dy).toFixed(2) + 'px,0) rotate(' + ((1 - q) * (rot || 0)).toFixed(2) + 'deg)';
    s.style.filter = q >= 1 ? 'none' : 'blur(' + ((1 - q) * blur).toFixed(2) + 'px)';
  }
  function sheen(list, t, speed, base) {
    for (var i = 0; i < list.length; i++) list[i].style.backgroundPosition = ((i * (base || 22) + t * speed) % 400).toFixed(2) + '% 0';
  }
  function label(el, t, start) {
    var q = E.out(seg(t, start, start + 1.2));
    el.style.opacity = q.toFixed(3);
    el.style.transform = 'translateY(' + ((1 - q) * 18).toFixed(2) + 'px)';
    el.querySelector('span').style.letterSpacing = lerp(0.7, 0.26, q).toFixed(3) + 'em';
    el.querySelector('i').style.transform = 'scaleX(' + E.out(seg(t, start + 0.25, start + 1.6)).toFixed(3) + ')';
  }

  /* ---------------- WebGL layers ---------------- */
  var P = window.PGL;
  function context(canvas) {
    return canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
  }

  // liquid pearls: metaballs with a sphere-like height field, shaded as nacre
  function MetaLayer(canvas) {
    var gl = context(canvas);
    var FS = [
      'precision highp float;',
      'uniform vec4 uB[8];',
      'uniform float uT;',
      'uniform float uA;',
      P.NACRE,
      'vec2 fh(vec2 p){',
      '  float F = 0.0, wr = 0.0, w = 0.0;',
      '  for (int i = 0; i < 8; i++){',
      '    vec4 b = uB[i];',
      '    if (b.z < 0.5) continue;',
      '    vec2 d = p - b.xy;',
      '    float f = b.z * b.z / (dot(d, d) + 1.0);',
      '    F += f; wr += f * b.z; w += f;',
      '  }',
      '  float rw = w > 0.0 ? wr / w : 0.0;',
      '  return vec2(F, rw * sqrt(max(0.0, 1.0 - 1.0 / max(F, 1e-4))));',
      '}',
      'void main(){',
      '  vec2 p = gl_FragCoord.xy;',
      '  vec2 a = fh(p), bx = fh(p + vec2(1.0, 0.0)), by = fh(p + vec2(0.0, 1.0));',
      '  float g = length(vec2(bx.x - a.x, by.x - a.x));',
      '  float alpha = clamp((a.x - 1.0) / max(g, 1e-5) + 0.5, 0.0, 1.0);',
      '  vec3 n = normalize(vec3(-(bx.y - a.y), -(by.y - a.y), 1.0));',
      '  vec3 col = nacre(n, uT, 0.45);',
      '  float halo = smoothstep(0.10, 1.0, a.x) * (1.0 - alpha);',
      '  vec3 hc = vec3(0.86, 0.66, 0.54) * halo * 0.32;',
      '  gl_FragColor = vec4(col * alpha + hc, alpha + halo * 0.22) * uA;',
      '}'
    ].join('\n');
    var prog = P.program(gl, FS, ['uB', 'uT', 'uA']);
    var buf = new Float32Array(32);
    return function draw(balls, t, alpha) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      buf.fill(0);
      balls.forEach(function (b, i) { buf[i * 4] = b.x; buf[i * 4 + 1] = canvas.height - b.y; buf[i * 4 + 2] = b.r; });
      prog.use();
      gl.uniform4fv(prog.u.uB, buf);
      gl.uniform1f(prog.u.uT, t);
      gl.uniform1f(prog.u.uA, alpha);
      prog.draw();
    };
  }

  // floating pearls with depth of field, contact shadows and four-point sparkles (from the site)
  function PearlLayer(canvas) {
    var gl = context(canvas), M = 14;
    var FS = [
      'precision highp float;',
      'uniform vec4 uP[14];',
      'uniform vec4 uQ[14];',
      'uniform float uT;',
      P.NACRE,
      'void main(){',
      '  vec2 p = gl_FragCoord.xy;',
      '  vec4 acc = vec4(0.0);',
      '  for (int i = 0; i < 14; i++){',
      '    vec4 b = uP[i]; vec4 q = uQ[i];',
      '    if (b.z < 0.5 || q.z < 0.01) continue;',
      '    vec2 d = p - b.xy;',
      '    float r = b.z;',
      '    float soft = 0.9 + b.w;',
      '    float dist = length(d);',
      '    if (dist > r * 2.4 + soft) continue;',
      '    float sh = (1.0 - smoothstep(r * 0.5, r * 1.45 + soft, length(d + vec2(-r * 0.12, r * 0.28)))) * 0.30 * q.z;',
      '    acc = vec4(0.0, 0.0, 0.0, sh) + acc * (1.0 - sh);',
      '    float a = clamp((r - dist) / soft + 0.5, 0.0, 1.0) * q.z;',
      '    if (a > 0.0){',
      '      vec2 u = d / r;',
      '      float k = min(dot(u, u), 1.0);',
      '      vec3 n = normalize(vec3(u, sqrt(1.0 - k) + 0.02));',
      '      vec3 col = nacre(n, uT + q.w * 10.0, q.y);',
      '      col = mix(col, vec3(dot(col, vec3(0.33))) * vec3(0.95, 0.85, 0.8), clamp(b.w / r, 0.0, 0.5));',
      '      acc = vec4(col * a, a) + acc * (1.0 - a);',
      '    }',
      '    if (q.x > 0.01){',
      '      vec2 s = (p - (b.xy + vec2(-0.29, 0.34) * r)) / (r * 2.2 + 18.0);',
      '      float st = exp(-abs(s.y) * 90.0) * exp(-abs(s.x) * 5.0) + exp(-abs(s.x) * 90.0) * exp(-abs(s.y) * 5.0);',
      '      st = st * 0.9 + exp(-dot(s, s) * 260.0) * 1.2;',
      '      st *= q.x * q.z;',
      '      acc.rgb += vec3(1.0, 0.96, 0.92) * st;',
      '      acc.a = min(1.0, acc.a + st * 0.9);',
      '    }',
      '  }',
      '  gl_FragColor = acc;',
      '}'
    ].join('\n');
    var prog = P.program(gl, FS, ['uP', 'uQ', 'uT']);
    var pu = new Float32Array(M * 4), qu = new Float32Array(M * 4);
    return function draw(list, t) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      pu.fill(0); qu.fill(0);
      // far (small) pearls first so near ones composite over them
      list.slice().sort(function (a, b) { return a.r - b.r; }).slice(0, M).forEach(function (p, i) {
        pu[i * 4] = p.x; pu[i * 4 + 1] = canvas.height - p.y; pu[i * 4 + 2] = p.r; pu[i * 4 + 3] = p.blur;
        qu[i * 4] = p.tw || 0; qu[i * 4 + 1] = p.tint; qu[i * 4 + 2] = p.a; qu[i * 4 + 3] = p.ph;
      });
      prog.use();
      gl.uniform4fv(prog.u.uP, pu);
      gl.uniform4fv(prog.u.uQ, qu);
      gl.uniform1f(prog.u.uT, t);
      prog.draw();
    };
  }

  // satin ribbons (the site's silk shader)
  var SILK_FS = [
    'precision highp float;',
    'uniform vec2 uRes;', 'uniform float uT;', 'uniform vec3 uM;', 'uniform vec4 uR1;', 'uniform vec4 uR2;', 'uniform vec3 uMid;',
    'vec4 ribbon(vec2 uv, float asp, vec4 R, float depth){',
    '  float x = uv.x * asp;',
    '  float t = uT;',
    '  float yc = R.x + R.y * sin(x * 0.85 + t * 0.32 + R.w) + R.y * 0.45 * sin(x * 2.1 - t * 0.47 + R.w * 2.0);',
    '  float g = exp(-pow((uv.x - uM.x) * asp / 0.55, 2.0));',
    '  yc = mix(yc, uM.z, clamp(uM.y * 0.55 * g, 0.0, 0.8));',
    '  float tw = x * 1.15 + t * 0.22 + R.w * 3.0 + 0.7 * sin(x * 0.6 + t * 0.18 + R.w);',
    '  float c = cos(tw);',
    '  float w = R.z * (0.22 + 0.78 * abs(c));',
    '  float s = (uv.y - yc) / w;',
    '  float aa = (1.4 / uRes.y) / w;',
    '  float a = clamp((1.0 - abs(s)) / aa, 0.0, 1.0);',
    '  if (a <= 0.0) return vec4(0.0);',
    '  float fold = 0.5 * sin(x * 6.5 + s * 1.6 + t * 0.7 + R.w) + 0.3 * sin(x * 12.0 - t * 0.9 + R.w * 1.7);',
    '  float face = 0.30 + 0.70 * abs(c);',
    '  float hl = pow(max(0.0, sin(tw + s * 1.25 * sign(c) + 0.9)), 7.0);',
    '  hl *= 0.55 + 0.45 * (0.5 + 0.5 * fold);',
    '  float sheen = pow(max(0.0, 0.5 + 0.5 * fold), 3.0) * 0.25;',
    '  vec3 shadowC = vec3(0.13, 0.085, 0.06);',
    '  vec3 mid = c < 0.0 ? uMid * vec3(0.86, 0.78, 0.76) : uMid;',
    '  vec3 col = mix(shadowC, mid, face * (0.75 + 0.25 * fold));',
    '  col += vec3(1.0, 0.93, 0.88) * (hl * 0.85 + sheen * face);',
    '  col += vec3(0.95, 0.82, 0.74) * smoothstep(0.78, 1.0, abs(s)) * 0.10 * face;',
    '  col *= depth;',
    '  return vec4(col * a, a);',
    '}',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / uRes;',
    '  float asp = uRes.x / uRes.y;',
    '  vec4 back = ribbon(uv, asp, uR1, 0.78);',
    '  vec4 front = ribbon(uv, asp, uR2, 1.0);',
    '  gl_FragColor = front + back * (1.0 - front.a);',
    '}'
  ].join('\n');
  function SilkLayer(canvas, r1, r2, mid) {
    var gl = context(canvas);
    var prog = P.program(gl, SILK_FS, ['uRes', 'uT', 'uM', 'uR1', 'uR2', 'uMid']);
    return function draw(t, pull) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      prog.use();
      gl.uniform2f(prog.u.uRes, canvas.width, canvas.height);
      gl.uniform1f(prog.u.uT, t);
      gl.uniform3f(prog.u.uM, pull ? pull[0] : 0.5, pull ? pull[1] : 0, pull ? pull[2] : 0.5);
      gl.uniform4fv(prog.u.uR1, r1);
      gl.uniform4fv(prog.u.uR2, r2);
      gl.uniform3fv(prog.u.uMid, mid);
      prog.draw();
    };
  }

  var meta = MetaLayer($('#glMeta'));
  var pearls2 = PearlLayer($('#glPearls2'));
  var pearls7 = PearlLayer($('#glPearls7'));
  var silk2 = SilkLayer($('#s2silk'), [0.50, 0.14, 0.11, 1.3], [0.42, 0.18, 0.16, 4.1], [0.72, 0.56, 0.48]);
  var silk7 = SilkLayer($('#s7silk'), [0.56, 0.14, 0.12, 2.2], [0.44, 0.17, 0.17, 5.6], [0.70, 0.53, 0.45]);

  /* ---------------- elements ---------------- */
  var S = { s1: $('#s1'), s2: $('#s2'), s3: $('#s3'), s4: $('#s4'), s5: $('#s5'), s6: $('#s6'), s7: $('#s7') };
  var spark = $('#spark'), flare = $('#flare'), leak = $('#leak'), fade = $('#fade'), flash = $('#flash'), iris = $('#iris');
  var mbx = $('#mbxB'), mby = $('#mbyB');

  /* ---------------- S1 geometry: PEARL as SVG letters ---------------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var FONT = 300, TRACK = 0.02 * FONT;
  var s1word = $('#s1word'), zoomClip = $('#zoomClip'), slotRect = $('#slotRect'), thread = $('#thread'), s1zoom = $('#s1zoom'), pg = $('#pg');
  var G1 = { letters: [], clip: [], x: [], w: 0, base: 0, cap: 0, threadY: 0, sparkX: 0, sparkY: 0, ax: 960, ay: 540 };

  function buildWord() {
    'PEARL'.split('').forEach(function (c) {
      var tx = document.createElementNS(SVGNS, 'text');
      tx.setAttribute('font-family', 'Bodoni Moda'); tx.setAttribute('font-size', FONT); tx.setAttribute('font-weight', 400);
      tx.setAttribute('fill', 'url(#pg)');
      tx.textContent = c;
      s1word.appendChild(tx);
      G1.letters.push(tx);
    });
    var adv = G1.letters.map(function (l) { return l.getComputedTextLength(); });
    var total = adv.reduce(function (a, b) { return a + b; }, 0) + TRACK * 4;
    var bb = G1.letters[0].getBBox();
    // cap height from the P's ink box (the text sits on y=0 until placed)
    G1.letters[0].setAttribute('y', 0);
    var ink = G1.letters[0].getBBox();
    G1.cap = FONT * 0.68;
    var x = W / 2 - total / 2;
    G1.base = H / 2 + G1.cap / 2;
    G1.threadY = G1.base + 22;
    G1.letters.forEach(function (l, i) {
      G1.x.push(x);
      l.setAttribute('x', x.toFixed(2)); l.setAttribute('y', G1.base.toFixed(2));
      // the same letter, as a window in the clip path for the zoom-through
      var c = l.cloneNode(true);
      c.removeAttribute('fill');
      zoomClip.appendChild(c);
      G1.clip.push(c);
      G1.adv = adv;
      x += adv[i] + TRACK;
    });
    G1.w = total;
    G1.sparkX = W / 2 + total / 2 + 74;
    G1.sparkY = G1.base - G1.cap * 0.86;
    slotRect.setAttribute('height', (G1.threadY - 1).toFixed(1));
    thread.setAttribute('y', (G1.threadY - 1).toFixed(1));
    pg.setAttribute('x1', (W / 2 - total / 2).toFixed(1)); pg.setAttribute('x2', (W / 2 + total / 2).toFixed(1));
    // find a point inside the thick stem of the P to zoom into
    var cv = document.createElement('canvas'); cv.width = Math.ceil(adv[0]) + 40; cv.height = FONT * 1.2;
    var cx = cv.getContext('2d');
    cx.font = '400 ' + FONT + 'px "Bodoni Moda"';
    cx.fillStyle = '#fff'; cx.textBaseline = 'alphabetic';
    var bl = Math.round(FONT * 0.95);
    cx.fillText('P', 0, bl);
    var row = Math.round(bl - G1.cap * 0.28);
    var data = cx.getImageData(0, row, cv.width, 1).data, best = [0, 0], run = 0;
    for (var i = 0; i < cv.width; i++) {
      if (data[i * 4 + 3] > 128) { run++; if (run > best[1]) best = [i - run + 1, run]; } else run = 0;
    }
    G1.ax = G1.x[0] + best[0] + best[1] / 2;
    G1.ay = G1.base - G1.cap * 0.28;
    G1.stem = best[1];
    void bb; void ink;
  }

  /* ---------------- S2 data ---------------- */
  // x, y (stage px), radius, blur, tint, twinkle
  var DEF2 = [
    [700, 190, 7, 0, 0.3, 1], [930, 270, 10, 0, 0.5, 0], [1190, 150, 8, 0.4, 0.4, 1], [1505, 230, 13, 0.8, 0.5, 0],
    [1770, 390, 16, 1.2, 0.3, 1], [1300, 640, 9, 0, 0.6, 1], [1650, 830, 12, 0.6, 0.4, 0], [620, 880, 6, 0, 0.2, 1],
    [1060, 940, 19, 2.6, 0.5, 0], [1870, 130, 24, 4.5, 0.4, 0]
  ].map(function (d, i) { return { fx: d[0], fy: d[1], s: d[2], blur: d[3], tint: d[4], tw: d[5], ph: i * 1.7 + 0.4 }; });
  var DEF7 = [
    [260, 230, 10, 1, 0.3, 1], [520, 840, 15, 2.5, 0.5, 0], [1660, 240, 12, 1, 0.4, 1], [1470, 880, 21, 4, 0.5, 0],
    [880, 150, 7, 0, 0.3, 1], [1190, 960, 9, 0.5, 0.6, 1], [1790, 600, 28, 6.5, 0.4, 0], [150, 580, 32, 8, 0.5, 0],
    [560, 690, 5, 0, 0.3, 1], [1320, 130, 6, 0, 0.5, 1]
  ].map(function (d, i) { return { fx: d[0], fy: d[1], s: d[2], blur: d[3], tint: d[4], tw: d[5], ph: i * 2.3 + 1.1 }; });

  function floatPearls(defs, t, t0, cam) {
    return defs.map(function (p, i) {
      var depth = p.s / 30;
      var on = E.out(seg(t, t0 + i * 0.07, t0 + 0.9 + i * 0.07));
      var drop = (1 - E.spring(seg(t, t0 + i * 0.07, t0 + 1.4 + i * 0.07))) * -70;
      var tw = p.tw ? Math.pow(Math.max(0, Math.sin(t * 0.9 + p.ph * 2.1)), 14) : 0;
      return {
        x: p.fx + Math.sin(t * (0.21 + depth * 0.1) + p.ph) * (10 + depth * 22) + (cam ? cam[0] * depth : 0),
        y: p.fy + Math.sin(t * (0.17 + depth * 0.08) + p.ph * 1.3) * (8 + depth * 14) + drop + (cam ? cam[1] * depth : 0),
        r: p.s, blur: p.blur, tint: p.tint, tw: tw, a: on, ph: p.ph
      };
    });
  }

  /* ---------------- S3 shades ---------------- */
  var SHADES = ['#f3d9c8', '#e8c3a6', '#d9a982', '#c48a5e', '#a96b42', '#8a5232', '#6b3c24', '#4a2817'];
  function shadeGrad(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255;
    function mix(c, k, tgt) { return Math.round(c + (tgt - c) * k); }
    var lt = 'rgb(' + mix(r, 0.45, 255) + ',' + mix(g, 0.45, 248) + ',' + mix(b, 0.45, 240) + ')';
    var dk = 'rgb(' + mix(r, 0.55, 20) + ',' + mix(g, 0.55, 12) + ',' + mix(b, 0.55, 8) + ')';
    return 'radial-gradient(circle at 34% 30%, #fff 0 5%, ' + lt + ' 22%, ' + hex + ' 58%, ' + dk + ' 100%)';
  }
  var shadeEls = SHADES.map(function (c, i) {
    var d = document.createElement('div');
    d.className = 'shade';
    d.style.left = (150 + i * 96) + 'px';
    d.style.background = shadeGrad(c);
    $('#shades').appendChild(d);
    return d;
  });
  var IRIS = { i: 4, x: 150 + 4 * 96, y: 920 };

  /* ---------------- S5 powder (closed-form particles) ---------------- */
  var powder = $('#powder'), pctx = powder.getContext('2d');
  var sprite = document.createElement('canvas'); sprite.width = sprite.height = 64;
  (function () {
    var g = sprite.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,246,238,1)'); r.addColorStop(0.35, 'rgba(244,222,206,.55)'); r.addColorStop(1, 'rgba(230,200,180,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  })();
  var PARTS = (function () {
    var rnd = mulberry(7), list = [];
    function add(t0, burst) {
      var big = rnd() < 0.08;
      var ang = -Math.PI / 2 + (rnd() - 0.62) * 1.9;
      var sp = (burst ? 140 + rnd() * 240 : 40 + rnd() * 90);
      list.push({ t0: t0, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, ox: (rnd() - 0.5) * 70, oy: (rnd() - 0.5) * 40,
        life: 1.6 + rnd() * 2.4, size: big ? 10 + rnd() * 22 : 0.8 + rnd() * 2.8, alpha: big ? 0.10 + rnd() * 0.12 : 0.5 + rnd() * 0.5,
        ph: rnd() * 6.28, sway: 6 + rnd() * 18, lift: 12 + rnd() * 26 });
    }
    for (var i = 0; i < 760; i++) add(19.3 + rnd() * 4.9, false);
    for (var j = 0; j < 420; j++) add(20.05 + Math.pow(rnd(), 2) * 0.4, true);
    for (var k = 0; k < 260; k++) add(23.42 + Math.pow(rnd(), 2) * 0.3, true);
    return list;
  })();
  function drawPowder(t, tip) {
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, W, H);
    pctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < PARTS.length; i++) {
      var p = PARTS[i], a = t - p.t0;
      if (a <= 0 || a > p.life) continue;
      var k = 1.7, f = (1 - Math.exp(-k * a)) / k;
      var x = tip[0] + p.ox + p.vx * f + Math.sin(a * 1.3 + p.ph) * p.sway * Math.sqrt(a);
      var y = tip[1] + p.oy + p.vy * f - p.lift * a - 3 * a * a;
      var al = p.alpha * Math.min(1, a / 0.18) * Math.pow(1 - a / p.life, 1.4);
      if (al < 0.004) continue;
      var s = p.size * (1 + a * 0.35);
      pctx.globalAlpha = al;
      pctx.drawImage(sprite, x - s, y - s, s * 2, s * 2);
    }
    pctx.globalAlpha = 1;
  }

  /* ---------------- grain ---------------- */
  var grain = $('#grain'), gctx = grain.getContext('2d'), gimg = gctx.createImageData(960, 540);
  function drawGrain(frame) {
    var rnd = mulberry(frame * 977 + 13), d = gimg.data;
    for (var i = 0; i < d.length; i += 4) {
      var v = 128 + (rnd() + rnd() - 1) * 70;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    gctx.putImageData(gimg, 0, 0);
  }

  /* ---------------- layout probes (measured once) ---------------- */
  var L = {};
  function measure() {
    var st = $('#stage').getBoundingClientRect();
    function c(el) { var r = el.getBoundingClientRect(); return [r.left - st.left + r.width / 2, r.top - st.top + r.height / 2, r.width, r.height]; }
    show(S.s5, true); L.btn = c($('#s5btn')); show(S.s5, false);
    show(S.s7, true); var lg = $('#s7logo')._ch; var a = lg[0].getBoundingClientRect(), b = lg[lg.length - 1].getBoundingClientRect();
    L.logo = [a.left - st.left, b.right - st.left, a.top - st.top, a.bottom - st.top]; show(S.s7, false);
  }
  var LOGO_FROM = (function () {
    var rnd = mulberry(31);
    return [0, 1, 2, 3, 4].map(function (i) {
      var side = i < 2 ? -1 : i > 2 ? 1 : (rnd() < 0.5 ? -1 : 1);
      return { dx: side * (300 + rnd() * 320), dy: (rnd() - 0.5) * 2 * (140 + rnd() * 140), rot: (rnd() - 0.5) * 100, sc: 1.5 + rnd() * 0.7 };
    });
  })();

  /* ---------------- whips: position as a function of time ---------------- */
  // velocity is measured analytically over one frame, so any instant can be posed on its own
  var DT = 1 / FPS;
  function x2At(t) { return -W * E.inQ(seg(t, 9.3, 9.6)); }
  function x3At(t) { return W * (1 - E.outQ(seg(t, 9.6, 10.05))); }
  function y4At(t) { return -H * E.inQ(seg(t, 18.9, 19.2)); }
  function y5At(t) { return H * (1 - E.outQ(seg(t, 19.2, 19.62))); }
  function vel(f, t) { return f(t) - f(t - DT); }
  // directional blur fills the gaps between the shutter's sub-frames on the fastest moves
  function whipBlur(scene, filter, node, v, axis) {
    var on = Math.abs(v) > 1;
    scene.style.filter = on ? 'url(#' + filter + ')' : 'none';
    if (on) { var s = Math.min(140, Math.abs(v) * 0.3).toFixed(1); node.setAttribute('stdDeviation', axis ? '0 ' + s : s + ' 0'); }
  }

  /* ---------------- camera: punch-ins and a short shake on every hit ---------------- */
  var cam = $('#cam');
  // [time, punch (extra scale), aim x, aim y, roll (deg), shake (px)]; aims of null are resolved after layout
  var HITS = [
    [2.25, 0.045, 960, 640, 0, 5],       // the thread hits, PEARL rises
    [7.2, 0.018, 640, 600, 0, 3],        // the cut-in
    [21.6, 0.018, 600, 640, 0, 3],       // the cut-in before the click
    [4.8, 0.03, 960, 540, 0, 3],         // through the P
    [10.05, 0.022, 960, 540, 0.15, 4],   // the whip lands
    [11.05, 0.012, 534, 900, 0, 2],      // shade pearls drop
    [19.62, 0.022, 960, 540, -0.15, 4],  // the whip down lands
    [23.44, 0.055, null, null, 0, 6],    // the click
    [24.6, 0.04, 760, 540, -0.35, 5],    // SHOP
    [25.2, 0.04, 960, 540, 0.3, 5],      // BOOK
    [25.8, 0.05, 1160, 540, -0.25, 6],   // GLOW
    [28.8, 0.035, 960, 540, 0, 4],       // the end card
    [30.25, 0.026, null, null, 0, 3]     // the sparkle
  ];
  // framing: the camera never sits still. A slow push through every scene, and cut-ins on the bar
  // lines of the longest holds. [from, to, scale from, scale to, aim x, aim y]
  var FRAMING = [
    [0.0, 4.8, 1.0, 1.08, 960, 560],      // into the pearls, through the impact
    [4.8, 7.2, 1.0, 1.035, 960, 540],
    [7.2, 9.3, 1.13, 1.08, 640, 600],     // cut in on the bar: closer on the face and the line
    [9.3, 9.6, 1.08, 1.0, 640, 600],      // eased out under the whip
    [9.6, 14.0, 1.0, 1.045, 1100, 520],
    [14.0, 18.9, 1.0, 1.05, 1250, 560],
    [19.2, 21.6, 1.0, 1.03, 960, 540],
    [21.6, 23.44, 1.1, 1.15, 600, 640],   // cut in on the bar: closing on the button before the click
    [23.44, 24.0, 1.15, 1.15, 600, 640],
    [24.0, 28.3, 1.0, 1.04, 960, 520],
    [28.8, 36.0, 1.0, 1.06, 960, 520]     // a long, slow push on the end card
  ];
  function framing(t) {
    for (var i = 0; i < FRAMING.length; i++) {
      var f = FRAMING[i];
      if (t >= f[0] && t < f[1]) return [lerp(f[2], f[3], E.soft(seg(t, f[0], f[1]))), f[4], f[5]];
    }
    return [1, W / 2, H / 2];
  }
  // the picture breathes with the kick: beats 1 and 3 in the collections, every beat in the drop
  var PULSES = [];
  [2, 3].forEach(function (b) { PULSES.push(4.8 + b * 2.4, 4.8 + b * 2.4 + 1.2); });
  [8, 9].forEach(function (b) { for (var q = 0; q < 4; q++) PULSES.push(4.8 + b * 2.4 + q * 0.6); });
  PULSES = PULSES.filter(function (p) { return [24.6, 25.2, 25.8].indexOf(+p.toFixed(2)) < 0; });

  function camera(t) {
    var k = 0, ax = 0, ay = 0, wsum = 0, roll = 0, sx = 0, sy = 0;
    for (var j = 0; j < PULSES.length; j++) {
      var dp = t - PULSES[j];
      if (dp >= 0 && dp < 0.5) { var wp = 0.006 * (1 - Math.exp(-dp / 0.012)) * Math.exp(-dp / 0.09); k += wp; ax += 960 * wp; ay += 540 * wp; wsum += wp; }
    }
    for (var i = 0; i < HITS.length; i++) {
      var h = HITS[i], d = t - h[0];
      if (d < 0 || d > 1.6) continue;
      // two-frame attack, then a long eased settle
      var env = (1 - Math.exp(-d / 0.03)) * Math.exp(-d / 0.34);
      var w = h[1] * env;
      k += w; ax += h[2] * w; ay += h[3] * w; wsum += w;
      roll += h[4] * env;
      var sh = h[5] * (1 - Math.exp(-d / 0.02)) * Math.exp(-d / 0.11);
      sx += sh * Math.sin(d * 71 + i * 1.7) * 0.8;
      sy += sh * Math.sin(d * 57 + i * 2.9);
    }
    if (wsum > 0) { ax /= wsum; ay /= wsum; } else { ax = W / 2; ay = H / 2; }
    // compose: the framing, then the punch on top of it. Both scale about points inside the frame,
    // so the result always covers it; the centre's image gives the translation
    var fr = framing(t), sf = fr[0], sp = 1 + k;
    var cx = fr[1] + (W / 2 - fr[1]) * sf, cy = fr[2] + (H / 2 - fr[2]) * sf;
    cx = ax + (cx - ax) * sp; cy = ay + (cy - ay) * sp;
    var s = sf * sp, th = roll * Math.PI / 180;
    // the scaled frame must still cover the stage after roll and shake
    var mx = (s - 1) * W / 2 - Math.abs(th) * H / 2, my = (s - 1) * H / 2 - Math.abs(th) * W / 2;
    var tx = cx - W / 2 + sx, ty = cy - H / 2 + sy;
    tx = clamp(tx, -Math.max(0, mx), Math.max(0, mx));
    ty = clamp(ty, -Math.max(0, my), Math.max(0, my));
    cam.style.transform = s < 1 + 1e-4 ? 'none' :
      'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) translate(960px,540px) rotate(' + roll.toFixed(3) + 'deg) scale(' + s.toFixed(4) + ') translate(-960px,-540px)';
  }

  /* ---------------- lens: chromatic fringe on the fastest moments (applied by the renderer) ---------------- */
  function lens(t) {
    var ca = 0;
    [[2.25, 1], [4.8, 1.2], [7.2, 0.5], [21.6, 0.5], [23.5, 1.1], [24.6, 0.7], [25.2, 0.7], [25.8, 0.8], [28.8, 0.8]].forEach(function (h) {
      var d = t - h[0];
      if (d >= 0) ca += h[1] * Math.exp(-d / 0.14);
    });
    ca += Math.min(1.4, (Math.abs(vel(x2At, t)) + Math.abs(vel(x3At, t)) + Math.abs(vel(y4At, t)) + Math.abs(vel(y5At, t))) / 500);
    ca += 1.4 * E.inC(seg(t, 4.2, 4.8)) * (t < 4.8 ? 1 : 0);
    ca += 1.2 * E.inC(seg(t, 28.3, 28.85)) * (t < 28.85 ? 1 : 0);   // the zoom into the end card
    return { ca: Math.min(2.2, ca) * 3 };   // fringe at the corners, in px
  }

  // sub-frames per output frame: more where things move fastest
  var HOT = [[2.1, 3.5], [3.7, 4.9], [7.15, 7.3], [9.2, 10.15], [13.9, 14.7], [18.8, 19.75], [21.55, 21.7], [23.35, 24.45], [28.15, 30.6]];
  function samples(frame) {
    var t = frame / FPS;
    for (var i = 0; i < HOT.length; i++) if (t >= HOT[i][0] && t <= HOT[i][1]) return 8;
    return 4;
  }

  /* ================= THE TIMELINE ================= */
  function render(t, frame) {
    frame = frame === undefined ? Math.round(t * FPS) : frame;
    camera(t);

    /* ---------- S1: genesis (0 – 4.8) ---------- */
    var on1 = t < 4.85;
    show(S.s1, on1);
    var sparkA = 0, sparkPos = [G1.sparkX, G1.sparkY], sparkScale = 1, sparkRot = 0, flareA = 0, flarePos = sparkPos;
    if (on1) {
      // six drops spiral in and fuse
      var balls = [], cx = W / 2, cy = H / 2;
      var travel = E.io(seg(t, 2.55, 3.2));
      var px = lerp(cx, G1.sparkX, travel), py = lerp(cy, G1.sparkY, travel);
      var pvx = (lerp(cx, G1.sparkX, E.io(seg(t - 0.05, 2.55, 3.2))) - px), pvy = (lerp(cy, G1.sparkY, E.io(seg(t - 0.05, 2.55, 3.2))) - py);
      var shrink = lerp(1, 0.26, travel);
      var wob = t > 2.15 ? 1 + 0.11 * Math.exp(-6 * (t - 2.15)) * Math.sin(26 * (t - 2.15)) : 1;
      for (var i = 0; i < 6; i++) {
        var si = 0.1 + i * 0.07, ai = 1.75 + i * 0.075;
        var p = E.io(seg(t, si, ai));
        var R = (620 + (i % 2) * 80) * (1 - p);
        var th = i * Math.PI / 3 + 0.4 + 1.7 * Math.pow(1 - p, 1.5);
        var appear = E.out(seg(t, si - 0.1, si + 0.45));
        var r = (17 + (i % 3) * 6) * appear * wob * shrink;
        // liquid tail while the pearl runs along the thread
        balls.push({ x: px + R * Math.cos(th) + pvx * i * 0.9, y: py + R * Math.sin(th) * 0.62 + pvy * i * 0.9, r: r });
      }
      var metaA = 1 - seg(t, 3.1, 3.32);
      if (metaA > 0) meta(balls, t, metaA);
      else meta([], t, 0);
      var glow = $('#s1glow');
      css(glow, { transform: 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px) scale(' + (lerp(0.4, 1.1, E.out(seg(t, 0.2, 2.3))) * lerp(1, 0.5, travel)).toFixed(3) + ')', opacity: ((0.35 + 0.65 * seg(t, 0, 2.2)) * (1 - seg(t, 3.6, 4.4))).toFixed(3) });

      // the thread shoots out on impact
      var tw = (G1.w + 320) * E.out(seg(t, 2.2, 2.95));
      thread.setAttribute('x', (W / 2 - tw / 2).toFixed(1));
      thread.setAttribute('width', tw.toFixed(1));
      thread.setAttribute('opacity', (1 - seg(t, 3.55, 3.85)).toFixed(3));

      // letters rise out of the thread, tracking in
      var track = 1 + 0.2 * (1 - E.out(seg(t, 2.42, 3.9)));
      G1.letters.forEach(function (l, i) {
        var q = E.out(seg(t, 2.42 + i * 0.075, 3.4 + i * 0.075));
        var mid = G1.x[i] + G1.adv[i] / 2;
        var dx = (mid - W / 2) * (track - 1);
        l.setAttribute('transform', 'translate(' + dx.toFixed(2) + ',' + ((1 - q) * G1.cap * 1.3).toFixed(2) + ')');
      });
      s1word.setAttribute('opacity', (1 - seg(t, 3.9, 4.15)).toFixed(3));
      pg.setAttribute('gradientTransform', 'translate(' + ((t * 260) % (G1.w * 2)).toFixed(1) + ',0)');

      // the pearl becomes the sparkle of the logo
      var sq = seg(t, 3.08, 3.6);
      sparkA = (sq > 0 ? 1 : 0) * (1 - seg(t, 3.6, 3.85));
      sparkScale = E.back(sq) * (1 + 0.05 * Math.sin(t * 6));
      sparkRot = (1 - E.out(sq)) * 90;
      flareA = bump(t, 3.18, 0.16);

      // zoom through the stem of the P into the next scene
      var zq = seg(t, 3.75, 4.8);
      var s = Math.exp(Math.log(120) * Math.pow(zq, 2.6));
      var m = 'matrix(' + s + ',0,0,' + s + ',' + (G1.ax * (1 - s)).toFixed(2) + ',' + (G1.ay * (1 - s)).toFixed(2) + ')';
      s1zoom.setAttribute('transform', m);
      G1.clip.forEach(function (c, i) {
        c.setAttribute('transform', m + ' ' + (G1.letters[i].getAttribute('transform') || ''));
      });
    }

    /* ---------- S2: More than makeup (3.55 – 9.65) ---------- */
    var on2 = t >= 3.55 && t < 9.65;
    show(S.s2, on2);
    if (on2) {
      S.s2.style.clipPath = t < 4.8 ? 'url(#zoomClip)' : 'none';
      S.s2.style.opacity = seg(t, 3.55, 3.85).toFixed(3);
      var x2 = x2At(t);
      S.s2.style.transform = 'translate3d(' + x2.toFixed(1) + 'px,0,0)';
      whipBlur(S.s2, 'mbx', mbx, vel(x2At, t), 0);
      // the window opens onto the full-frame portrait, then the camera pulls back into the hero layout
      var pb = E.io(seg(t, 4.75, 5.9));
      css($('#s2img'), { left: lerp(0, 560, pb).toFixed(1) + 'px', width: lerp(W, 1360, pb).toFixed(1) + 'px' });
      $('#s2img').style.setProperty('--mf', Math.max(0.004, pb).toFixed(3));
      $('#s2shade').style.opacity = pb.toFixed(3);
      var k2 = E.outC(seg(t, 3.55, 9.6));
      $('#s2img img').style.transform = 'scale(' + lerp(1.24, 1.04, k2).toFixed(4) + ') translateX(' + lerp(36, -24, k2).toFixed(1) + 'px)';
      var cam2 = [-(t - 3.55) * 9, 0];
      var list2 = floatPearls(DEF2, t, 4.55, cam2);
      // a large pearl drifts past, close to the lens
      var fq = E.soft(seg(t, 6.0, 9.9));
      list2.push({ x: lerp(2160, 1340, fq), y: lerp(1000, 770, fq) + Math.sin(t * 0.8) * 10, r: 118, blur: 30, tint: 0.4, tw: 0, a: seg(t, 6.0, 6.6), ph: 2.2 });
      pearls2(list2, t);
      label($('#s2label'), t, 4.9);
      letters(chars('#s2pre'), t, 5.15, 0.045, 1.0, E.out, function (s, q) { riseBlur(s, q, 44, 12, 5); });
      var big = chars('#s2big');
      letters(big, t, 5.45, 0.06, 1.25, E.out, function (s, q) { s.style.transform = 'translate3d(0,' + ((1 - q) * 105).toFixed(2) + '%,0)'; });
      sheen(big, t, 9, 20);
      letters(chars('#s2caps'), t, 6.55, 0.018, 0.8, E.out, function (s, q) { riseBlur(s, q, 0, 8); });
      var sq2 = E.out(seg(t, 5.6, 6.9));
      css($('#s2silk'), { opacity: sq2.toFixed(3), transform: 'translateY(' + ((1 - sq2) * 90).toFixed(1) + 'px)' });
      silk2(30 + t + 2.5 * E.inC(seg(t, 9.1, 9.6)), null);
    } else S.s2.style.clipPath = 'none';

    /* ---------- S3: Luxury in every shade (9.55 – 14.6) ---------- */
    var on3 = t >= 9.55 && t < 14.6;
    show(S.s3, on3);
    if (on3) {
      var x3 = x3At(t);
      S.s3.style.transform = 'translate3d(' + x3.toFixed(1) + 'px,0,0)';
      whipBlur(S.s3, 'mbx', mbx, vel(x3At, t), 0);
      var tilt = 1 - E.out(seg(t, 9.6, 10.9));
      $('#s3frame').style.transform = 'perspective(1800px) rotateY(' + (-12 * tilt).toFixed(2) + 'deg) scale(' + lerp(0.92, 1, 1 - tilt).toFixed(4) + ')';
      var cm = keys([[9.6, 1.16, 0.5, 0.5], [10.6, 1.0, 0.5, 0.5], [11.0, 1.0, 0.5, 0.5], [12.05, 1.4, 0.3, 0.52], [12.5, 1.42, 0.3, 0.52], [13.6, 1.42, 0.74, 0.55], [14.6, 1.5, 0.76, 0.55]], t);
      var lim = (1 - 1 / cm[0]) / 2 * 100;
      $('#s3frame img').style.transform = 'scale(' + cm[0].toFixed(4) + ') translate(' + clamp((0.5 - cm[1]) * 100, -lim, lim).toFixed(2) + '%,' + clamp((0.5 - cm[2]) * 100, -lim, lim).toFixed(2) + '%)';
      var sw = Math.max(E.io(seg(t, 10.3, 11.4)) * (t < 11.5 ? 1 : 0), E.io(seg(t, 12.3, 13.3)) * (t >= 12.3 ? 1 : 0));
      $('#s3sweep').style.left = lerp(-50, 130, sw).toFixed(2) + '%';
      label($('#s3label'), t, 9.95);
      letters(chars('#s3title'), t, 10.0, 0.05, 1.15, E.out, function (s, q) {
        s.style.opacity = clamp(q * 1.5).toFixed(3);
        s.style.transform = 'translate3d(' + ((1 - q) * 90).toFixed(1) + 'px,0,0) skewX(' + ((1 - q) * -20).toFixed(2) + 'deg)';
        s.style.filter = q >= 1 ? 'none' : 'blur(' + ((1 - q) * 14).toFixed(2) + 'px)';
      });
      letters(chars('#s3sub'), t, 10.4, 0.03, 1.0, E.out, function (s, q) { riseBlur(s, q, 34, 10, 4); });
      shadeEls.forEach(function (d, i) {
        var a = 11.0 + i * 0.075, q = E.spring(seg(t, a, a + 1.0));
        var lift = i === IRIS.i ? E.back(seg(t, 13.75, 14.05)) * 0.25 : 0;
        var glint = bump(t, 12.6 + i * 0.12, 0.18);
        d.style.opacity = clamp(seg(t, a, a + 0.15)).toFixed(3);
        d.style.transform = 'translateY(' + ((1 - q) * -240).toFixed(1) + 'px) scale(' + (1 + lift).toFixed(3) + ')';
        d.style.filter = 'brightness(' + (1 + glint * 0.3).toFixed(3) + ')';
      });
      letters(chars('#s3caps'), t, 11.85, 0.02, 0.8, E.out, function (s, q) { riseBlur(s, q, 0, 8); });
    }

    /* ---------- S4: A studio for every look (14.0 – 19.55) ---------- */
    var on4 = t >= 14.0 && t < 19.55;
    show(S.s4, on4);
    var irisOn = t >= 14.0 && t < 14.62;
    iris.style.visibility = irisOn ? 'visible' : 'hidden';
    if (on4) {
      var ir = lerp(37, 2400, E.io(seg(t, 14.0, 14.6)));
      S.s4.style.clipPath = t < 14.6 ? 'circle(' + ir.toFixed(1) + 'px at ' + IRIS.x + 'px ' + IRIS.y + 'px)' : 'none';
      if (irisOn) css(iris, { left: (IRIS.x - ir) + 'px', top: (IRIS.y - ir) + 'px', width: (ir * 2) + 'px', height: (ir * 2) + 'px', opacity: (1 - seg(t, 14.3, 14.6)).toFixed(3) });
      var y4 = y4At(t);
      S.s4.style.transform = 'translate3d(0,' + y4.toFixed(1) + 'px,0)';
      whipBlur(S.s4, 'mby', mby, vel(y4At, t), 1);
      var k4 = E.outC(seg(t, 14.0, 19.2));
      $('#s4img img').style.transform = 'scale(' + lerp(1.16, 1.02, k4).toFixed(4) + ') translateX(' + lerp(-30, 12, k4).toFixed(1) + 'px)';
      label($('#s4label'), t, 14.6);
      letters(chars('#s4pre'), t, 14.75, 0.035, 1.0, E.out, function (s, q) { riseBlur(s, q, 40, 12, 5); });
      var b4 = chars('#s4big');
      letters(b4, t, 15.05, 0.05, 1.25, E.out, function (s, q) {
        s.style.opacity = clamp(q * 2).toFixed(3);
        s.style.transform = 'translate3d(0,' + ((1 - q) * 60).toFixed(1) + 'px,0) rotate(' + ((1 - q) * 8).toFixed(2) + 'deg)';
        s.style.filter = q >= 1 ? 'none' : 'blur(' + ((1 - q) * 10).toFixed(2) + 'px)';
      });
      sheen(b4, t, 9, 20);
      var ex = E.io(seg(t, 16.9, 17.75));
      var widths = [250 - 60 * ex, 250 + 170 * ex, 250 - 60 * ex];
      var cxp = 1030;
      [0, 1, 2].forEach(function (i) {
        var card = $('#c' + i);
        var q = E.out(seg(t, 14.55 + i * 0.15, 15.8 + i * 0.15));
        var drift = -(t - 14.4) * [7, 15, 10][i];
        var lift = i === 1 ? -16 * ex : 0;
        css(card, {
          left: cxp.toFixed(1) + 'px', width: widths[i].toFixed(1) + 'px',
          opacity: Math.sqrt(q).toFixed(3),
          transform: 'perspective(1400px) translate3d(0,' + ((1 - q) * 600 + drift + lift).toFixed(1) + 'px,0) rotateX(' + ((1 - q) * 22).toFixed(2) + 'deg) rotateY(' + ((1 - q) * -14 + (i === 1 ? Math.sin(t * 1.4) * 2.5 * ex : 0)).toFixed(2) + 'deg)'
        });
        card.querySelector('img').style.transform = 'scale(' + lerp(1.18, 1.0, q).toFixed(4) + ')';
        var cap = card.querySelector('.cap');
        var cq = E.out(seg(t, 15.7 + i * 0.12, 16.5 + i * 0.12));
        cap.style.opacity = (cq * (i === 1 ? 1 : 1 - ex * 0.6)).toFixed(3);
        cap.style.transform = 'translateY(' + ((1 - cq) * 24).toFixed(1) + 'px)';
        cxp += widths[i] + 22;
      });
    }

    /* ---------- S5: Book a session (19.15 – 24.35) ---------- */
    var on5 = t >= 19.15 && t < 24.35;
    show(S.s5, on5);
    var flashA = 0;
    if (on5) {
      var y5 = y5At(t);
      S.s5.style.transform = 'translate3d(0,' + y5.toFixed(1) + 'px,0)';
      whipBlur(S.s5, 'mby', mby, vel(y5At, t), 1);
      var k5 = E.outC(seg(t, 19.2, 24.2));
      var isc = lerp(1.14, 1.0, k5);
      $('#s5img img').style.transform = 'scale(' + isc.toFixed(4) + ')';
      // brush tip: 34% / 47% of the photo, through the push-in
      var bx0 = 900 + 490, by0 = 110 + 446;
      var tip = [bx0 + (900 + 0.34 * 980 - bx0) * isc, by0 + (110 + 0.47 * 892 - by0) * isc + y5];
      drawPowder(t, tip);
      var card = $('#s5card');
      var cq5 = E.out(seg(t, 19.45, 20.5));
      css(card, { opacity: cq5.toFixed(3), transform: 'translateY(' + ((1 - cq5) * 40).toFixed(1) + 'px) scale(' + lerp(0.95, 1, cq5).toFixed(4) + ')' });
      card.style.setProperty('--ang', ((t * 48) % 360).toFixed(1) + 'deg');
      label($('#s5label'), t, 19.7);
      var t1 = $$('#s5title [data-split]');
      letters(t1[0]._ch, t, 19.85, 0.028, 1.0, E.out, function (s, q) { riseBlur(s, q, 36, 10, 4); });
      letters(t1[1]._ch, t, 20.2, 0.028, 1.0, E.out, function (s, q) { riseBlur(s, q, 36, 10, 4); });
      var txq = E.out(seg(t, 20.75, 21.6));
      css($('#s5text'), { opacity: txq.toFixed(3), transform: 'translateY(' + ((1 - txq) * 20).toFixed(1) + 'px)' });
      var btn = $('#s5btn');
      var bq = E.out(seg(t, 21.0, 21.8));
      var hover = E.out(seg(t, 22.95, 23.4));
      var press = bump(t, 23.44, 0.06);
      css(btn, { opacity: bq.toFixed(3), transform: 'translateY(' + ((1 - bq) * 20).toFixed(1) + 'px) scale(' + (1 - 0.05 * press).toFixed(4) + ')', color: hover > 0.5 ? '#0f0b08' : '#e7cdbf', borderColor: 'rgba(246,235,227,' + lerp(0.6, 1, hover).toFixed(3) + ')' });
      btn.querySelector('.fill').style.transform = 'scaleX(' + hover.toFixed(3) + ')';
      btn.querySelector('svg').style.transform = 'translateX(' + (hover * 6).toFixed(1) + 'px)';
      // the pearl cursor arrives and books
      var cur = $('#cursor');
      var cuq = E.io(seg(t, 22.2, 23.05));
      var bc = [L.btn[0], L.btn[1] + y5];
      var curX = lerp(1540, bc[0] + 40, cuq), curY = lerp(1030, bc[1], cuq) - Math.sin(cuq * Math.PI) * 60;
      css(cur, { visibility: t > 22.15 && t < 24.0 ? 'visible' : 'hidden', transform: 'translate(' + curX.toFixed(1) + 'px,' + curY.toFixed(1) + 'px) scale(' + (lerp(1, 1.5, hover) * (1 - 0.25 * press)).toFixed(3) + ')', opacity: (seg(t, 22.15, 22.45) * lerp(1, 0.6, hover)).toFixed(3) });
      var rq = seg(t, 23.44, 24.1);
      var rr = E.out(rq) * 200;
      css($('#ripple'), { visibility: rq > 0 && rq < 1 ? 'visible' : 'hidden', left: (bc[0] + 40 - rr) + 'px', top: (bc[1] - rr) + 'px', width: (rr * 2) + 'px', height: (rr * 2) + 'px', opacity: (1 - rq).toFixed(3) });
      // the click blooms into light
      var fq2 = seg(t, 23.5, 24.08);
      flashA = clamp(seg(t, 23.5, 23.78)) * (1 - seg(t, 24.05, 24.35));
      css(flash, { left: (bc[0] + 40) + 'px', top: bc[1] + 'px', transform: 'scale(' + lerp(0.2, 28, E.inC(fq2)).toFixed(3) + ')' });
    }
    flash.style.visibility = flashA > 0.001 ? 'visible' : 'hidden';
    flash.style.opacity = flashA.toFixed(3);

    /* ---------- S6: the site on a laptop and a phone (23.9 – 28.95) ---------- */
    var on6 = t >= 23.9 && t < 28.95;
    show(S.s6, on6);
    if (on6) {
      // zoom transition: the devices rush at the lens as the end card lands
      var zin = E.inQ(seg(t, 28.2, 28.85)), out6 = 0;
      S.s6.style.opacity = (1 - E.inC(seg(t, 28.5, 28.85))).toFixed(3);
      S.s6.style.transform = zin > 0 ? 'scale(' + (1 + 2.2 * zin).toFixed(4) + ')' : 'none';
      var orbit = E.soft(seg(t, 23.95, 28.8));
      var lq = E.out(seg(t, 23.95, 25.1));
      $('#laptop').style.transform = 'translate3d(0,' + ((1 - lq) * 170 - out6 * 30).toFixed(1) + 'px,' + (lerp(-520, 0, lq) - out6 * 260).toFixed(1) + 'px) rotateX(' + lerp(14, 4, orbit).toFixed(2) + 'deg) rotateY(' + lerp(-19, -5, orbit).toFixed(2) + 'deg)';
      $('#laptop').style.opacity = lq.toFixed(3);
      var ds = keys([[24.0, 0], [25.1, 0], [25.75, 640], [26.35, 640], [27.0, 1240], [27.5, 1240], [28.15, 1861], [29, 1861]], t);
      $('#deskImg').style.transform = 'translate3d(0,' + (-ds[0]).toFixed(1) + 'px,0)';
      $('#lglare').style.transform = 'translateX(' + lerp(-420, 380, orbit).toFixed(1) + 'px)';
      var phq = E.out(seg(t, 24.35, 25.4));
      $('#phone').style.transform = 'translate3d(' + ((1 - phq) * 560).toFixed(1) + 'px,' + ((1 - phq) * 60 - out6 * 20).toFixed(1) + 'px,' + (120 - out6 * 260).toFixed(1) + 'px) rotateY(' + (lerp(-30, -11, phq) + orbit * 4).toFixed(2) + 'deg) rotateZ(' + ((1 - phq) * 7).toFixed(2) + 'deg)';
      $('#phone').style.opacity = phq.toFixed(3);
      var ms = keys([[24.4, 0], [25.45, 0], [26.1, 820], [26.6, 820], [27.3, 1650], [27.8, 1650], [28.5, 2450]], t);
      $('#mobImg').style.transform = 'translate3d(0,' + (-ms[0]).toFixed(1) + 'px,0)';
      $('#pglare').style.transform = 'translateX(' + lerp(-200, 240, orbit).toFixed(1) + 'px)';
      $$('#s6words span').forEach(function (w, i) {
        var a = 24.6 + i * 0.6, q = E.out(seg(t, a, a + 0.7));
        css(w, { opacity: clamp(q * 1.5).toFixed(3), transform: 'scale(' + lerp(1.4, 1, q).toFixed(4) + ')', filter: q >= 1 ? 'none' : 'blur(' + ((1 - q) * 12).toFixed(2) + 'px)', letterSpacing: lerp(0.9, 0.5, q).toFixed(3) + 'em' });
      });
    }

    /* ---------- S7: end card (28.4 – 36) ---------- */
    var on7 = t >= 28.4;
    show(S.s7, on7);
    if (on7) {
      S.s7.style.opacity = E.outC(seg(t, 28.45, 29.0)).toFixed(3);
      var zl = E.outQ(seg(t, 28.55, 29.6));
      S.s7.style.transform = zl < 1 ? 'scale(' + lerp(1.4, 1, zl).toFixed(4) + ')' : 'none';
      pearls7(floatPearls(DEF7, t, 28.7, [-(t - 28.4) * 7, -(t - 28.4) * 3]), t);
      var sq7 = E.out(seg(t, 28.6, 29.9));
      css($('#s7silk'), { opacity: sq7.toFixed(3), transform: 'translateY(' + ((1 - sq7) * 100).toFixed(1) + 'px)' });
      silk7(12 + t, null);
      var lg = $('#s7logo')._ch;
      letters(lg, t, 28.95, 0.09, 1.55, E.out, function (s, q, i) {
        var f = LOGO_FROM[i];
        s.style.opacity = clamp(q * 1.8).toFixed(3);
        s.style.transform = 'translate3d(' + (f.dx * (1 - q)).toFixed(1) + 'px,' + (f.dy * (1 - q)).toFixed(1) + 'px,0) rotate(' + (f.rot * (1 - q)).toFixed(2) + 'deg) scale(' + lerp(f.sc, 1, q).toFixed(4) + ')';
        s.style.filter = q >= 1 ? 'drop-shadow(0 14px 30px rgba(0,0,0,.5))' : 'blur(' + ((1 - q) * 24).toFixed(2) + 'px)';
      });
      sheen(lg, t, 11, 22);
      var sp7 = seg(t, 30.2, 30.75);
      if (sp7 > 0) {
        sparkA = 1 - seg(t, 35.0, 35.8);
        sparkPos = [L.logo[1] + 92, L.logo[2] + (L.logo[3] - L.logo[2]) * 0.04];
        sparkScale = E.back(sp7) * (0.95 + 0.08 * Math.sin(t * 5.2)) * (1 + bump(t, 33.2, 0.12) * 0.25);
        sparkRot = (1 - E.out(sp7)) * 90;
        flareA = bump(t, 30.3, 0.17) + bump(t, 33.2, 0.12) * 0.6;
        flarePos = sparkPos;
      }
      $$('#s7tag i').forEach(function (l, i) { l.style.transform = (i ? 'scaleX(-' : 'scaleX(') + E.out(seg(t, 30.45, 31.4)).toFixed(3) + ')'; });
      letters($('#s7tag [data-split]')._ch, t, 30.6, 0.035, 1.0, E.out, function (s, q) { riseBlur(s, q, 26, 10, 0); });
      var cta = $('#s7cta'), ctq = E.out(seg(t, 31.6, 32.5));
      css(cta, { opacity: ctq.toFixed(3), transform: 'translate(-50%,' + ((1 - ctq) * 30).toFixed(1) + 'px)' });
      $('#s7ctaSheen').style.left = lerp(-60, 140, E.io(seg(t, 32.6, 33.5))).toFixed(1) + '%';
      // where to find it: the live site
      letters($('#s7url')._ch, t, 32.2, 0.022, 0.9, E.out, function (s, q) { riseBlur(s, q, 14, 8, 0); });
    }

    /* ---------- overlays ---------- */
    css(spark, { visibility: sparkA > 0.001 ? 'visible' : 'hidden', opacity: sparkA.toFixed(3), transform: 'translate(' + sparkPos[0].toFixed(1) + 'px,' + sparkPos[1].toFixed(1) + 'px) rotate(' + sparkRot.toFixed(1) + 'deg) scale(' + sparkScale.toFixed(3) + ')' });
    css(flare, { visibility: flareA > 0.01 ? 'visible' : 'hidden', opacity: clamp(flareA).toFixed(3), transform: 'translate(' + flarePos[0].toFixed(1) + 'px,' + flarePos[1].toFixed(1) + 'px) scaleX(' + lerp(0.3, 1.5, clamp(flareA)).toFixed(3) + ')' });
    var lk = 0.5 * bump(t, 2.3, 0.3) + 0.35 * bump(t, 4.75, 0.3) + 0.45 * bump(t, 9.6, 0.25) + 0.35 * bump(t, 14.3, 0.3) + 0.4 * bump(t, 19.2, 0.25) + 0.3 * bump(t, 23.95, 0.35) + 0.45 * bump(t, 28.7, 0.35) + 0.25 * bump(t, 30.3, 0.4);
    leak.style.visibility = lk > 0.01 ? 'visible' : 'hidden';
    leak.style.background = 'radial-gradient(38% 46% at ' + (20 + 60 * ((t * 0.37) % 1)).toFixed(1) + '% ' + (30 + 25 * Math.sin(t)).toFixed(1) + '%, rgba(255,168,112,' + (lk * 0.85).toFixed(3) + '), transparent 70%), radial-gradient(30% 40% at ' + (80 - 50 * ((t * 0.23) % 1)).toFixed(1) + '% 70%, rgba(255,214,190,' + (lk * 0.6).toFixed(3) + '), transparent 70%)';
    fade.style.opacity = Math.max(1 - seg(t, 0, 0.35), seg(t, 35.0, 35.95)).toFixed(3);
    drawGrain(frame);
  }

  /* ---------------- boot ---------------- */
  var ready = (async function () {
    await Promise.all([
      document.fonts.load('400 300px "Bodoni Moda"'), document.fonts.load('400 120px "Bodoni Moda"'),
      document.fonts.load('italic 400 80px "Cormorant Garamond"'), document.fonts.load('400 80px "Cormorant Garamond"'),
      document.fonts.load('500 40px "Cormorant Garamond"'), document.fonts.load('600 27px "Cormorant Garamond"'),
      document.fonts.load('400 20px "Jost"')
    ]);
    await document.fonts.ready;
    await Promise.all($$('img').map(function (i) { return i.decode().catch(function () {}); }));
    buildWord();
    measure();
    // aim the punch-ins that follow layout: the Book Now click and the end-card sparkle
    HITS.forEach(function (h) {
      if (h[2] !== null) return;
      if (h[0] < 24) { h[2] = L.btn[0] + 40; h[3] = L.btn[1]; }
      else { h[2] = L.logo[1] + 92; h[3] = L.logo[2] + (L.logo[3] - L.logo[2]) * 0.04; }
    });
    return true;
  })();

  function nextPaint() { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); }

  window.PEARL_FILM = {
    fps: FPS, duration: DURATION, ready: ready,
    // shutter: the fraction of a frame the virtual camera's shutter is open (0.5 = 180 degrees)
    shutter: 0.5,
    samples: samples,
    lens: lens,
    // pose the stage at time t; frame seeds the grain, so every sub-frame of a frame shares it
    render: function (t, frame) { render(t, frame); return nextPaint(); },
    seek: function (frame) { render(frame / FPS, frame); return nextPaint(); }
  };

  // preview: film.html?t=12.5 poses a single moment
  var q = /[?&]t=([\d.]+)/.exec(location.search);
  if (q) ready.then(function () { window.PEARL_FILM.seek(Math.round(parseFloat(q[1]) * FPS)); });
})();
