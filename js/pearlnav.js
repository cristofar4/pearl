/* PEARL: the liquid pearl navigation.

   Desktop: six pearls hang on a gold thread, one per link. Scroll down and they run
   together like mercury into one pearl that carries the name of the section you're in.
   Reach for the nav and the drop splits back into six. The pearls lean toward your
   cursor, and a bead of liquid follows it along the thread, merging with each pearl
   it passes.

   Mobile: at the top of the page the drop rests in the header. Scroll and it falls to
   your thumb with a liquid tail. Tap it and a string of pearls rises out of it, with
   liquid necks, and curves into a column of links.

   The pearls are metaballs drawn in one fragment shader: a summed field gives the
   silhouette, a height field derived from it gives a sphere-like surface, and the
   shared nacre function shades it. Without WebGL, plain CSS pearls stand in. */
(function () {
  'use strict';

  var P = window.PGL;
  var N = 7;
  var reduced = P.reduced;
  var mqMobile = window.matchMedia('(max-width: 900px)');

  var FS = [
    'precision highp float;',
    'uniform vec4 uB[7];',
    'uniform float uT;',
    'uniform float uHalo;',
    P.NACRE,
    'float field(vec2 p, out float H, out float G){',
    '  float F = 0.0, A = 0.0, B = 0.0; G = 0.0;',
    '  for (int i = 0; i < 7; i++){',
    '    vec4 b = uB[i];',
    '    vec2 d = p - b.xy;',
    '    float r2 = b.z * b.z;',
    '    float w = r2 / (dot(d, d) + 0.6);',
    '    F += w; A += w * r2; B += w * w; G += w * b.w;',
    '  }',
    '  H = sqrt(max(0.0, (F - 1.0) * A / max(B, 1e-6)));',
    '  G /= max(F, 1e-6);',
    '  return F;',
    '}',
    'void main(){',
    '  vec2 p = gl_FragCoord.xy;',
    '  float h, hx, hy, g, gx, gy;',
    '  float F = field(p, h, g);',
    '  if (F < 0.12) { gl_FragColor = vec4(0.0); return; }',
    '  float Fx = field(p + vec2(1.0, 0.0), hx, gx);',
    '  float Fy = field(p + vec2(0.0, 1.0), hy, gy);',
    '  vec2 gF = vec2(Fx - F, Fy - F);',
    '  float a = clamp((F - 1.0) / max(length(gF), 1e-4) + 0.5, 0.0, 1.0);',
    '  vec3 n = normalize(vec3(-(hx - h), -(hy - h), 1.0));',
    '  if (h < 0.35) n = normalize(vec3(-normalize(gF + 1e-6), 0.12));',
    '  vec3 col = nacre(n, uT, 0.35 + 0.4 * g);',
    '  col += vec3(0.45, 0.30, 0.22) * g * 0.35;',
    '  float halo = smoothstep(0.12, 1.0, F) * (uHalo + 0.30 * g);',
    '  vec3 hc = vec3(0.86, 0.66, 0.54);',
    '  gl_FragColor = vec4(col * a + hc * halo * (1.0 - a), a + halo * (1.0 - a));',
    '}'
  ].join('\n');

  function Ball() { return { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, tx: 0, ty: 0, tr: 0, g: 0, mode: 0, at: 0 }; }

  function step(b, dt, k, c, kr, cr) {
    if (reduced) { b.x = b.tx; b.y = b.ty; b.r = b.tr; b.vx = b.vy = b.vr = 0; return; }
    var n = Math.ceil(dt / (1 / 120)), h = dt / n;
    for (var i = 0; i < n; i++) {
      b.vx += (k * (b.tx - b.x) - c * b.vx) * h; b.x += b.vx * h;
      b.vy += (k * (b.ty - b.y) - c * b.vy) * h; b.y += b.vy * h;
      b.vr += (kr * (b.tr - b.r) - cr * b.vr) * h; b.r += b.vr * h;
    }
    if (b.r < 0) { b.r = 0; b.vr = 0; }
  }

  function moving(b) {
    return Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vr) > 0.4 || Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) + Math.abs(b.tr - b.r) > 0.2;
  }

  // one renderer per canvas
  function Renderer(canvas) {
    var gl = P.context(canvas);
    if (!gl) return null;
    var prog = P.program(gl, FS, ['uB', 'uT', 'uHalo']);
    if (!prog) return null;
    gl.disable(gl.DEPTH_TEST);
    var data = new Float32Array(N * 4);
    return {
      gl: gl,
      draw: function (balls, t, halo, maxDpr) {
        var dpr = P.fit(canvas, gl, maxDpr);
        var H = canvas.clientHeight;
        for (var i = 0; i < N; i++) {
          var b = balls[i];
          data[i * 4] = b.x * dpr;
          data[i * 4 + 1] = (H - b.y) * dpr;
          data[i * 4 + 2] = Math.max(0, b.r) * dpr;
          data[i * 4 + 3] = b.g;
        }
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        prog.use();
        gl.uniform4fv(prog.u.uB, data);
        gl.uniform1f(prog.u.uT, t);
        gl.uniform1f(prog.u.uHalo, halo);
        prog.draw();
      }
    };
  }

  /* ---------------- section spy, shared ---------------- */
  var NAMES = ['Home', 'Shop', 'Collections', 'Makeup Studio', 'About', 'Contact'];
  var spyEls = [
    [document.getElementById('home'), 0],
    [document.getElementById('collections'), 2],
    [document.getElementById('studio'), 3],
    [document.querySelector('.duo'), 4],
    [document.getElementById('contact'), 5]
  ].filter(function (s) { return s[0]; });
  var active = 0;
  var listeners = [];

  function spy() {
    var line = innerHeight * 0.45, a = 0;
    for (var i = 0; i < spyEls.length; i++) if (spyEls[i][0].getBoundingClientRect().top <= line) a = spyEls[i][1];
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) a = 5;
    if (a !== active) {
      active = a;
      listeners.forEach(function (fn) { fn(a); });
      document.dispatchEvent(new CustomEvent('pearl:section', { detail: { index: a, name: NAMES[a] } }));
    }
  }

  var ready = document.body.classList.contains('is-ready');
  var readyAt = ready ? 0 : Infinity;
  document.addEventListener('pearl:ready', function () { ready = true; readyAt = performance.now() / 1000 + 0.45; });

  /* ---------------- desktop ---------------- */
  var desk = (function () {
    var nav = document.getElementById('pnav');
    var canvas = document.getElementById('pnavGL');
    if (!nav || !canvas) return null;
    var links = [].slice.call(nav.querySelectorAll('.pnav-list a'));
    var now = document.getElementById('pnavNow');
    var R = Renderer(canvas);
    if (!R) nav.classList.add('no-gl');
    var balls = []; for (var i = 0; i < N; i++) balls.push(Ball());
    var W = 0, cx = [], THREAD = 30;
    var hover = false, focus = false, mx = 0, my = 0, fused = false, want = false;

    function measure() {
      var nr = nav.getBoundingClientRect();
      W = nr.width;
      cx = links.map(function (a) { var r = a.getBoundingClientRect(); return r.left + r.width / 2 - nr.left; });
      if (!balls[0].x) balls.forEach(function (b) { b.x = W / 2; b.y = THREAD; });
    }

    function setWant(v, t) {
      if (v === want) return;
      want = v;
      nav.classList.toggle('is-fused', v);
      for (var i = 0; i < 6; i++) {
        var o = Math.abs(i - 2.5);
        balls[i].at = t + (v ? (2.5 - o) * 0.04 : o * 0.045);
      }
    }

    nav.addEventListener('pointerenter', function () { hover = true; });
    nav.addEventListener('pointerleave', function () { hover = false; });
    nav.addEventListener('pointermove', function (e) {
      var r = nav.getBoundingClientRect();
      mx = e.clientX - r.left; my = e.clientY - r.top; hover = true;
    });
    nav.addEventListener('focusin', function () { focus = true; });
    nav.addEventListener('focusout', function () { focus = false; });
    links.forEach(function (a, i) {
      a.addEventListener('click', function () { balls[i].vr += reduced ? 0 : 140; });
    });
    listeners.push(function (a) {
      links.forEach(function (l, i) { l.classList.toggle('is-current', i === a); if (i === a) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
      if (now) now.textContent = NAMES[a];
      if (want) balls.forEach(function (b) { b.vr += reduced ? 0 : 50; });
    });

    return {
      measure: measure,
      frame: function (t, dt) {
        if (!nav.offsetWidth) return;
        if (!W) measure();
        var top = scrollY < 60;
        setWant(!(top || hover || focus) || t < readyAt, t);
        var bead = balls[6];
        for (var i = 0; i < 6; i++) {
          var b = balls[i];
          if (t >= b.at) b.mode = want ? 1 : 0;
          var breathe = reduced ? 0 : Math.sin(t * 1.3 + i * 1.1);
          if (!ready) { b.tx = W / 2; b.ty = THREAD; b.tr = 0; }
          else if (b.mode === 1) {
            b.tx = W / 2; b.ty = THREAD;
            b.tr = 6.6 * (1 + 0.03 * Math.sin(t * 1.6));
          } else {
            b.tx = cx[i]; b.ty = THREAD + breathe * 0.7;
            b.tr = (i === active ? 11 : 9) * (1 + 0.035 * breathe);
            if (hover && !reduced) {
              var dx = mx - cx[i], dy = my - THREAD, f = Math.exp(-(dx * dx + dy * dy) / 4900);
              b.tx += dx * 0.24 * f; b.ty += dy * 0.18 * f; b.tr += 3.2 * f;
            }
          }
          b.g += ((i === active ? 1 : 0) - b.g) * Math.min(1, dt * 6);
          step(b, dt, 150, 15, 230, 16);
        }
        if (hover && !want && ready && !reduced) {
          bead.tx = mx; bead.ty = THREAD + (my - THREAD) * 0.3; bead.tr = 4.6;
          if (bead.r < 0.5) { bead.x = mx; bead.y = bead.ty; }
        } else bead.tr = 0;
        bead.g = 0.4;
        step(bead, dt, 420, 30, 260, 22);
        if (R) R.draw(balls, t, 0.10, 2);
      }
    };
  })();

  /* ---------------- mobile ---------------- */
  var mob = (function () {
    var root = document.getElementById('mnav');
    var canvas = document.getElementById('mnavGL');
    var btn = document.getElementById('mnavBtn');
    var home = document.getElementById('mnavHome');
    if (!root || !canvas || !btn || !home) return null;
    var label = document.getElementById('mnavNow');
    var items = [].slice.call(root.querySelectorAll('.mnav-list li'));
    var links = items.map(function (li) { return li.querySelector('a'); });
    var R = Renderer(canvas);
    if (!R) root.classList.add('no-gl');
    var balls = []; for (var i = 0; i < N; i++) balls.push(Ball());
    var open = false, docked = null, W = 0, H = 0, bX = 0, bY = 0, touch = null, skip = 0, last = '';
    items.forEach(function (li, i) { li.firstElementChild.style.setProperty('--i', i); });

    function measure() {
      W = root.clientWidth; H = root.clientHeight;
      var hr = home.getBoundingClientRect();
      bX = W / 2; bY = hr.top - 40;
      balls.forEach(function (b) { if (!b.x) { b.x = W - 30; b.y = 33; } });
    }

    function setOpen(v, t, byKey) {
      if (v === open) return;
      open = v;
      root.classList.toggle('is-open', v);
      document.body.classList.toggle('is-locked', v);
      btn.setAttribute('aria-expanded', String(v));
      btn.setAttribute('aria-label', v ? 'Close menu' : 'Open menu');
      if (label) label.textContent = v ? 'Close' : last || 'Menu';
      for (var i = 0; i < 6; i++) balls[i].at = t + (v ? (5 - i) * 0.05 : i * 0.03);
      if (v && byKey && links[0]) links[0].focus({ preventScroll: true });
      if (!v && byKey) btn.focus({ preventScroll: true });
    }

    btn.addEventListener('click', function (e) {
      measure();
      setOpen(!open, performance.now() / 1000, e.detail === 0);
      balls[6].vr += reduced ? 0 : 140;
    });
    document.getElementById('mnavVeil').addEventListener('click', function () { setOpen(false, performance.now() / 1000); });
    links.forEach(function (a) { a.addEventListener('click', function () { setOpen(false, performance.now() / 1000); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) setOpen(false, performance.now() / 1000, true); });
    root.addEventListener('pointermove', function (e) { if (open) touch = [e.clientX, e.clientY]; });
    root.addEventListener('pointerleave', function () { touch = null; });
    root.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') touch = null; });
    listeners.push(function (a) {
      last = a === 3 ? 'Studio' : NAMES[a];
      links.forEach(function (l, i) { l.classList.toggle('is-current', i === a); });
      if (!open && label) label.textContent = last;
      balls[6].vr += reduced ? 0 : 50;
    });

    return {
      measure: measure,
      frame: function (t, dt) {
        if (!root.offsetWidth || !mqMobile.matches) return;
        if (!W) measure();
        var busy = open;
        // at the top of the page the drop rests in the header; scroll and it falls to your thumb
        var dock = scrollY < 40 && !open;
        if (dock !== docked) { docked = dock; root.classList.toggle('is-docked', dock); }
        var m = balls[6];
        var breathe = reduced ? 0 : Math.sin(t * 1.5);
        if (!ready) { m.tx = W - 30; m.ty = 33; m.tr = 0; }
        else if (dock) { m.tx = W - 30; m.ty = 33; m.tr = 12 * (1 + 0.03 * breathe); }
        else { m.tx = bX; m.ty = bY; m.tr = (open ? 19 : 20) * (1 + 0.025 * breathe); }
        m.g = open ? 0.7 : 0.25;
        step(m, dt, 120, 12, 220, 13);
        if (moving(m)) busy = true;
        btn.style.transform = 'translate3d(' + m.x.toFixed(1) + 'px,' + m.y.toFixed(1) + 'px,0)';

        // open: a string of pearls rises from the drop and curves into a column of links
        var gap = Math.min(64, (bY - 120) / 6);
        var colX = Math.max(46, W * 0.2);
        for (var i = 0; i < 6; i++) {
          var b = balls[i];
          if (t >= b.at) b.mode = open ? 1 : 0;
          if (b.mode === 1) {
            var rise = 78 + (5 - i) * gap;
            var bend = Math.sin(Math.min(1, rise / 200) * Math.PI / 2);
            b.tx = bX + (colX - bX) * bend + (reduced ? 0 : Math.sin(t * 1.1 + i * 0.7) * 3 * bend);
            b.ty = bY - rise;
            b.tr = (i === active ? 15.5 : 13.5) * (1 + (reduced ? 0 : 0.03 * Math.sin(t * 1.4 + i)));
            if (touch && !reduced) {
              var dx = touch[0] - b.tx, dy = touch[1] - b.ty, f = Math.exp(-(dx * dx + dy * dy) / 2500);
              b.tx += dx * 0.18 * f; b.ty += dy * 0.12 * f; b.tr += 5 * f;
            }
            step(b, dt, 140, 14, 200, 15);
          } else {
            // closed: tiny droplets ride inside the main drop and trail behind it when it moves
            b.tx = m.x; b.ty = m.y;
            b.tr = ready ? (dock ? 3.5 : 5.5) : 0;
            step(b, dt, 150 - i * 17, 13 - i * 0.9, 200, 15);
          }
          b.g += ((i === active ? 1 : 0) - b.g) * Math.min(1, dt * 6);
          if (moving(b)) busy = true;
          items[i].style.transform = 'translate3d(' + b.x.toFixed(1) + 'px,' + b.y.toFixed(1) + 'px,0)';
        }
        // when nothing moves, a slow shimmer is enough
        if (!busy && (skip++ % 4)) return;
        if (R) R.draw(balls, t, open ? 0.12 : 0.08, 2);
      }
    };
  })();

  /* ---------------- loop ---------------- */
  var last = performance.now() / 1000;
  var spyQueued = false;
  function onScroll() {
    if (spyQueued) return;
    spyQueued = true;
    requestAnimationFrame(function () { spyQueued = false; spy(); });
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', function () { if (desk) desk.measure(); if (mob) mob.measure(); spy(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (desk) desk.measure(); });
  spy();
  listeners.forEach(function (fn) { fn(active); });

  function loop() {
    var t = performance.now() / 1000;
    var dt = Math.min(0.05, t - last);
    last = t;
    if (desk) desk.frame(t, dt);
    if (mob) mob.frame(t, dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
