/* LAPIS try-on: each shade is swept across real lips, left to right, the way a bullet is applied.
   WebGL recolours the lips by luminance (so texture and shine survive), with matte, satin and gloss finishes.
   Falls back to a CSS colour blend through the same lip mask. */
(function () {
  'use strict';

  var frame = document.getElementById('toFrame');
  if (!frame) return;
  var img = document.getElementById('toImg');
  var canvas = document.getElementById('toCanvas');
  var cssLayer = document.getElementById('toCss');
  var tag = document.getElementById('toTag');
  var hold = document.getElementById('toHold');
  var nameEl = document.getElementById('toName');
  var descEl = document.getElementById('toDesc');
  var indexEl = document.getElementById('toIndex');
  var addBtn = document.getElementById('toAdd');
  var shadeBtns = [].slice.call(document.querySelectorAll('#toShades button'));
  var modelBtns = [].slice.call(document.querySelectorAll('.to-models button'));
  var finishBtns = [].slice.call(document.querySelectorAll('.to-finish button'));
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // measured from each portrait's lip mask (luminance mean, 98th percentile, lip bounds in uv)
  var META = {
    ava: { mean: 0.18, max: 0.4665, x0: 0.3659, x1: 0.5898, name: 'Ava' },
    noor: { mean: 0.4371, max: 0.6176, x0: 0.4216, x1: 0.5886, name: 'Noor' },
    amara: { mean: 0.1907, max: 0.4312, x0: 0.5716, x1: 0.7727, name: 'Amara' }
  };
  var FINISH = ['Matte', 'Satin', 'Gloss'];

  function hex(h) {
    h = h.replace('#', '');
    return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255];
  }
  function shadeOf(i) {
    var b = shadeBtns[i];
    return { i: i, hex: b.style.getPropertyValue('--c').trim(), name: b.dataset.name, desc: b.dataset.desc };
  }
  function src(model) { return 'assets/tryon/' + model + '.webp'; }
  function maskSrc(model) { return (window.LAPIS_LIP_MASKS && window.LAPIS_LIP_MASKS[model]) || 'assets/tryon/' + model + '-lips.png'; }
  function loadImage(url) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = rej;
      im.src = url;
    });
  }

  var state = { model: 'ava', shade: 0, finish: 0 };
  // what the renderer shows: from-colour on the right of the sweep edge, to-colour on the left
  var view = { from: hex(shadeOf(0).hex), to: hex(shadeOf(0).hex), fromA: 1, toA: 1, edge: 1.2, finish: 0, bare: 0, sweeping: 0 };
  var renderer = null;

  /* ---------- tiny tween engine ---------- */
  var tweens = [], rafId = 0;
  function tween(key, to, dur, done) {
    tweens = tweens.filter(function (t) { return t.key !== key; });
    if (reduce || dur <= 0) { view[key] = to; if (done) done(); kick(); return; }
    tweens.push({ key: key, from: view[key], to: to, dur: dur, t0: performance.now(), done: done });
    kick();
  }
  function easeIO(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function kick() { if (!rafId) rafId = requestAnimationFrame(tick); }
  function tick(now) {
    rafId = 0;
    var finished = [];
    tweens = tweens.filter(function (t) {
      var k = Math.min((now - t.t0) / t.dur, 1);
      view[t.key] = t.from + (t.to - t.from) * easeIO(k);
      if (k >= 1) { finished.push(t); return false; }
      return true;
    });
    draw();
    finished.forEach(function (t) { if (t.done) t.done(); });
    if (tweens.length) kick();
  }
  function draw() { if (renderer) renderer.draw(); }

  /* ======================================================================
     WebGL renderer
     ====================================================================== */
  var FRAG = [
    'precision highp float;',
    'varying vec2 vUv;',
    'uniform sampler2D uImg; uniform sampler2D uMask;',
    'uniform vec3 uFrom; uniform vec3 uTo; uniform float uFromA; uniform float uToA;',
    'uniform float uEdge; uniform float uFinish; uniform float uMean; uniform float uMax; uniform float uBare; uniform float uSweep;',
    'vec3 shade (vec3 src, vec3 tint, float m) {',
    '  float L = dot(src, vec3(0.2126, 0.7152, 0.0722));',
    '  float r = L / uMean;',
    '  float keep = mix(0.32, 0.75, clamp(uFinish * 0.5, 0.0, 1.0));',      // matte flattens the highlights
    '  float rr = r < 1.0 ? pow(r, 0.92) : 1.0 + (r - 1.0) * keep;',
    '  rr = min(rr, mix(1.0, 3.0, smoothstep(0.7, 0.97, m)));',
    '  vec3 c = tint * rr;',
    '  float s = smoothstep(uMean + (uMax - uMean) * 0.3, uMax * 1.02, L);',
    '  float spec = uFinish < 1.0 ? uFinish * 0.16 : 0.16 + (uFinish - 1.0) * 0.62;',
    '  c += vec3(s * s * spec);',
    '  return clamp(c, 0.0, 1.0);',
    '}',
    'void main () {',
    '  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);',
    '  vec3 src = texture2D(uImg, uv).rgb;',
    '  float m = smoothstep(0.18, 0.82, texture2D(uMask, uv).a);',
    '  float side = smoothstep(uEdge - 0.014, uEdge + 0.014, uv.x);',
    '  vec3 a = mix(src, shade(src, uTo, m), uToA);',
    '  vec3 b = mix(src, shade(src, uFrom, m), uFromA);',
    '  vec3 col = mix(a, b, side);',
    '  float bead = exp(-pow((uv.x - uEdge) / 0.012, 2.0)) * uSweep;',  // the bullet's wet leading edge
    '  col = mix(col, clamp(uTo * 1.25 + 0.12, 0.0, 1.0), bead * 0.45);',
    '  gl_FragColor = vec4(mix(src, col, m * (1.0 - uBare)), 1.0);',
    '}'
  ].join('\n');
  var VERT = 'attribute vec2 aPos; varying vec2 vUv; void main () { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';

  function glRenderer() {
    var gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) return null;
    function sh(type, s) {
      var o = gl.createShader(type);
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      return o;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    var U = {};
    ['uImg', 'uMask', 'uFrom', 'uTo', 'uFromA', 'uToA', 'uEdge', 'uFinish', 'uMean', 'uMax', 'uBare', 'uSweep'].forEach(function (n) { U[n] = gl.getUniformLocation(p, n); });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    function texture(unit) {
      var t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    var tImg = texture(0), tMask = texture(1);
    gl.uniform1i(U.uImg, 0);
    gl.uniform1i(U.uMask, 1);
    var meta = META.ava;

    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.round(frame.clientWidth * dpr), h = Math.round(frame.clientHeight * dpr);
      if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    }
    return {
      load: function (model, photo, mask) {
        meta = META[model];
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tImg);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo); // throws when tainted (file://)
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, tMask);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
      },
      draw: function () {
        size();
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform3fv(U.uFrom, view.from);
        gl.uniform3fv(U.uTo, view.to);
        gl.uniform1f(U.uFromA, view.fromA);
        gl.uniform1f(U.uToA, view.toA);
        gl.uniform1f(U.uEdge, meta.x0 - 0.04 + (meta.x1 - meta.x0 + 0.08) * view.edge);
        gl.uniform1f(U.uFinish, view.finish);
        gl.uniform1f(U.uMean, meta.mean);
        gl.uniform1f(U.uMax, meta.max);
        gl.uniform1f(U.uBare, view.bare);
        gl.uniform1f(U.uSweep, view.sweeping);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      kind: 'gl'
    };
  }

  /* ======================================================================
     CSS renderer: a colour layer through the lip mask, swept with clip-path
     ====================================================================== */
  function cssRenderer() {
    frame.classList.add('css-on');
    var meta = META.ava, layers = [];
    function layer(hexColour) {
      var d = document.createElement('div');
      var m = 'url("' + maskSrc(state.model) + '")';
      d.style.cssText = 'position:absolute;inset:0;background:' + hexColour + ';mix-blend-mode:color;opacity:.92;' +
        '-webkit-mask:' + m + ' 0 0/100% 100% no-repeat;mask:' + m + ' 0 0/100% 100% no-repeat;';
      cssLayer.appendChild(d);
      return d;
    }
    return {
      load: function (model) { meta = META[model]; cssLayer.innerHTML = ''; layers = []; },
      paint: function (hexColour, sweep) {
        var d = layer(hexColour);
        layers.push(d);
        if (sweep && !reduce && d.animate) {
          var from = (1 - meta.x0 + 0.03) * 100;
          d.animate([{ clipPath: 'inset(0 ' + from + '% 0 0)' }, { clipPath: 'inset(0 ' + Math.max(0, (1 - meta.x1 - 0.04) * 100) + '% 0 0)' }],
            { duration: 1000, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).onfinish = function () {
              d.style.clipPath = 'none';
              while (layers.length > 1) cssLayer.removeChild(layers.shift());
            };
        } else {
          while (layers.length > 1) cssLayer.removeChild(layers.shift());
        }
      },
      bare: function (on) { cssLayer.style.opacity = on ? '0' : '1'; },
      draw: function () {},
      kind: 'css'
    };
  }

  /* ---------- actions ---------- */
  function sweepTo(rgb) {
    // settle any sweep in flight, then sweep the new colour over the current one
    if (view.sweeping > 0 || view.edge < 1) { view.from = view.edge > 0.5 ? view.to : view.from; view.fromA = view.edge > 0.5 ? view.toA : view.fromA; }
    else { view.from = view.to; view.fromA = view.toA; }
    view.to = rgb;
    view.toA = 1;
    view.edge = 0;
    view.sweeping = 1;
    tween('edge', 1, 1050, function () { view.from = view.to; view.fromA = 1; tween('sweeping', 0, 250); });
  }

  function applyShade(i, sweep) {
    var s = shadeOf(i);
    state.shade = i;
    if (renderer && renderer.kind === 'gl') { if (sweep) sweepTo(hex(s.hex)); else { view.from = view.to = hex(s.hex); view.fromA = view.toA = 1; view.edge = 1; draw(); } }
    else if (renderer && renderer.kind === 'css') renderer.paint(s.hex, sweep);
    nameEl.textContent = s.name;
    descEl.textContent = s.desc;
    indexEl.textContent = String(i + 1).padStart(2, '0') + ' / ' + String(shadeBtns.length).padStart(2, '0');
    updateTag();
    addBtn.dataset.color = s.hex;
    addBtn.dataset.shade = s.name;
    if (sweep && !reduce && nameEl.animate) {
      nameEl.animate([{ opacity: 0, transform: 'translateY(40%)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' });
      descEl.animate([{ opacity: 0 }, { opacity: 0.82 }], { duration: 600, delay: 120, fill: 'backwards' });
    }
    document.dispatchEvent(new CustomEvent('lapis:shade', { detail: { color: s.hex, name: s.name } }));
  }
  function updateTag() { tag.textContent = shadeOf(state.shade).name + ' · ' + FINISH[state.finish]; }

  var loading = 0;
  function applyModel(model) {
    if (model === state.model && renderer) return;
    var ticket = ++loading;
    state.model = model;
    img.alt = META[model].name + ' wearing the selected shade';
    Promise.all([loadImage(src(model)), loadImage(maskSrc(model))]).then(function (ims) {
      if (ticket !== loading) return;
      var swap = function () {
        img.src = src(model);
        try { renderer.load(model, ims[0], ims[1]); }
        catch (e) { renderer = cssRenderer(); frame.classList.remove('gl-on'); renderer.load(model); }
        if (renderer.kind === 'gl') {
          view.from = view.to; view.fromA = 0; // bare lips first, then the bullet sweeps the shade on
          view.to = hex(shadeOf(state.shade).hex);
          view.toA = 1; view.edge = 0; view.sweeping = 1;
          draw();
          setTimeout(function () { tween('edge', 1, 1050, function () { view.from = view.to; view.fromA = 1; tween('sweeping', 0, 250); }); }, 260);
        } else {
          renderer.paint(shadeOf(state.shade).hex, true);
        }
        if (frame.animate && !reduce) frame.animate([{ opacity: 0.2, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.16,1,.3,1)' });
      };
      swap();
    });
  }

  /* ---------- radio groups with arrow keys ---------- */
  function radios(buttons, onPick) {
    function pick(i, focus) {
      buttons.forEach(function (b, j) {
        var on = i === j;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
      if (focus) buttons[i].focus();
      onPick(i, buttons[i]);
    }
    buttons.forEach(function (b, i) {
      b.tabIndex = b.classList.contains('is-on') ? 0 : -1;
      b.addEventListener('click', function () { if (!b.classList.contains('is-on')) pick(i, false); });
      b.addEventListener('keydown', function (e) {
        var n = buttons.length, to = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % n;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + n) % n;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = n - 1;
        if (to === null) return;
        e.preventDefault();
        pick(to, true);
      });
    });
  }
  radios(shadeBtns, function (i) { applyShade(i, true); });
  radios(modelBtns, function (i, b) { applyModel(b.dataset.model); });
  radios(finishBtns, function (i) {
    state.finish = i;
    updateTag();
    if (renderer && renderer.kind === 'gl') tween('finish', i, 520);
  });

  /* ---------- hold to compare ---------- */
  function bare(on) {
    hold.classList.toggle('is-held', on);
    if (!renderer) return;
    if (renderer.kind === 'gl') tween('bare', on ? 1 : 0, 260);
    else renderer.bare(on);
  }
  hold.addEventListener('pointerdown', function (e) { e.preventDefault(); bare(true); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { hold.addEventListener(ev, function () { bare(false); }); });
  hold.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); bare(true); } });
  hold.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') bare(false); });
  hold.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------- boot when the section comes near ---------- */
  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    Promise.all([loadImage(src('ava')), loadImage(maskSrc('ava'))]).then(function (ims) {
      try {
        renderer = glRenderer();
        if (!renderer) throw new Error('no webgl');
        renderer.load('ava', ims[0], ims[1]);
        frame.classList.add('gl-on');
        view.fromA = 0; view.toA = 1; view.edge = 0; view.sweeping = 1;
        draw();
        startWhenSeen();
      } catch (e) {
        renderer = cssRenderer();
        renderer.load('ava');
        renderer.paint(shadeOf(state.shade).hex, false);
      }
    }).catch(function () { /* the plain photograph remains */ });
  }
  // the first sweep waits until the frame is actually on screen
  function startWhenSeen() {
    if (!('IntersectionObserver' in window)) { view.edge = 1; view.sweeping = 0; draw(); return; }
    var io = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return;
      io.disconnect();
      setTimeout(function () { tween('edge', 1, 1200, function () { view.from = view.to; view.fromA = 1; tween('sweeping', 0, 250); }); }, 250);
    }, { threshold: 0.55 });
    io.observe(frame);
  }
  if ('IntersectionObserver' in window) {
    var near = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { near.disconnect(); boot(); } }, { rootMargin: '900px 0px' });
    near.observe(frame);
  } else boot();

  var rz = 0;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(draw, 150); });
})();
