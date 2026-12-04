/* PEARL: page choreography.
   Loader, pearl cursor, magnetic buttons, scroll reveals, hero parallax, the collection
   slider, the look cards and viewer, booking, shop, bag, search and the newsletter. */
(function () {
  'use strict';

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return Math.min(Math.max(v, a), b); }

  var body = document.body;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(pointer: fine)').matches;

  /* ---------------- data ---------------- */
  var PRODUCTS = {
    foundation: { name: 'Second-Skin Foundation', note: '40 shades · pearl-light finish', price: 48, img: 'assets/img/p-foundation.webp' },
    lipstick: { name: 'Velvet Lip Colour', note: 'Rosewood · 12-hour cream', price: 32, img: 'assets/img/p-lipstick.webp' },
    compact: { name: 'Pearl Glow Compact', note: 'Pressed powder · mirror case', price: 44, img: 'assets/img/p-compact.webp' },
    brushes: { name: "The Artist's Brush Set", note: 'Three brushes · gold ferrules', price: 68, img: 'assets/img/p-brushes.webp' },
    palette: { name: 'Bronze Muse Palette', note: 'Six shades · matte and shimmer', price: 52, img: 'assets/img/p-palette.webp' },
    powder: { name: 'Silk Setting Powder', note: 'Loose · translucent glow', price: 38, img: 'assets/img/p-powder.webp' }
  };
  var LOOKS = [
    {
      title: 'Golden Hour', img: 'assets/img/look-1.webp', service: 'Signature Glam',
      alt: 'Golden Hour look: bronze eyelids, glowing skin and a glossy nude lip',
      text: 'Warm bronze on the lids, skin that catches the light and a lip like wet silk. Made for sunset dinners.',
      steps: ['Second-Skin Foundation, pressed in with fingertips', 'Bronze Muse Palette: shade 4 on the lid, shade 6 in the crease', 'Pearl Glow Compact on the high points', 'Velvet Lip Colour, topped with clear gloss']
    },
    {
      title: 'Ruby Night', img: 'assets/img/look-2.webp', service: 'Signature Glam',
      alt: 'Ruby Night look: smoked copper eyes and a deep red lip',
      text: 'Smoked copper eyes and a deep, velvet red. Bold enough for the evening, soft enough to last until morning.',
      steps: ['Full-coverage base, set with Silk Setting Powder', 'Copper shade smoked out with the Artist’s blending brush', 'Lashes, two coats, curled', 'Lip lined, filled and blotted twice for a velvet finish']
    },
    {
      title: 'Bridal Pearl', img: 'assets/img/look-3.webp', service: 'Bridal Pearl',
      alt: 'Bridal Pearl look: soft glowing skin, champagne eyes and a pearl crown',
      text: 'Soft glow, champagne lids and a pearl crown. Timeless in photographs, comfortable for a twelve-hour day.',
      steps: ['Skin prep and a hydrating primer', 'Sheer foundation, concealer only where needed', 'Champagne shimmer on the lid, pressed with a fingertip', 'Rose lip stain and a mist of setting spray']
    }
  ];
  var TIMES = ['10:00', '11:30', '13:00', '14:30', '16:00', '17:30', '19:00'];

  /* ---------------- toast ---------------- */
  var toastEl = $('#toast'), toastTimer = 0;
  function toast(msg) {
    toastEl.innerHTML = '<i aria-hidden="true"></i><span></span>';
    toastEl.lastChild.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2600);
  }

  /* ================= LOADER ================= */
  (function () {
    var fill = $('#loaderFill'), bead = $('#loaderBead'), num = $('#loaderNum'), core = $('.loader-core');
    var start = performance.now();
    var minTime = reduced ? 300 : 1700;
    var target = 0.1, shown = 0, done = false;
    var waits = [];
    var heroImg = $('.hero-media img');
    if (heroImg && !heroImg.complete) waits.push(new Promise(function (r) { heroImg.addEventListener('load', r); heroImg.addEventListener('error', r); }));
    if (document.fonts && document.fonts.ready) waits.push(document.fonts.ready);
    var total = waits.length, got = 0;
    waits.forEach(function (w) { w.then(function () { got++; target = 0.1 + 0.9 * got / total; }); });
    if (!total) target = 1;
    setTimeout(function () { target = 1; }, 3000);

    function tick(now) {
      var timeShare = clamp((now - start) / minTime, 0, 1);
      var goal = Math.min(target, 0.15 + 0.85 * timeShare);
      shown += (goal - shown) * 0.14;
      if (goal >= 1 && shown > 0.995) shown = 1;
      var pct = Math.round(shown * 100);
      core.style.setProperty('--p', pct + '%');
      num.textContent = pct;
      if (shown >= 1 && !done) { done = true; setTimeout(open, reduced ? 0 : 220); return; }
      requestAnimationFrame(tick);
    }
    function open() {
      body.classList.add('is-ready');
      document.dispatchEvent(new CustomEvent('pearl:ready'));
      setTimeout(function () { body.classList.add('is-done'); }, 1500);
      setTimeout(function () { body.classList.add('is-live'); }, 2600);
    }
    requestAnimationFrame(tick);
  })();

  /* ================= CURSOR ================= */
  if (fine && !reduced) (function () {
    var el = $('#cursor'), label = $('#cursorLabel');
    body.classList.add('has-cursor');
    var x = -100, y = -100, cx = -100, cy = -100;
    addEventListener('pointermove', function (e) { x = e.clientX; y = e.clientY; }, { passive: true });
    document.addEventListener('pointerleave', function () { el.classList.add('is-hidden'); });
    document.addEventListener('pointerenter', function () { el.classList.remove('is-hidden'); });
    document.addEventListener('pointerover', function (e) {
      if (e.target.closest('.pnav')) { el.classList.add('is-hidden'); return; }
      el.classList.remove('is-hidden');
      var t = e.target.closest('[data-cursor]');
      var link = e.target.closest('a, button, input, label, [role="button"]');
      el.classList.toggle('is-link', !!link && !t);
      if (t) { label.textContent = t.getAttribute('data-cursor'); el.classList.add('has-label'); }
      else el.classList.remove('has-label');
    });
    (function loop() {
      cx += (x - cx) * 0.22; cy += (y - cy) * 0.22;
      el.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      requestAnimationFrame(loop);
    })();
  })();
  $$('.look').forEach(function (l) { l.setAttribute('data-cursor', 'View look'); });
  var stageEl = $('#collStage');
  if (stageEl) stageEl.setAttribute('data-cursor', 'Next');

  /* ================= MAGNETIC ================= */
  if (fine && !reduced) $$('.magnetic').forEach(function (el) {
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.28).toFixed(1) + 'px');
      el.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.38).toFixed(1) + 'px');
    });
    el.addEventListener('pointerleave', function () { el.style.setProperty('--mx', '0px'); el.style.setProperty('--my', '0px'); });
  });

  /* ================= REVEALS ================= */
  $$('[data-split]').forEach(function (el) {
    var lines = el.innerHTML.split(/<br\s*\/?>/i);
    el.innerHTML = lines.map(function (l, i) {
      return '<span class="sl"><span class="sw" style="transition-delay:' + (i * 0.12).toFixed(2) + 's">' + l.trim() + '</span></span>';
    }).join('');
  });
  var revealTargets = $$('[data-reveal], [data-split], #aboutMedia');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.01 });
    revealTargets.forEach(function (el, i) {
      // stagger siblings that arrive together
      var sibs = el.parentNode ? [].indexOf.call(el.parentNode.children, el) : 0;
      if (el.hasAttribute('data-reveal')) el.style.transitionDelay = Math.min(sibs, 4) * 0.08 + 's';
      io.observe(el);
    });
  } else revealTargets.forEach(function (el) { el.classList.add('is-in'); });

  /* ================= SCROLL STATE + PARALLAX ================= */
  var heroCopy = $('.hero-copy'), studioImg = $('.studio-media img'), studio = $('#studio');
  var scrollQueued = false;
  function onScroll() {
    scrollQueued = false;
    var y = scrollY;
    body.classList.toggle('is-scrolled', y > 20);
    if (reduced) return;
    if (heroCopy && y < innerHeight * 1.2 && innerWidth > 900) {
      heroCopy.style.translate = '0 ' + (y * 0.28).toFixed(1) + 'px';
      heroCopy.style.opacity = clamp(1 - y / (innerHeight * 0.75), 0, 1).toFixed(3);
    }
    if (studioImg) {
      var r = studio.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) studioImg.style.setProperty('--py', ((r.top + r.height / 2 - innerHeight / 2) * -0.12).toFixed(1) + 'px');
    }
  }
  addEventListener('scroll', function () { if (!scrollQueued) { scrollQueued = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // hero: the photo and the letters of PEARL lean with the cursor, the pearl sheen slides across them
  (function () {
    var hero = $('#home'), img = $('.hero-media img'), letters = $$('.ht-l');
    if (!hero || reduced || !fine) return;
    var tx = 0, ty = 0, cx = 0, cy = 0, run = false;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
      if (!run) { run = true; requestAnimationFrame(loop); }
    });
    hero.addEventListener('pointerleave', function () { tx = 0; ty = 0; });
    function loop() {
      cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
      img.style.setProperty('--hx', (cx * -26).toFixed(2) + 'px');
      img.style.setProperty('--hy', (cy * -18).toFixed(2) + 'px');
      if (body.classList.contains('is-live')) letters.forEach(function (l, i) {
        var d = (i - 2) / 2;
        l.style.setProperty('--lx', (cx * (14 + i * 5)).toFixed(2) + 'px');
        l.style.setProperty('--ly', (cy * (10 + Math.abs(d) * 10) + Math.sin(cx * 6 + i) * cx * 6).toFixed(2) + 'px');
        l.style.setProperty('--lr', (cx * d * 4).toFixed(2) + 'deg');
        l.style.setProperty('--sx', (cx * -60).toFixed(1) + '%');
      });
      if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.0005) requestAnimationFrame(loop); else run = false;
    }
  })();

  /* ================= COLLECTIONS SLIDER ================= */
  (function () {
    var slides = $$('.coll-slide'), frame = $('#collFrame'), img = frame && $('img', frame);
    var stage = $('#collStage'), now = $('#collNow'), ring = $('.coll-ring'), section = $('#collections');
    if (!slides.length || !img) return;
    var DUR = 6000, idx = 0, timer = 0, paused = false, visible = false, startedAt = 0, left = DUR;

    function camera(i) {
      var f = slides[i].getAttribute('data-focus').split(',').map(Number);
      var s = f[2], lim = (1 - 1 / s) / 2 * 100;
      img.style.setProperty('--s', s);
      img.style.setProperty('--tx', clamp((0.5 - f[0]) * 100, -lim, lim).toFixed(2) + '%');
      img.style.setProperty('--ty', clamp((0.5 - f[1]) * 100, -lim, lim).toFixed(2) + '%');
    }
    function go(n, user) {
      var prev = idx;
      idx = (n + slides.length) % slides.length;
      if (idx === prev) return;
      slides[prev].classList.remove('is-on');
      slides[prev].classList.add('is-out');
      slides[prev].setAttribute('aria-hidden', 'true');
      setTimeout(function () { slides[prev].classList.remove('is-out'); }, 700);
      slides[idx].classList.add('is-on');
      slides[idx].removeAttribute('aria-hidden');
      now.textContent = idx + 1;
      camera(idx);
      frame.classList.remove('is-moving'); void frame.offsetWidth; frame.classList.add('is-moving');
      setTimeout(function () { frame.classList.remove('is-moving'); }, 1700);
      restart(user ? DUR + 2000 : DUR);
    }
    function restart(d) {
      clearTimeout(timer);
      left = d;
      ring.style.setProperty('--dur', (d / 1000) + 's');
      ring.classList.remove('is-run', 'is-paused'); void ring.offsetWidth;
      if (reduced) return;
      ring.classList.add('is-run');
      startedAt = performance.now();
      if (!paused && visible) timer = setTimeout(function () { go(idx + 1); }, d);
      else ring.classList.add('is-paused');
    }
    function pause(v) {
      if (reduced || paused === v) return;
      paused = v;
      if (v) {
        clearTimeout(timer);
        left -= performance.now() - startedAt;
        ring.classList.add('is-paused');
      } else if (visible) {
        ring.classList.remove('is-paused');
        startedAt = performance.now();
        timer = setTimeout(function () { go(idx + 1); }, Math.max(300, left));
      }
    }
    $('#collPrev').addEventListener('click', function () { go(idx - 1, true); });
    $('#collNext').addEventListener('click', function () { go(idx + 1, true); });
    section.addEventListener('pointerenter', function () { pause(true); });
    section.addEventListener('pointerleave', function () { pause(false); });
    section.addEventListener('focusin', function () { pause(true); });
    section.addEventListener('focusout', function () { pause(false); });

    // tap to advance, swipe either way, tilt toward the cursor
    var sx = 0, sy = 0, swiped = false;
    stage.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; swiped = false; });
    stage.addEventListener('pointerup', function (e) {
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { swiped = true; go(idx + (dx < 0 ? 1 : -1), true); }
    });
    stage.addEventListener('click', function () { if (!swiped) go(idx + 1, true); });
    if (fine && !reduced) {
      stage.addEventListener('pointermove', function (e) {
        var r = stage.getBoundingClientRect();
        frame.style.setProperty('--ry', (((e.clientX - r.left) / r.width - 0.5) * 7).toFixed(2) + 'deg');
        frame.style.setProperty('--rx', (((e.clientY - r.top) / r.height - 0.5) * -6).toFixed(2) + 'deg');
      });
      stage.addEventListener('pointerleave', function () { frame.style.setProperty('--ry', '0deg'); frame.style.setProperty('--rx', '0deg'); });
    }
    section.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1, true); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1, true); }
    });
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) {
      visible = en[0].isIntersecting;
      if (visible) restart(DUR); else { clearTimeout(timer); ring.classList.add('is-paused'); }
    }, { threshold: 0.35 }).observe(section);
    camera(0);
  })();

  /* ================= OVERLAYS ================= */
  var openStack = [];
  var backdrop = [$('#main'), $('#nav'), $('.footer'), $('#mnav')];
  function openLayer(el, focusEl) {
    if (!el || el.classList.contains('is-open')) return;
    el._return = document.activeElement;
    el.classList.add('is-open');
    el.removeAttribute('inert');
    el.setAttribute('aria-hidden', 'false');
    openStack.forEach(function (o) { o.setAttribute('inert', ''); });
    openStack.push(el);
    body.classList.add('is-locked');
    backdrop.forEach(function (b) { if (b) b.setAttribute('inert', ''); });
    setTimeout(function () {
      var f = focusEl || $('.icon-btn[data-close]', el) || $('input, button', el);
      if (f) f.focus({ preventScroll: true });
    }, 60);
  }
  function closeLayer(el) {
    if (!el || !el.classList.contains('is-open')) return;
    el.classList.remove('is-open');
    el.setAttribute('inert', '');
    el.setAttribute('aria-hidden', 'true');
    openStack = openStack.filter(function (o) { return o !== el; });
    var top = openStack[openStack.length - 1];
    if (top) top.removeAttribute('inert');
    else {
      body.classList.remove('is-locked');
      backdrop.forEach(function (b) { if (b) b.removeAttribute('inert'); });
    }
    if (el._return && el._return.focus && document.contains(el._return)) el._return.focus({ preventScroll: true });
  }
  function swapTo(from, to, focusEl) {
    closeLayer(from);
    openLayer(to, focusEl);
  }
  $$('.panel, .modal').forEach(function (el) {
    el.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeLayer(el); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && openStack.length) { closeLayer(openStack[openStack.length - 1]); return; }
    var typing = /input|textarea|select/i.test(document.activeElement.tagName);
    if (e.key === '/' && !typing && !openStack.length) { e.preventDefault(); openSearch(); }
  });

  /* ================= SHOP + BAG ================= */
  var shop = $('#shop'), bag = $('#bag');
  var store = {};
  try { store = JSON.parse(localStorage.getItem('pearl-bag') || '{}') || {}; } catch (e) { store = {}; }
  function save() { try { localStorage.setItem('pearl-bag', JSON.stringify(store)); } catch (e) { /* private mode */ } }
  function count() { return Object.keys(store).reduce(function (n, k) { return n + store[k]; }, 0); }

  function renderBag() {
    var list = $('#bagList'), n = count(), total = 0;
    list.innerHTML = '';
    Object.keys(store).forEach(function (id) {
      var p = PRODUCTS[id];
      if (!p) return;
      total += p.price * store[id];
      var li = document.createElement('li');
      li.className = 'bag-item';
      li.innerHTML = '<img alt="" src="' + p.img + '" /><div><h5></h5><small></small></div>' +
        '<div class="qty"><button data-q="-1" aria-label="One less">−</button><span></span><button data-q="1" aria-label="One more">+</button></div>';
      $('h5', li).textContent = p.name;
      $('small', li).textContent = '$' + p.price + ' · ' + p.note;
      $('.qty span', li).textContent = store[id];
      $$('.qty button', li).forEach(function (b) {
        b.setAttribute('aria-label', (b.getAttribute('data-q') === '1' ? 'One more ' : 'One less ') + p.name);
        b.addEventListener('click', function () {
          store[id] += Number(b.getAttribute('data-q'));
          if (store[id] <= 0) delete store[id];
          save(); renderBag();
        });
      });
      list.appendChild(li);
    });
    $('#bagEmpty').hidden = n > 0;
    $('.bag-foot').hidden = n === 0;
    $('#bagTotal').textContent = '$' + total;
    $('#bagCount').textContent = n;
    $('#shopBagCount').textContent = n;
    $('#bagBtn').setAttribute('aria-label', 'Open bag, ' + n + (n === 1 ? ' item' : ' items'));
  }

  function fly(from, to, done) {
    if (reduced || !from || !to || !from.animate) { done(); return; }
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    var x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    var p = document.createElement('span');
    p.className = 'fly';
    body.appendChild(p);
    var mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 120;
    p.animate([
      { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(.4)' },
      { transform: 'translate(' + mx + 'px,' + my + 'px) scale(1.25)', offset: 0.5 },
      { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(.5)' }
    ], { duration: 820, easing: 'cubic-bezier(.45,0,.35,1)' }).onfinish = function () { p.remove(); done(); };
  }
  function bump(el) { el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); setTimeout(function () { el.classList.remove('is-bump'); }, 450); }

  function addToBag(id, btn) {
    if (!PRODUCTS[id]) return;
    store[id] = (store[id] || 0) + 1;
    save();
    var target = shop.classList.contains('is-open') ? $('#shopBag') : $('#bagBtn');
    fly(btn, target, function () {
      renderBag();
      bump($('#bagCount')); bump($('#shopBag'));
    });
    toast(PRODUCTS[id].name + ' added to your bag');
  }
  shop.addEventListener('click', function (e) {
    var b = e.target.closest('[data-add]');
    if (b) addToBag(b.getAttribute('data-add'), b);
  });
  $('#shopBag').addEventListener('click', function () { renderBag(); swapTo(shop, bag); });
  $('#bagBtn').addEventListener('click', function () { renderBag(); openLayer(bag); });
  $('#checkout').addEventListener('click', function () { toast('Checkout is a demo: nothing is charged'); });
  function openShop(flashId) {
    if (bag.classList.contains('is-open')) closeLayer(bag);
    openLayer(shop);
    if (flashId) {
      var row = $('.product[data-id="' + flashId + '"]', shop);
      if (row) setTimeout(function () {
        row.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
        row.classList.add('is-flash');
        setTimeout(function () { row.classList.remove('is-flash'); }, 1600);
      }, 500);
    }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-action="shop"]');
    if (!a) return;
    e.preventDefault();
    openShop();
  });
  renderBag();

  /* ================= LOOKS ================= */
  var lookview = $('#lookview'), lvIndex = 0;
  function showLook(i, swap) {
    lvIndex = (i + LOOKS.length) % LOOKS.length;
    var L = LOOKS[lvIndex];
    var media = $('.lv-media', lookview), img = $('#lvImg');
    function apply() {
      img.src = L.img; img.alt = L.alt;
      $('#lvNo').textContent = 'Look 0' + (lvIndex + 1) + ' / 03';
      $('#lvTitle').textContent = L.title;
      $('#lvText').textContent = L.text;
      var ol = $('#lvSteps');
      ol.innerHTML = '';
      L.steps.forEach(function (s) { var li = document.createElement('li'); li.textContent = s; ol.appendChild(li); });
      media.classList.remove('is-swap');
    }
    if (swap && !reduced) { media.classList.add('is-swap'); setTimeout(apply, 260); } else apply();
  }
  $$('[data-look]').forEach(function (b) {
    b.addEventListener('click', function () { showLook(Number(b.getAttribute('data-look'))); openLayer(lookview); });
  });
  $('#lvPrev').addEventListener('click', function () { showLook(lvIndex - 1, true); });
  $('#lvNext').addEventListener('click', function () { showLook(lvIndex + 1, true); });
  lookview.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') showLook(lvIndex + 1, true);
    if (e.key === 'ArrowLeft') showLook(lvIndex - 1, true);
  });
  $('#lvBook').addEventListener('click', function () { var s = LOOKS[lvIndex].service; closeLayer(lookview); openBooking(s); });

  // cards lean toward the cursor and a soft light follows it
  if (fine && !reduced) $$('.look').forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--try', ((x - 0.5) * 10).toFixed(2) + 'deg');
      c.style.setProperty('--trx', ((0.5 - y) * 8).toFixed(2) + 'deg');
      c.style.setProperty('--lx', (x * 100).toFixed(1) + '%');
      c.style.setProperty('--ly', (y * 100).toFixed(1) + '%');
    });
    c.addEventListener('pointerleave', function () { c.style.setProperty('--try', '0deg'); c.style.setProperty('--trx', '0deg'); });
  });

  /* ================= BOOKING ================= */
  var booking = $('#booking'), bkForm = $('#bkForm'), bkDone = $('#bkDone'), bkTimes = $('#bkTimes');
  var bkDate = $('#bkDate'), bkName = $('#bkName'), bkEmail = $('#bkEmail'), bkMsg = $('#bkMsg');
  var chosenTime = '';
  function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function renderTimes() {
    var seed = (bkDate.value || 'x').split('').reduce(function (a, c) { return a * 31 + c.charCodeAt(0) >>> 0; }, 7);
    bkTimes.innerHTML = '';
    TIMES.forEach(function (t, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.setAttribute('role', 'radio');
      var taken = ((seed >> i) & 7) === 0;
      b.disabled = taken;
      b.setAttribute('aria-checked', String(t === chosenTime && !taken));
      if (t === chosenTime && !taken) b.classList.add('is-on');
      b.tabIndex = -1;
      b.addEventListener('click', function () { pick(t); });
      bkTimes.appendChild(b);
    });
    if (!$('.is-on', bkTimes)) chosenTime = '';
    var focusable = $('.is-on', bkTimes) || $('button:not(:disabled)', bkTimes);
    if (focusable) focusable.tabIndex = 0;
  }
  function pick(t) {
    chosenTime = t;
    $$('button', bkTimes).forEach(function (b) {
      var on = b.textContent === t;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
      if (on) b.focus();
    });
  }
  bkTimes.addEventListener('keydown', function (e) {
    if (!/Arrow(Left|Right|Up|Down)/.test(e.key)) return;
    e.preventDefault();
    var opts = $$('button:not(:disabled)', bkTimes);
    var i = opts.indexOf(document.activeElement);
    var n = opts[(i + (/Right|Down/.test(e.key) ? 1 : -1) + opts.length) % opts.length];
    if (n) pick(n.textContent);
  });
  bkDate.addEventListener('change', renderTimes);

  function openBooking(service) {
    var today = new Date(), tomorrow = new Date(Date.now() + 864e5);
    bkDate.min = iso(today);
    if (!bkDate.value || bkDate.value < bkDate.min) bkDate.value = iso(tomorrow);
    if (service) $$('input[name="service"]', bkForm).forEach(function (r) { r.checked = r.value === service; });
    bkForm.hidden = false; bkDone.hidden = true; bkMsg.textContent = '';
    [bkName, bkEmail, bkDate].forEach(function (i) { i.removeAttribute('aria-invalid'); });
    renderTimes();
    openLayer(booking, $('input[name="service"]:checked', bkForm));
  }
  $$('[data-book]').forEach(function (b) { b.addEventListener('click', function () { openBooking(); }); });

  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  bkForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var problems = [];
    [[bkName, bkName.value.trim().length > 1, 'your name'], [bkEmail, EMAIL.test(bkEmail.value.trim()), 'a valid email'], [bkDate, !!bkDate.value && bkDate.value >= bkDate.min, 'a date from today on']].forEach(function (c) {
      c[0].setAttribute('aria-invalid', String(!c[1]));
      if (!c[1]) problems.push(c[2]);
    });
    if (!chosenTime) problems.push('a time');
    if (problems.length) {
      bkMsg.textContent = 'Please add ' + problems.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.';
      var bad = $('[aria-invalid="true"]', bkForm) || $('button:not(:disabled)', bkTimes);
      if (bad) bad.focus();
      return;
    }
    var service = $('input[name="service"]:checked', bkForm).value;
    var when = new Date(bkDate.value + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    $('#bkWho').textContent = bkName.value.trim().split(/\s+/)[0];
    $('#bkSummary').textContent = service + ' on ' + when + ' at ' + chosenTime + '. This is a demo, so nothing was sent; in a live studio, a confirmation would go to ' + bkEmail.value.trim() + '.';
    bkForm.hidden = true;
    bkDone.hidden = false;
    var pearl = $('.bk-pearl', bkDone);
    pearl.style.animation = 'none'; void pearl.offsetWidth; pearl.style.animation = '';
    $('[data-close]', bkDone).focus();
  });

  /* ================= SEARCH ================= */
  var search = $('#search'), sInput = $('#searchInput'), sResults = $('#searchResults');
  var INDEX = Object.keys(PRODUCTS).map(function (id) {
    var p = PRODUCTS[id];
    return { kind: 'Product', title: p.name, extra: p.note, img: p.img, run: function () { closeLayer(search); openShop(id); } };
  }).concat(LOOKS.map(function (L, i) {
    return { kind: 'Look', title: L.title, extra: L.text, img: L.img, run: function () { closeLayer(search); showLook(i); openLayer(lookview); } };
  })).concat([
    ['Collections', 'Luxury in every shade', '#collections', 'assets/img/collection.webp'],
    ['Makeup Studio', 'Find your perfect look', '#studio', 'assets/img/studio-model.webp'],
    ['Book a Session', 'Professional makeup with our artists', '#book', 'assets/img/powder-brush.webp'],
    ['About Pearl', 'Beauty redefined', '#about', 'assets/img/about-silhouette.webp']
  ].map(function (s) {
    return { kind: 'Page', title: s[0], extra: s[1], img: s[3], run: function () { closeLayer(search); var t = $(s[2]); if (t) t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); } };
  }));
  function renderSearch() {
    var q = sInput.value.trim().toLowerCase();
    var hits = INDEX.filter(function (it) { return !q || (it.title + ' ' + it.extra + ' ' + it.kind).toLowerCase().indexOf(q) > -1; });
    if (!q) hits = hits.slice(0, 6);
    sResults.innerHTML = '';
    if (!hits.length) { var p = document.createElement('p'); p.textContent = 'Nothing matches “' + sInput.value.trim() + '” yet. Try “lip” or “bridal”.'; sResults.appendChild(p); return; }
    hits.forEach(function (it) {
      var li = document.createElement('li');
      li.innerHTML = '<button type="button"><img alt="" /><b></b><small></small></button>';
      $('img', li).src = it.img;
      $('b', li).textContent = it.title;
      $('small', li).textContent = it.kind;
      $('button', li).addEventListener('click', it.run);
      sResults.appendChild(li);
    });
  }
  function openSearch() { sInput.value = ''; renderSearch(); openLayer(search, sInput); }
  $('#searchBtn').addEventListener('click', openSearch);
  sInput.addEventListener('input', renderSearch);
  sInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var f = $('button', sResults); if (f) f.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); var b = $('button', sResults); if (b) b.focus(); }
  });
  sResults.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    var bs = $$('button', sResults), i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowUp' && i <= 0) { sInput.focus(); return; }
    var n = bs[clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, bs.length - 1)];
    if (n) n.focus();
  });
  search.addEventListener('click', function (e) { if (e.target === search) closeLayer(search); });

  /* ================= ABOUT: OUR STORY ================= */
  var storyBtn = $('#storyBtn'), story = $('#story');
  storyBtn.addEventListener('click', function () {
    var open = !story.classList.contains('is-open');
    story.classList.toggle('is-open', open);
    storyBtn.setAttribute('aria-expanded', String(open));
    $('span', storyBtn).textContent = open ? 'Close Our Story' : 'Our Story';
  });

  /* ================= NEWSLETTER ================= */
  var newsForm = $('#newsForm'), newsEmail = $('#newsEmail'), newsMsg = $('#newsMsg');
  newsForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = newsEmail.value.trim();
    var field = $('.ft-field', newsForm);
    if (!EMAIL.test(v)) {
      newsMsg.textContent = 'Please enter a valid email address.';
      newsEmail.setAttribute('aria-invalid', 'true');
      field.classList.remove('is-shake'); void field.offsetWidth; field.classList.add('is-shake');
      newsEmail.focus();
      return;
    }
    newsEmail.removeAttribute('aria-invalid');
    newsMsg.textContent = 'Welcome to the family. (Demo: your email was not sent or stored.)';
    newsEmail.value = '';
    toast('Welcome to the Pearl family');
  });

  var year = $('#year');
  if (year) year.textContent = new Date().getFullYear();
})();
