/* PEARL: motion engine.
   - Inertial smooth scrolling on desktop (wheel and trackpad), eased anchor jumps everywhere.
   - One scroll loop that drives the scroll-linked choreography and shares the scroll
     velocity with the WebGL scenes (window.PearlScroll).
   - Letter-by-letter heading reveals and rolling hover text. */
(function () {
  'use strict';

  var root = document.documentElement, body = document.body;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(pointer: fine)').matches;
  function clamp(v, a, b) { return Math.min(Math.max(v, a), b); }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIO(t) { return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2; }
  function esc(c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c; }

  /* ================= TEXT: letter reveals ================= */
  function splitChars(el) {
    var tmp = document.createElement('div');
    var lines = el.innerHTML.split(/<br\s*\/?>/i).map(function (h) { tmp.innerHTML = h; return tmp.textContent.trim(); });
    el.setAttribute('aria-label', lines.join(' '));
    var ci = 0;
    el.innerHTML = lines.map(function (line, li) {
      var words = line.split(/\s+/).map(function (w) {
        var chars = Array.from(w).map(function (c) { return '<span class="sc" style="--ci:' + (ci++) + '">' + esc(c) + '</span>'; }).join('');
        ci++;
        return '<span class="sw">' + chars + '</span>';
      });
      return '<span class="sl" aria-hidden="true" style="--li:' + li + '">' + words.join(' ') + '</span>';
    }).join('');
  }
  document.querySelectorAll('[data-split], .coll-slide .sec-title').forEach(splitChars);

  /* ================= TEXT: rolling hover ================= */
  function rollText(el) {
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    if (!text) return;
    var chars = Array.from(text).map(function (c, i) { return '<span class="rc" style="--ci:' + i + '">' + (c === ' ' ? '&nbsp;' : esc(c)) + '</span>'; }).join('');
    el.innerHTML = '<span class="sr-only">' + esc(text).replace(/</g, '&lt;') + '</span><span class="roll" aria-hidden="true"><span class="roll-a">' + chars + '</span><span class="roll-b">' + chars + '</span></span>';
  }
  if (!reduced) document.querySelectorAll('.pnav-list a > span, .btn-pill > span, .btn-outline > span, .link-arrow:not(#storyBtn) > span, .ft-links a').forEach(rollText);

  /* ================= SMOOTH SCROLL ================= */
  var y = scrollY, target = scrollY, running = false, tween = null, lastT = performance.now();
  var smooth = fine && !reduced;
  if (smooth) root.classList.add('has-smooth');
  function maxScroll() { return document.documentElement.scrollHeight - innerHeight; }

  function scrollableParent(el, dy) {
    for (; el && el !== body && el !== root; el = el.parentElement) {
      if (el.hasAttribute && el.hasAttribute('data-native-scroll')) return true;
      var s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        if ((dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) || (dy < 0 && el.scrollTop > 0)) return true;
      }
    }
    return false;
  }

  // the scroll position is advanced inside the one frame loop below, before anything reads it,
  // so the parallax never trails the page by a frame
  function kick() { if (!running) { running = true; lastT = performance.now(); } }
  function step(now) {
    var dt = clamp((now - lastT) / 1000, 0, 0.05);
    lastT = now;
    if (tween) {
      var k = clamp((now - tween.start) / tween.dur, 0, 1);
      y = tween.from + (tween.to - tween.from) * easeIO(k);
      target = y;
      if (k >= 1) { var done = tween.done; tween = null; running = false; scrollTo(0, y); if (done) done(); return; }
    } else {
      y += (target - y) * (1 - Math.exp(-dt * 8.5));
      if (Math.abs(target - y) < 0.4) { y = target; running = false; }
    }
    scrollTo(0, y);
  }
  if (smooth) {
    addEventListener('wheel', function (e) {
      if (e.ctrlKey || body.classList.contains('is-locked')) return;
      var d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1);
      if (Math.abs(e.deltaX) > Math.abs(d) || scrollableParent(e.target, d)) return;
      e.preventDefault();
      if (tween) { tween = null; target = y; }
      if (!running) { y = scrollY; target = scrollY; }
      target = clamp(target + d, 0, maxScroll());
      kick();
    }, { passive: false });
    addEventListener('scroll', function () { if (!running) { y = target = scrollY; } }, { passive: true });
  }

  function to(dest, opts) {
    opts = opts || {};
    var top = typeof dest === 'number' ? dest : (dest.id === 'home' ? 0 : dest.getBoundingClientRect().top + scrollY);
    top = clamp(top, 0, maxScroll());
    if (reduced) { scrollTo(0, top); if (opts.done) opts.done(); return; }
    var from = scrollY, dist = Math.abs(top - from);
    tween = { from: from, to: top, start: performance.now(), dur: clamp(700 + dist * 0.28, 900, 1900), done: opts.done };
    y = from;
    kick();
  }
  ['touchstart', 'keydown'].forEach(function (ev) { addEventListener(ev, function () { if (tween) { tween = null; running = false; y = target = scrollY; } }, { passive: true }); });

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var a = e.target.closest('a[href^="#"]');
    if (!a || a.hasAttribute('data-action')) return;
    var id = a.getAttribute('href');
    if (id.length < 2) return;
    var el = document.querySelector(id);
    if (!el) return;
    e.preventDefault();
    to(el, { done: function () {
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
    } });
  });

  /* ================= SCROLL CHOREOGRAPHY ================= */
  function $(s) { return document.querySelector(s); }
  function $$(s) { return [].slice.call(document.querySelectorAll(s)); }
  var hero = $('#home'), heroImg = $('.hero-media img'), heroCopy = $('.hero-copy'), letters = $$('.ht-l');
  var coll = $('#collections'), collStage = $('#collStage'), collCopy = $('.coll-copy');
  var studio = $('#studio'), studioImg = $('.studio-media img'), looks = $$('.look');
  var book = $('#book'), about = $('#about'), bookImg = $('.book-media img');
  var footer = $('#contact'), ftBrand = $('.ft-brand'), ftMid = $('.ft-mid'), ftNews = $('.ft-news');

  var PS = window.PearlScroll = { y: scrollY, v: 0, progress: 0, to: to };
  var lastY = scrollY, lastFrame = performance.now(), skew = 0, idle = 0;

  // how far an element has travelled through the viewport: 0 as its top enters, 1 as its bottom leaves
  function through(r) { return clamp((innerHeight - r.top) / (innerHeight + r.height), 0, 1); }
  function entering(r, span) { return clamp((innerHeight - r.top) / (innerHeight * (span || 0.85)), 0, 1); }

  function choreograph() {
    var sy = scrollY, wide = innerWidth > 900, ih = innerHeight;
    // hero: the photo pushes in, the copy drifts away and PEARL's letters fan apart
    if (hero) {
      var hh = hero.offsetHeight;
      if (sy < hh * 1.2) {
        var hp = clamp(sy / (hh * 0.85), 0, 1);
        heroImg.style.setProperty('--hz', (hp * 0.16).toFixed(4));
        heroImg.style.setProperty('--hpy', (sy * 0.32).toFixed(1) + 'px');
        if (wide) {
          heroCopy.style.translate = '0 ' + (sy * 0.22).toFixed(1) + 'px';
          heroCopy.style.opacity = clamp(1 - hp * 1.25, 0, 1).toFixed(3);
        }
        letters.forEach(function (l, i) {
          var d = i - 2;
          l.style.setProperty('--spx', (d * hp * 46).toFixed(1) + 'px');
          l.style.setProperty('--spy', (-hp * (18 + Math.abs(d) * 26)).toFixed(1) + 'px');
        });
      }
    }
    // collections: the stage scales up out of the dark, the copy floats at its own pace
    if (coll) {
      var cr = coll.getBoundingClientRect();
      if (cr.bottom > 0 && cr.top < ih) {
        var ce = ease(entering(cr, 0.9));
        collStage.style.setProperty('--ce', (0.84 + 0.16 * ce).toFixed(4));
        collStage.style.setProperty('--cr', ((1 - ce) * 60).toFixed(1) + 'px');
        collStage.style.opacity = (0.25 + 0.75 * ce).toFixed(3);
        if (wide) collCopy.style.translate = '0 ' + ((0.5 - through(cr)) * 70).toFixed(1) + 'px';
      }
    }
    // studio: the photo drifts, the three looks rise at three different depths
    if (studio) {
      var sr = studio.getBoundingClientRect();
      if (sr.bottom > 0 && sr.top < ih) {
        var st = through(sr);
        studioImg.style.setProperty('--py', ((0.5 - st) * 120).toFixed(1) + 'px');
        if (wide) looks.forEach(function (c, i) { c.style.translate = '0 ' + ((0.5 - st) * (50 + i * 55)).toFixed(1) + 'px'; });
      }
    }
    // book + about: each panel opens out of a smaller rounded window
    [[book, '20px 0 0 20px'], [about, '0 20px 20px 0']].forEach(function (pair) {
      var el = pair[0];
      if (!el) return;
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > ih) return;
      var e = ease(entering(r, 0.8));
      var inset = ((1 - e) * 9).toFixed(2) + '%';
      el.style.clipPath = e >= 0.999 ? '' : 'inset(' + inset + ' ' + inset + ' ' + inset + ' ' + inset + ' round ' + (wide ? pair[1] : '20px') + ')';
      if (el === book && bookImg) bookImg.style.setProperty('--bz', (1 + (1 - e) * 0.25).toFixed(4));
    });
    // footer: the signature rises into place
    if (footer) {
      var fr = footer.getBoundingClientRect();
      if (fr.top < ih) {
        var fe = ease(entering(fr, 0.7));
        [ftBrand, ftMid, ftNews].forEach(function (el, i) {
          if (!el) return;
          var k = clamp(fe * 1.25 - i * 0.12, 0, 1);
          el.style.translate = '0 ' + ((1 - k) * 70).toFixed(1) + 'px';
          el.style.opacity = k.toFixed(3);
        });
      }
    }
  }

  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.max(0.001, (now - lastFrame) / 1000);
    lastFrame = now;
    if (running) step(now);
    var sy = scrollY;
    var v = (sy - lastY) / dt;
    lastY = sy;
    PS.v += (v - PS.v) * Math.min(1, dt * 10);
    if (Math.abs(PS.v) < 2) PS.v = 0;
    PS.y = sy;
    var moved = Math.abs(v) > 0.01;
    if (moved || idle < 3) {
      idle = moved ? 0 : idle + 1;
      var max = maxScroll();
      PS.progress = max > 0 ? clamp(sy / max, 0, 1) : 0;
      root.style.setProperty('--prog', PS.progress.toFixed(4));
      if (!reduced) choreograph();
    }
    // images lean with the speed of the scroll, then settle
    var want = reduced ? 0 : clamp(PS.v * -0.0008, -2, 2);
    var ns = skew + (want - skew) * Math.min(1, dt * 7);
    if (Math.abs(ns - skew) > 0.003 || (ns !== 0 && Math.abs(ns) < 0.01)) {
      skew = Math.abs(ns) < 0.01 ? 0 : ns;
      root.style.setProperty('--skew', skew.toFixed(3) + 'deg');
    }
  }
  if (!reduced) choreograph();
  root.style.setProperty('--prog', '0');
  requestAnimationFrame(loop);
  addEventListener('resize', function () { if (!reduced) choreograph(); });
})();
