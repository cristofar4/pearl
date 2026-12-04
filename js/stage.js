/* ==========================================================================
   THE STAGE — one iridescent pearl, raymarched live in a fragment shader.
   As you scroll it melts, liquid-like, into a lipstick, an eye compact,
   a serum dropper and a perfume bottle. Nacre material with thin-film
   iridescence; the light follows your cursor.
   The scroll choreography (dark room, chapter text) runs even without WebGL.
   ========================================================================== */
(function () {
  "use strict";

  var canvas = document.getElementById("stageCanvas");
  var backdrop = document.getElementById("backdrop");
  var hero = document.querySelector(".hero");
  var heroAnchor = document.querySelector('[data-gl-anchor="hero"]');
  var col = document.getElementById("collection");
  var colAnchor = document.querySelector('[data-gl-anchor="collection"]');
  var chapters = Array.prototype.slice.call(document.querySelectorAll(".chapter"));
  var progressItems = Array.prototype.slice.call(document.querySelectorAll(".col-progress li"));
  var progressList = document.querySelector(".col-progress");
  var ghost = document.getElementById("colGhost");
  var photos = Array.prototype.slice.call(document.querySelectorAll(".col-photo img"));
  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var GHOST_WORDS = ["Lips", "Eyes", "Skin", "Scent"];
  // tint per shape: pearl, lipstick, compact, serum, perfume
  var TINTS = [
    [0.96, 0.86, 0.88],
    [0.78, 0.13, 0.29],
    [0.74, 0.52, 0.80],
    [0.93, 0.58, 0.30],
    [0.93, 0.62, 0.68]
  ];
  var LIGHT = [248, 242, 238];   // porcelain
  var DARK = [28, 16, 23];       // aubergine
  var MID = [150, 70, 98];       // wine-rose, so the room dims through colour, not grey

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeInOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  // ---------------------------------------------------------------- state
  var state = {
    morph: 0, tint: TINTS[0].slice(), dark: 0,
    cx: 0, cy: 0, scale: 0.3, visible: true, chapter: -1
  };

  var lastDark = "", lastP = "";
  var darkSections = Array.prototype.slice.call(document.querySelectorAll('[data-theme="dark"]'));

  function rectCenter(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, r: r };
  }

  function computeScroll() {
    var vh = window.innerHeight, vw = window.innerWidth;
    var cr = col.getBoundingClientRect();
    var total = Math.max(1, col.offsetHeight - vh);

    // t: hero → collection hand-off (0 until the collection enters, 1 once pinned)
    var t = clamp(1 - cr.top / vh, 0, 1);
    // p: progress through the pinned collection
    var p = clamp(-cr.top / total, 0, 1);

    // morph stair: hold each product, then melt into the next
    var x = p * 3;
    var i = Math.min(2, Math.floor(x));
    var f = x - i;
    var morph = smooth(0.35, 1, t) + (t >= 1 ? i + smooth(0.5, 0.92, f) : 0);
    if (p >= 1) morph = 4;
    state.morph = morph;

    // tint follows morph
    var mi = Math.min(3, Math.floor(morph)), mf = morph - mi;
    for (var k = 0; k < 3; k++) state.tint[k] = lerp(TINTS[mi][k], TINTS[mi + 1][k], mf);

    // the room dims as you enter the collection
    var enter = smooth(0.3, 0.8, t);
    var exit = clamp((vh - cr.bottom) / (vh * 0.55), 0, 1);
    state.dark = enter * (1 - exit);

    // object position: glide from the hero anchor to the collection anchor
    var a = rectCenter(heroAnchor);
    var b = rectCenter(colAnchor);
    var e = easeInOut(clamp(t, 0, 1));
    var cx = lerp(a.x, b.x, e);
    var cy = lerp(a.y, b.y, e);
    var sa = Math.min(a.w, a.h) * 0.37;
    var sb = Math.min(b.w, b.h) * 0.33;
    var size = lerp(sa, sb, e);
    // convert to the canvas's own box (on phones the layout viewport can differ from innerWidth)
    var cw = canvas.clientWidth || vw, chh = canvas.clientHeight || vh;
    state.cx = (cx - cw / 2) / chh;
    state.cy = (chh / 2 - cy) / chh;
    state.scale = size / chh;
    state.visible = cr.bottom > -50 && (a.r.bottom > -vh || cr.top < vh * 1.2);

    // chapter UI
    var ch = t < 1 ? 0 : clamp(Math.round(morph - 1), 0, 3);
    if (ch !== state.chapter) {
      state.chapter = ch;
      chapters.forEach(function (c, n) { c.classList.toggle("is-active", n === ch); });
      photos.forEach(function (img, n) { img.classList.toggle("is-active", n === ch); });
      progressItems.forEach(function (li, n) { li.classList.toggle("is-active", n === ch); });
      if (ghost) {
        ghost.classList.add("is-swap");
        setTimeout(function () { ghost.textContent = GHOST_WORDS[ch]; ghost.classList.remove("is-swap"); }, 260);
      }
    }
    var pStr = p.toFixed(3);
    if (progressList && pStr !== lastP) { lastP = pStr; progressList.style.setProperty("--p", pStr); }

    // backdrop + global dark flag
    var darkStr = state.dark.toFixed(3);
    if (darkStr !== lastDark) {
      lastDark = darkStr;
      var d = state.dark, bg;
      if (d < 0.45) { var u = d / 0.45; bg = [0, 1, 2].map(function (n) { return Math.round(lerp(LIGHT[n], MID[n], u)); }); }
      else { var v = (d - 0.45) / 0.55; bg = [0, 1, 2].map(function (n) { return Math.round(lerp(MID[n], DARK[n], v)); }); }
      backdrop.style.backgroundColor = "rgb(" + bg.join(",") + ")";
      root.style.setProperty("--dark", darkStr);
    }
    // the nav goes dark over the collection, and over any dark-themed section beneath it
    var overDark = darkSections.some(function (el) { var r = el.getBoundingClientRect(); return r.top < 70 && r.bottom > 70; });
    var isDark = state.dark > 0.5 || overDark;
    if (isDark !== root.classList.contains("is-dark")) root.classList.toggle("is-dark", isDark);
  }

  window.addEventListener("scroll", computeScroll, { passive: true });
  window.addEventListener("resize", computeScroll);
  computeScroll();

  // ---------------------------------------------------------------- WebGL
  var gl = null;
  try {
    gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" }) ||
         canvas.getContext("experimental-webgl");
  } catch (err) { gl = null; }
  if (!gl) { canvas.style.display = "none"; return; }

  var VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

  var FRAG = [
    "precision highp float;",
    "uniform vec2 uRes;uniform float uTime;uniform vec2 uMouse;uniform float uMorph;",
    "uniform vec3 uTint;uniform vec2 uOffset;uniform float uScale;uniform float uDark;",

    "mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}",
    "float spinA(){return uTime*.32+uMouse.x*.7;}",
    "float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}",
    "float smax(float a,float b,float k){return -smin(-a,-b,k);}",
    "float sdRCyl(vec3 p,float r,float h,float rb){vec2 d=vec2(length(p.xz)-r+rb,abs(p.y)-h+rb);return min(max(d.x,d.y),0.)+length(max(d,0.))-rb;}",
    "float sdRBox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}",
    "float sdEll(vec3 p,vec3 r){float k0=length(p/r);float k1=length(p/(r*r));return k0*(k0-1.)/k1;}",

    // 0 — the pearl
    "vec2 sPearl(vec3 p){return vec2(length(p)-.8,0.);}",

    // 1 — lipstick: case, gold band, collar, slanted bullet
    "vec2 sLip(vec3 p){",
    "  p.y+=.02;",
    "  float tube=sdRCyl(p-vec3(0.,-.46,0.),.30,.40,.05);",
    "  float band=sdRCyl(p-vec3(0.,-.03,0.),.312,.035,.015);",
    "  float collar=sdRCyl(p-vec3(0.,.08,0.),.25,.08,.02);",
    "  float cs=min(min(tube,band),collar);",
    "  vec3 q=p-vec3(0.,.42,0.);",
    "  float bullet=sdRCyl(q,.205,.30,.06);",
    "  float cut=dot(q-vec3(0.,.15,0.),normalize(vec3(.62,1.,0.)));",
    "  bullet=smax(bullet,cut,.04);",
    "  return vec2(min(cs,bullet),bullet<cs?1.:0.);",
    "}",

    // 2 — eye compact with the mirror lid swung open
    "vec2 sCompact(vec3 p){",
    "  p.xz=rot(-spinA())*p.xz;",
    "  p.y+=.12;",
    "  p.yz=rot(-.7)*p.yz;",
    "  p.xz=rot(sin(uTime*.45)*.55+uMouse.x*.5)*p.xz;",
    "  float base=sdRCyl(p-vec3(0.,-.1,0.),.76,.12,.07);",
    "  float rec=sdRCyl(p-vec3(0.,.04,0.),.6,.07,.03);",
    "  base=smax(base,-rec,.02);",
    "  float pan=sdRCyl(p-vec3(0.,-.02,0.),.6,.035,.03);",
    "  vec3 l=p-vec3(0.,.02,-.74);",
    "  l.yz=rot(-1.85)*l.yz;",
    "  l-=vec3(0.,.04,.74);",
    "  float lid=sdRCyl(l,.76,.055,.05);",
    "  float cs=min(base,lid);",
    "  return vec2(min(cs,pan),pan<cs?1.:0.);",
    "}",

    // 3 — serum dropper bottle
    "vec2 sSerum(vec3 p){",
    "  p.y+=.08;",
    "  float body=sdRCyl(p-vec3(0.,-.34,0.),.42,.42,.16);",
    "  float sh=sdRCyl(p-vec3(0.,.1,0.),.17,.07,.03);",
    "  float glass=smin(body,sh,.1);",
    "  float collar=sdRCyl(p-vec3(0.,.28,0.),.21,.12,.04);",
    "  float bulb=sdEll(p-vec3(0.,.62,0.),vec3(.14,.24,.14));",
    "  float cs=smin(collar,bulb,.04);",
    "  return vec2(min(glass,cs),glass<cs?1.:0.);",
    "}",

    // 4 — perfume with a pearl cap
    "vec2 sPerfume(vec3 p){",
    "  p.y+=.1;",
    "  vec3 q=p-vec3(0.,-.3,0.);",
    "  float body=sdRBox(q,vec3(.54,.44,.27),.13);",
    "  float neck=sdRCyl(p-vec3(0.,.22,0.),.11,.1,.03);",
    "  float glass=smin(body,neck,.05);",
    "  float cap=length(p-vec3(0.,.56,0.))-.26;",
    "  return vec2(min(glass,cap),glass<cap?1.:0.);",
    "}",

    "vec2 shape(int id,vec3 p){",
    "  if(id==0)return sPearl(p);",
    "  if(id==1)return sLip(p);",
    "  if(id==2)return sCompact(p);",
    "  if(id==3)return sSerum(p);",
    "  return sPerfume(p);",
    "}",

    "vec2 map(vec3 p){",
    "  p.y-=sin(uTime*1.1)*.035;",
    "  p.yz=rot(uMouse.y*.22)*p.yz;",
    "  p.xz=rot(spinA())*p.xz;",
    "  float m=clamp(uMorph,0.,4.);",
    "  float fi=floor(m);int i=int(fi);float f=m-fi;",
    "  float w=sin(3.14159*f);",
    "  p+=w*.05*sin(p.yzx*6.5+uTime*3.2);",
    "  vec2 a=shape(i,p);",
    "  if(f<.002)return a;",
    "  vec2 b=shape(i+1,p);",
    "  float e=f*f*(3.-2.*f);",
    "  return vec2(mix(a.x,b.x,e),mix(a.y,b.y,e));",
    "}",

    "vec3 calcN(vec3 p){vec2 e=vec2(.0015,-.0015);",
    "  return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);}",

    "vec3 shade(vec3 p,vec3 rd,float pig){",
    "  vec3 n=calcN(p);vec3 v=-rd;",
    "  float ndv=clamp(dot(n,v),0.,1.);",
    "  float fres=pow(1.-ndv,3.);",
    "  vec3 L=normalize(vec3(-.55+uMouse.x*.9,.75+uMouse.y*.5,.65));",
    "  float dif=clamp(dot(n,L),0.,1.);",
    "  float wrap=dot(n,L)*.5+.5;",
    "  vec3 H=normalize(L+v);",
    "  float sp=pow(clamp(dot(n,H),0.,1.),mix(70.,38.,pig));",
    "  float sp2=pow(clamp(dot(n,normalize(normalize(vec3(.8,.2,.6))+v)),0.,1.),24.);",
    "  float film=ndv*2.4+dot(n,vec3(.3,.5,.2))*.6+uTime*.04;",
    "  vec3 irid=.5+.5*cos(6.2831*(film+vec3(0.,.33,.67)));",
    "  vec3 nacre=vec3(.98,.94,.93);",
    "  vec3 base=mix(nacre,uTint,pig);",
    "  vec3 col=base*(.32+.68*wrap);",
    "  col=mix(col,col*(.62+.62*irid),(1.-pig*.8)*(.2+.62*fres));",
    "  vec3 R=reflect(rd,n);",
    "  vec3 env=mix(vec3(.95,.78,.82),vec3(1.,.98,.97),smoothstep(-.3,.8,R.y));",
    "  env=mix(env,vec3(.35,.18,.28),uDark*.6*(1.-smoothstep(-.2,.6,R.y)));",
    "  col+=env*fres*(.45-pig*.15);",
    "  col+=vec3(1.,.97,.95)*sp*(.9+pig*.4);",
    "  col+=vec3(1.,.8,.88)*sp2*.18;",
    "  col+=uTint*.12*(1.-ndv)*(1.-pig);",
    "  col*=.85+.15*dif;",
    "  return col;",
    "}",

    "void main(){",
    "  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;",
    "  float k=.49/uScale;",
    "  uv=(uv-uOffset)*k;",
    "  vec3 ro=vec3(0.,0.,3.6);",
    "  vec3 rd=normalize(vec3(uv,-2.2));",
    "  float pix=k/uRes.y/2.2;",
    // halo + contact shadow
    "  float dd=length(ro-rd*dot(ro,rd));",
    "  float glow=exp(-max(dd-.7,0.)*3.6)*.15;",
    "  vec3 glowCol=mix(vec3(.96,.62,.72),vec3(.98,.55,.7),uDark);",
    "  float gk=.5+uDark*.55;vec4 outc=vec4(glowCol*glow*gk,glow*gk);",
    "  if(rd.y<0.){float tf=(-1.08-ro.y)/rd.y;vec3 fp=ro+rd*tf;",
    "    float sh=exp(-(fp.x*fp.x*2.2+fp.z*fp.z*9.))*.32*(1.-uDark*.5);",
    "    vec3 shc=vec3(.35,.12,.2)*sh;outc=vec4(outc.rgb*(1.-sh)+shc,outc.a+sh*(1.-outc.a));}",
    // bounding sphere
    "  float R=1.32;float b=dot(ro,rd);float c=dot(ro,ro)-R*R;float h=b*b-c;",
    "  if(h>0.){",
    "    h=sqrt(h);float t=max(-b-h,0.);float tmax=-b+h;",
    "    float md=1e3;float mt=t;bool hit=false;vec2 res;",
    "    for(int s=0;s<96;s++){",
    "      vec3 p=ro+rd*t;res=map(p);",
    "      if(res.x<md){md=res.x;mt=t;}",
    "      if(res.x<.0008*t){hit=true;break;}",
    "      t+=res.x*.82;",
    "      if(t>tmax)break;",
    "    }",
    "    float aa=pix*mt*1.6;",
    "    if(hit){",
    "      vec3 col=shade(ro+rd*t,rd,res.y);",
    "      outc=vec4(col,1.);",
    "    }else if(md<aa){",
    "      vec3 p=ro+rd*mt;vec2 r2=map(p);",
    "      vec3 col=shade(p,rd,r2.y);",
    "      float cov=1.-md/aa;",
    "      outc=vec4(col*cov+outc.rgb*(1.-cov),cov+outc.a*(1.-cov));",
    "    }",
    "  }",
    "  gl_FragColor=outc;",
    "}"
  ].join("\n");

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn("[Pearl] shader:", gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }
  var vs = compile(gl.VERTEX_SHADER, VERT);
  var fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) { canvas.style.display = "none"; return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn("[Pearl] link failed"); canvas.style.display = "none"; return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  var U = {};
  ["uRes", "uTime", "uMouse", "uMorph", "uTint", "uOffset", "uScale", "uDark"].forEach(function (n) {
    U[n] = gl.getUniformLocation(prog, n);
  });

  root.classList.add("gl-on");

  var dpr = 1;
  function resize() {
    var cw = canvas.clientWidth || window.innerWidth, ch = canvas.clientHeight || window.innerHeight;
    var big = cw * ch > 1600 * 900;
    dpr = Math.min(window.devicePixelRatio || 1, big ? 1.25 : 1.5);
    var w = Math.floor(cw * dpr), h = Math.floor(ch * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }
  window.addEventListener("resize", resize);
  resize();

  var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener("pointermove", function (e) {
    mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ty = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

  // smoothed render values
  var cur = { morph: state.morph, cx: state.cx, cy: state.cy, scale: state.scale, dark: state.dark };
  var start = performance.now();
  var frozenTime = 2.0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    computeScroll();
    if (!state.visible) {
      if (canvas.style.visibility !== "hidden") canvas.style.visibility = "hidden";
      return;
    }
    if (canvas.style.visibility === "hidden") canvas.style.visibility = "";

    var s = reduce ? 1 : 0.12;
    cur.morph += (state.morph - cur.morph) * s;
    cur.cx += (state.cx - cur.cx) * (reduce ? 1 : 0.25);
    cur.cy += (state.cy - cur.cy) * (reduce ? 1 : 0.25);
    cur.scale += (state.scale - cur.scale) * (reduce ? 1 : 0.2);
    cur.dark += (state.dark - cur.dark) * 0.2;
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;

    var t = reduce ? frozenTime : (now - start) / 1000;
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, t);
    gl.uniform2f(U.uMouse, mouse.x, mouse.y);
    gl.uniform1f(U.uMorph, cur.morph);
    gl.uniform3f(U.uTint, state.tint[0], state.tint[1], state.tint[2]);
    gl.uniform2f(U.uOffset, cur.cx, cur.cy);
    gl.uniform1f(U.uScale, Math.max(0.05, cur.scale));
    gl.uniform1f(U.uDark, cur.dark);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);

  canvas.addEventListener("webglcontextlost", function (e) {
    e.preventDefault();
    root.classList.remove("gl-on");
    canvas.style.display = "none";
  });
})();
