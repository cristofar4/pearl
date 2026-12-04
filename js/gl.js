/* PEARL: small WebGL helpers shared by the nav, the hero pearls and the silk. */
(function () {
  'use strict';

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function context(canvas) {
    var opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' };
    var gl = null;
    try { gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts); } catch (e) { gl = null; }
    return gl;
  }

  function shader(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('PEARL shader:', gl.getShaderInfoLog(s));
      gl.deleteShader(s);
      return null;
    }
    return s;
  }

  var VS = 'attribute vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }';

  // one full-screen triangle; returns {use(), u: {name: location}} or null
  function program(gl, fs, uniforms) {
    var v = shader(gl, gl.VERTEX_SHADER, VS);
    var f = shader(gl, gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    var p = gl.createProgram();
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn('PEARL program:', gl.getProgramInfoLog(p));
      return null;
    }
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var u = {};
    (uniforms || []).forEach(function (n) { u[n] = gl.getUniformLocation(p, n); });
    return {
      p: p,
      u: u,
      use: function () {
        gl.useProgram(p);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      },
      draw: function () { gl.drawArrays(gl.TRIANGLES, 0, 3); }
    };
  }

  // match the drawing buffer to the canvas's CSS size; returns the device pixel ratio used
  function fit(canvas, gl, maxDpr) {
    var dpr = Math.min(window.devicePixelRatio || 1, maxDpr || 2);
    var w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    var h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (gl) gl.viewport(0, 0, w, h);
    return dpr;
  }

  // run fn while the element is on screen
  function whenVisible(el, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { cb(e.isIntersecting); });
    }, { rootMargin: '80px 0px' }).observe(el);
  }

  /* Nacre: the pearl's skin. Soft key light from the upper left, a warm room,
     a tight specular, a rose-gold rim and a thin-film shimmer that moves with the angle. */
  var NACRE = [
    'vec3 nacre(vec3 n, float t, float tint){',
    '  vec3 v = vec3(0.0, 0.0, 1.0);',
    '  vec3 l = normalize(vec3(-0.55, 0.65, 0.75));',
    '  vec3 h = normalize(l + v);',
    '  float ndl = max(dot(n, l), 0.0);',
    '  float ndv = max(dot(n, v), 0.0);',
    '  float wrap = clamp((dot(n, l) + 0.35) / 1.35, 0.0, 1.0);',
    '  vec3 shadow = vec3(0.36, 0.26, 0.22);',
    '  vec3 body = mix(vec3(0.95, 0.89, 0.85), vec3(0.97, 0.86, 0.80), tint);',
    '  vec3 col = mix(shadow, body, smoothstep(0.0, 1.0, wrap));',
    '  float film = ndv * 2.2 + n.x * 0.9 - n.y * 0.6 + t * 0.07;',
    '  vec3 irid = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + film));',
    '  float fres = pow(1.0 - ndv, 2.6);',
    '  col *= mix(vec3(1.0), 0.78 + 0.34 * irid, 0.30 + 0.35 * fres);',
    '  float env = smoothstep(-0.2, 0.9, n.y);',
    '  col += vec3(0.20, 0.16, 0.14) * env * ndv;',
    '  col = mix(col, vec3(0.86, 0.60, 0.48), fres * 0.55);',
    '  float sp = pow(max(dot(n, h), 0.0), 70.0);',
    '  float sp2 = pow(max(dot(n, h), 0.0), 9.0);',
    '  col += vec3(1.0, 0.97, 0.94) * sp * 1.25 + vec3(1.0, 0.9, 0.84) * sp2 * 0.16;',
    '  vec3 l2 = normalize(vec3(0.7, -0.45, 0.5));',
    '  col += vec3(0.55, 0.36, 0.28) * pow(max(dot(n, normalize(l2 + v)), 0.0), 24.0) * 0.35;',
    '  return col;',
    '}'
  ].join('\n');

  window.PGL = { reduced: reduced, context: context, program: program, fit: fit, whenVisible: whenVisible, NACRE: NACRE };
})();
