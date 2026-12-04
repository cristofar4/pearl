/* ==========================================================================
   PEARL — interactions
   ========================================================================== */
(() => {
  "use strict";

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const SVGNS = "http://www.w3.org/2000/svg";

  /* ------------------------------------------------------------------ utils */
  const hexToRgb = (h) => {
    h = h.trim().replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgbToHex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
  const rgbToHsl = (r, g, b) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  };
  const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); };
  const money = (n) => "$" + (Math.round(n * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0 });

  /* ======================================================== fit svg text */
  // Script fonts carry huge line metrics; crop each SVG to the real ink bounds.
  const fitCtx = document.createElement("canvas").getContext("2d");
  const fitSvgText = () => {
    $$("svg.fit-text").forEach((svg) => {
      const t = svg.querySelector("text");
      if (!t) return;
      const cs = getComputedStyle(t);
      const size = parseFloat(cs.fontSize);
      fitCtx.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
      const m = fitCtx.measureText(t.textContent);
      if (!m.actualBoundingBoxRight) return;
      const x = parseFloat(t.getAttribute("x")) || 0, y = parseFloat(t.getAttribute("y")) || 0;
      const l = x - m.actualBoundingBoxLeft, r = x + m.actualBoundingBoxRight;
      const top = y - m.actualBoundingBoxAscent, bot = y + m.actualBoundingBoxDescent;
      const pad = size * 0.05;
      svg.setAttribute("viewBox", `${(l - pad).toFixed(1)} ${(top - pad).toFixed(1)} ${(r - l + pad * 2).toFixed(1)} ${(bot - top + pad * 2).toFixed(1)}`);
    });
  };

  /* ======================================================== glitter engine */
  const glitter = (() => {
    const c = $("#glitter");
    const ctx = c.getContext("2d");
    const parts = [];
    const COLORS = ["#ffffff", "#ffe7b0", "#f6b6c8", "#e9d0ff", "#c9a063", "#ffd1dc"];
    let w = 0, h = 0, dpr = 1, running = false;
    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener("resize", size);
    const star = (x, y, r, rot) => {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.quadraticCurveTo(r * 0.12, r * 0.12, 0, r);
        ctx.quadraticCurveTo(-r * 0.12, r * 0.12, 0, 0);
      }
      ctx.fill();
      ctx.restore();
    };
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= p.decay;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.vx *= 0.96; p.vy = p.vy * 0.96 + p.g;
        p.x += p.vx; p.y += p.vy; p.rot += p.vr;
        ctx.globalAlpha = Math.min(1, p.life * 1.6);
        ctx.fillStyle = p.color;
        if (p.round) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.35 * p.life, 0, 6.283); ctx.fill(); }
        else star(p.x, p.y, p.r * (0.4 + p.life * 0.6), p.rot);
      }
      ctx.globalAlpha = 1;
      if (parts.length) requestAnimationFrame(tick);
      else running = false;
    };
    const spawn = (x, y, n = 1, power = 1.2) => {
      if (reduce) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * power;
        parts.push({
          x, y,
          vx: Math.cos(a) * s, vy: Math.sin(a) * s - power * 0.3,
          g: 0.035 + Math.random() * 0.03,
          r: 3 + Math.random() * 6,
          rot: Math.random() * 3, vr: (Math.random() - 0.5) * 0.2,
          life: 1, decay: 0.012 + Math.random() * 0.018,
          color: COLORS[(Math.random() * COLORS.length) | 0],
          round: Math.random() < 0.35
        });
      }
      if (parts.length > 260) parts.splice(0, parts.length - 260);
      if (!running) { running = true; requestAnimationFrame(tick); }
    };
    return { spawn };
  })();

  /* ======================================================== cursor */
  if (finePointer && !reduce) {
    root.classList.add("has-cursor");
    const cur = $(".cursor");
    const ring = $(".cursor-ring");
    const pearl = $(".cursor-pearl");
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my, lx = mx, ly = my;
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      mx = e.clientX; my = e.clientY;
      pearl.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
      const d = Math.hypot(mx - lx, my - ly);
      if (d > 16) {
        glitter.spawn(mx, my, 1, 0.8);
        lx = mx; ly = my;
      }
    }, { passive: true });
    const loop = () => {
      rx = lerp(rx, mx, 0.18); ry = lerp(ry, my, 0.18);
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      requestAnimationFrame(loop);
    };
    loop();
    const HOVER = "a, button, .drop, .card, input, [role=radio], .tex";
    document.addEventListener("pointerover", (e) => { if (e.target.closest(HOVER)) cur.classList.add("is-hover"); });
    document.addEventListener("pointerout", (e) => { if (e.target.closest(HOVER) && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(HOVER))) cur.classList.remove("is-hover"); });
    document.addEventListener("pointerdown", () => cur.classList.add("is-down"));
    document.addEventListener("pointerup", () => cur.classList.remove("is-down"));
    document.addEventListener("click", (e) => {
      if (e.target.closest("a, button")) glitter.spawn(e.clientX, e.clientY, 14, 3.2);
    });
  }

  /* ======================================================== preloader */
  const pre = $("#preloader");
  const preCount = $("#preCount");
  const startTime = performance.now();
  let loaded = false, fontsReady = false, released = false;
  window.addEventListener("load", () => { loaded = true; });
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { fontsReady = true; fitSvgText(); });
  const MIN = reduce ? 200 : 2100, MAX = 4500;
  const release = () => {
    if (released) return;
    released = true;
    fitSvgText();
    preCount.textContent = "100";
    pre.classList.add("is-done");
    setTimeout(() => document.body.classList.add("is-loaded"), reduce ? 0 : 450);
    setTimeout(() => { pre.style.display = "none"; }, 1400);
  };
  const preTick = (now) => {
    if (released) return;
    const el = now - startTime;
    const ready = loaded && fontsReady;
    const target = ready ? 1 : 0.9;
    const k = Math.min(target, el / MIN);
    preCount.textContent = String(Math.round((1 - Math.pow(1 - k, 2)) * 100));
    if ((ready && el >= MIN) || el > MAX) release();
    else requestAnimationFrame(preTick);
  };
  requestAnimationFrame(preTick);

  /* ======================================================== reveals */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  $$("[data-reveal]").forEach((el) => io.observe(el));

  /* ======================================================== magnetic + btn fill origin */
  $$(".btn").forEach((b) => {
    b.addEventListener("pointermove", (e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty("--mx", `${e.clientX - r.left}px`);
      b.style.setProperty("--my", `${e.clientY - r.top}px`);
    });
  });
  if (finePointer && !reduce) {
    $$(".magnetic").forEach((el) => {
      const inner = el.querySelector("span");
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        el.style.transform = `translate(${dx * 0.22}px, ${dy * 0.35}px)`;
        if (inner) inner.style.transform = `translate(${dx * 0.08}px, ${dy * 0.12}px)`;
      });
      el.addEventListener("pointerleave", () => {
        el.style.transform = "";
        if (inner) inner.style.transform = "";
      });
    });
  }

  /* ======================================================== hero parallax chips */
  if (finePointer && !reduce) {
    const chips = $$("[data-depth]");
    let tx = 0, ty = 0, cx = 0, cy = 0;
    window.addEventListener("pointermove", (e) => {
      tx = (e.clientX / innerWidth - 0.5) * 2;
      ty = (e.clientY / innerHeight - 0.5) * 2;
    }, { passive: true });
    const loop = () => {
      cx = lerp(cx, tx, 0.06); cy = lerp(cy, ty, 0.06);
      if (window.scrollY < innerHeight * 1.2) {
        chips.forEach((c) => {
          const d = parseFloat(c.dataset.depth);
          c.style.transform = `translate3d(${cx * d}px, ${cy * d}px, 0)`;
        });
      }
      requestAnimationFrame(loop);
    };
    loop();
  }

  /* ======================================================== satin ribbons */
  (() => {
    const section = $(".ribbons");
    const pA = $("#ribPathA"), pB = $("#ribPathB");
    const tA = $("#ribTextA"), tB = $("#ribTextB");
    if (!pA) return;
    const UNIT_A = "Cruelty-free  ✦  Vegan pigments  ✦  Crushed freshwater pearl  ✦  Refillable  ✦  ";
    const UNIT_B = "48 shades  ✦  Made for every skin  ✦  Dermatologist tested  ✦  Kiss-proof  ✦  ";
    tA.textContent = UNIT_A.repeat(8);
    tB.textContent = UNIT_B.repeat(8);
    tA.parentNode.setAttribute("dy", "8");
    tB.parentNode.setAttribute("dy", "8");
    const wave = (phase, amp, mid, tilt) => {
      let d = "";
      for (let x = -120; x <= 1720; x += 24) {
        const y = mid + tilt * (x - 800) + amp * Math.sin(x * 0.0055 + phase) + amp * 0.35 * Math.sin(x * 0.013 - phase * 1.3);
        d += (d ? " L" : "M") + x + " " + y.toFixed(1);
      }
      return d;
    };
    let perA = 600, perB = 600;
    const measure = () => {
      try {
        perA = tA.getComputedTextLength() / 8;
        perB = tB.getComputedTextLength() / 8;
      } catch (e) { /* ignore */ }
    };
    let offA = 0, offB = -600, phase = 0, boost = 0, visible = true, lastY = scrollY;
    const draw = () => {
      pA.setAttribute("d", wave(phase, 26, 172, -0.07));
      pB.setAttribute("d", wave(phase + 2.1, 22, 190, 0.06));
      tA.setAttribute("startOffset", offA.toFixed(1));
      tB.setAttribute("startOffset", offB.toFixed(1));
    };
    draw();
    measure();
    if (document.fonts) document.fonts.ready.then(measure);
    new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(section);
    window.addEventListener("scroll", () => {
      boost = Math.min(14, boost + Math.abs(scrollY - lastY) * 0.06);
      lastY = scrollY;
    }, { passive: true });
    if (reduce) return;
    const loop = () => {
      requestAnimationFrame(loop);
      if (!visible) return;
      boost *= 0.94;
      const v = 0.7 + boost;
      offA -= v; if (offA < -perA) offA += perA;
      offB += v; if (offB > 0) offB -= perB;
      phase += 0.012 + boost * 0.002;
      draw();
    };
    loop();
  })();

  /* ======================================================== bag */
  const bag = (() => {
    const el = $("#bag");
    const list = $("#bagList");
    const count = $("#bagCount");
    const total = $("#bagTotal");
    const ship = $("#bagShip");
    const btn = $("#bagBtn");
    let items = [];
    try { items = JSON.parse(localStorage.getItem("pearl-bag") || "[]"); } catch (e) { items = []; }
    const save = () => { try { localStorage.setItem("pearl-bag", JSON.stringify(items)); } catch (e) { /* private mode */ } };
    const render = () => {
      const n = items.reduce((s, i) => s + i.qty, 0);
      const sub = items.reduce((s, i) => s + i.qty * i.price, 0);
      count.textContent = n;
      count.classList.toggle("has-items", n > 0);
      total.textContent = money(sub);
      ship.textContent = sub >= 50 ? "✦ You've unlocked free shipping" : sub > 0 ? `${money(50 - sub)} away from free shipping` : "Free shipping over $50";
      el.classList.toggle("is-empty", n === 0);
      list.innerHTML = "";
      items.forEach((it) => {
        const li = document.createElement("li");
        li.className = "bag-item";
        li.innerHTML = `
          <span class="bag-item-swatch" style="--c:${it.color}"></span>
          <div><h3></h3><small></small>
            <div class="qty"><button aria-label="Decrease quantity" data-q="-1">−</button><span>${it.qty}</span><button aria-label="Increase quantity" data-q="1">+</button></div>
          </div>
          <div class="bag-item-price">${money(it.price * it.qty)}<button data-rm>remove</button></div>`;
        li.querySelector("h3").textContent = it.name;
        li.querySelector("small").textContent = it.shade || "";
        li.addEventListener("click", (e) => {
          const q = e.target.closest("[data-q]");
          if (q) { it.qty += parseInt(q.dataset.q, 10); if (it.qty <= 0) items = items.filter((x) => x !== it); }
          if (e.target.closest("[data-rm]")) items = items.filter((x) => x !== it);
          if (q || e.target.closest("[data-rm]")) { save(); render(); }
        });
        list.appendChild(li);
      });
    };
    const open = () => {
      el.classList.add("is-open");
      el.setAttribute("aria-hidden", "false");
      document.body.classList.add("is-locked");
      setTimeout(() => $(".bag-x", el).focus(), 300);
    };
    const close = () => {
      el.classList.remove("is-open");
      el.setAttribute("aria-hidden", "true");
      document.body.classList.remove("is-locked");
      btn.focus({ preventScroll: true });
    };
    btn.addEventListener("click", open);
    el.addEventListener("click", (e) => { if (e.target.closest("[data-bag-close]")) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && el.classList.contains("is-open")) close(); });
    $("#checkout").addEventListener("click", () => toast("This is a demo storefront — checkout isn't connected yet.", "#c9a063"));
    const add = (item) => {
      const ex = items.find((i) => i.id === item.id);
      if (ex) ex.qty += 1; else items.push({ ...item, qty: 1 });
      save(); render();
      btn.classList.remove("is-bump"); void btn.offsetWidth; btn.classList.add("is-bump");
    };
    render();
    return { add, el: btn };
  })();

  /* ======================================================== toast */
  let toastTimer;
  function toast(msg, color = "#e9d8d8") {
    const t = $("#toast");
    t.innerHTML = "";
    const i = document.createElement("i");
    i.style.setProperty("--c", color);
    const s = document.createElement("span");
    s.textContent = msg;
    t.append(i, s);
    t.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("is-on"), 3200);
  }

  /* ======================================================== fly-to-bag */
  function flyToBag(fromEl, color, done) {
    const target = bag.el.getBoundingClientRect();
    const r = fromEl.getBoundingClientRect();
    const sx = r.left + r.width / 2, sy = r.top + r.height / 2;
    if (reduce || !target || !target.width) { done && done(); return; }
    const ex = target.left + target.width / 2, ey = target.top + target.height / 2;
    const p = document.createElement("span");
    p.className = "fly-pearl";
    p.style.setProperty("--c", color);
    document.body.appendChild(p);
    const midX = (sx + ex) / 2, midY = Math.min(sy, ey) - 160;
    const frames = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * midX + t * t * ex;
      const y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * midY + t * t * ey;
      frames.push({ transform: `translate(${x}px, ${y}px) scale(${1 - t * 0.5})` });
    }
    const a = p.animate(frames, { duration: 850, easing: "cubic-bezier(.5,0,.3,1)" });
    glitter.spawn(sx, sy, 10, 2.4);
    a.onfinish = () => {
      p.remove();
      glitter.spawn(ex, ey, 18, 2.8);
      done && done();
    };
  }

  // add-to-bag buttons everywhere
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".add-to-bag");
    if (!b) return;
    const card = b.closest(".card");
    let color = b.dataset.color || "#e9d8d8";
    let shade = b.dataset.shade || "";
    if (card) {
      color = getComputedStyle(card).getPropertyValue("--shade").trim() || color;
      const sn = $(".shade-name", card);
      shade = sn ? sn.textContent : "";
    }
    const item = {
      id: `${b.dataset.id}-${shade || color}`,
      name: b.dataset.name,
      price: parseFloat(b.dataset.price),
      color, shade
    };
    flyToBag(b, color, () => {
      bag.add(item);
      toast(`${item.name}${shade ? " · " + shade : ""} added to your bag`, color);
    });
  });

  /* ======================================================== SHADE LAB */
  (() => {
    const well = $("#well");
    if (!well) return;
    const goo = $("#wellGoo");
    const pool = $("#wellPool");
    const stage = $("#lipsStage");
    const nameEl = $("#shadeName"), noEl = $("#shadeNo"), hexEl = $("#shadeHex");
    const recipe = $("#recipe");
    const addBtn = $("#labAdd");
    const counts = new Map();
    let poolR = 0, poolTarget = 0, current = null, currentName = "";

    const ADJ = [
      ["Midnight", "Velvet", "Smoked", "Noir"],
      ["Molten", "Wild", "Dusky", "Deep"],
      ["Silk", "Satin", "Secret", "Bare"],
      ["Whisper", "Sugared", "Moonlit", "Petal"]
    ];
    const NOUN = {
      red: ["Cherry", "Garnet", "Rouge", "Ruby"],
      pink: ["Peony", "Orchid", "Rosé", "Blossom"],
      orange: ["Ember", "Apricot", "Coral", "Papaya"],
      nude: ["Fig", "Truffle", "Cocoa", "Toffee"],
      gold: ["Honey", "Saffron", "Gilt", "Champagne"],
      purple: ["Plum", "Mulberry", "Amethyst", "Iris"],
      pearl: ["Pearl", "Opal", "Nacre", "Moonstone"]
    };

    const mixColor = () => {
      let total = 0; const lin = [0, 0, 0]; const lg = [0, 0, 0];
      counts.forEach((n, hex) => {
        const c = hexToRgb(hex).map((v) => Math.pow(v / 255, 2.2));
        for (let k = 0; k < 3; k++) { lin[k] += c[k] * n; lg[k] += Math.log(Math.max(c[k], 0.004)) * n; }
        total += n;
      });
      if (!total) return null;
      // half additive (light), half subtractive (pigment) — paint-like mixing
      const out = lin.map((v, k) => {
        const a = v / total, g = Math.exp(lg[k] / total);
        return Math.pow(a * 0.55 + g * 0.45, 1 / 2.2) * 255;
      });
      return rgbToHex(out[0], out[1], out[2]);
    };

    const nameFor = (hex) => {
      const [h, s, l] = rgbToHsl(...hexToRgb(hex));
      let fam;
      if (l > 0.82 && s < 0.5) fam = "pearl";
      else if (s < 0.28 || (h >= 10 && h < 45 && l < 0.5)) fam = "nude";
      else if (h >= 345 || h < 10) fam = "red";
      else if (h >= 10 && h < 40) fam = "orange";
      else if (h >= 40 && h < 75) fam = "gold";
      else if (h >= 250 && h < 312) fam = "purple";
      else fam = "pink";
      const li = l < 0.28 ? 0 : l < 0.45 ? 1 : l < 0.66 ? 2 : 3;
      const hh = hash(hex);
      return `${ADJ[li][hh % 4]} ${NOUN[fam][(hh >> 3) % 4]}`;
    };

    const tweenPool = () => {
      const step = () => {
        poolR = lerp(poolR, poolTarget, 0.12);
        pool.setAttribute("r", poolR.toFixed(2));
        if (Math.abs(poolR - poolTarget) > 0.3) requestAnimationFrame(step);
        else pool.setAttribute("r", poolTarget);
      };
      requestAnimationFrame(step);
    };

    const update = () => {
      const hex = mixColor();
      current = hex;
      recipe.innerHTML = "";
      counts.forEach((n, c) => {
        const li = document.createElement("li");
        const drop = $(`.drop[data-c="${c}"]`);
        li.innerHTML = `<i style="--c:${c}"></i>${drop ? drop.dataset.n : c} × ${n}`;
        recipe.appendChild(li);
      });
      if (!hex) {
        well.classList.remove("has-paint");
        nameEl.textContent = "Your shade awaits";
        nameEl.style.color = "";
        noEl.textContent = "No. 000";
        hexEl.textContent = "—";
        stage.style.removeProperty("--lip");
        addBtn.disabled = true;
        poolTarget = 0; tweenPool();
        return;
      }
      well.classList.add("has-paint");
      pool.style.fill = hex;
      const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
      poolTarget = Math.min(148, 64 + total * 11);
      tweenPool();
      currentName = nameFor(hex);
      nameEl.textContent = currentName;
      nameEl.classList.remove("is-new"); void nameEl.offsetWidth; nameEl.classList.add("is-new");
      const lum = luminance(hexToRgb(hex));
      nameEl.style.color = lum > 0.78 ? "" : hex;
      noEl.textContent = `No. ${String((hash(hex) % 900) + 100)}`;
      hexEl.textContent = hex.toUpperCase();
      stage.style.setProperty("--lip", hex);
      addBtn.disabled = false;
    };

    const ripple = () => {
      const r = document.createElementNS(SVGNS, "circle");
      r.setAttribute("cx", 200); r.setAttribute("cy", 200); r.setAttribute("r", Math.max(40, poolR));
      r.setAttribute("fill", "none"); r.setAttribute("stroke", "#fff"); r.setAttribute("stroke-width", "3");
      r.style.transformBox = "fill-box"; r.style.transformOrigin = "center";
      $(".well-svg").appendChild(r);
      const a = r.animate([{ transform: "scale(.7)", opacity: 0.9 }, { transform: "scale(1.5)", opacity: 0 }], { duration: 900, easing: "cubic-bezier(.16,1,.3,1)" });
      a.onfinish = () => r.remove();
    };

    const addPigment = (hex, xIn = 200) => {
      const blob = document.createElementNS(SVGNS, "circle");
      const x = clamp(xIn, 90, 310);
      blob.setAttribute("cx", x); blob.setAttribute("cy", -30); blob.setAttribute("r", 30);
      blob.style.fill = hex;
      blob.style.transformBox = "fill-box"; blob.style.transformOrigin = "center";
      goo.appendChild(blob);
      const dx = 200 - x, dy = 230;
      const finish = () => {
        blob.remove();
        counts.set(hex, (counts.get(hex) || 0) + 1);
        update();
        ripple();
        const r = well.getBoundingClientRect();
        glitter.spawn(r.left + r.width / 2, r.top + r.height / 2, 8, 2);
      };
      if (reduce) { finish(); return; }
      const a = blob.animate([
        { transform: "translate(0,0) scale(.6, .8)" },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.55}px) scale(.9, 1.25)`, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(1.25, .8)`, offset: 0.8 },
        { transform: `translate(${dx}px, ${dy}px) scale(.3)` }
      ], { duration: 820, easing: "cubic-bezier(.55,0,.4,1)" });
      a.onfinish = finish;
    };

    // ---- drops: tap or drag ----
    let drag = null;
    const overWell = (x, y) => {
      const r = well.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      return Math.hypot(x - cx, y - cy) < r.width / 2 + 20;
    };
    const flyDrop = (drop) => {
      const hex = drop.dataset.c;
      const r = drop.querySelector("i").getBoundingClientRect();
      const w = well.getBoundingClientRect();
      if (reduce) { addPigment(hex); return; }
      const g = document.createElement("span");
      g.className = "drop-ghost";
      g.style.setProperty("--c", hex);
      document.body.appendChild(g);
      const sx = r.left + r.width / 2, sy = r.top + r.height / 2;
      const ex = w.left + w.width / 2, ey = w.top + w.height * 0.12;
      const mx = (sx + ex) / 2, my = Math.min(sy, ey) - 120;
      const frames = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const x = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * mx + t * t * ex;
        const y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * my + t * t * ey;
        frames.push({ transform: `translate(${x}px, ${y}px) rotate(${45 + t * 360}deg) scale(${1 - t * 0.3})` });
      }
      const a = g.animate(frames, { duration: 650, easing: "cubic-bezier(.45,0,.4,1)" });
      a.onfinish = () => { g.remove(); addPigment(hex, 200); };
    };

    $$(".drop").forEach((drop) => {
      drop.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        drop.setPointerCapture(e.pointerId);
        drag = { drop, x: e.clientX, y: e.clientY, moved: false, ghost: null };
      });
      drop.addEventListener("pointermove", (e) => {
        if (!drag || drag.drop !== drop) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) {
          drag.moved = true;
          const g = document.createElement("span");
          g.className = "drop-ghost";
          g.style.setProperty("--c", drop.dataset.c);
          document.body.appendChild(g);
          drag.ghost = g;
        }
        if (drag.moved) {
          drag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) rotate(45deg) scale(1.15)`;
          well.classList.toggle("is-over", overWell(e.clientX, e.clientY));
        }
      });
      const end = (e) => {
        if (!drag || drag.drop !== drop) return;
        const d = drag; drag = null;
        well.classList.remove("is-over");
        if (d.moved) {
          d.ghost.remove();
          if (e.type === "pointerup" && overWell(e.clientX, e.clientY)) {
            const r = well.getBoundingClientRect();
            addPigment(drop.dataset.c, ((e.clientX - r.left) / r.width) * 400);
          }
        } else if (e.type === "pointerup") {
          flyDrop(drop);
        }
      };
      drop.addEventListener("pointerup", end);
      drop.addEventListener("pointercancel", end);
      // keyboard
      drop.addEventListener("click", (e) => { if (e.detail === 0) flyDrop(drop); });
    });

    $("#labClear").addEventListener("click", () => {
      counts.clear();
      update();
    });
    addBtn.addEventListener("click", () => {
      if (!current) return;
      flyToBag(addBtn, current, () => {
        bag.add({ id: `custom-${current}`, name: `Custom Lipstick — ${currentName}`, price: 28, color: current, shade: current.toUpperCase() });
        toast(`${currentName} bottled & added to your bag`, current);
      });
    });

    // finish + skin tone
    stage.dataset.finish = "satin";
    $$(".finish button").forEach((b) => b.addEventListener("click", () => {
      $$(".finish button").forEach((x) => { x.classList.toggle("is-on", x === b); x.setAttribute("aria-checked", x === b); });
      stage.dataset.finish = b.dataset.finish;
    }));
    $$(".tones button").forEach((b) => b.addEventListener("click", () => {
      $$(".tones button").forEach((x) => { x.classList.toggle("is-on", x === b); x.setAttribute("aria-checked", x === b); });
      stage.style.setProperty("--skin", b.dataset.skin);
    }));
  })();

  /* ======================================================== PRODUCT CARDS */
  (() => {
    const cards = $$(".card");
    // tilt + glare
    if (finePointer && !reduce) {
      cards.forEach((card) => {
        const stage = $(".card-stage", card);
        // where the cursor sits inside the photo: the second photo opens from there
        const lens = (e, entry) => {
          const s = stage.getBoundingClientRect();
          const x = `${((e.clientX - s.left) / s.width) * 100}%`, y = `${((e.clientY - s.top) / s.height) * 100}%`;
          stage.style.setProperty("--sx", x);
          stage.style.setProperty("--sy", y);
          if (entry) { stage.style.setProperty("--ex", x); stage.style.setProperty("--ey", y); }
        };
        card.addEventListener("pointerenter", (e) => lens(e, true));
        card.addEventListener("pointermove", (e) => {
          lens(e, false);
          const r = card.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          card.classList.add("is-tilting");
          card.style.setProperty("--rx", `${(0.5 - py) * 9}deg`);
          card.style.setProperty("--ry", `${(px - 0.5) * 11}deg`);
          card.style.setProperty("--gx", `${px * 100}%`);
          card.style.setProperty("--gy", `${py * 100}%`);
        });
        card.addEventListener("pointerleave", () => {
          card.classList.remove("is-tilting");
          card.style.setProperty("--rx", "0deg");
          card.style.setProperty("--ry", "0deg");
        });
      });
    } else {
      // touch: products perform when they reach the middle of the screen
      const playIO = new IntersectionObserver((en) => {
        en.forEach((x) => x.target.classList.toggle("is-play", x.isIntersecting));
      }, { rootMargin: "-30% 0px -30% 0px" });
      cards.forEach((c) => playIO.observe(c));
    }

    // shades
    cards.forEach((card) => {
      const label = $(".shade-name", card);
      $$(".card-shades button", card).forEach((b) => {
        b.addEventListener("click", () => {
          $$(".card-shades button", card).forEach((x) => { x.classList.toggle("is-on", x === b); x.setAttribute("aria-checked", x === b); });
          card.style.setProperty("--shade", b.dataset.c);
          card.classList.add("is-swatch");
          label.textContent = b.getAttribute("aria-label");
          const r = b.getBoundingClientRect();
          glitter.spawn(r.left + r.width / 2, r.top + r.height / 2, 6, 1.6);
        });
      });
      const wish = $(".wish", card);
      wish.addEventListener("click", () => {
        const on = !wish.classList.contains("is-on");
        wish.classList.toggle("is-on", on);
        wish.setAttribute("aria-pressed", on);
        if (on) {
          const r = wish.getBoundingClientRect();
          glitter.spawn(r.left + r.width / 2, r.top + r.height / 2, 12, 2.4);
        }
      });
    });

    // filters with FLIP
    const chips = $$(".chip");
    chips.forEach((chip) => chip.addEventListener("click", () => {
      const f = chip.dataset.filter;
      chips.forEach((c) => { c.classList.toggle("is-on", c === chip); c.setAttribute("aria-selected", c === chip); });
      const first = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
      cards.forEach((c) => c.classList.toggle("is-hidden", f !== "all" && c.dataset.cat !== f));
      cards.forEach((c, i) => {
        if (c.classList.contains("is-hidden") || reduce) return;
        const a = first.get(c), b = c.getBoundingClientRect();
        if (!a.width) {
          c.animate([{ opacity: 0, transform: "translateY(30px) scale(.92)" }, { opacity: 1, transform: "none" }], { duration: 600, delay: i * 40, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" });
        } else {
          const dx = a.left - b.left, dy = a.top - b.top;
          if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(.16,1,.3,1)" });
        }
      });
    }));
  })();

  /* ======================================================== LOOKBOOK */
  (() => {
    const looks = $$("[data-look]");
    if (!looks.length) return;
    const NS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs, parent) => {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(el);
      return el;
    };

    // Each photo is painted in by a mask: one fat, bristly brush stroke that
    // zigzags down the frame, then a soft fill that closes the last gaps.
    if (!reduce) {
      looks.forEach((fig, i) => {
        const frame = $(".look-frame", fig);
        const img = $("img", frame);
        const [aw, ah] = getComputedStyle(fig).getPropertyValue("--ar").split("/").map(parseFloat);
        if (!aw || !ah) return;
        const W = 100, H = +((100 * ah) / aw).toFixed(2);
        const id = `lb-m${i}`;
        const svg = mk("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" });
        const defs = mk("defs", {}, svg);
        const f = mk("filter", { id: `${id}-f`, x: "-20%", y: "-20%", width: "140%", height: "140%" }, defs);
        mk("feTurbulence", { type: "fractalNoise", baseFrequency: "0.06 0.8", numOctaves: "2", seed: String(i * 7 + 3), result: "n" }, f);
        mk("feDisplacementMap", { in: "SourceGraphic", in2: "n", scale: "8", xChannelSelector: "R", yChannelSelector: "G" }, f);
        const mask = mk("mask", { id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: W, height: H }, defs);
        const step = 13;
        let y = -8, right = true, d = `M -20 ${y}`;
        while (y < H + 12) { y += step; d += ` L ${right ? 120 : -20} ${y.toFixed(1)}`; right = !right; }
        mk("path", { class: "lb-stroke", d, "stroke-width": 27, pathLength: 1, filter: `url(#${id}-f)` }, mask);
        mk("rect", { class: "lb-fill", x: 0, y: 0, width: W, height: H, fill: "#fff" }, mask);
        const g = mk("g", { mask: `url(#${id})` }, svg);
        mk("image", { class: "lb-img", href: img.getAttribute("src"), x: 0, y: 0, width: W, height: H, preserveAspectRatio: "xMidYMid slice" }, g);
        img.after(svg);
        fig.classList.add("is-painted");
      });
    }

    // paint only once the photo is decoded, so the brush never paints an empty frame
    const io = new IntersectionObserver((en) => en.forEach((x) => {
      if (!x.isIntersecting) return;
      io.unobserve(x.target);
      const pre = new Image();
      pre.src = $("img", x.target).getAttribute("src");
      const go = () => x.target.classList.add("is-in");
      (pre.decode ? pre.decode() : Promise.resolve()).then(go, go);
    }), { rootMargin: "0px 0px -15% 0px" });
    looks.forEach((fig) => io.observe(fig));

    // shoppable pearls
    const spots = $$(".spot");
    const place = (sp) => {
      // open towards whichever side has room on screen
      const r = sp.getBoundingClientRect(), card = $(".spot-card", sp);
      const w = card.offsetWidth + 34;
      const left = r.left + w > innerWidth - 10 && r.left - w > 10;
      sp.classList.toggle("spot-left", left);
    };
    const close = (except) => spots.forEach((sp) => {
      if (sp === except) return;
      sp.classList.remove("is-open");
      $(".spot-pearl", sp).setAttribute("aria-expanded", "false");
    });
    spots.forEach((sp) => {
      const btn = $(".spot-pearl", sp);
      sp.addEventListener("pointerenter", () => place(sp));
      btn.addEventListener("focus", () => place(sp));
      btn.addEventListener("click", () => {
        const open = !sp.classList.contains("is-open");
        close(sp);
        place(sp);
        sp.classList.toggle("is-open", open);
        btn.setAttribute("aria-expanded", String(open));
        if (open) {
          const r = btn.getBoundingClientRect();
          glitter.spawn(r.left + r.width / 2, r.top + r.height / 2, 8, 1.8);
        }
      });
    });
    document.addEventListener("click", (e) => { if (!e.target.closest(".spot")) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  })();

  /* ======================================================== TEXTURE LAB */
  (() => {
    const section = $("#textures");
    if (!section) return;
    const blobs = $$(".tex-blob", section);
    const lights = blobs.map((b) => $$("fePointLight", b));
    let px = innerWidth / 2, py = innerHeight / 3, pending = false, visible = false;
    const apply = () => {
      pending = false;
      blobs.forEach((b, i) => {
        if (!lights[i].length) return;
        const r = b.getBoundingClientRect();
        const s = 300 / r.width;
        const x = (px - r.left) * s, y = (py - r.top) * s;
        lights[i].forEach((l) => { l.setAttribute("x", x.toFixed(0)); l.setAttribute("y", y.toFixed(0)); });
      });
    };
    const queue = () => { if (!pending) { pending = true; requestAnimationFrame(apply); } };
    section.addEventListener("pointermove", (e) => { px = e.clientX; py = e.clientY; queue(); });
    // on touch / no hover, the light drifts with scroll
    window.addEventListener("scroll", () => {
      if (!visible || finePointer) return;
      const r = section.getBoundingClientRect();
      const k = clamp(-r.top / r.height, 0, 1);
      px = innerWidth * (0.15 + k * 0.7);
      py = r.top + r.height * 0.55 - 120;
      queue();
    }, { passive: true });

    // shimmer canvas — crushed pearl flecks that catch your light
    const cv = $(".shimmer-canvas", section);
    const ctx = cv.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = 300 * dpr; cv.height = 300 * dpr;
    ctx.scale(dpr, dpr);
    const flakes = Array.from({ length: 340 }, () => ({
      x: Math.random() * 300, y: Math.random() * 300,
      r: 0.5 + Math.random() * 1.9,
      a: Math.random() * Math.PI * 2,
      hue: Math.random()
    }));
    let t = 0;
    const drawShimmer = () => {
      const r = cv.getBoundingClientRect();
      const lx = ((px - r.left) / r.width) * 300, ly = ((py - r.top) / r.height) * 300;
      const g = ctx.createRadialGradient(lx, ly, 10, 150, 150, 260);
      g.addColorStop(0, "#fff1d6");
      g.addColorStop(0.35, "#e7c48f");
      g.addColorStop(0.75, "#b98a52");
      g.addColorStop(1, "#7a5530");
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 300, 300);
      // molten swirls
      for (let i = 0; i < 3; i++) {
        const sx = 150 + Math.cos(t * 0.3 + i * 2.1) * 80, sy = 150 + Math.sin(t * 0.4 + i * 1.7) * 80;
        const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 120);
        sg.addColorStop(0, "rgba(255,240,215,.35)");
        sg.addColorStop(1, "rgba(255,240,215,0)");
        ctx.fillStyle = sg;
        ctx.fillRect(0, 0, 300, 300);
      }
      ctx.globalCompositeOperation = "lighter";
      const la = Math.atan2(ly - 150, lx - 150);
      flakes.forEach((f) => {
        const d = Math.hypot(f.x - lx, f.y - ly);
        const glint = Math.pow(Math.max(0, Math.cos(f.a + t * 1.4 - la)), 16) * Math.max(0.25, 1 - d / 260);
        const alpha = 0.12 + glint * 0.9;
        ctx.fillStyle = f.hue < 0.33 ? `rgba(255,214,228,${alpha})` : f.hue < 0.66 ? `rgba(255,248,230,${alpha})` : `rgba(220,230,255,${alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.6 + glint), 0, 6.283);
        ctx.fill();
        if (glint > 0.6) {
          ctx.fillRect(f.x - f.r * 3, f.y - 0.4, f.r * 6, 0.8);
          ctx.fillRect(f.x - 0.4, f.y - f.r * 3, 0.8, f.r * 6);
        }
      });
    };
    new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(section);
    const loop = () => {
      requestAnimationFrame(loop);
      if (!visible) return;
      t += reduce ? 0 : 0.016;
      drawShimmer();
    };
    drawShimmer();
    loop();
  })();

  /* ======================================================== LOVE NOTES */
  (() => {
    const svg = $("#mirrorSvg");
    if (!svg) return;
    const frame = $("#vanity");
    const bulbs = $("#bulbs");
    const dots = $("#noteDots");
    const NOTES = [
      { lines: ["Wore Velvet Kiss to my", "wedding — it survived", "the cake & the tears."], by: "— Amara O., a very happy bride" },
      { lines: ["Mixed my perfect nude", "in the Shade Lab. Finally,", "a shade that's just me."], by: "— Zainab K., deep skin, warm undertone" },
      { lines: ["My skin looks lit from", "the inside. Dew Elixir", "is my whole routine."], by: "— Mei R., combination skin" },
      { lines: ["Strangers stop me to ask", "about Nacre No. 9.", "Every. Single. Time."], by: "— Sofia L., signature-scent convert" }
    ];
    const LIPS = "M12 84 C40 72 70 34 108 30 C124 28 138 42 150 46 C162 42 176 28 192 30 C230 34 260 72 288 84 C252 92 204 96 150 92 C96 96 48 92 12 84 Z M12 86 C50 96 100 100 150 98 C200 100 250 96 288 86 C264 124 216 156 150 156 C84 156 36 124 12 86 Z";
    let idx = 0, timer = null, inView = false, current = null;

    NOTES.forEach((_, i) => {
      const b = document.createElement("button");
      b.setAttribute("aria-label", `Note ${i + 1}`);
      b.addEventListener("click", () => show(i, true));
      dots.appendChild(b);
    });

    const build = (n) => {
      const g = document.createElementNS(SVGNS, "g");
      g.setAttribute("class", "note");
      let delay = 0.1;
      n.lines.forEach((line, i) => {
        const t = document.createElementNS(SVGNS, "text");
        t.setAttribute("class", "note-line");
        t.setAttribute("x", "54");
        t.setAttribute("y", String(112 + i * 72));
        t.style.setProperty("--d", `${delay}s`);
        t.textContent = line;
        g.appendChild(t);
        delay += 1.35;
      });
      const a = document.createElementNS(SVGNS, "text");
      a.setAttribute("class", "note-author");
      a.setAttribute("x", "60");
      a.setAttribute("y", "352");
      a.style.setProperty("--d", `${delay}s`);
      a.textContent = n.by;
      g.appendChild(a);
      const kiss = document.createElementNS(SVGNS, "g");
      kiss.setAttribute("class", "note-kiss");
      kiss.style.setProperty("--d", `${delay + 0.5}s`);
      kiss.innerHTML = `<g transform="translate(480 268) scale(.42)" filter="url(#f-print)"><path d="${LIPS}" fill="#b81f45"/><path d="${LIPS}" fill="url(#p-liplines)"/></g>`;
      g.appendChild(kiss);
      return { g, duration: (delay + 4.2) * 1000 };
    };

    const fit = (g) => {
      $$(".note-line", g).forEach((t) => {
        try {
          const w = t.getComputedTextLength();
          if (w > 540) t.style.fontSize = `${50 * 540 / w}px`;
        } catch (e) { /* ignore */ }
      });
    };

    function show(i, user) {
      idx = (i + NOTES.length) % NOTES.length;
      $$("button", dots).forEach((d, k) => d.classList.toggle("is-on", k === idx));
      clearTimeout(timer);
      const n = NOTES[idx];
      svg.setAttribute("aria-label", `${n.lines.join(" ")} ${n.by}`);
      const old = current;
      const go = () => {
        if (old) old.remove();
        const { g, duration } = build(n);
        svg.appendChild(g);
        fit(g);
        current = g;
        requestAnimationFrame(() => requestAnimationFrame(() => g.classList.add("is-writing")));
        if (inView && !reduce) timer = setTimeout(next, duration);
      };
      if (old && !reduce) {
        old.classList.add("is-wiping");
        setTimeout(go, user ? 450 : 750);
      } else go();
    }
    function next() { show(idx + 1); }

    $("#notePrev").addEventListener("click", () => show(idx - 1, true));
    $("#noteNext").addEventListener("click", () => show(idx + 1, true));

    // bulbs around the frame
    const placeBulbs = () => {
      bulbs.innerHTML = "";
      const W = frame.offsetWidth, H = frame.offsetHeight;
      const inset = Math.max(14, Math.min(22, W * 0.026));
      const pts = [];
      const top = Math.max(5, Math.round(W / 86));
      for (let i = 0; i < top; i++) pts.push([inset + (W - inset * 2) * (i / (top - 1)), inset]);
      const side = Math.max(3, Math.round(H / 86));
      for (let i = 1; i < side; i++) {
        const y = inset + (H - inset * 2) * (i / (side - 1));
        pts.push([inset, y]); pts.push([W - inset, y]);
      }
      pts.forEach(([x, y], i) => {
        const b = document.createElement("span");
        b.className = "bulb";
        b.style.left = `${x}px`; b.style.top = `${y}px`;
        b.style.setProperty("--bd", `${i * 0.05}s`);
        b.style.setProperty("--fd", `${(Math.random() * 5).toFixed(2)}s`);
        bulbs.appendChild(b);
      });
    };
    placeBulbs();
    window.addEventListener("resize", placeBulbs);

    let started = false;
    new IntersectionObserver((en) => {
      inView = en[0].isIntersecting;
      if (inView) {
        frame.classList.add("lights-on");
        if (!started) { started = true; setTimeout(() => show(0), 500); }
        else if (!reduce) { clearTimeout(timer); timer = setTimeout(next, 5000); }
      } else clearTimeout(timer);
    }, { threshold: 0.35 }).observe(frame);
    if (document.fonts) document.fonts.ready.then(() => { if (current) fit(current); });
  })();

  /* ======================================================== SOCIETY */
  (() => {
    const form = $("#societyForm");
    if (!form) return;
    const input = $("#email");
    const msg = $("#formMsg");
    const oyster = $("#oyster");
    input.addEventListener("focus", () => oyster.classList.add("is-open"));
    input.addEventListener("blur", () => { if (!input.value) oyster.classList.remove("is-open"); });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = input.value.trim();
      msg.classList.remove("is-ok");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
        msg.textContent = "That email looks a little smudged — try again?";
        input.focus();
        return;
      }
      oyster.classList.add("is-open", "is-glow");
      msg.classList.add("is-ok");
      msg.textContent = "Welcome to the Society ✦";
      input.value = "";
      const p = $(".oy-pearl", oyster).getBoundingClientRect();
      glitter.spawn(p.left + p.width / 2, p.top + p.height / 2, 40, 4.5);
    });
  })();

  /* ======================================================== misc */
  $("#toTop").addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }));
  $("#year").textContent = new Date().getFullYear();
  window.addEventListener("resize", fitSvgText);
})();
