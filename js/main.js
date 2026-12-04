/* LAPIS: page choreography.
   Preloader, cursor, the lipstick navbar, the painted menu, scroll scenes (manifesto, lookbook, ritual),
   the shop index, the atelier form and the bag. */
(function () {
  'use strict';

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return Math.min(Math.max(v, a === undefined ? 0 : a), b === undefined ? 1 : b); }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIO(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  var body = document.body;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var mobileMQ = matchMedia('(max-width: 900px)');
  var EASE = 'cubic-bezier(.16,1,.3,1)';
  var vw = innerWidth, vh = innerHeight;

  /* ======================================================================
     PRELOADER: the word fills with ultramarine as pigment loads
     ====================================================================== */
  (function loader() {
    var fill = $('#loaderFill'), num = $('#loaderNum'), heroImg = $('.hero-img');
    var ready = false, shown = 0, t0 = performance.now(), MIN = reduce ? 300 : 1700, finished = false;
    var waits = [
      document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
      new Promise(function (res) {
        if (!heroImg || (heroImg.complete && heroImg.naturalWidth)) return res();
        heroImg.addEventListener('load', res, { once: true });
        heroImg.addEventListener('error', res, { once: true });
      })
    ];
    Promise.all(waits).then(function () { ready = true; });
    setTimeout(function () { ready = true; }, 6000);
    function finish() {
      if (finished) return;
      finished = true;
      body.classList.add('is-ready');
      document.dispatchEvent(new CustomEvent('lapis:ready'));
    }
    function frame(now) {
      var timeK = clamp((now - t0) / MIN);
      var target = ready ? timeK : Math.min(timeK, 0.86);
      shown += (target - shown) * 0.16;
      if (target >= 1 && shown > 0.995) shown = 1;
      fill.style.setProperty('--p', (shown * 100).toFixed(2) + '%');
      num.textContent = String(Math.round(shown * 100)).padStart(3, '0');
      if (shown >= 1) { setTimeout(finish, reduce ? 0 : 240); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  })();

  /* ======================================================================
     CURSOR
     ====================================================================== */
  var hero = $('#top');
  hero.setAttribute('data-cursor', fine ? 'Paint' : '');
  if (!fine) { var hintTxt = $('.hint-txt'); if (hintTxt) hintTxt.textContent = 'Tap or swipe across her face'; }
  hero.addEventListener('lapis:painted', function () { $('#heroHint').classList.add('is-gone'); });

  (function cursor() {
    if (!fine || reduce) return;
    var el = $('#cursor'), label = $('#cursorLabel');
    body.classList.add('has-cursor');
    var x = vw / 2, y = vh / 2, tx = x, ty = y, raf = 0;
    function loop() {
      x += (tx - x) * 0.24;
      y += (ty - y) * 0.24;
      el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.2 ? requestAnimationFrame(loop) : 0;
    }
    addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX; ty = e.clientY;
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    document.addEventListener('pointerover', function (e) {
      var t = e.target;
      var link = t.closest && t.closest('a, button, input, label');
      var lab = t.closest && t.closest('[data-cursor]');
      el.classList.toggle('is-link', !!link);
      var text = !link && lab ? lab.getAttribute('data-cursor') : '';
      if (text) label.textContent = text;
      el.classList.toggle('has-label', !!text);
    });
    document.addEventListener('pointerleave', function () { el.style.opacity = '0'; });
    document.addEventListener('pointerenter', function () { el.style.opacity = ''; });
  })();

  /* ======================================================================
     NAV: colour follows the section beneath it; the lipstick twists up with progress
     ====================================================================== */
  var nav = $('#nav'), menuBtn = $('#menuBtn');
  var themed = $$('main > section[data-theme], footer[data-theme]');
  var navLinks = $$('.nav-links a');
  var BULLET = { top: '#b3121f', manifesto: '#b97862', shop: '#cf7586', lookbook: '#6e2433', ritual: '#a94a32', atelier: '#e0503c' };
  var tryonColour = '#b3121f', hoverColour = null, currentSection = null, lastY = scrollY;
  document.addEventListener('lapis:shade', function (e) { tryonColour = e.detail.color; setBullet(); });

  function setBullet() {
    var id = currentSection ? currentSection.id : 'top';
    var c = hoverColour || (id === 'tryon' ? tryonColour : (BULLET[id] || '#2b3df5'));
    menuBtn.style.setProperty('--bullet', c);
  }
  function navUpdate() {
    var y = 36, found = null;
    for (var i = 0; i < themed.length; i++) {
      var r = themed[i].getBoundingClientRect();
      if (r.top <= y && r.bottom > y) { found = themed[i]; break; }
    }
    if (found && found !== currentSection) {
      currentSection = found;
      nav.setAttribute('data-on', found.getAttribute('data-theme'));
      navLinks.forEach(function (a) { a.classList.toggle('is-current', a.getAttribute('href') === '#' + found.id); });
      setBullet();
    }
    // reading down: the logo and links step aside, the lipstick stays as a floating pill
    var y = scrollY;
    if (y > 160 && y > lastY + 4) body.classList.add('nav-compact');
    else if (y < 160 || y < lastY - 6) body.classList.remove('nav-compact');
    if (Math.abs(y - lastY) > 4) lastY = y;
    var max = document.documentElement.scrollHeight - vh;
    var p = max > 0 ? clamp(scrollY / max) : 0;
    menuBtn.style.setProperty('--ls-x', (52 - 48 * p).toFixed(2) + 'px');
  }

  /* ======================================================================
     MENU: a brush paints the screen ultramarine, then the links rise
     ====================================================================== */
  var menu = $('#menu'), menuImg = $('#menuImg'), menuCap = $('#menuCap');
  var menuLinks = $$('.menu-links a');
  var mainEl = $('#main'), footerEl = $('.footer');
  var menuOpen = false, preloaded = false;
  menuLinks.forEach(function (a, i) { a.style.setProperty('--i', i); });

  function setInert(els, on) { els.forEach(function (el) { if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert'); }); }
  function toggleMenu(open) {
    if (open === menuOpen) return;
    menuOpen = open;
    menu.classList.toggle('is-open', open);
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    setInert([menu], !open);
    setInert([mainEl, footerEl], open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    body.classList.toggle('menu-open', open);
    body.classList.toggle('is-locked', open);
    if (open) {
      if (!preloaded) { preloaded = true; menuLinks.forEach(function (a) { new Image().src = a.dataset.img; }); }
      setTimeout(function () { if (menuOpen) menuLinks[0].focus({ preventScroll: true }); }, reduce ? 0 : 900);
    } else if (menu.contains(document.activeElement)) menuBtn.focus({ preventScroll: true });
  }
  menuBtn.addEventListener('click', function () { toggleMenu(!menuOpen); });

  var previewFor = menuLinks[0];
  function preview(a) {
    if (a === previewFor) return;
    previewFor = a;
    var swap = function () {
      menuImg.src = a.dataset.img;
      menuCap.textContent = a.querySelector('.ml-sub').textContent;
    };
    if (reduce || !menuImg.animate) return swap();
    menuImg.getAnimations().forEach(function (an) { an.cancel(); });
    menuImg.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 260, easing: 'cubic-bezier(.7,0,.84,0)', fill: 'forwards' }).onfinish = function () {
      if (previewFor !== a) return;
      swap();
      menuImg.animate([{ clipPath: 'inset(100% 0 0 0)', transform: 'scale(1.08)' }, { clipPath: 'inset(0 0 0 0)', transform: 'scale(1)' }], { duration: 700, easing: EASE, fill: 'forwards' });
    };
  }
  menuLinks.forEach(function (a) {
    a.addEventListener('pointerenter', function () { preview(a); });
    a.addEventListener('focus', function () { preview(a); });
    a.addEventListener('click', function (e) {
      var target = $(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      toggleMenu(false);
      setTimeout(function () { target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }, reduce ? 0 : 450);
    });
  });

  /* ======================================================================
     MANIFESTO: the sentence fills in as you read it
     ====================================================================== */
  var mf = $('#mfText'), units = [], lit = -1;
  (function split(node) {
    [].slice.call(node.childNodes).forEach(function (child) {
      if (child.nodeType === 3) {
        var frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          var s = document.createElement('span');
          s.className = 'w';
          s.textContent = part;
          frag.appendChild(s);
          units.push(s);
        });
        node.replaceChild(frag, child);
      } else if (child.nodeType === 1 && child.classList.contains('mf-img')) units.push(child);
      else if (child.nodeType === 1) split(child);
    });
  })(mf);
  function mfUpdate() {
    var r = mf.getBoundingClientRect();
    if (r.bottom < -200 || r.top > vh + 200) return;
    var p = reduce ? 1 : clamp((vh * 0.88 - r.top) / (r.height + vh * 0.3));
    var n = Math.round(p * units.length);
    if (n === lit) return;
    lit = n;
    for (var i = 0; i < units.length; i++) units[i].classList.toggle('is-on', i < n);
  }

  // stat counters
  function countUp(el) {
    var to = +el.dataset.count, t0 = performance.now(), dur = reduce ? 0 : 1600;
    (function f(now) {
      var k = dur ? clamp((now - t0) / dur) : 1;
      el.textContent = Math.round(to * easeOut(k));
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }

  /* ======================================================================
     SHOP: an index; the product photo follows the cursor, rows wipe in their shade
     ====================================================================== */
  var rows = $$('.prow');
  function lum(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    return [0, 2, 4].map(function (i) {
      var c = parseInt(h.substr(i, 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }).reduce(function (a, c, i) { return a + c * [0.2126, 0.7152, 0.0722][i]; }, 0);
  }
  var L_INK = lum('#0d0c0f'), L_BONE = lum('#ece6dc');
  rows.forEach(function (r) {
    var c = r.style.getPropertyValue('--c').trim(), L = lum(c);
    var vsInk = (L + 0.05) / (L_INK + 0.05), vsBone = (L_BONE + 0.05) / (L + 0.05);
    r.style.setProperty('--on', vsInk > vsBone ? '#0d0c0f' : '#ece6dc');
    r.addEventListener('pointerenter', function () { hoverColour = c; setBullet(); });
    r.addEventListener('pointerleave', function () { hoverColour = null; setBullet(); });
  });

  $$('.filters button').forEach(function (b, _, all) {
    b.addEventListener('click', function () {
      all.forEach(function (o) { o.classList.toggle('is-on', o === b); o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      var f = b.dataset.f, k = 0;
      rows.forEach(function (r) {
        var show = f === 'all' || r.dataset.cat === f;
        r.classList.toggle('is-hidden', !show);
        if (show && !reduce && r.animate) r.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 650, delay: k++ * 60, easing: EASE, fill: 'backwards' });
      });
    });
  });

  (function floater() {
    if (!fine) return;
    var pf = $('#pfloat'), pfImg = $('#pfloatImg'), list = $('#plist');
    var x = 0, y = 0, fx = 0, fy = 0, rot = 0, raf = 0, active = false, W = 300, H = 375;
    rows.forEach(function (r) { new Image().src = r.dataset.img; });
    function loop() {
      fx += (x - fx) * (reduce ? 1 : 0.13);
      fy += (y - fy) * (reduce ? 1 : 0.13);
      var vx = x - fx;
      rot += (clamp(vx * 0.05, -9, 9) - rot) * 0.2;
      var side = x > vw - W - 80 ? -W - 48 : 48;
      pf.style.transform = 'translate3d(' + (fx + side).toFixed(1) + 'px,' + (fy - H / 2).toFixed(1) + 'px,0) rotate(' + rot.toFixed(2) + 'deg)';
      raf = active || Math.abs(x - fx) > 0.3 ? requestAnimationFrame(loop) : 0;
    }
    list.addEventListener('pointermove', function (e) {
      x = e.clientX; y = e.clientY;
      if (!active) { fx = x; fy = y; }
      active = true;
      if (!raf) raf = requestAnimationFrame(loop);
    });
    rows.forEach(function (r) {
      r.addEventListener('pointerenter', function (e) {
        x = e.clientX; y = e.clientY;
        if (!active) { fx = x; fy = y; }
        active = true;
        if (!raf) raf = requestAnimationFrame(loop);
        if (pfImg.getAttribute('src') !== r.dataset.img) {
          pfImg.src = r.dataset.img;
          if (pfImg.animate && !reduce) pfImg.animate([{ transform: 'scale(1.25)', filter: 'grayscale(1)' }, { transform: 'scale(1)', filter: 'grayscale(0)' }], { duration: 800, easing: EASE });
        }
        pf.classList.add('is-on');
      });
    });
    list.addEventListener('pointerleave', function () { pf.classList.remove('is-on'); active = false; });
  })();

  /* ======================================================================
     LOOKBOOK: vertical scroll drives a horizontal film; looks turn to colour at centre
     ====================================================================== */
  var lb = $('#lookbook'), track = $('#lbTrack'), figs = $$('.lb-fig'), lbBar = $('#lbBar'), lbNow = $('#lbNow');
  var lbDist = 0, figGeo = [], lbIndex = -1;
  function lbMeasure() {
    track.style.transform = 'none';
    lbDist = Math.max(0, track.offsetWidth - vw);
    lb.style.height = (lbDist + vh) + 'px';
    figGeo = figs.map(function (f) { return { c: f.offsetLeft + f.offsetWidth / 2, w: f.offsetWidth, img: $('img', f) }; });
  }
  function lbUpdate() {
    var r = lb.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    var p = lbDist ? clamp(-r.top / lbDist) : 0, shift = p * lbDist;
    track.style.transform = 'translate3d(' + (-shift).toFixed(1) + 'px,0,0)';
    lbBar.style.setProperty('--lbp', p.toFixed(4));
    var best = 0, bestD = 1e9;
    for (var i = 0; i < figGeo.length; i++) {
      var g = figGeo[i], d = (g.c - shift - vw / 2) / vw, ad = Math.abs(d);
      if (ad < bestD) { bestD = ad; best = i; }
      if (ad > 1.2) continue;
      g.img.style.setProperty('--px', (clamp(-d, -1, 1) * g.w * 0.08).toFixed(1) + 'px');
      g.img.style.setProperty('--g', smooth(0.07, 0.36, ad).toFixed(3));
    }
    if (best !== lbIndex) { lbIndex = best; lbNow.textContent = String(best + 1).padStart(2, '0'); }
  }

  /* ======================================================================
     RITUAL: a small oval frame opens until the photograph is the screen
     ====================================================================== */
  var rt = $('#ritual'), rtFrame = $('#rtFrame'), rtSteps = $('#rtSteps'), rtTitle = $('#rtTitle');
  function rtUpdate() {
    var r = rt.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    var p = clamp(-r.top / Math.max(r.height - vh, 1));
    var k = easeIO(clamp(p / 0.62)), m = mobileMQ.matches;
    rtFrame.style.setProperty('--iy', ((m ? 0.27 : 0.25) * vh * (1 - k)).toFixed(1) + 'px');
    rtFrame.style.setProperty('--ix', ((m ? 0.13 : 0.35) * vw * (1 - k)).toFixed(1) + 'px');
    rtFrame.style.setProperty('--ir', (m ? 200 : 400) * (1 - k) + 'px');
    rtFrame.style.setProperty('--is', (1.28 - 0.28 * k).toFixed(4));
    rtFrame.style.setProperty('--g', (1 - smooth(0.25, 0.7, p)).toFixed(3));
    rtFrame.style.setProperty('--shade', smooth(0.55, 0.8, p).toFixed(3));
    rtTitle.style.setProperty('--ts', (1.1 - 0.22 * k).toFixed(4));
    rtSteps.classList.toggle('is-on', p > 0.68);
  }

  /* ======================================================================
     SCROLL LOOP
     ====================================================================== */
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      navUpdate();
      mfUpdate();
      lbUpdate();
      rtUpdate();
    });
  }
  function measure() {
    var w = innerWidth, h = innerHeight;
    // ignore mobile URL-bar jitter: only re-measure for real size changes
    if (w !== vw || Math.abs(h - vh) > 120 || !lbDist) { vw = w; vh = h; lbMeasure(); }
    onScroll();
  }
  addEventListener('scroll', onScroll, { passive: true });
  var rz = 0;
  addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(measure, 100); });
  lbMeasure();
  onScroll();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lbMeasure(); onScroll(); });
  addEventListener('load', function () { lbMeasure(); onScroll(); });

  /* ---------- one-shot reveals ---------- */
  if ('IntersectionObserver' in window) {
    var once = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        once.unobserve(en.target);
        if (en.target.hasAttribute('data-count')) countUp(en.target);
        else en.target.classList.add('is-in');
      });
    }, { threshold: 0.5 });
    $$('[data-count]').forEach(function (el) { once.observe(el); });
    once.observe($('.ft-sign'));
  } else {
    $$('[data-count]').forEach(function (el) { el.textContent = el.dataset.count; });
    $('.ft-sign').classList.add('is-in');
  }

  /* ======================================================================
     ATELIER
     ====================================================================== */
  var atForm = $('#atForm'), atEmail = $('#atEmail'), atMsg = $('#atMsg');
  atForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = atEmail.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
      atEmail.setAttribute('aria-invalid', 'true');
      atMsg.textContent = v ? 'That email looks unfinished.' : 'Add your email to join.';
      atEmail.focus();
      return;
    }
    atEmail.removeAttribute('aria-invalid');
    atMsg.textContent = 'You are in. The next shade reaches you first.';
    atForm.reset();
  });

  /* ======================================================================
     BAG
     ====================================================================== */
  var KEY = 'lapis-bag', FREE = 60;
  var bagEl = $('#bag'), bagBtn = $('#bagBtn'), bagCount = $('#bagCount'), bagList = $('#bagList'), bagEmpty = $('#bagEmpty'),
    bagTotal = $('#bagTotal'), bagShip = $('#bagShip'), toastEl = $('#toast');
  var items = [];
  try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { items = []; }
  if (!Array.isArray(items)) items = [];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) { /* private mode */ } }
  function money(n) { return '$' + (Math.round(n * 100) / 100).toString(); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function render() {
    var count = 0, total = 0;
    bagList.textContent = '';
    items.forEach(function (it, idx) {
      count += it.qty;
      total += it.qty * it.price;
      var li = el('li', 'bag-item');
      var sw = el('span', 'bag-sw');
      sw.style.setProperty('--c', it.color || '#2b3df5');
      var info = el('div');
      info.appendChild(el('h5', null, it.name));
      info.appendChild(el('small', null, (it.shade ? it.shade + ' · ' : '') + money(it.price)));
      var q = el('div', 'bag-qty');
      var minus = el('button', null, '−'), plus = el('button', null, '+');
      minus.type = plus.type = 'button';
      minus.setAttribute('aria-label', 'One less ' + it.name);
      plus.setAttribute('aria-label', 'One more ' + it.name);
      minus.addEventListener('click', function () { it.qty--; if (it.qty <= 0) items.splice(idx, 1); save(); render(); });
      plus.addEventListener('click', function () { it.qty++; save(); render(); });
      q.appendChild(minus);
      q.appendChild(el('span', null, String(it.qty)));
      q.appendChild(plus);
      li.appendChild(sw); li.appendChild(info); li.appendChild(q);
      bagList.appendChild(li);
    });
    bagCount.textContent = count;
    bagBtn.setAttribute('aria-label', 'Open bag, ' + count + (count === 1 ? ' item' : ' items'));
    bagTotal.textContent = money(total);
    bagEmpty.hidden = items.length > 0;
    bagShip.textContent = '';
    if (total >= FREE) bagShip.appendChild(el('b', null, 'Free shipping unlocked.'));
    else { bagShip.appendChild(document.createTextNode('You are ')); bagShip.appendChild(el('b', null, money(FREE - total))); bagShip.appendChild(document.createTextNode(' away from free shipping.')); }
  }

  var bagOpen = false, lastFocus = null;
  function toggleBag(open) {
    if (open === bagOpen) return;
    bagOpen = open;
    if (open && menuOpen) toggleMenu(false);
    bagEl.classList.toggle('is-open', open);
    bagEl.setAttribute('aria-hidden', open ? 'false' : 'true');
    setInert([bagEl], !open);
    setInert([mainEl, footerEl, nav], open);
    body.classList.toggle('is-locked', open);
    if (open) { lastFocus = document.activeElement; setTimeout(function () { $('.bag-close').focus({ preventScroll: true }); }, 60); }
    else if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  bagBtn.addEventListener('click', function () { toggleBag(true); });
  $$('[data-close]', bagEl).forEach(function (b) { b.addEventListener('click', function () { toggleBag(false); }); });
  $('#checkout').addEventListener('click', function () { toast('This is a concept store, so checkout is switched off.', '#2b3df5'); });

  var toastT = 0;
  function toast(text, colour) {
    toastEl.textContent = '';
    var dot = el('i');
    dot.style.setProperty('--c', colour || '#2b3df5');
    toastEl.appendChild(dot);
    toastEl.appendChild(document.createTextNode(text));
    toastEl.classList.add('is-on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2800);
  }

  function fly(from, colour) {
    if (reduce || !document.body.animate) return Promise.resolve();
    var a = from.getBoundingClientRect(), b = bagCount.getBoundingClientRect();
    var x0 = a.left + a.width / 2 - 11, y0 = a.top + a.height / 2 - 11, x1 = b.left + b.width / 2 - 11, y1 = b.top + b.height / 2 - 11;
    var mx = (x0 + x1) / 2, my = Math.min(y0, y1) - Math.max(120, Math.abs(x1 - x0) * 0.25);
    var dot = el('span', 'fly');
    dot.style.background = colour;
    body.appendChild(dot);
    var an = dot.animate([
      { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(.6)' },
      { transform: 'translate(' + mx + 'px,' + my + 'px) scale(1.5)', offset: 0.45 },
      { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.5)' }
    ], { duration: 820, easing: 'cubic-bezier(.45,0,.2,1)' });
    return an.finished.then(function () { dot.remove(); }, function () { dot.remove(); });
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.add-to-bag');
    if (!btn) return;
    var d = btn.dataset, key = d.id + '|' + (d.shade || '');
    var found = items.filter(function (it) { return it.key === key; })[0];
    if (found) found.qty++;
    else items.push({ key: key, id: d.id, name: d.name, shade: d.shade || '', color: d.color || '#2b3df5', price: +d.price, qty: 1 });
    save();
    fly(btn, d.color || '#2b3df5').then(function () {
      render();
      bagCount.classList.add('is-bump');
      setTimeout(function () { bagCount.classList.remove('is-bump'); }, 380);
    });
    toast('Added ' + d.name + (d.shade ? ' in ' + d.shade : '') + '.', d.color);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (bagOpen) toggleBag(false);
    else if (menuOpen) toggleMenu(false);
  });

  render();
  $('#year').textContent = new Date().getFullYear();
})();
