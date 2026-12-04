(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ------------------------------------------------------------------
     1. Split headings into words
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
      } else addWord(n);
    });
    el.classList.add("split");
  });

  /* ------------------------------------------------------------------
     2. Reveal on scroll + counters
     ------------------------------------------------------------------ */
  const revealTargets = $$(".reveal, .reveal-scale, .split, .label");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealTargets.forEach((el) => el.classList.add("is-visible"));
  } else {
    const revealIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("is-visible");
        revealIO.unobserve(e.target);
        const d = parseFloat(e.target.style.getPropertyValue("--d")) || 0;
        setTimeout(() => e.target.style.setProperty("--d", "0ms"), d + 1300);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    revealTargets.forEach((el) => revealIO.observe(el));
  }

  const fmt = (v) => Math.round(v).toLocaleString("fr-FR");
  const countIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      countIO.unobserve(e.target);
      const el = e.target;
      const target = parseFloat(el.dataset.count);
      if (reduceMotion) { el.textContent = fmt(target); return; }
      const t0 = performance.now();
      const tick = (t) => {
        const p = clamp((t - t0) / 1900);
        el.textContent = fmt(target * (1 - Math.pow(1 - p, 4)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, { threshold: 0.5 });
  $$("[data-count]").forEach((el) => countIO.observe(el));

  /* ------------------------------------------------------------------
     3. Tilt + spotlight, magnetic buttons, custom cursor
     ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    $$(".tilt").forEach((el) => {
      const max = parseFloat(el.dataset.tilt || "5");
      el.addEventListener("pointermove", (e) => {
        if (el.classList.contains("is-dragging")) return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        el.style.setProperty("--mx", `${x * 100}%`);
        el.style.setProperty("--my", `${y * 100}%`);
        el.style.transform = `perspective(1000px) rotateX(${(0.5 - y) * max}deg) rotateY(${(x - 0.5) * max}deg) translateY(-4px)`;
      });
      el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    });

    $$(".btn").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        const x = e.clientX - r.left, y = e.clientY - r.top;
        btn.style.setProperty("--mx", `${x}px`);
        btn.style.setProperty("--my", `${y}px`);
        if (btn.classList.contains("magnetic")) btn.style.transform = `translate(${(x - r.width / 2) * 0.16}px, ${(y - r.height / 2) * 0.28}px)`;
      });
      btn.addEventListener("pointerleave", () => { btn.style.transform = ""; });
    });

    const cursor = $(".cursor");
    let cx = 0, cy = 0, tx = 0, ty = 0;
    window.addEventListener("pointermove", (e) => { tx = e.clientX; ty = e.clientY; cursor.classList.add("is-on"); }, { passive: true });
    document.addEventListener("pointerleave", () => cursor.classList.remove("is-on"));
    document.addEventListener("pointerover", (e) => {
      const t = e.target;
      cursor.classList.toggle("is-drag", !!t.closest(".ba"));
      cursor.classList.toggle("is-hover", !t.closest(".ba") && !!t.closest("a, button, .trade, .rv, .member, .value"));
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
     4. Hero background — reactive dot grid
     ------------------------------------------------------------------ */
  const canvas = $(".hero-canvas");
  if (canvas && !reduceMotion) {
    const ctx = canvas.getContext("2d");
    const hero = $(".hero");
    let w, h, pts = [];
    const mouse = { x: -9999, y: -9999 };
    const GAP = 30, R = 170;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = hero.clientWidth; h = hero.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pts = [];
      for (let y = GAP / 2; y < h; y += GAP) for (let x = GAP / 2; x < w; x += GAP) pts.push({ x, y, ox: x, oy: y });
    };
    resize();
    window.addEventListener("resize", resize);
    hero.addEventListener("pointermove", (e) => { const r = hero.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    hero.addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
    let visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);
    const draw = (t) => {
      if (visible) {
        ctx.clearRect(0, 0, w, h);
        const time = t * 0.0006;
        for (const p of pts) {
          const dx = p.ox - mouse.x, dy = p.oy - mouse.y;
          const d = Math.hypot(dx, dy);
          const wave = Math.sin(p.ox * 0.012 + time) * Math.cos(p.oy * 0.014 + time * 0.8);
          let ox = 0, oy = 0, a = 0.1 + wave * 0.05, s = 1.2;
          if (d < R) { const f = 1 - d / R; ox = (dx / (d || 1)) * f * 14; oy = (dy / (d || 1)) * f * 14; a += f * 0.7; s += f * 1.6; }
          p.x += (p.ox + ox - p.x) * 0.15;
          p.y += (p.oy + oy - p.y) * 0.15;
          ctx.fillStyle = `rgba(83,58,253,${a})`;
          ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
        }
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  /* ------------------------------------------------------------------
     5. Before / after sliders
     ------------------------------------------------------------------ */
  const initBA = (ba) => {
    let pos = 50, anim = null;
    const set = (p) => {
      pos = clamp(p, 0, 100);
      ba.style.setProperty("--pos", pos + "%");
      ba.setAttribute("aria-valuenow", Math.round(pos));
      const tb = $(".ba-tag-before", ba), ta = $(".ba-tag-after", ba);
      if (tb) tb.style.opacity = pos < 12 ? 0 : 1;
      if (ta) ta.style.opacity = pos > 88 ? 0 : 1;
    };
    const tween = (to, dur = 900) => new Promise((res) => {
      cancelAnimationFrame(anim);
      const from = pos, t0 = performance.now();
      const step = (t) => {
        const p = clamp((t - t0) / dur);
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        set(from + (to - from) * e);
        if (p < 1) anim = requestAnimationFrame(step); else res();
      };
      anim = requestAnimationFrame(step);
    });
    const fromEvent = (e) => { const r = ba.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * 100; };
    let dragging = false, touched = false;
    ba.addEventListener("pointerdown", (e) => {
      dragging = true; touched = true;
      cancelAnimationFrame(anim);
      ba.classList.add("is-dragging", "was-used");
      ba.setPointerCapture(e.pointerId);
      set(fromEvent(e));
    });
    ba.addEventListener("pointermove", (e) => {
      if (dragging) set(fromEvent(e));
      else if (finePointer && !reduceMotion && touched) set(pos + (fromEvent(e) - pos) * 0.12);
    });
    const end = () => { dragging = false; ba.classList.remove("is-dragging"); };
    ba.addEventListener("pointerup", end);
    ba.addEventListener("pointercancel", end);
    ba.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { set(pos - 5); ba.classList.add("was-used"); e.preventDefault(); }
      if (e.key === "ArrowRight") { set(pos + 5); ba.classList.add("was-used"); e.preventDefault(); }
    });
    set(50);
    ba._ba = { set, tween, isTouched: () => touched };
    // Intro sweep: show the "after", then the "before", then settle at half
    if (!reduceMotion) {
      const io = new IntersectionObserver(async ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        await sleep(ba.hasAttribute("data-intro") ? 900 : 300);
        if (touched) return;
        await tween(85, 1100); if (touched) return;
        await tween(12, 1400); if (touched) return;
        await tween(50, 1000);
      }, { threshold: 0.5 });
      io.observe(ba);
    }
  };
  $$("[data-ba]").forEach(initBA);

  /* ------------------------------------------------------------------
     6. Avant / Après — trade tabs
     ------------------------------------------------------------------ */
  const CASES = [
    {
      key: "plomb", kicker: "Plombier · Patrick", title: "Une salle de bain des années 80 devenue spa",
      dur: "12 jours", budget: "14 800 €",
      list: ["Douche à l'italienne et baignoire îlot", "Plomberie entièrement refaite, zéro fuite", "Meuble vasque suspendu, bois et béton ciré"],
      plus: "La pièce que tous les acheteurs regardent en premier",
      face: "img/face-patrick.webp", name: "Patrick", role: "Maître plombier · 22 ans de métier",
      alt: ["Salle de bain rénovée, douche et baignoire neuves", "La même salle de bain avant les travaux, vieillie"],
    },
    {
      key: "elec", kicker: "Électricien · Hugo", title: "Un tableau dangereux remis aux normes",
      dur: "3 jours", budget: "3 900 €",
      list: ["Câbles volants supprimés, circuits repérés", "Tableau neuf avec protections différentielles", "Attestation de conformité remise au client"],
      plus: "Une famille en sécurité et un diagnostic électrique qui rassure",
      face: "img/face-hugo.webp", name: "Hugo", role: "Électricien · spécialiste éclairage",
      alt: ["Tableau électrique neuf et ordonné", "Le tableau avant intervention, câbles en désordre"],
    },
    {
      key: "renov", kicker: "Rénovateur · Laurent", title: "Un séjour sombre transformé en pièce de vie",
      dur: "5 semaines", budget: "27 500 €",
      list: ["Murs et plafonds repris, peinture mate", "Parquet chêne posé sur toute la surface", "Éclairage sur rail et menuiseries rafraîchies"],
      plus: "Des m² mieux vécus et un bien qui se démarque à la revente",
      face: "img/face-laurent.webp", name: "Laurent", role: "Rénovation intérieure · chef d'équipe",
      alt: ["Séjour rénové, lumineux et chaleureux", "Le même séjour avant rénovation, terne et abîmé"],
    },
    {
      key: "jardin", kicker: "Paysagiste · Isabelle", title: "Un extérieur grillé devenu entrée de prestige",
      dur: "2 semaines", budget: "11 200 €",
      list: ["Gazon refait et arrosage automatique", "Allée en dalles sur lit de gravier", "Jardinières et plantations persistantes"],
      plus: "Une première impression parfaite, dès le portail",
      face: "img/face-isabelle.webp", name: "Isabelle", role: "Paysagiste · conception & plantation",
      alt: ["Façade et jardin après aménagement paysager", "Le même extérieur avant, pelouse grillée"],
    },
  ];
  const caseBA = $(".ba-case");
  const info = $(".case-info");
  const tabs = $$(".tab");
  const ink = $(".tab-ink");
  if (caseBA && info) {
    // Preload all case images
    CASES.forEach((c) => ["apres", "avant"].forEach((s) => { const i = new Image(); i.src = `img/ba-${c.key}-${s}.webp`; }));
    const moveInk = (tab) => {
      ink.style.width = tab.offsetWidth + "px";
      ink.style.transform = `translateX(${tab.offsetLeft}px)`;
    };
    const fill = (c) => {
      $(".case-kicker", info).textContent = c.kicker;
      $(".case-title", info).textContent = c.title;
      $(".case-dur", info).textContent = c.dur;
      $(".case-budget", info).textContent = c.budget;
      const ul = $(".case-list", info);
      ul.textContent = "";
      c.list.forEach((t) => { const li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
      $(".case-plus span", info).textContent = c.plus;
      const who = $(".case-who", info);
      $("img", who).src = c.face;
      $("b", who).textContent = c.name;
      $("small", who).textContent = c.role;
      const after = $(".ba-after", caseBA), before = $(".ba-before", caseBA);
      after.src = `img/ba-${c.key}-apres.webp`; after.alt = c.alt[0];
      before.src = `img/ba-${c.key}-avant.webp`; before.alt = c.alt[1];
    };
    let current = 0;
    const show = async (k) => {
      if (k === current) return;
      current = k;
      tabs.forEach((t, i) => { t.classList.toggle("is-active", i === k); t.setAttribute("aria-selected", i === k); });
      moveInk(tabs[k]);
      caseBA.classList.add("is-swapping");
      info.classList.add("is-swapping");
      await sleep(reduceMotion ? 0 : 380);
      fill(CASES[k]);
      caseBA.classList.remove("is-swapping");
      info.classList.remove("is-swapping");
      if (caseBA._ba && !reduceMotion) { caseBA._ba.set(100); caseBA._ba.tween(50, 1100); }
    };
    fill(CASES[0]);
    tabs.forEach((t, i) => t.addEventListener("click", () => show(i)));
    requestAnimationFrame(() => moveInk(tabs[0]));
    window.addEventListener("resize", () => moveInk(tabs[current]));
    if (document.fonts) document.fonts.ready.then(() => moveInk(tabs[current]));
  }

  /* ------------------------------------------------------------------
     7. Booking calendar (real dates from today) + demo cursor
     ------------------------------------------------------------------ */
  const bk = $("[data-booking]");
  if (bk) {
    const daysWrap = $(".bk-days", bk);
    const monthName = $(".bk-month-name", bk);
    const types = $$(".type", bk);
    const slots = $$(".slot", bk);
    const slotsWrap = $(".bk-slots", bk);
    const confirm = $(".bk-confirm", bk);
    const doneTxt = $(".bk-done-txt", bk);
    const chip = $(".booking-chip");
    const cursor = $(".bk-cursor", bk);
    const ripple = $(".bk-ripple", bk);
    slots.forEach((s, i) => s.style.setProperty("--i", i));

    // Month to show: current month, or next month if fewer than 8 bookable days remain
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const bookable = (d) => d > today && d.getDay() !== 0;
    let view = new Date(today.getFullYear(), today.getMonth(), 1);
    const countBookable = (m) => {
      let n = 0;
      const last = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      for (let d = 1; d <= last; d++) if (bookable(new Date(m.getFullYear(), m.getMonth(), d))) n++;
      return n;
    };
    if (countBookable(view) < 8) view = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    monthName.textContent = view.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    const offset = (view.getDay() + 6) % 7;
    for (let k = 0; k < offset; k++) { const s = document.createElement("span"); s.className = "cal-empty"; daysWrap.appendChild(s); }
    const lastDay = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= lastDay; d++) {
      const date = new Date(view.getFullYear(), view.getMonth(), d);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cal-day";
      b.textContent = d;
      b.dataset.day = d;
      if (date.getTime() === today.getTime()) b.classList.add("is-today");
      if (!bookable(date)) { b.classList.add("is-off"); b.disabled = true; }
      b.setAttribute("aria-label", date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }));
      daysWrap.appendChild(b);
    }
    const days = $$(".cal-day:not(.is-off)", bk);

    let selType = null, selDay = null, selSlot = null;
    const dayLabel = (d) => {
      const s = new Date(view.getFullYear(), view.getMonth(), d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
      return s.charAt(0).toUpperCase() + s.slice(1);
    };
    const refresh = () => {
      bk.classList.toggle("bk-locked", !selType);
      if (!selType) confirm.textContent = "Choisissez votre projet";
      else if (!selDay) confirm.textContent = "Choisissez votre jour";
      else if (!selSlot) confirm.textContent = "Choisissez votre heure";
      else confirm.textContent = `Réserver ma visite · ${selSlot}`;
      confirm.disabled = !(selType && selDay && selSlot);
    };
    const selectType = (el) => {
      types.forEach((t) => { t.classList.toggle("is-selected", t === el); t.setAttribute("aria-checked", t === el); });
      selType = el.dataset.type;
      refresh();
    };
    const selectDay = (el) => {
      days.forEach((d) => d.classList.toggle("is-selected", d === el));
      selDay = +el.dataset.day;
      selSlot = null;
      slots.forEach((s) => s.classList.remove("is-selected"));
      slotsWrap.classList.add("is-open");
      $(".bk-slots-title", bk).textContent = dayLabel(selDay);
      refresh();
    };
    const selectSlot = (el) => {
      if (!selDay) return;
      slots.forEach((s) => s.classList.toggle("is-selected", s === el));
      selSlot = el.dataset.slot;
      refresh();
    };
    const finish = () => {
      if (confirm.disabled) return;
      doneTxt.textContent = `${selType} · ${dayLabel(selDay)} à ${selSlot}`;
      bk.classList.add("is-done");
      if (chip) chip.classList.add("is-on");
    };
    const reset = () => {
      bk.classList.remove("is-done");
      if (chip) chip.classList.remove("is-on");
      [...types, ...days, ...slots].forEach((el) => el.classList.remove("is-selected", "is-hover"));
      slotsWrap.classList.remove("is-open");
      $(".bk-slots-title", bk).textContent = "3. Votre heure";
      selType = selDay = selSlot = null;
      refresh();
    };
    types.forEach((t) => t.addEventListener("click", () => selectType(t)));
    days.forEach((d) => d.addEventListener("click", () => selectDay(d)));
    slots.forEach((s) => s.addEventListener("click", () => selectSlot(s)));
    bk.addEventListener("submit", (e) => { e.preventDefault(); finish(); });
    $(".bk-again", bk).addEventListener("click", reset);
    refresh();

    // Demo: an animated cursor books a slot until the visitor takes over
    if (!reduceMotion && days.length) {
      let user = false, visible = false, leaveTimer;
      const takeOver = () => {
        if (!user) { user = true; bk.classList.add("is-user"); reset(); }
        clearTimeout(leaveTimer);
      };
      bk.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") takeOver(); });
      bk.addEventListener("pointerdown", takeOver);
      bk.addEventListener("focusin", takeOver);
      bk.addEventListener("pointerleave", () => {
        leaveTimer = setTimeout(() => {
          if (selType || selDay || bk.classList.contains("is-done")) return; // keep the visitor's choice
          user = false; bk.classList.remove("is-user");
        }, 4000);
      });
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.35 }).observe(bk);

      const ABORT = {};
      const step = async (ms) => { await sleep(ms); if (user || !visible) throw ABORT; };
      const posOf = (el) => {
        let x = 0, y = 0, n = el;
        while (n && n !== bk) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
        return [x + el.offsetWidth * 0.5, y + el.offsetHeight * 0.5];
      };
      const moveTo = async (el) => {
        const [x, y] = posOf(el);
        bk.style.setProperty("--cx", `${x - 5}px`);
        bk.style.setProperty("--cy", `${y - 5}px`);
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
        bk.style.setProperty("--cy", `${bk.clientHeight - 24}px`);
      };
      park();
      let k = 0;
      (async () => {
        for (;;) {
          if (user || !visible) { await sleep(400); continue; }
          const typeEl = types[k % types.length];
          const dayEl = days[Math.min(days.length - 1, 2 + ((k * 5) % Math.max(1, days.length - 2)))];
          const slotEl = slots[(k * 2 + 1) % slots.length];
          k++;
          try {
            reset();
            await step(600);
            await moveTo(typeEl); await step(200);
            await clickOn(typeEl, () => selectType(typeEl)); await step(450);
            await moveTo(dayEl); await step(200);
            await clickOn(dayEl, () => selectDay(dayEl)); await step(650);
            await moveTo(slotEl); await step(200);
            await clickOn(slotEl, () => selectSlot(slotEl)); await step(450);
            await moveTo(confirm); await step(250);
            await clickOn(confirm, finish);
            park();
            await step(3400);
          } catch (err) {
            if (err !== ABORT) throw err;
            [...types, ...days, ...slots, confirm].forEach((el) => el.classList.remove("is-hover", "is-press"));
          }
        }
      })();
    }
  }

  /* ------------------------------------------------------------------
     8. Quote words light up while scrolling
     ------------------------------------------------------------------ */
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
        } else if (n.nodeType === 1) walk(n, hl || n.classList.contains("hl"));
      });
    };
    walk(quote, false);
    qWords = $$(".qw", quote);
  }

  /* ------------------------------------------------------------------
     9. Scroll-linked effects
     ------------------------------------------------------------------ */
  const nav = $(".nav");
  const progress = $(".progress");
  const mesh = $(".hero-mesh");
  const heroStage = $(".hero-visual");
  const finalImg = $(".final-img");
  const timeline = $("[data-timeline]");
  const tlSteps = $$(".tl-step");
  const sticky = $(".sticky-cta");
  const devis = $("#devis");
  const navLinks = $$(".nav-links a");
  const sections = navLinks.map((a) => $(a.getAttribute("href")));
  let lastY = window.scrollY, ticking = false;

  const onScroll = () => {
    const y = window.scrollY;
    const vh = window.innerHeight;
    const docH = document.documentElement.scrollHeight - vh;
    progress.style.setProperty("--p", docH > 0 ? y / docH : 0);
    nav.classList.toggle("is-scrolled", y > 20);
    nav.classList.toggle("is-hidden", y > lastY && y > 500);
    lastY = y;

    if (!reduceMotion) {
      if (mesh && y < vh * 1.2) mesh.style.translate = `0 ${y * 0.35}px`;
      if (heroStage && y < vh) heroStage.style.translate = `0 ${y * -0.06}px`;
      if (finalImg) {
        const r = finalImg.parentElement.getBoundingClientRect();
        if (r.top < vh && r.bottom > 0) finalImg.style.transform = `translateY(${(r.top / vh) * -8}%)`;
      }
    }
    if (timeline) {
      const r = timeline.getBoundingClientRect();
      const p = reduceMotion ? 1 : clamp((vh * 0.8 - r.top) / (r.height + vh * 0.2));
      timeline.style.setProperty("--tl", p);
      tlSteps.forEach((s, i) => s.classList.toggle("is-lit", p > (i + 0.2) / tlSteps.length));
    }
    if (qWords.length) {
      const r = quote.getBoundingClientRect();
      const p = reduceMotion ? 1 : clamp((vh * 0.85 - r.top) / (r.height + vh * 0.3));
      const lit = Math.round(p * qWords.length);
      qWords.forEach((w, i) => w.classList.toggle("on", i < lit));
    }
    if (sticky && devis) {
      const r = devis.getBoundingClientRect();
      sticky.classList.toggle("is-hidden", y < vh * 0.6 || (r.top < vh && r.bottom > 0));
    }
    let current = -1;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top < vh * 0.4) current = i; });
    navLinks.forEach((a, i) => a.classList.toggle("is-active", i === current));
    ticking = false;
  };
  window.addEventListener("scroll", () => { if (!ticking) { requestAnimationFrame(onScroll); ticking = true; } }, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  // Smooth anchors
  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      if (id.length < 2) { e.preventDefault(); window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); return; }
      const t = $(id);
      if (!t) return;
      e.preventDefault();
      window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - (id === "#devis" ? 20 : 64), behavior: reduceMotion ? "auto" : "smooth" });
    });
  });
})();
