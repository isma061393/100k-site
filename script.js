(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ------------------------------------------------------------------
     1. Split headings into words (keeps inline elements like .shimmer)
     ------------------------------------------------------------------ */
  $$("[data-split]").forEach((el) => {
    const nodes = Array.from(el.childNodes);
    el.textContent = "";
    let i = 0;
    const addWord = (content) => {
      const w = document.createElement("span");
      w.className = "word";
      const inner = document.createElement("span");
      inner.style.setProperty("--i", i++);
      if (typeof content === "string") inner.textContent = content;
      else inner.appendChild(content);
      w.appendChild(inner);
      el.appendChild(w);
    };
    nodes.forEach((n) => {
      if (n.nodeType === 3) {
        n.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) el.appendChild(document.createTextNode(" "));
          else addWord(part);
        });
      } else {
        addWord(n);
      }
    });
    el.classList.add("split");
  });

  /* Measure real path lengths for self-drawing SVGs */
  $$(".draw > *, .draw-on > *").forEach((el) => {
    if (typeof el.getTotalLength === "function") {
      el.style.setProperty("--len", Math.ceil(el.getTotalLength()) + 1);
    }
  });

  /* ------------------------------------------------------------------
     2. Reveal on scroll
     ------------------------------------------------------------------ */
  const revealTargets = $$(".reveal, .reveal-scale, .reveal-clip, .split, .label, .stat");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealTargets.forEach((el) => el.classList.add("is-visible"));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("is-visible");
          io.unobserve(e.target);
          // drop the stagger delay once revealed so hover effects stay snappy
          const d = parseFloat(e.target.style.getPropertyValue("--d")) || 0;
          setTimeout(() => e.target.style.setProperty("--d", "0ms"), d + 1300);
        }
      });
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 });
    revealTargets.forEach((el) => io.observe(el));
  }

  /* ------------------------------------------------------------------
     3. Animated counters
     ------------------------------------------------------------------ */
  const fmt = (v, dec) => v.toLocaleString("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const runCounter = (el) => {
    const target = parseFloat(el.dataset.count);
    const dec = parseInt(el.dataset.decimals || "0", 10);
    const suffix = el.dataset.suffix || "";
    if (reduceMotion) { el.textContent = fmt(target, dec) + suffix; return; }
    const dur = 1800;
    const t0 = performance.now();
    const tick = (t) => {
      const p = clamp((t - t0) / dur);
      const e = 1 - Math.pow(1 - p, 4);
      el.textContent = fmt(target * e, dec) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const counterIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        setTimeout(() => runCounter(e.target), e.target.closest(".scan-card") ? 1600 : 200);
        counterIO.unobserve(e.target);
      }
    });
  }, { threshold: 0.5 });
  $$("[data-count]").forEach((el) => counterIO.observe(el));

  /* ------------------------------------------------------------------
     4. Tilt + spotlight cards, magnetic buttons, cursor
     ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    $$(".tilt").forEach((el) => {
      const max = parseFloat(el.dataset.tilt || "5");
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        el.style.setProperty("--mx", `${x * 100}%`);
        el.style.setProperty("--my", `${y * 100}%`);
        el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg) translateY(-4px)`;
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    });

    $$(".btn").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        btn.style.setProperty("--mx", `${x}px`);
        btn.style.setProperty("--my", `${y}px`);
        if (btn.classList.contains("magnetic")) {
          btn.style.transform = `translate(${(x - r.width / 2) * 0.18}px, ${(y - r.height / 2) * 0.3}px)`;
        }
      });
      btn.addEventListener("pointerleave", () => { btn.style.transform = ""; });
    });

    const cursor = $(".cursor");
    let cx = 0, cy = 0, tx = 0, ty = 0;
    window.addEventListener("pointermove", (e) => {
      tx = e.clientX; ty = e.clientY;
      cursor.classList.add("is-on");
    }, { passive: true });
    document.addEventListener("pointerleave", () => cursor.classList.remove("is-on"));
    const hoverSel = "a, button, .card, .case, .hotspot, .scan-metric, .client";
    document.addEventListener("pointerover", (e) => {
      cursor.classList.toggle("is-hover", !!e.target.closest(hoverSel));
    });
    const loop = () => {
      cx += (tx - cx) * 0.22;
      cy += (ty - cy) * 0.22;
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      requestAnimationFrame(loop);
    };
    loop();
  }

  /* ------------------------------------------------------------------
     5. Hero canvas — reactive "point cloud" grid
     ------------------------------------------------------------------ */
  const canvas = $(".hero-canvas");
  if (canvas && !reduceMotion) {
    const ctx = canvas.getContext("2d");
    const hero = $(".hero");
    let w, h, dpr, pts = [];
    const mouse = { x: -9999, y: -9999 };
    const GAP = 28;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = hero.clientWidth;
      h = hero.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pts = [];
      for (let y = GAP / 2; y < h; y += GAP)
        for (let x = GAP / 2; x < w; x += GAP) pts.push({ x, y, ox: x, oy: y });
    };
    resize();
    window.addEventListener("resize", resize);
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    });
    hero.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });

    let visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);

    const R = 160;
    const draw = (t) => {
      if (visible) {
        ctx.clearRect(0, 0, w, h);
        const time = t * 0.0006;
        for (const p of pts) {
          const dx = p.ox - mouse.x;
          const dy = p.oy - mouse.y;
          const d = Math.hypot(dx, dy);
          const wave = Math.sin(p.ox * 0.012 + time) * Math.cos(p.oy * 0.014 + time * 0.8);
          let ox = 0, oy = 0, a = 0.12 + wave * 0.06, s = 1;
          if (d < R) {
            const f = 1 - d / R;
            ox = (dx / (d || 1)) * f * 14;
            oy = (dy / (d || 1)) * f * 14;
            a += f * 0.75;
            s += f * 1.4;
          }
          p.x += (p.ox + ox - p.x) * 0.15;
          p.y += (p.oy + oy - p.y) * 0.15;
          ctx.fillStyle = `rgba(83,58,253,${a})`;
          ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        }
        // Crosshair lines near cursor (surveying look)
        if (mouse.x > 0) {
          ctx.strokeStyle = "rgba(83,58,253,.12)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(mouse.x, mouse.y - R); ctx.lineTo(mouse.x, mouse.y + R);
          ctx.moveTo(mouse.x - R, mouse.y); ctx.lineTo(mouse.x + R, mouse.y);
          ctx.stroke();
        }
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  /* ------------------------------------------------------------------
     6. Sticky process: steps drive the visual
     ------------------------------------------------------------------ */
  const steps = $$(".step");
  const layers = $$(".pv-layer");
  const pvCurrent = $(".pv-current");
  const setStep = (i) => {
    steps.forEach((s, k) => s.classList.toggle("is-active", k === i));
    layers.forEach((l, k) => l.classList.toggle("is-active", k === i));
    if (pvCurrent) pvCurrent.textContent = String(i + 1).padStart(2, "0");
  };
  const stepIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) setStep(+e.target.dataset.step); });
  }, { rootMargin: "-45% 0px -45% 0px" });
  steps.forEach((s) => stepIO.observe(s));

  /* ------------------------------------------------------------------
     7. Scroll-linked effects (one rAF loop)
     ------------------------------------------------------------------ */
  const nav = $(".nav");
  const progress = $(".progress");
  const mesh = $(".hero-mesh");
  const scanCard = $(".scan-card");

  // Blueprint paths
  const bpWrap = $("[data-blueprint]");
  const bpPaths = bpWrap ? $$(".bp-draw path", bpWrap) : [];
  bpPaths.forEach((p) => {
    const len = p.getTotalLength();
    p.dataset.len = len;
    p.style.strokeDasharray = p.classList.contains("bp-dim") ? "" : len;
    p.style.strokeDashoffset = len;
    if (p.classList.contains("bp-dim")) { p.style.opacity = 0; }
  });
  const bpPct = $(".bp-pct");
  const bpLvl = $(".bp-lvl");
  const levels = ["RDC", "R+1", "R+2", "R+3", "R+4", "Toiture"];

  // Horizontal scroll
  const hs = $(".hscroll");
  const hsTrack = $(".hscroll-track");
  const hsBar = $(".hscroll-progress i");
  const sizeHScroll = () => {
    if (!hs) return;
    if (window.innerWidth < 760 || reduceMotion) {
      hs.style.height = "";
      hsTrack.style.transform = "";
      hsTrack.style.overflowX = "auto";
      return;
    }
    hsTrack.style.overflowX = "";
    const dist = hsTrack.scrollWidth - window.innerWidth + 64;
    hs.style.height = `${window.innerHeight + Math.max(dist, 0)}px`;
    hs.dataset.dist = Math.max(dist, 0);
  };
  sizeHScroll();
  window.addEventListener("resize", sizeHScroll);

  // Quote words
  const quote = $("[data-quote]");
  let qWords = [];
  if (quote) {
    const walk = (node, hl) => {
      Array.from(node.childNodes).forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            const s = document.createElement("span");
            s.className = "qw" + (hl ? " hl" : "");
            s.textContent = part;
            frag.appendChild(s);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) {
          walk(n, hl || n.classList.contains("hl"));
        }
      });
    };
    walk(quote, false);
    $$(".hl", quote).forEach((em) => { em.style.fontStyle = "normal"; });
    qWords = $$(".qw", quote);
  }

  // Nav active link
  const navLinks = $$(".nav-links a");
  const sections = navLinks.map((a) => $(a.getAttribute("href"))).filter(Boolean);

  let lastY = window.scrollY;
  let ticking = false;

  const onScroll = () => {
    const y = window.scrollY;
    const vh = window.innerHeight;
    const docH = document.documentElement.scrollHeight - vh;

    progress.style.setProperty("--p", docH > 0 ? y / docH : 0);

    nav.classList.toggle("is-scrolled", y > 20);
    nav.classList.toggle("is-hidden", y > lastY && y > 400);
    lastY = y;

    if (!reduceMotion) {
      if (mesh && y < vh * 1.2) mesh.style.translate = `0 ${y * 0.35}px`;
      if (scanCard && y < vh) scanCard.parentElement.style.translate = `0 ${y * -0.08}px`;
    }

    // Blueprint drawing
    if (bpWrap) {
      const r = bpWrap.getBoundingClientRect();
      const p = reduceMotion ? 1 : clamp((vh - r.top) / (vh * 0.6 + r.height * 0.9));
      const n = bpPaths.length;
      bpPaths.forEach((path, i) => {
        const local = clamp(p * n - i * 0.85);
        const len = +path.dataset.len;
        if (path.classList.contains("bp-dim")) path.style.opacity = local;
        else path.style.strokeDashoffset = len * (1 - local);
      });
      if (bpPct) bpPct.textContent = Math.round(p * 100);
      if (bpLvl) bpLvl.textContent = levels[Math.min(levels.length - 1, Math.floor(p * levels.length))];
    }

    // Horizontal scroll
    if (hs && hs.dataset.dist && window.innerWidth >= 760 && !reduceMotion) {
      const r = hs.getBoundingClientRect();
      const dist = +hs.dataset.dist;
      const p = clamp(-r.top / (hs.offsetHeight - vh));
      hsTrack.style.transform = `translate3d(${-p * dist}px,0,0)`;
      hsBar.parentElement.style.setProperty("--hp", p);
    }

    // Quote illumination
    if (qWords.length) {
      const r = quote.getBoundingClientRect();
      const p = reduceMotion ? 1 : clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35));
      const lit = Math.round(p * qWords.length);
      qWords.forEach((w, i) => w.classList.toggle("on", i < lit));
    }

    // Active nav link
    let current = -1;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top < vh * 0.4) current = i; });
    navLinks.forEach((a, i) => a.classList.toggle("is-active", i === current));

    ticking = false;
  };

  window.addEventListener("scroll", () => {
    if (!ticking) { requestAnimationFrame(onScroll); ticking = true; }
  }, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  // Smooth anchor scrolling
  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      if (id.length < 2) return;
      const t = $(id);
      if (!t) return;
      e.preventDefault();
      window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 64, behavior: reduceMotion ? "auto" : "smooth" });
    });
  });
})();

/* ==========================================================================
   v2 — 3D neural network (building-shaped) + animated booking calendar
   ========================================================================== */
(() => {
  "use strict";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ------------------------------------------------------------------
     A. Neural network
     ------------------------------------------------------------------ */
  const host = $("[data-neural]");
  if (host) {
    const canvas = $(".neural-canvas", host);
    const ctx = canvas.getContext("2d");
    const nodes = [];
    const edges = [];
    const adj = [];
    const keyMap = new Map();

    const addNode = (x, y, z, kind) => {
      nodes.push({ x, y, z, bx: x, by: y, bz: z, kind, act: 0, ph: Math.random() * 6.28, px: 0, py: 0, pz: 0, ps: 1, ox: 0, oy: 0 });
      adj.push([]);
      return nodes.length - 1;
    };
    const addEdge = (a, b, type) => {
      edges.push({ a, b, type });
      adj[a].push(edges.length - 1);
      adj[b].push(edges.length - 1);
    };

    // Building: podium 5×4×4 + tower 3×2×5 — every joint is a neuron
    const inBuilding = (x, y, z) =>
      (y <= 3 && x >= 0 && x <= 4 && z >= 0 && z <= 3) ||
      (y >= 4 && y <= 9 && x >= 1 && x <= 3 && z >= 1 && z <= 2);
    for (let y = 0; y <= 9; y++)
      for (let x = 0; x <= 4; x++)
        for (let z = 0; z <= 3; z++)
          if (inBuilding(x, y, z)) keyMap.set(`${x},${y},${z}`, addNode(x - 2, y - 4.5, z - 1.5, "b"));
    keyMap.forEach((i, k) => {
      const [x, y, z] = k.split(",").map(Number);
      [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(([dx, dy, dz]) => {
        const j = keyMap.get(`${x + dx},${y + dy},${z + dz}`);
        if (j !== undefined) addEdge(i, j, 0);
      });
    });
    // Synapses: dense cross-links between consecutive floors
    const byFloor = [];
    keyMap.forEach((i, k) => { const y = +k.split(",")[1]; (byFloor[y] = byFloor[y] || []).push(i); });
    for (let y = 0; y < byFloor.length - 1; y++) {
      const a = byFloor[y], b = byFloor[y + 1];
      const n = Math.round(Math.min(a.length, b.length) * 1.6);
      for (let k = 0; k < n; k++) addEdge(a[(Math.random() * a.length) | 0], b[(Math.random() * b.length) | 0], 1);
    }

    // Tower crane
    const mast = [];
    for (let y = 0; y <= 10; y++) mast.push(addNode(4.4, y - 4.5, -2.2, "c"));
    for (let k = 0; k < mast.length - 1; k++) addEdge(mast[k], mast[k + 1], 2);
    const jib = [];
    for (let x = -2.6; x <= 6.4; x += 1) jib.push(addNode(x, 5.6, -2.2, "c"));
    for (let k = 0; k < jib.length - 1; k++) addEdge(jib[k], jib[k + 1], 2);
    const mastTop = addNode(4.4, 6.8, -2.2, "c");
    addEdge(mast[mast.length - 1], mastTop, 2);
    addEdge(mastTop, jib[0], 2);
    addEdge(mastTop, jib[jib.length - 1], 2);
    const hook = addNode(-0.6, 2.6, -2.2, "c");
    addEdge(jib[2], hook, 3);

    // Ambient neural cloud
    const cloudStart = nodes.length;
    const CLOUD = window.innerWidth < 700 ? 110 : 190;
    for (let k = 0; k < CLOUD; k++) {
      const u = Math.random() * 6.28, v = Math.acos(2 * Math.random() - 1), r = 5.5 + Math.random() * 3.5;
      addNode(Math.sin(v) * Math.cos(u) * r * 1.05, Math.cos(v) * r * 0.85 + 0.6, Math.sin(v) * Math.sin(u) * r, "a");
    }
    // Cloud → building synapses (static)
    for (let k = cloudStart; k < nodes.length; k++) {
      const n = nodes[k];
      let best = -1, bd = 1e9;
      for (let j = 0; j < cloudStart; j++) {
        if (nodes[j].kind !== "b") continue;
        const d = (n.x - nodes[j].x) ** 2 + (n.y - nodes[j].y) ** 2 + (n.z - nodes[j].z) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      if (best >= 0 && bd < 22 && Math.random() < 0.55) addEdge(k, best, 4);
    }
    // Cloud ↔ cloud links (static, nearest)
    for (let k = cloudStart; k < nodes.length; k++)
      for (let j = k + 1; j < nodes.length; j++) {
        const a = nodes[k], b = nodes[j];
        if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < 4.2) addEdge(k, j, 5);
      }

    // Ground grid (site plan)
    const ground = [];
    for (let g = -7; g <= 7; g++) {
      ground.push([[g, -5.1, -7], [g, -5.1, 7]]);
      ground.push([[-7, -5.1, g], [7, -5.1, g]]);
    }

    // Anchors for HTML tags
    const anchors = {
      top: keyMap.get("2,9,1"),
      crane: hook,
      planning: keyMap.get("0,3,0"),
      metres: keyMap.get("4,0,3"),
      safety: keyMap.get("4,2,0"),
      budget: keyMap.get("1,6,2"),
    };
    const tags = $$(".ntag", host).map((el) => ({ el, i: anchors[el.dataset.node] })).filter((t) => t.i !== undefined);

    // Glow sprite
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 64;
    {
      const g = sprite.getContext("2d");
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.18, "rgba(115,137,255,.95)");
      grad.addColorStop(0.45, "rgba(83,58,253,.35)");
      grad.addColorStop(1, "rgba(83,58,253,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }

    let W = 0, H = 0, dpr = 1, S = 20, fov = 900;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = host.clientWidth; H = host.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      S = Math.min(W, H) / 15.5;
      fov = Math.min(W, H) * 1.5;
    };
    resize();
    new ResizeObserver(resize).observe(host);

    // Camera
    let yaw = -0.6, pitch = 0.32, autoYaw = -0.6, yawT = yaw, pitchT = pitch;
    const mouse = { x: -9999, y: -9999, in: false };
    let drag = null;

    const project = (x, y, z, cy, sy, cp, sp) => {
      const X = x * S, Y = -y * S, Z = z * S;
      const x1 = X * cy + Z * sy;
      const z1 = -X * sy + Z * cy;
      const y2 = Y * cp - z1 * sp;
      const z2 = Y * sp + z1 * cp;
      const p = fov / (fov + z2);
      return [W / 2 + x1 * p, H * 0.57 + y2 * p, z2, p];
    };

    // Pulses
    const pulses = [];
    let waveId = 0;
    const visited = new Map();
    const spawn = (from, e, opts) => {
      if (pulses.length > 520) return;
      const ed = edges[e];
      pulses.push({ e, from, to: ed.a === from ? ed.b : ed.a, t: 0, sp: opts.sp || 0.05, life: opts.life || 0, wave: opts.wave || 0 });
    };
    const randomWalk = (from, life) => {
      const list = adj[from].filter((e) => edges[e].type !== 5 || Math.random() < 0.3);
      if (!list.length) return;
      // bias upwards: data rises through the building
      let e = list[(Math.random() * list.length) | 0];
      for (let k = 0; k < 2; k++) {
        const c = list[(Math.random() * list.length) | 0];
        const o = edges[c].a === from ? edges[c].b : edges[c].a;
        const oe = edges[e].a === from ? edges[e].b : edges[e].a;
        if (nodes[o].by > nodes[oe].by) e = c;
      }
      spawn(from, e, { life, sp: 0.035 + Math.random() * 0.03 });
    };
    const fireWave = (from) => {
      const id = ++waveId;
      const set = new Set([from]);
      visited.set(id, set);
      nodes[from].act = 1.6;
      adj[from].forEach((e) => spawn(from, e, { wave: id, sp: 0.09 }));
      setTimeout(() => visited.delete(id), 6000);
      updatePrediction(true);
    };

    // Prediction readout
    const predEl = $(".n-pred", host), confEl = $(".n-conf", host), confTxt = $(".n-conf-txt", host);
    const preds = ["Livraison à J-12", "Surcoût évité : 84 k€", "Risque levage : faible", "Béton : 48 m³ à commander", "Retard évité : 9 jours", "Sécurité : 14/14 EPI"];
    let predK = 0, lastPred = 0;
    const updatePrediction = (force) => {
      const now = performance.now();
      if (!force && now - lastPred < 4200) return;
      lastPred = now;
      predK = (predK + 1) % preds.length;
      const c = 86 + Math.round(Math.random() * 12);
      predEl.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 500, easing: "cubic-bezier(.16,1,.3,1)" });
      predEl.textContent = preds[predK];
      confEl.style.setProperty("--c", c + "%");
      confTxt.textContent = `Confiance ${c} %`;
    };

    const countEl = $(".n-count", host), sigEl = $(".n-signals", host);
    countEl.textContent = nodes.length;

    // Pointer
    const local = (e) => { const r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    host.addEventListener("pointermove", (e) => {
      [mouse.x, mouse.y] = local(e);
      mouse.in = true;
      if (drag) {
        autoYaw += (mouse.x - drag.x) * 0.008;
        pitchT = clamp(pitchT + (mouse.y - drag.y) * 0.004, -0.1, 0.8);
        drag.moved += Math.abs(mouse.x - drag.x) + Math.abs(mouse.y - drag.y);
        drag.x = mouse.x; drag.y = mouse.y;
      }
    });
    host.addEventListener("pointerleave", () => { mouse.in = false; mouse.x = mouse.y = -9999; drag = null; host.classList.remove("is-dragging"); });
    host.addEventListener("pointerdown", (e) => {
      [mouse.x, mouse.y] = local(e);
      drag = { x: mouse.x, y: mouse.y, moved: 0 };
      if (e.pointerType === "mouse") host.classList.add("is-dragging");
    });
    host.addEventListener("pointerup", () => {
      host.classList.remove("is-dragging");
      if (drag && drag.moved < 6) {
        let best = -1, bd = 1e9;
        nodes.forEach((n, i) => { const d = (n.px - mouse.x) ** 2 + (n.py - mouse.y) ** 2; if (d < bd) { bd = d; best = i; } });
        if (best >= 0) fireWave(best);
      }
      drag = null;
    });

    let visible = true;
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(host);

    let lastSpawn = 0;
    const R = 120;
    const order = nodes.map((_, i) => i);

    const frame = (t) => {
      if (!visible && !reduceMotion) { requestAnimationFrame(frame); return; }
      const time = t * 0.001;

      // camera
      if (!reduceMotion) autoYaw += drag ? 0 : 0.0016;
      const mx = mouse.in ? mouse.x / W - 0.5 : 0;
      const my = mouse.in ? mouse.y / H - 0.5 : 0;
      yawT = autoYaw + mx * 0.9;
      const pT = drag ? pitchT : clamp(pitchT + my * 0.35, -0.1, 0.8);
      yaw += (yawT - yaw) * 0.06;
      pitch += (pT - pitch) * 0.06;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);

      // ambient pulses rising from the ground floor
      if (!reduceMotion && t - lastSpawn > 110) {
        lastSpawn = t;
        const g = byFloor[0];
        randomWalk(g[(Math.random() * g.length) | 0], 14);
        if (Math.random() < 0.5) randomWalk(cloudStart + ((Math.random() * CLOUD) | 0), 5);
      }

      // project nodes
      let zMin = 1e9, zMax = -1e9;
      for (let ni = 0; ni < nodes.length; ni++) {
        const n = nodes[ni];
        if (n.kind === "a" && !reduceMotion) {
          n.x = n.bx + Math.sin(time * 0.5 + n.ph) * 0.25;
          n.y = n.by + Math.cos(time * 0.4 + n.ph) * 0.25;
        }
        const [px, py, pz, ps] = project(n.x, n.y, n.z, cy, sy, cp, sp);
        // cursor interaction: glow + magnetic push
        const dx = px - mouse.x, dy = py - mouse.y;
        const d = Math.hypot(dx, dy);
        let tox = 0, toy = 0;
        if (d < R) {
          const f = 1 - d / R;
          n.act = Math.max(n.act, f * 0.95);
          tox = (dx / (d || 1)) * f * 16;
          toy = (dy / (d || 1)) * f * 16;
          if (!reduceMotion && Math.random() < f * 0.03) randomWalk(ni, 6);
        }
        n.ox += (tox - n.ox) * 0.18;
        n.oy += (toy - n.oy) * 0.18;
        n.px = px + n.ox; n.py = py + n.oy; n.pz = pz; n.ps = ps;
        if (pz < zMin) zMin = pz;
        if (pz > zMax) zMax = pz;
      }
      const depth = (z) => 1 - clamp((z - zMin) / (zMax - zMin || 1)) * 0.75;

      ctx.clearRect(0, 0, W, H);

      // ground grid
      ctx.lineWidth = 1;
      for (const [a, b] of ground) {
        const pa = project(a[0], a[1], a[2], cy, sy, cp, sp);
        const pb = project(b[0], b[1], b[2], cy, sy, cp, sp);
        ctx.strokeStyle = `rgba(131,155,200,${0.16 * depth((pa[2] + pb[2]) / 2)})`;
        ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke();
      }

      // edges — batched by colour / width / quantised alpha (fast)
      const buckets = new Map();
      for (const e of edges) {
        const a = nodes[e.a], b = nodes[e.b];
        const dp = depth((a.pz + b.pz) / 2);
        const act = Math.min(1, (a.act + b.act) * 0.6);
        let alpha, col, lw;
        switch (e.type) {
          case 0: alpha = 0.24 + act * 0.6; col = "83,58,253"; lw = 1.1; break;
          case 1: alpha = 0.07 + act * 0.4; col = "115,137,255"; lw = 0.8; break;
          case 2: alpha = 0.6; col = "6,27,49"; lw = 1.3; break;
          case 3: alpha = 0.35; col = "6,27,49"; lw = 0.8; break;
          case 4: alpha = 0.08 + act * 0.3; col = "127,113,230"; lw = 0.7; break;
          default: alpha = 0.1 + act * 0.35; col = "131,155,200"; lw = 0.7;
        }
        const q = Math.round(alpha * dp * 20) / 20;
        if (q <= 0) continue;
        const key = col + "|" + lw + "|" + q;
        let arr = buckets.get(key);
        if (!arr) buckets.set(key, (arr = []));
        arr.push(a.px, a.py, b.px, b.py);
      }
      buckets.forEach((arr, key) => {
        const [col, lw, q] = key.split("|");
        ctx.strokeStyle = `rgba(${col},${q})`;
        ctx.lineWidth = +lw;
        ctx.beginPath();
        for (let k = 0; k < arr.length; k += 4) { ctx.moveTo(arr[k], arr[k + 1]); ctx.lineTo(arr[k + 2], arr[k + 3]); }
        ctx.stroke();
      });

      // cursor synapses
      if (mouse.in) {
        let links = 0;
        for (const n of nodes) {
          if (links > 16) break;
          const d = Math.hypot(n.px - mouse.x, n.py - mouse.y);
          if (d < R * 0.9) {
            links++;
            ctx.strokeStyle = `rgba(83,58,253,${(1 - d / (R * 0.9)) * 0.55})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath(); ctx.moveTo(mouse.x, mouse.y); ctx.lineTo(n.px, n.py); ctx.stroke();
          }
        }
        ctx.fillStyle = "rgba(83,58,253,.9)";
        ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 3, 0, 6.29); ctx.fill();
      }

      // nodes (back to front)
      order.sort((i, j) => nodes[j].pz - nodes[i].pz);
      for (const i of order) {
        const n = nodes[i];
        const dp = depth(n.pz);
        const pulse = n.kind === "b" ? 0.15 * Math.sin(time * 2 + n.ph) : 0;
        const r = (n.kind === "a" ? 1.1 : n.kind === "c" ? 1.4 : 1.9) * n.ps * (1 + n.act * 1.3 + pulse);
        if (n.act > 0.05) {
          const g = r * 9 * Math.min(1, n.act);
          ctx.globalAlpha = Math.min(1, n.act) * dp;
          ctx.drawImage(sprite, n.px - g, n.py - g, g * 2, g * 2);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = n.kind === "c" ? `rgba(6,27,49,${0.8 * dp})`
          : n.kind === "a" ? `rgba(115,137,255,${0.55 * dp})`
          : `rgba(83,58,253,${(0.55 + n.act * 0.45) * dp + 0.1})`;
        ctx.beginPath(); ctx.arc(n.px, n.py, r, 0, 6.29); ctx.fill();
        if (!reduceMotion) n.act *= 0.955;
      }

      // pulses
      for (let k = pulses.length - 1; k >= 0; k--) {
        const p = pulses[k];
        p.t += p.sp;
        const a = nodes[p.from], b = nodes[p.to];
        const x = a.px + (b.px - a.px) * Math.min(p.t, 1);
        const y = a.py + (b.py - a.py) * Math.min(p.t, 1);
        const s = 7 * b.ps * (p.wave ? 1.3 : 1);
        ctx.drawImage(sprite, x - s, y - s, s * 2, s * 2);
        if (p.t >= 1) {
          pulses.splice(k, 1);
          b.act = Math.max(b.act, p.wave ? 1.3 : 0.9);
          if (p.wave) {
            const set = visited.get(p.wave);
            if (set && !set.has(p.to)) {
              set.add(p.to);
              adj[p.to].forEach((e) => {
                const o = edges[e].a === p.to ? edges[e].b : edges[e].a;
                if (!set.has(o) && edges[e].type !== 5) spawn(p.to, e, { wave: p.wave, sp: 0.09 });
              });
            }
          } else if (p.life > 0) randomWalk(p.to, p.life - 1);
        }
      }

      // tags follow their neurons in 3D
      for (const tg of tags) {
        const n = nodes[tg.i];
        const dp = depth(n.pz);
        tg.el.style.transform = `translate3d(${(n.px + 12).toFixed(1)}px, ${(n.py - 15).toFixed(1)}px, 0) scale(${(0.82 + dp * 0.22).toFixed(3)})`;
        tg.el.style.opacity = (0.25 + dp * 0.75).toFixed(2);
        tg.el.style.zIndex = Math.round(dp * 100);
        tg.el.classList.toggle("is-hot", n.act > 0.55);
      }

      sigEl.textContent = pulses.length;
      if (!reduceMotion) updatePrediction(false);
      if (!reduceMotion) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------
     B. Booking calendar — animated cursor picks a date and a time
     ------------------------------------------------------------------ */
  const bk = $("[data-booking]");
  if (bk) {
    const cursor = $(".bk-cursor", bk);
    const ripple = $(".bk-ripple", bk);
    const days = $$(".cal-day:not(.is-off)", bk);
    const slots = $$(".slot", bk);
    const slotsWrap = $(".bk-slots", bk);
    const title = $(".bk-slots-title", bk);
    const confirm = $(".bk-confirm", bk);
    const doneTxt = $(".bk-done-txt", bk);
    const chip = $(".booking-chip");
    slots.forEach((s, i) => s.style.setProperty("--i", i));

    let selDay = null, selSlot = null;
    const dayLabel = (d) => {
      const s = new Date(2027, 0, d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      return s.charAt(0).toUpperCase() + s.slice(1);
    };
    const selectDay = (el) => {
      days.forEach((d) => d.classList.toggle("is-selected", d === el));
      selDay = +el.dataset.day;
      selSlot = null;
      slots.forEach((s) => s.classList.remove("is-selected"));
      slotsWrap.classList.add("is-open");
      title.textContent = dayLabel(selDay);
      confirm.disabled = true;
    };
    const selectSlot = (el) => {
      if (!selDay) return;
      slots.forEach((s) => s.classList.toggle("is-selected", s === el));
      selSlot = el.dataset.slot;
      confirm.disabled = false;
      confirm.textContent = `Confirmer · ${selSlot}`;
    };
    const finish = () => {
      if (!selDay || !selSlot) return;
      doneTxt.textContent = `${dayLabel(selDay)} · ${selSlot}`;
      bk.classList.add("is-done");
      chip && chip.classList.add("is-on");
    };
    const reset = () => {
      bk.classList.remove("is-done");
      chip && chip.classList.remove("is-on");
      days.forEach((d) => d.classList.remove("is-selected", "is-hover"));
      slots.forEach((s) => s.classList.remove("is-selected", "is-hover"));
      slotsWrap.classList.remove("is-open");
      title.textContent = "Sélectionnez une date";
      confirm.disabled = true;
      confirm.textContent = "Confirmer le créneau";
      selDay = selSlot = null;
    };

    // Manual use
    days.forEach((d) => d.addEventListener("click", () => selectDay(d)));
    slots.forEach((s) => s.addEventListener("click", () => selectSlot(s)));
    confirm.addEventListener("click", finish);
    $(".bk-done", bk).addEventListener("click", reset);

    if (reduceMotion) {
      selectDay(days.find((d) => d.dataset.day === "14"));
      selectSlot(slots[1]);
      cursor.style.display = "none";
    } else {
      let user = false, visible = false, leaveTimer;
      bk.addEventListener("pointerenter", () => { user = true; bk.classList.add("is-user"); clearTimeout(leaveTimer); });
      bk.addEventListener("pointerleave", () => {
        leaveTimer = setTimeout(() => { user = false; bk.classList.remove("is-user"); }, 2500);
      });
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.4 }).observe(bk);

      const ABORT = {};
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const step = async (ms) => { await sleep(ms); if (user || !visible) throw ABORT; };
      const posOf = (el) => {
        let x = 0, y = 0, n = el;
        while (n && n !== bk) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
        return [x + el.offsetWidth * 0.5, y + el.offsetHeight * 0.5];
      };
      const moveTo = async (el) => {
        const [x, y] = posOf(el);
        bk.style.setProperty("--cx", `${x - 5}px`);
        bk.style.setProperty("--cy", `${y - 6}px`);
        await step(950);
        el.classList.add("is-hover");
      };
      const clickOn = async (el, action) => {
        const [x, y] = posOf(el);
        cursor.classList.add("is-click");
        el.classList.add("is-press");
        ripple.style.setProperty("--rx2", `${x}px`);
        ripple.style.setProperty("--ry2", `${y}px`);
        ripple.classList.remove("go"); void ripple.offsetWidth; ripple.classList.add("go");
        await sleep(160);
        cursor.classList.remove("is-click");
        el.classList.remove("is-press", "is-hover");
        action();
      };
      const park = () => {
        bk.style.setProperty("--cx", `${bk.clientWidth - 40}px`);
        bk.style.setProperty("--cy", `${bk.clientHeight - 30}px`);
      };
      const combos = [["14", 1], ["20", 3], ["8", 0], ["27", 2]];
      let k = 0;
      park();

      (async () => {
        for (;;) {
          if (user || !visible) { await sleep(400); continue; }
          const [d, s] = combos[k++ % combos.length];
          const dayEl = days.find((x) => x.dataset.day === d);
          const slotEl = slots[s];
          try {
            reset();
            await step(500);
            await moveTo(dayEl); await step(220);
            await clickOn(dayEl, () => selectDay(dayEl)); await step(700);
            await moveTo(slotEl); await step(200);
            await clickOn(slotEl, () => selectSlot(slotEl)); await step(500);
            await moveTo(confirm); await step(250);
            await clickOn(confirm, finish);
            park();
            await step(3200);
          } catch (err) {
            if (err !== ABORT) throw err;
            [...days, ...slots, confirm].forEach((el) => el.classList.remove("is-hover", "is-press"));
          }
        }
      })();
    }
  }
})();
