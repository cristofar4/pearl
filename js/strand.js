/* ==========================================================================
   THE PEARL STRAND — a navbar that is a real, physics-simulated necklace.
   - Verlet rope pinned between the logo and the bag clasp.
   - Graduated nav pearls hang on it; tiny seed pearls fill the thread.
   - Pluck it with your cursor, it swings. Scroll, and it bounces,
     then pulls itself taut like someone fastened the clasp.
   ========================================================================== */
(function () {
  "use strict";

  var strand = document.getElementById("strand");
  if (!strand) return;

  var svg = strand.querySelector(".strand-svg");
  var thread = strand.querySelector(".strand-thread");
  var beadsG = strand.querySelector(".strand-beads");
  var logo = strand.querySelector(".strand-logo");
  var clasp = strand.querySelector(".strand-clasp");
  var pearls = Array.prototype.slice.call(strand.querySelectorAll(".strand-pearl"));
  var mq = window.matchMedia("(max-width: 980px)");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var SVGNS = "http://www.w3.org/2000/svg";

  var N = 36;               // rope nodes
  var ITER = 40;            // constraint iterations (alternating sweeps)
  var GRAV = 800;           // px / s^2
  var SLACK_DRAPE = 1.016;  // ~96px of drape on a wide screen
  var SLACK_TAUT = 0.996;   // compensates solver stretch: ~34px when fastened
  var DAMP = 0.982;
  var pts = [];
  var rest = 10;
  var slack = SLACK_DRAPE, slackTarget = SLACK_DRAPE;
  var A = { x: 0, y: 0 }, B = { x: 0, y: 0 };
  var pearlIdx = [];
  var beadEls = [];
  var beadPos = [];
  var pointer = { x: -999, y: -999, vx: 0, vy: 0, t: 0 };
  var hovered = -1;
  var lastScroll = window.scrollY;
  var running = false;
  var acc = 0, last = 0;
  var STEP = 1 / 120;

  pearls.forEach(function (p) {
    var s = parseFloat(p.getAttribute("data-size")) || 24;
    p.style.setProperty("--s", s + "px");
    p._size = s;
  });

  function anchors() {
    var lr = logo.getBoundingClientRect();
    var cr = clasp.getBoundingClientRect();
    A.x = lr.right + 14; A.y = 36;
    B.x = cr.left - 14; B.y = 36;
  }

  function build() {
    anchors();
    pts = [];
    for (var i = 0; i < N; i++) {
      var t = i / (N - 1);
      var x = A.x + (B.x - A.x) * t;
      var y = A.y + Math.sin(Math.PI * t) * 60;
      pts.push({ x: x, y: y, px: x, py: y, pin: i === 0 || i === N - 1 });
    }
    // nav pearls, evenly spaced along the strand
    pearlIdx = pearls.map(function (_, i) {
      return Math.round((i + 1) * (N - 1) / (pearls.length + 1));
    });
    // seed pearls every half-node along the thread, leaving room around nav pearls
    while (beadsG.firstChild) beadsG.removeChild(beadsG.firstChild);
    beadEls = []; beadPos = [];
    for (var j = 1; j < (N - 1) * 2; j++) {
      var u = j / 2;
      var near = pearlIdx.some(function (k, n) { return Math.abs(k - u) < 0.6 + pearls[n]._size / 40; });
      if (near) continue;
      var c = document.createElementNS(SVGNS, "circle");
      var t2 = u / (N - 1);
      c.setAttribute("r", (2.4 + Math.sin(Math.PI * t2) * 2.2).toFixed(2));
      beadsG.appendChild(c);
      beadEls.push(c); beadPos.push(u);
    }
  }

  function setSlack() {
    var y = window.scrollY;
    var k = Math.min(1, y / 420);
    // deep, luxurious drape at the top; pulled taut once you scroll
    slackTarget = SLACK_DRAPE + (SLACK_TAUT - SLACK_DRAPE) * k;
  }

  function satisfy(a, b) {
    var ddx = b.x - a.x, ddy = b.y - a.y;
    var dist = Math.sqrt(ddx * ddx + ddy * ddy) || 0.0001;
    var diff = (dist - rest) / dist;
    var ox = ddx * 0.5 * diff, oy = ddy * 0.5 * diff;
    if (!a.pin) { a.x += ox; a.y += oy; }
    if (!b.pin) { b.x -= ox; b.y -= oy; }
  }

  function step(dt) {
    slack += (slackTarget - slack) * 0.04;
    var span = Math.hypot(B.x - A.x, B.y - A.y);
    rest = (span * slack) / (N - 1);

    var g = GRAV * dt * dt;
    for (var i = 0; i < N; i++) {
      var p = pts[i];
      if (p.pin) continue;
      var vx = (p.x - p.px) * DAMP;
      var vy = (p.y - p.py) * DAMP;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy + g;
    }

    // cursor plucks the strand
    var now = performance.now();
    if (now - pointer.t < 80) {
      var R = 46;
      for (var m = 1; m < N - 1; m++) {
        var q = pts[m];
        var dx = q.x - pointer.x, dy = q.y - pointer.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < R) {
          var f = (1 - d / R) * 0.22;
          q.x += pointer.vx * f;
          q.y += pointer.vy * f;
        }
      }
    }

    // a hovered pearl leans toward your cursor
    if (hovered >= 0) {
      var hp = pts[pearlIdx[hovered]];
      hp.x += (pointer.x - hp.x) * 0.02;
      hp.y += (pointer.y - hp.y) * 0.02;
    }

    pts[0].x = A.x; pts[0].y = A.y;
    pts[N - 1].x = B.x; pts[N - 1].y = B.y;

    for (var it = 0; it < ITER; it++) {
      if (it & 1) { for (var n = N - 2; n >= 0; n--) satisfy(pts[n], pts[n + 1]); }
      else { for (var n2 = 0; n2 < N - 1; n2++) satisfy(pts[n2], pts[n2 + 1]); }
    }
  }

  function render() {
    // smooth thread through the nodes
    var d = "M" + pts[0].x.toFixed(1) + " " + pts[0].y.toFixed(1);
    for (var i = 1; i < N - 1; i++) {
      var mx = (pts[i].x + pts[i + 1].x) / 2;
      var my = (pts[i].y + pts[i + 1].y) / 2;
      d += " Q" + pts[i].x.toFixed(1) + " " + pts[i].y.toFixed(1) + " " + mx.toFixed(1) + " " + my.toFixed(1);
    }
    d += " L" + pts[N - 1].x.toFixed(1) + " " + pts[N - 1].y.toFixed(1);
    thread.setAttribute("d", d);

    for (var b = 0; b < beadEls.length; b++) {
      var u = beadPos[b], i0 = Math.floor(u), f = u - i0;
      var p0 = pts[i0], p1 = pts[Math.min(N - 1, i0 + 1)];
      beadEls[b].setAttribute("cx", (p0.x + (p1.x - p0.x) * f).toFixed(1));
      beadEls[b].setAttribute("cy", (p0.y + (p1.y - p0.y) * f).toFixed(1));
    }

    for (var k = 0; k < pearls.length; k++) {
      var node = pts[pearlIdx[k]];
      var s = pearls[k]._size;
      pearls[k].style.transform = "translate3d(" + (node.x - s / 2).toFixed(1) + "px," + (node.y - s / 2).toFixed(1) + "px,0)";
    }
  }

  function loop(t) {
    if (!running) return;
    if (!last) last = t;
    var dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    acc += dt;
    var guard = 0;
    while (acc >= STEP && guard++ < 10) { step(STEP); acc -= STEP; }
    render();
    requestAnimationFrame(loop);
  }

  function start() {
    if (mq.matches) { running = false; return; }
    build();
    setSlack();
    slack = slackTarget;
    // settle before the first paint
    for (var i = 0; i < 240; i++) step(STEP);
    render();
    if (reduce) return;
    if (!running) { running = true; last = 0; requestAnimationFrame(loop); }
  }

  // ---- input ----
  window.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse") return;
    var now = performance.now();
    var dt = Math.max(8, now - pointer.t);
    if (now - pointer.t < 120) {
      pointer.vx = (e.clientX - pointer.x) * (16 / dt);
      pointer.vy = (e.clientY - pointer.y) * (16 / dt);
    } else { pointer.vx = 0; pointer.vy = 0; }
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = now;
  }, { passive: true });

  pearls.forEach(function (p, i) {
    p.addEventListener("pointerenter", function () { hovered = i; });
    p.addEventListener("pointerleave", function () { if (hovered === i) hovered = -1; });
    p.addEventListener("click", function () {
      p.classList.remove("is-pop"); void p.offsetWidth; p.classList.add("is-pop");
      // give the strand a little tug
      var node = pts[pearlIdx[i]];
      if (node) node.py -= 14;
    });
  });

  window.addEventListener("scroll", function () {
    var y = window.scrollY;
    var dy = Math.max(-50, Math.min(50, y - lastScroll));
    lastScroll = y;
    strand.classList.toggle("is-scrolled", y > 40);
    setSlack();
    if (!running) return;
    // inertia: the necklace jiggles as the page moves beneath it
    for (var i = 1; i < N - 1; i++) {
      var w = Math.sin(Math.PI * i / (N - 1));
      pts[i].py += dy * 0.05 * w;
    }
  }, { passive: true });

  window.addEventListener("resize", function () {
    if (mq.matches) { running = false; return; }
    var wasRunning = running;
    anchors();
    if (!wasRunning) start();
  });
  if (mq.addEventListener) mq.addEventListener("change", start);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { running = false; }
    else if (!mq.matches && !reduce && !running) { running = true; last = 0; requestAnimationFrame(loop); }
  });

  // fonts change the logo width, so re-anchor once they arrive
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { anchors(); });

  start();
  strand.classList.toggle("is-scrolled", window.scrollY > 40);

  // ---- active section highlighting ----
  var sections = Array.prototype.slice.call(document.querySelectorAll("main [data-section]"));
  var byId = {};
  pearls.forEach(function (p) { byId[p.getAttribute("data-section")] = p; });
  function updateActive() {
    var mid = window.innerHeight * 0.4;
    var current = null;
    sections.forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) current = s.id;
    });
    pearls.forEach(function (p) {
      if (p.getAttribute("data-section") === current) p.setAttribute("aria-current", "true");
      else p.removeAttribute("aria-current");
    });
  }
  window.addEventListener("scroll", updateActive, { passive: true });
  updateActive();

  // ==========================================================================
  // MOBILE: the compact menu
  // ==========================================================================
  var btn = document.getElementById("compactBtn");
  var menu = document.getElementById("compactMenu");
  if (btn && menu) {
    var links = menu.querySelectorAll(".cm-palette a");
    Array.prototype.forEach.call(links, function (a, i) { a.style.setProperty("--i", i); });
    var open = function () {
      menu.classList.add("is-open");
      menu.setAttribute("aria-hidden", "false");
      btn.setAttribute("aria-expanded", "true");
      document.body.classList.add("is-locked");
      setTimeout(function () { if (links[0]) links[0].focus({ preventScroll: true }); }, 500);
    };
    var close = function () {
      menu.classList.remove("is-open");
      menu.setAttribute("aria-hidden", "true");
      btn.setAttribute("aria-expanded", "false");
      document.body.classList.remove("is-locked");
    };
    btn.addEventListener("click", open);
    menu.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]") || e.target.closest(".cm-palette a")) close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.classList.contains("is-open")) { close(); btn.focus(); }
    });
  }
})();
