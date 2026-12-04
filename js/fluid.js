/* LAPIS hero: paint colour onto a black-and-white portrait.
   A WebGL fluid (advection, vorticity confinement, pressure projection) carries pigment;
   wherever the pigment lands on the photograph, the photograph turns to colour.
   Falls back to a 2D brush mask, and to the still image when neither can run. */
(function () {
  'use strict';

  var hero = document.getElementById('top');
  var canvas = document.getElementById('fluid');
  var photoBox = document.getElementById('heroPhoto');
  var maskCanvas = document.getElementById('heroMask');
  if (!hero || !canvas || !photoBox) return;
  var photo = photoBox.querySelector('img');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mobile = matchMedia('(max-width: 900px)');

  // pigments the brush cycles through (linear-ish, brightened to read on ink)
  var PIGMENTS = [
    [0.86, 0.06, 0.12], // rouge lapis
    [0.17, 0.24, 0.98], // ultramarine
    [1.0, 0.34, 0.22],  // coral riot
    [0.9, 0.46, 0.56],  // rosewater
    [0.6, 0.16, 0.42],  // plum velours
    [0.82, 0.38, 0.2]   // terracotta
  ];
  var pigment = 0;
  var travelled = 0;

  // intro strokes, in the photograph's own pixels (1100 x 1650)
  var INTRO = [
    { at: 0.0, dur: 0.95, c: 0, pts: [[392, 1004], [470, 975], [560, 985], [684, 996]] },
    { at: 0.85, dur: 0.75, c: 0, pts: [[668, 1018], [590, 1052], [480, 1050], [410, 1022]] },
    { at: 1.6, dur: 0.7, c: 1, pts: [[278, 640], [340, 604], [450, 612]] },
    { at: 2.05, dur: 0.7, c: 1, pts: [[640, 612], [740, 600], [820, 640]] },
    { at: 2.6, dur: 1.1, c: 3, pts: [[300, 860], [360, 800], [420, 870], [380, 930]] },
    { at: 3.1, dur: 1.2, c: 4, pts: [[880, 300], [760, 180], [560, 120], [360, 170], [230, 320]] }
  ];

  var engine = null;          // { splat(u, v, du, dv, color, amount), start(), stop(), layout() }
  var geo = { rect: [0, 0, 1, 1], cover: [1, 1, 0, 0], fade: [0.09, 0.18], cw: 1, ch: 1, img: [1100, 1650] };

  /* ---------- geometry shared by every engine ---------- */
  function objectPosition() {
    var parts = (getComputedStyle(photo).objectPosition || '50% 50%').split(' ');
    function pct(s) { var n = parseFloat(s); return isNaN(n) ? 0.5 : (/%$/.test(s) ? n / 100 : 0.5); }
    return [pct(parts[0]), pct(parts[1] || parts[0])];
  }
  function layout() {
    var c = canvas.getBoundingClientRect();
    var p = photoBox.getBoundingClientRect();
    geo.cw = c.width || 1;
    geo.ch = c.height || 1;
    geo.rect = [(p.left - c.left) / geo.cw, 1 - (p.bottom - c.top) / geo.ch, (p.right - c.left) / geo.cw, 1 - (p.top - c.top) / geo.ch];
    geo.pw = p.width; geo.ph = p.height; geo.pl = p.left - c.left; geo.pt = p.top - c.top;
    geo.img = [photo.naturalWidth || 1100, photo.naturalHeight || 1650];
    var pos = objectPosition();
    var ra = p.width / Math.max(p.height, 1), ia = geo.img[0] / geo.img[1], sx = 1, sy = 1;
    if (ia > ra) sx = ra / ia; else sy = ia / ra;
    geo.cover = [sx, sy, (1 - sx) * pos[0], (1 - sy) * (1 - pos[1])];
    geo.fade = mobile.matches ? [0, 0.3] : [0.09, 0.18];
    if (engine && engine.layout) engine.layout();
  }
  // photograph pixel -> canvas uv (y up)
  function imgToUv(ix, iy) {
    var lx = (ix / geo.img[0] - geo.cover[2]) / geo.cover[0];
    var ly = ((1 - iy / geo.img[1]) - geo.cover[3]) / geo.cover[1];
    return [geo.rect[0] + lx * (geo.rect[2] - geo.rect[0]), geo.rect[1] + ly * (geo.rect[3] - geo.rect[1])];
  }

  /* ---------- input: the cursor is a brush ---------- */
  var last = null;
  function toUv(e) {
    var r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height, r];
  }
  function onMove(e) {
    if (!engine) return;
    if (e.pointerType !== 'mouse' && !e.isPrimary) return;
    var p = toUv(e);
    if (!last) { last = p; return; }
    var du = p[0] - last[0], dv = p[1] - last[1];
    var px = Math.hypot(du * p[2].width, dv * p[2].height);
    if (px < 0.5) return;
    last = p;
    travelled += px;
    if (travelled > 420) { travelled = 0; pigment = (pigment + 1) % PIGMENTS.length; }
    engine.splat(p[0], p[1], du, dv, PIGMENTS[pigment], Math.min(0.12 + px * 0.012, 0.5));
    note(px);
  }
  var noted = 0;
  function note(px) {
    noted += px;
    if (noted > 500 && !hero.classList.contains('was-painted')) {
      hero.classList.add('was-painted');
      hero.dispatchEvent(new CustomEvent('lapis:painted', { bubbles: true }));
    }
  }
  function onDown(e) {
    if (!engine) return;
    var p = toUv(e);
    last = p;
    var c = PIGMENTS[pigment];
    for (var i = 0; i < 6; i++) {
      var a = Math.random() * Math.PI * 2;
      engine.splat(p[0], p[1], Math.cos(a) * 0.004, Math.sin(a) * 0.004, c, 0.22);
    }
    pigment = (pigment + 1) % PIGMENTS.length;
    note(e.pointerType === 'mouse' ? 80 : 600);
  }
  hero.addEventListener('pointermove', onMove, { passive: true });
  hero.addEventListener('pointerdown', onDown, { passive: true });
  hero.addEventListener('pointerleave', function () { last = null; });
  hero.addEventListener('pointercancel', function () { last = null; });

  /* ---------- intro: an invisible artist paints her lips and eyes ---------- */
  var introStart = -1, introPrev = {};
  function sample(pts, t) {
    var seg = pts.length - 1, f = t * seg, i = Math.min(Math.floor(f), seg - 1), k = f - i;
    return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
  }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function runIntro(now) {
    if (introStart < 0) return false;
    var t = (now - introStart) / 1000, busy = false;
    for (var s = 0; s < INTRO.length; s++) {
      var st = INTRO[s], k = (t - st.at) / st.dur;
      if (k < 0) { busy = true; continue; }
      if (k > 1) { if (introPrev[s] !== 'done') { introPrev[s] = 'done'; } continue; }
      busy = true;
      var p = sample(st.pts, ease(k));
      var uv = imgToUv(p[0], p[1]);
      var prev = introPrev[s] || uv;
      introPrev[s] = uv;
      var du = uv[0] - prev[0], dv = uv[1] - prev[1];
      if (Math.abs(du) + Math.abs(dv) < 1e-5) continue;
      // subdivide long hops so a slow frame never leaves gaps in the stroke
      var n = Math.min(8, Math.max(1, Math.ceil(Math.hypot(du * geo.cw, dv * geo.ch) / 14)));
      for (var j = 1; j <= n; j++) {
        engine.splat(prev[0] + du * j / n, prev[1] + dv * j / n, du * 0.35 / n, dv * 0.35 / n, PIGMENTS[st.c], 0.34);
      }
    }
    if (!busy) introStart = -1;
    return busy;
  }
  function beginIntro() {
    if (reduce || !engine) return;
    layout();
    introStart = performance.now() + 450;
    introPrev = {};
  }

  /* ======================================================================
     ENGINE 1 — WebGL fluid
     ====================================================================== */
  function createGL() {
    var opts = { alpha: false, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    var gl = canvas.getContext('webgl2', opts), isGL2 = !!gl;
    if (!gl) gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) return null;

    var halfType, linear;
    if (isGL2) {
      gl.getExtension('EXT_color_buffer_float');
      gl.getExtension('EXT_color_buffer_half_float');
      halfType = gl.HALF_FLOAT;
      linear = true; // 16F textures are filterable in WebGL2
    } else {
      var hf = gl.getExtension('OES_texture_half_float');
      if (!hf) return null;
      halfType = hf.HALF_FLOAT_OES;
      linear = !!gl.getExtension('OES_texture_half_float_linear');
    }

    function renderable(internal, format) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, 4, 4, 0, format, halfType, null);
      var fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(t);
      return ok;
    }
    function format(internal, fmt) {
      if (!isGL2) return renderable(gl.RGBA, gl.RGBA) ? { internal: gl.RGBA, format: gl.RGBA } : null;
      if (renderable(internal, fmt)) return { internal: internal, format: fmt };
      if (internal === gl.R16F) return format(gl.RG16F, gl.RG);
      if (internal === gl.RG16F) return format(gl.RGBA16F, gl.RGBA);
      return null;
    }
    var fRGBA = format(isGL2 ? gl.RGBA16F : gl.RGBA, gl.RGBA);
    var fRG = format(isGL2 ? gl.RG16F : gl.RGBA, isGL2 ? gl.RG : gl.RGBA);
    var fR = format(isGL2 ? gl.R16F : gl.RGBA, isGL2 ? gl.RED : gl.RGBA);
    if (!fRGBA || !fRG || !fR) return null;

    return { gl: gl, halfType: halfType, linear: linear, fRGBA: fRGBA, fRG: fRG, fR: fR };
  }

  var VERT = [
    'precision highp float;',
    'attribute vec2 aPosition;',
    'varying vec2 vUv; varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;',
    'uniform vec2 texelSize;',
    'void main () {',
    '  vUv = aPosition * 0.5 + 0.5;',
    '  vL = vUv - vec2(texelSize.x, 0.0); vR = vUv + vec2(texelSize.x, 0.0);',
    '  vT = vUv + vec2(0.0, texelSize.y); vB = vUv - vec2(0.0, texelSize.y);',
    '  gl_Position = vec4(aPosition, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG = {
    splat: [
      'precision highp float;',
      'varying vec2 vUv;',
      'uniform sampler2D uTarget; uniform float aspectRatio; uniform vec4 color; uniform vec2 point; uniform float radius;',
      'void main () {',
      '  vec2 p = vUv - point; p.x *= aspectRatio;',
      '  gl_FragColor = texture2D(uTarget, vUv) + exp(-dot(p, p) / radius) * color;',
      '}'
    ],
    advection: [
      'precision highp float;',
      'varying vec2 vUv;',
      'uniform sampler2D uVelocity; uniform sampler2D uSource;',
      'uniform vec2 texelSize; uniform vec2 dyeTexelSize; uniform float dt; uniform float dissipation;',
      'vec4 bilerp (sampler2D sam, vec2 uv, vec2 ts) {',
      '  vec2 st = uv / ts - 0.5; vec2 i = floor(st); vec2 f = fract(st);',
      '  vec4 a = texture2D(sam, (i + vec2(0.5, 0.5)) * ts); vec4 b = texture2D(sam, (i + vec2(1.5, 0.5)) * ts);',
      '  vec4 c = texture2D(sam, (i + vec2(0.5, 1.5)) * ts); vec4 d = texture2D(sam, (i + vec2(1.5, 1.5)) * ts);',
      '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
      '}',
      'void main () {',
      '#ifdef MANUAL_FILTERING',
      '  vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;',
      '  vec4 result = bilerp(uSource, coord, dyeTexelSize);',
      '#else',
      '  vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;',
      '  vec4 result = texture2D(uSource, coord);',
      '#endif',
      '  gl_FragColor = result / (1.0 + dissipation * dt);',
      '}'
    ],
    divergence: [
      'precision mediump float;',
      'varying highp vec2 vUv; varying highp vec2 vL; varying highp vec2 vR; varying highp vec2 vT; varying highp vec2 vB;',
      'uniform sampler2D uVelocity;',
      'void main () {',
      '  float L = texture2D(uVelocity, vL).x; float R = texture2D(uVelocity, vR).x;',
      '  float T = texture2D(uVelocity, vT).y; float B = texture2D(uVelocity, vB).y;',
      '  vec2 C = texture2D(uVelocity, vUv).xy;',
      '  if (vL.x < 0.0) { L = -C.x; } if (vR.x > 1.0) { R = -C.x; }',
      '  if (vT.y > 1.0) { T = -C.y; } if (vB.y < 0.0) { B = -C.y; }',
      '  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);',
      '}'
    ],
    curl: [
      'precision mediump float;',
      'varying highp vec2 vUv; varying highp vec2 vL; varying highp vec2 vR; varying highp vec2 vT; varying highp vec2 vB;',
      'uniform sampler2D uVelocity;',
      'void main () {',
      '  float L = texture2D(uVelocity, vL).y; float R = texture2D(uVelocity, vR).y;',
      '  float T = texture2D(uVelocity, vT).x; float B = texture2D(uVelocity, vB).x;',
      '  gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);',
      '}'
    ],
    vorticity: [
      'precision highp float;',
      'varying vec2 vUv; varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;',
      'uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt;',
      'void main () {',
      '  float L = texture2D(uCurl, vL).x; float R = texture2D(uCurl, vR).x;',
      '  float T = texture2D(uCurl, vT).x; float B = texture2D(uCurl, vB).x;',
      '  float C = texture2D(uCurl, vUv).x;',
      '  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));',
      '  force /= length(force) + 0.0001; force *= curl * C; force.y *= -1.0;',
      '  vec2 v = texture2D(uVelocity, vUv).xy + force * dt;',
      '  gl_FragColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);',
      '}'
    ],
    pressure: [
      'precision mediump float;',
      'varying highp vec2 vUv; varying highp vec2 vL; varying highp vec2 vR; varying highp vec2 vT; varying highp vec2 vB;',
      'uniform sampler2D uPressure; uniform sampler2D uDivergence;',
      'void main () {',
      '  float L = texture2D(uPressure, vL).x; float R = texture2D(uPressure, vR).x;',
      '  float T = texture2D(uPressure, vT).x; float B = texture2D(uPressure, vB).x;',
      '  float d = texture2D(uDivergence, vUv).x;',
      '  gl_FragColor = vec4((L + R + B + T - d) * 0.25, 0.0, 0.0, 1.0);',
      '}'
    ],
    gradient: [
      'precision mediump float;',
      'varying highp vec2 vUv; varying highp vec2 vL; varying highp vec2 vR; varying highp vec2 vT; varying highp vec2 vB;',
      'uniform sampler2D uPressure; uniform sampler2D uVelocity;',
      'void main () {',
      '  float L = texture2D(uPressure, vL).x; float R = texture2D(uPressure, vR).x;',
      '  float T = texture2D(uPressure, vT).x; float B = texture2D(uPressure, vB).x;',
      '  vec2 v = texture2D(uVelocity, vUv).xy - vec2(R - L, T - B);',
      '  gl_FragColor = vec4(v, 0.0, 1.0);',
      '}'
    ],
    scale: [
      'precision mediump float;',
      'varying highp vec2 vUv;',
      'uniform sampler2D uTexture; uniform float value;',
      'void main () { gl_FragColor = value * texture2D(uTexture, vUv); }'
    ],
    display: [
      'precision highp float;',
      'varying vec2 vUv;',
      'uniform sampler2D uDye; uniform sampler2D uPhoto;',
      'uniform vec4 uRect; uniform vec4 uCover; uniform vec2 uFade; uniform vec2 uTexel;',
      'const vec3 INK = vec3(0.051, 0.047, 0.059);',
      'void main () {',
      '  vec4 dye = texture2D(uDye, vUv);',
      '  float amt = max(dye.a, 0.0);',
      '  vec3 tint = clamp(dye.rgb / max(amt, 0.0001), 0.0, 1.0);',
      // wet sheen: treat pigment density as a height field and light it
      '  float l = texture2D(uDye, vUv - vec2(uTexel.x, 0.0)).a; float r = texture2D(uDye, vUv + vec2(uTexel.x, 0.0)).a;',
      '  float t = texture2D(uDye, vUv + vec2(0.0, uTexel.y)).a; float b = texture2D(uDye, vUv - vec2(0.0, uTexel.y)).a;',
      '  vec3 n = normalize(vec3(l - r, b - t, 0.06));',
      '  float sheen = pow(max(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.0), 18.0);',
      '  float smoke = 1.0 - exp(-amt * 1.7);',
      '  vec3 bg = INK + tint * smoke;',
      '  vec2 local = (vUv - uRect.xy) / (uRect.zw - uRect.xy);',
      '  vec3 col = bg; float photoA = 0.0;',
      '  if (local.x >= 0.0 && local.x <= 1.0 && local.y >= 0.0 && local.y <= 1.0) {',
      '    float ex = uFade.x > 0.0 ? clamp(min(local.x, 1.0 - local.x) / uFade.x, 0.0, 1.0) : 1.0;',
      '    float ey = clamp(local.y / uFade.y, 0.0, 1.0);',
      '    vec3 src = texture2D(uPhoto, local * uCover.xy + uCover.zw).rgb;',
      '    float g = dot(src, vec3(0.2126, 0.7152, 0.0722));',
      '    vec3 grey = vec3(clamp((g - 0.5) * 1.08 + 0.5, 0.0, 1.0) * 0.9);',
      '    vec3 colour = clamp(mix(vec3(g), src, 1.14), 0.0, 1.0);',
      '    float reveal = smoothstep(0.03, 0.5, amt);',
      '    vec3 p = mix(grey, colour, reveal);',
      '    float rim = reveal * (1.0 - reveal) * 4.0;',
      '    p = mix(p, p * (0.45 + tint), rim * 0.5);',
      '    col = mix(bg, p, ex * ey);',
      '    photoA = ex * ey;',
      '  }',
      '  col += sheen * smoke * 0.26 * (1.0 - photoA);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ]
  };

  function glEngine(ctx) {
    var gl = ctx.gl;
    var SIM = 128, DYE = mobile.matches ? 512 : 1024;
    var CURL = 26, PRESSURE_ITER = 18, VEL_DISS = 0.9, DYE_DISS = reduce ? 0.05 : 0.12, PRESSURE = 0.8;
    var FORCE = 5200;

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    var vs = compile(gl.VERTEX_SHADER, VERT);
    function program(name) {
      var src = (ctx.linear ? '' : '#define MANUAL_FILTERING\n') + FRAG[name].join('\n');
      var p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, src));
      gl.bindAttribLocation(p, 0, 'aPosition');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
      return { p: p, u: u };
    }
    var P = {};
    Object.keys(FRAG).forEach(function (k) { P[k] = program(k); });

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    function blit(target) {
      if (target) { gl.viewport(0, 0, target.w, target.h); gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb); }
      else { gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    }
    function fbo(w, h, f, filter) {
      gl.activeTexture(gl.TEXTURE0);
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, f.internal, w, h, 0, f.format, ctx.halfType, null);
      var fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex: tex, fb: fb, w: w, h: h, tx: 1 / w, ty: 1 / h, attach: function (id) { gl.activeTexture(gl.TEXTURE0 + id); gl.bindTexture(gl.TEXTURE_2D, tex); return id; } };
    }
    function pair(w, h, f, filter) {
      var a = fbo(w, h, f, filter), b = fbo(w, h, f, filter);
      return { w: w, h: h, tx: a.tx, ty: a.ty, read: a, write: b, swap: function () { var t = this.read; this.read = this.write; this.write = t; } };
    }
    function res(r) {
      var aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
      if (aspect < 1) aspect = 1 / aspect;
      var mn = Math.round(r), mx = Math.round(r * aspect);
      return gl.drawingBufferWidth > gl.drawingBufferHeight ? { w: mx, h: mn } : { w: mn, h: mx };
    }
    var velocity, dye, divergence, curlF, pressure;
    var filter = ctx.linear ? gl.LINEAR : gl.NEAREST;
    function initFBOs() {
      var s = res(SIM), d = res(DYE);
      velocity = pair(s.w, s.h, ctx.fRG, filter);
      dye = pair(d.w, d.h, ctx.fRGBA, filter);
      divergence = fbo(s.w, s.h, ctx.fR, gl.NEAREST);
      curlF = fbo(s.w, s.h, ctx.fR, gl.NEAREST);
      pressure = pair(s.w, s.h, ctx.fR, gl.NEAREST);
    }

    // the photograph lives in a texture so the shader can colour it
    var photoTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, photoTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo); // throws on file:// (tainted)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    function sizeCanvas() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; return true; }
      return false;
    }
    sizeCanvas();
    initFBOs();

    var queue = [];
    function doSplat(s) {
      var aspect = canvas.width / canvas.height;
      var radius = (mobile.matches ? 0.0042 : 0.0026) * (aspect > 1 ? aspect : 1);
      gl.useProgram(P.splat.p);
      gl.uniform1i(P.splat.u.uTarget, velocity.read.attach(0));
      gl.uniform1f(P.splat.u.aspectRatio, aspect);
      gl.uniform2f(P.splat.u.point, s.u, s.v);
      gl.uniform4f(P.splat.u.color, s.du * FORCE, s.dv * FORCE, 0, 0);
      gl.uniform1f(P.splat.u.radius, radius);
      blit(velocity.write); velocity.swap();
      gl.uniform1i(P.splat.u.uTarget, dye.read.attach(0));
      gl.uniform4f(P.splat.u.color, s.c[0] * s.a, s.c[1] * s.a, s.c[2] * s.a, s.a);
      gl.uniform1f(P.splat.u.radius, radius * 1.15);
      blit(dye.write); dye.swap();
    }

    function step(dt) {
      gl.disable(gl.BLEND);
      gl.useProgram(P.curl.p);
      gl.uniform2f(P.curl.u.texelSize, velocity.tx, velocity.ty);
      gl.uniform1i(P.curl.u.uVelocity, velocity.read.attach(0));
      blit(curlF);

      gl.useProgram(P.vorticity.p);
      gl.uniform2f(P.vorticity.u.texelSize, velocity.tx, velocity.ty);
      gl.uniform1i(P.vorticity.u.uVelocity, velocity.read.attach(0));
      gl.uniform1i(P.vorticity.u.uCurl, curlF.attach(1));
      gl.uniform1f(P.vorticity.u.curl, CURL);
      gl.uniform1f(P.vorticity.u.dt, dt);
      blit(velocity.write); velocity.swap();

      gl.useProgram(P.divergence.p);
      gl.uniform2f(P.divergence.u.texelSize, velocity.tx, velocity.ty);
      gl.uniform1i(P.divergence.u.uVelocity, velocity.read.attach(0));
      blit(divergence);

      gl.useProgram(P.scale.p);
      gl.uniform1i(P.scale.u.uTexture, pressure.read.attach(0));
      gl.uniform1f(P.scale.u.value, PRESSURE);
      blit(pressure.write); pressure.swap();

      gl.useProgram(P.pressure.p);
      gl.uniform2f(P.pressure.u.texelSize, velocity.tx, velocity.ty);
      gl.uniform1i(P.pressure.u.uDivergence, divergence.attach(0));
      for (var i = 0; i < PRESSURE_ITER; i++) {
        gl.uniform1i(P.pressure.u.uPressure, pressure.read.attach(1));
        blit(pressure.write); pressure.swap();
      }

      gl.useProgram(P.gradient.p);
      gl.uniform2f(P.gradient.u.texelSize, velocity.tx, velocity.ty);
      gl.uniform1i(P.gradient.u.uPressure, pressure.read.attach(0));
      gl.uniform1i(P.gradient.u.uVelocity, velocity.read.attach(1));
      blit(velocity.write); velocity.swap();

      gl.useProgram(P.advection.p);
      gl.uniform2f(P.advection.u.texelSize, velocity.tx, velocity.ty);
      if (P.advection.u.dyeTexelSize) gl.uniform2f(P.advection.u.dyeTexelSize, velocity.tx, velocity.ty);
      var vid = velocity.read.attach(0);
      gl.uniform1i(P.advection.u.uVelocity, vid);
      gl.uniform1i(P.advection.u.uSource, vid);
      gl.uniform1f(P.advection.u.dt, dt);
      gl.uniform1f(P.advection.u.dissipation, VEL_DISS);
      blit(velocity.write); velocity.swap();

      if (P.advection.u.dyeTexelSize) gl.uniform2f(P.advection.u.dyeTexelSize, dye.tx, dye.ty);
      gl.uniform1i(P.advection.u.uVelocity, velocity.read.attach(0));
      gl.uniform1i(P.advection.u.uSource, dye.read.attach(1));
      gl.uniform1f(P.advection.u.dissipation, DYE_DISS);
      blit(dye.write); dye.swap();
    }

    function render() {
      gl.useProgram(P.display.p);
      gl.uniform1i(P.display.u.uDye, dye.read.attach(0));
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, photoTex);
      gl.uniform1i(P.display.u.uPhoto, 1);
      gl.uniform4f(P.display.u.uRect, geo.rect[0], geo.rect[1], geo.rect[2], geo.rect[3]);
      gl.uniform4f(P.display.u.uCover, geo.cover[0], geo.cover[1], geo.cover[2], geo.cover[3]);
      gl.uniform2f(P.display.u.uFade, geo.fade[0], geo.fade[1]);
      gl.uniform2f(P.display.u.uTexel, dye.tx * 1.5, dye.ty * 1.5);
      blit(null);
    }

    var raf = 0, running = false, prev = 0, lost = false;
    function frame(now) {
      raf = 0;
      if (!running || lost) return;
      var dt = Math.min((now - prev) / 1000, 1 / 60);
      prev = now;
      if (sizeCanvas()) { initFBOs(); layout(); }
      runIntro(now);
      while (queue.length) doSplat(queue.shift());
      step(dt);
      render();
      raf = requestAnimationFrame(frame);
    }

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      lost = true;
      hero.classList.remove('gl-on');
      engine = null;
      start2D();
    });

    return {
      splat: function (u, v, du, dv, c, a) { if (queue.length < 96) queue.push({ u: u, v: v, du: du, dv: dv, c: c, a: a }); },
      start: function () { if (running) return; running = true; prev = performance.now(); raf = requestAnimationFrame(frame); },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      prime: function () { render(); }
    };
  }

  /* ======================================================================
     ENGINE 2 — 2D brush mask (also used for reduced motion)
     ====================================================================== */
  function maskEngine() {
    var ctx = maskCanvas.getContext('2d');
    if (!ctx) return null;
    var paint = document.createElement('canvas'), pctx = paint.getContext('2d');
    var dpr = 1, w = 1, h = 1, raf = 0, running = false, life = 0;
    var FADE = reduce ? 0.004 : 0.012;

    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, Math.round(photoBox.clientWidth * dpr));
      h = Math.max(1, Math.round(photoBox.clientHeight * dpr));
      if (maskCanvas.width !== w || maskCanvas.height !== h) {
        maskCanvas.width = paint.width = w;
        maskCanvas.height = paint.height = h;
      }
    }
    function drawPhoto() {
      var iw = geo.img[0], ih = geo.img[1], sw = iw * geo.cover[0], sh = ih * geo.cover[1];
      var sx = geo.cover[2] * iw, sy = (1 - geo.cover[3] - geo.cover[1]) * ih;
      ctx.drawImage(photo, sx, sy, sw, sh, 0, 0, w, h);
    }
    function dab(x, y, r, a) {
      var g = pctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,' + a + ')');
      g.addColorStop(0.55, 'rgba(0,0,0,' + a * 0.55 + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      pctx.fillStyle = g;
      pctx.beginPath();
      pctx.arc(x, y, r, 0, Math.PI * 2);
      pctx.fill();
    }
    function draw() {
      raf = 0;
      if (!running) return;
      runIntro(performance.now());
      pctx.globalCompositeOperation = 'destination-out';
      pctx.fillStyle = 'rgba(0,0,0,' + FADE + ')';
      pctx.fillRect(0, 0, w, h);
      pctx.globalCompositeOperation = 'source-over';
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(paint, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      drawPhoto();
      ctx.globalCompositeOperation = 'source-over';
      life -= 1;
      if (life > 0 || introStart >= 0) raf = requestAnimationFrame(draw);
    }
    function wake() { life = reduce ? 900 : 360; if (running && !raf) raf = requestAnimationFrame(draw); }

    return {
      layout: size,
      splat: function (u, v, du, dv, c, a) {
        var x1 = (u * geo.cw - geo.pl) * dpr, y1 = ((1 - v) * geo.ch - geo.pt) * dpr;
        var x0 = ((u - du) * geo.cw - geo.pl) * dpr, y0 = ((1 - (v - dv)) * geo.ch - geo.pt) * dpr;
        var r = (mobile.matches ? 46 : 58) * dpr, d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (r * 0.25)));
        for (var i = 1; i <= n; i++) dab(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r, Math.min(0.08 + a * 0.5, 0.35));
        wake();
      },
      start: function () { running = true; wake(); },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      prime: function () {}
    };
  }

  /* ---------- boot ---------- */
  var visible = true;
  function start2D() {
    engine = maskEngine();
    if (!engine) return;
    hero.classList.add('paint-2d');
    layout();
    if (visible) engine.start();
  }
  function boot() {
    layout();
    if (!reduce) {
      try {
        var ctx = createGL();
        if (ctx) {
          engine = glEngine(ctx);
          hero.classList.add('gl-on');
          layout();
          engine.prime();
        }
      } catch (err) {
        engine = null;
        hero.classList.remove('gl-on');
      }
    }
    if (!engine) start2D();
    else if (visible) engine.start();

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting;
        if (!engine) return;
        if (visible && !document.hidden) engine.start(); else engine.stop();
      }).observe(hero);
    }
    document.addEventListener('visibilitychange', function () {
      if (!engine) return;
      if (document.hidden) engine.stop(); else if (visible) engine.start();
    });
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(layout, 120); });
    mobile.addEventListener && mobile.addEventListener('change', layout);

    if (document.body.classList.contains('is-ready')) beginIntro();
    else document.addEventListener('lapis:ready', beginIntro, { once: true });
  }

  if (photo.complete && photo.naturalWidth) boot();
  else {
    photo.addEventListener('load', boot, { once: true });
    photo.addEventListener('error', function () { /* the still image (or its alt text) stays */ }, { once: true });
  }
})();
