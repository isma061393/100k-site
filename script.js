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
