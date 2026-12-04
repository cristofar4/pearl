/* PEARL: live scenes.
   - Hero: real-time shaded pearls with depth of field. They drift, shy away from
     your cursor, scatter when you click and twinkle like the sparkles in the design.
   - Silk: satin ribbons drawn in a shader. They twist, fold and reach toward your cursor.
   - Powder: loose powder lifting off the brush in the booking card. */
(function () {
  'use strict';

  var P = window.PGL;
  var reduced = P.reduced;
  var ready = document.body.classList.contains('is-ready');
  var readyAt = ready ? 0 : Infinity;
  document.addEventListener('pearl:ready', function () { ready = true; readyAt = performance.now() / 1000; });

  var mouse = { x: -9999, y: -9999, down: 0 };
  addEventListener('pointermove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  document.addEventListener('pointerleave', function () { mouse.x = mouse.y = -9999; });

  /* ======================= HERO PEARLS ======================= */
  (function () {
    var canvas = document.getElementById('heroGL');
    var hero = document.getElementById('home');
    if (!canvas || !hero) return;
    var gl = P.context(canvas);
    if (!gl) return;
    var M = 10;
    var FS = [
      'precision highp float;',
      'uniform vec4 uP[10];',
      'uniform vec4 uQ[10];',
      'uniform float uT;',
      P.NACRE,
      'void main(){',
      '  vec2 p = gl_FragCoord.xy;',
      '  vec4 acc = vec4(0.0);',
      '  for (int i = 0; i < 10; i++){',
      '    vec4 b = uP[i]; vec4 q = uQ[i];',
      '    if (b.z < 0.5 || q.z < 0.01) continue;',
      '    vec2 d = p - b.xy;',
      '    float r = b.z;',
      '    float soft = 0.9 + b.w;',
      '    float dist = length(d);',
      '    if (dist > r * 2.4 + soft) continue;',
      // soft contact shadow, to sit the pearl on the photo
      '    float sh = (1.0 - smoothstep(r * 0.5, r * 1.45 + soft, length(d + vec2(-r * 0.12, r * 0.28)))) * 0.32 * q.z;',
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
      // four-point sparkle on the highlight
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
    if (!prog) return;

    // fx, fy (share of the hero), size, blur, tint, twinkle
    var DEF = [
      [0.035, 0.30, 6, 0, 0.2, 1],
      [0.33, 0.16, 5, 0, 0.4, 1],
      [0.405, 0.22, 8, 0, 0.3, 0],
      [0.66, 0.17, 9, 0.6, 0.5, 1],
      [0.56, 0.93, 10, 0.6, 0.6, 0],
      [0.95, 0.58, 12, 0.8, 0.3, 1],
      [0.885, 0.2, 16, 1.2, 0.5, 0],
      [0.47, 0.85, 22, 2.4, 0.4, 1],
      [0.06, 0.90, 44, 8, 0.6, 0],
      [0.985, 0.91, 52, 10, 0.5, 0]
    ];
    var pearls = DEF.map(function (d, i) {
      return { fx: d[0], fy: d[1], s: d[2], blur: d[3], tint: d[4], tw: d[5], ph: i * 1.7 + 0.4, ox: 0, oy: 0, vx: 0, vy: 0, a: 0, drop: -60 - i * 6, vd: 0 };
    });
    var pu = new Float32Array(M * 4), qu = new Float32Array(M * 4);
    var visible = true, last = performance.now() / 1000, W = 0, H = 0;
    P.whenVisible(hero, function (v) { visible = v; });

    hero.addEventListener('pointerdown', function (e) {
      if (reduced || e.target.closest('a,button')) return;
      var r = hero.getBoundingClientRect();
      var x = e.clientX - r.left, y = e.clientY - r.top;
      pearls.forEach(function (p) {
        var px = p.fx * W + p.ox, py = p.fy * H + p.oy;
        var dx = px - x, dy = py - y, d = Math.sqrt(dx * dx + dy * dy) + 1;
        var f = 1100 * Math.exp(-d * d / (360 * 360)) * (0.5 + p.s / 50);
        p.vx += dx / d * f; p.vy += dy / d * f;
      });
    });

    function frame() {
      requestAnimationFrame(frame);
      var t = performance.now() / 1000;
      var dt = Math.min(0.05, t - last);
      last = t;
      if (!visible) return;
      var dpr = P.fit(canvas, gl, 1.75);
      W = canvas.clientWidth; H = canvas.clientHeight;
      var rect = canvas.getBoundingClientRect();
      var mx = mouse.x - rect.left, my = mouse.y - rect.top;
      var scale = Math.min(W, H * 1.4) / 900;
      var order = pearls.slice().sort(function (a, b) { return a.s - b.s; });
      for (var i = 0; i < M; i++) {
        var p = order[i];
        var r = p.s * Math.max(0.6, scale);
        var depth = p.s / 52;
        var bx = p.fx * W + (reduced ? 0 : Math.sin(t * (0.21 + depth * 0.1) + p.ph) * (10 + depth * 26));
        var by = p.fy * H + (reduced ? 0 : Math.sin(t * (0.17 + depth * 0.08) + p.ph * 1.3) * (8 + depth * 18));
        by -= scrollY * (0.08 + depth * 0.45);
        // while the page is moving, the nearer pearls trail behind it a little
        if (!reduced && window.PearlScroll) by += Math.max(-90, Math.min(90, PearlScroll.v * 0.035 * depth));
        if (!reduced) {
          // shy away from the cursor
          var dx = bx + p.ox - mx, dy = by + p.oy - my, d2 = dx * dx + dy * dy, d = Math.sqrt(d2) + 0.001;
          var f = Math.exp(-d2 / (170 * 170)) * (40 + 70 * depth);
          var tx = dx / d * f, ty = dy / d * f;
          p.vx += ((tx - p.ox) * 28 - p.vx * 6.5) * dt;
          p.vy += ((ty - p.oy) * 28 - p.vy * 6.5) * dt;
          p.ox += p.vx * dt; p.oy += p.vy * dt;
        }
        // drop in after the loader opens
        var since = t - readyAt - 0.6 - i * 0.07;
        var on = ready && since > 0;
        p.a += ((on ? 1 : 0) - p.a) * Math.min(1, dt * 2.6);
        if (on && !reduced) { p.vd += (-p.drop * 60 - p.vd * 9) * dt; p.drop += p.vd * dt; } else if (reduced) p.drop = 0;
        var tw = p.tw ? Math.pow(Math.max(0, Math.sin(t * 0.8 + p.ph * 2.1)), 14) : 0;
        pu[i * 4] = (bx + p.ox) * dpr;
        pu[i * 4 + 1] = (H - (by + p.oy + p.drop)) * dpr;
        pu[i * 4 + 2] = r * dpr;
        pu[i * 4 + 3] = (p.blur * Math.max(0.6, scale)) * dpr;
        qu[i * 4] = reduced ? 0 : tw;
        qu[i * 4 + 1] = p.tint;
        qu[i * 4 + 2] = p.a;
        qu[i * 4 + 3] = p.ph;
      }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      prog.use();
      gl.uniform4fv(prog.u.uP, pu);
      gl.uniform4fv(prog.u.uQ, qu);
      gl.uniform1f(prog.u.uT, t);
      prog.draw();
    }
    requestAnimationFrame(frame);
  })();

  /* ======================= SILK ======================= */
  var SILK_FS = [
    'precision highp float;',
    'uniform vec2 uRes;',
    'uniform float uT;',
    'uniform vec3 uM;',
    'uniform vec4 uR1;',
    'uniform vec4 uR2;',
    'uniform vec3 uMid;',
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

  function silk(id, r1, r2, mid) {
    var canvas = document.getElementById(id);
    if (!canvas) return;
    var gl = P.context(canvas);
    if (!gl) return;
    var prog = P.program(gl, SILK_FS, ['uRes', 'uT', 'uM', 'uR1', 'uR2', 'uMid']);
    if (!prog) return;
    var visible = false, pull = 0, my = 0.5, mxu = 0.5, t0 = Math.random() * 40, st = 0;
    P.whenVisible(canvas, function (v) { visible = v; });
    var last = performance.now() / 1000;
    function frame() {
      requestAnimationFrame(frame);
      var now = performance.now() / 1000, dt = Math.min(0.05, now - last);
      last = now;
      // the silk ripples faster while you scroll
      var sv = window.PearlScroll ? Math.min(5, Math.abs(PearlScroll.v) / 350) : 0;
      st += dt * (1 + sv);
      if (!visible || !canvas.clientWidth) return;
      P.fit(canvas, gl, 1.5);
      var r = canvas.getBoundingClientRect();
      var inside = mouse.x > r.left && mouse.x < r.right && mouse.y > r.top - 80 && mouse.y < r.bottom + 80;
      pull += ((inside && !reduced ? 1 : 0) - pull) * Math.min(1, dt * 3);
      if (inside) {
        mxu += ((mouse.x - r.left) / r.width - mxu) * Math.min(1, dt * 5);
        my += (Math.min(0.95, Math.max(0.05, 1 - (mouse.y - r.top) / r.height)) - my) * Math.min(1, dt * 4);
      }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      prog.use();
      gl.uniform2f(prog.u.uRes, canvas.width, canvas.height);
      gl.uniform1f(prog.u.uT, reduced ? t0 : t0 + st);
      gl.uniform3f(prog.u.uM, mxu, pull, my);
      gl.uniform4fv(prog.u.uR1, r1);
      gl.uniform4fv(prog.u.uR2, r2);
      gl.uniform3fv(prog.u.uMid, mid);
      prog.draw();
    }
    requestAnimationFrame(frame);
  }
  // [centre, swing, half-width, seed]
  silk('silkA', [0.56, 0.15, 0.10, 1.3], [0.46, 0.19, 0.15, 4.1], [0.72, 0.56, 0.48]);
  silk('silkB', [0.58, 0.14, 0.12, 2.2], [0.44, 0.17, 0.17, 5.6], [0.62, 0.45, 0.38]);

  /* ======================= POWDER ======================= */
  (function () {
    var canvas = document.getElementById('powder');
    var box = document.getElementById('bookMedia');
    var book = document.getElementById('book');
    if (!canvas || !box) return;
    var img = box.querySelector('img');
    var ctx = canvas.getContext('2d');
    var parts = [], visible = false, hot = 0, acc = 0, last = performance.now() / 1000, dpr = 1, W = 0, H = 0;
    var TIP = [0.34, 0.47]; // where the brush meets the powder, as a share of the photo
    P.whenVisible(box, function (v) { visible = v; });
    (book || box).addEventListener('pointerenter', function () { hot = 1; });
    (book || box).addEventListener('pointerleave', function () { hot = 0; });
    box.addEventListener('pointermove', function (e) {
      if (reduced) return;
      var r = box.getBoundingClientRect();
      for (var i = 0; i < 4; i++) spawn(e.clientX - r.left, e.clientY - r.top, 0.6);
    });

    function tip() {
      // map the brush tip through object-fit: cover, object-position 50% 40%
      var iw = img.naturalWidth || 576, ih = img.naturalHeight || 524;
      var s = Math.max(W / iw, H / ih);
      var dw = iw * s, dh = ih * s;
      return [(W - dw) * 0.5 + TIP[0] * dw, (H - dh) * 0.4 + TIP[1] * dh, s];
    }

    function spawn(x, y, soft) {
      if (parts.length > 900) return;
      var ang = -Math.PI * (0.45 + Math.random() * 0.6);
      var sp = (10 + Math.random() * 60) * (soft ? 0.5 : 1);
      parts.push({
        x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(ang) * sp - 8, vy: Math.sin(ang) * sp,
        life: 0, max: 1.8 + Math.random() * 3.2,
        r: 0.4 + Math.pow(Math.random(), 3) * 2.1,
        ph: Math.random() * 6.28
      });
    }

    function frame() {
      requestAnimationFrame(frame);
      var now = performance.now() / 1000, dt = Math.min(0.05, now - last);
      last = now;
      if (!visible) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      var tp = tip();
      if (!reduced) {
        acc += dt * (hot ? 170 : 45);
        while (acc > 1) { spawn(tp[0], tp[1]); acc -= 1; }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life > p.max) { parts.splice(i, 1); continue; }
        p.vx += (Math.sin(now * 0.9 + p.ph + p.y * 0.02) * 9 - p.vx * 0.6) * dt;
        p.vy += (-6 - p.vy * 0.5) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        var k = p.life / p.max;
        var a = Math.min(1, k * 6) * (1 - k) * 0.85;
        var tw = 0.6 + 0.4 * Math.sin(now * 6 + p.ph * 3);
        ctx.fillStyle = 'rgba(255,' + (222 + (p.r > 1.6 ? 20 : 0)) + ',200,' + (a * tw).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    requestAnimationFrame(frame);
  })();
})();
