// ECS workshop interactions. Everything works without this file; it only adds motion and toys.
// Saved state (missions, gears, power, signed pass) stays in this browser's localStorage.
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const store = {
    get(k, d) { try { const v = localStorage.getItem("ecs:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("ecs:" + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.documentElement.classList.add("js");
  document.body.classList.add("js");

  // ---------- menu ----------
  const menuBtn = $(".menu-btn"), nav = $("#top-nav");
  menuBtn?.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });

  // ---------- search ----------
  const q = $("#q"), out = $("#q-results");
  let index = null;
  const loadIndex = async () => (index ??= await fetch("/search.json").then((r) => r.json()).catch(() => []));
  q?.addEventListener("focus", loadIndex);
  q?.addEventListener("input", async () => {
    const term = q.value.trim().toLowerCase();
    if (term.length < 2) { out.hidden = true; return; }
    const words = term.split(/\s+/);
    const hits = (await loadIndex())
      .map((p) => ({ p, score: words.reduce((s, w) => s + (p.title.toLowerCase().includes(w) ? 5 : 0) + (p.text.toLowerCase().includes(w) ? 1 : 0), 0) }))
      .filter((h) => h.score >= words.length).sort((a, b) => b.score - a.score).slice(0, 8);
    out.innerHTML = hits.length ? hits.map(({ p }) => {
      const i = p.text.toLowerCase().indexOf(words[0]);
      const snip = i >= 0 ? p.text.slice(Math.max(0, i - 40), i + 80) : p.text.slice(0, 100);
      return `<li><a href="${p.url}">${p.title}<small>…${snip.replace(/</g, "&lt;")}…</small></a></li>`;
    }).join("") : `<li><a>Nothing found. Sprocket may have hidden it.</a></li>`;
    out.hidden = false;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement?.tagName !== "INPUT") { e.preventDefault(); q?.focus(); }
    if (e.key === "Escape" && out) out.hidden = true;
  });
  document.addEventListener("click", (e) => { if (out && !e.target.closest(".search")) out.hidden = true; });

  // ---------- reveal + dividers light up ----------
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add(e.target.classList.contains("divider") ? "lit" : "in"); io.unobserve(e.target); }
  }, { threshold: 0.15 });
  $$(".reveal, .divider").forEach((el) => io.observe(el));

  // ---------- gears turn as you scroll ----------
  const spinners = $$("[data-spin]").map((g) => ({ g, base: g.getAttribute("transform") || "", k: Number(g.dataset.spin) }));
  let turbo = 1, ticking = false;
  const spin = () => {
    const a = window.scrollY * 0.35 * turbo;
    for (const s of spinners) s.g.setAttribute("transform", `${s.base} rotate(${(a * s.k).toFixed(1)})`);
    ticking = false;
  };
  if (!calm) {
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(spin); } }, { passive: true });
    // idle drift so the hero gears are never fully still
    let t = 0;
    const idle = () => { t += 0.4 * turbo; for (const s of spinners) if (s.g.closest(".hero-gears")) s.g.setAttribute("transform", `${s.base} rotate(${((window.scrollY * 0.35 + t) * s.k).toFixed(1)})`); requestAnimationFrame(idle); };
    if ($(".hero-gears")) requestAnimationFrame(idle);
  }

  // ---------- hero: parallax + power switch ----------
  const hero = $(".hero, .unit-hero");
  if (hero && !calm) {
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      $$("[data-depth]", hero).forEach((el) => { const d = Number(el.dataset.depth) * 14; el.style.transform = `translate(${(-x * d).toFixed(1)}px, ${(-y * d).toFixed(1)}px)`; });
    });
  }
  const power = $("[data-power-switch]"), heroEl = $(".hero");
  const setPower = (on) => {
    heroEl?.setAttribute("data-power", on ? "on" : "off");
    power?.setAttribute("aria-pressed", String(on));
    turbo = on ? 1 : 0.05;
    store.set("power", on);
  };
  if (power) { setPower(store.get("power", true)); power.addEventListener("click", () => setPower(power.getAttribute("aria-pressed") !== "true")); }

  // ---------- where are we in the school year ----------
  // School-year month index: August = 0 ... July = 11. Year runs mid-August to early June.
  const now = new Date();
  const monthIdx = (now.getMonth() + 5) % 12;
  const fy = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const yStart = new Date(fy, 7, 15), yEnd = new Date(fy + 1, 5, 5);
  const yearPct = Math.min(1, Math.max(0, (now - yStart) / (yEnd - yStart)));
  const stateOf = (el) => {
    const from = Number(el.dataset.from), to = Number(el.dataset.to);
    if (Number.isNaN(from)) return "queued";
    return monthIdx > to ? "done" : monthIdx >= from ? "now" : "queued";
  };
  $$(".led-list li").forEach((li, i) => {
    const st = stateOf(li);
    setTimeout(() => { li.dataset.st = st; const s = $("[data-state]", li); if (s) s.textContent = { done: "Built", now: "On the bench", queued: "Queued" }[st]; }, calm ? 0 : 250 + i * 180);
  });
  const fill = $("[data-year-fill]");
  if (fill) { requestAnimationFrame(() => (fill.style.width = `${Math.round(yearPct * 100)}%`)); $("[data-year-label]").textContent = `School year ${Math.round(yearPct * 100)}%`; }
  $$(".t-row").forEach((row) => row.classList.add(stateOf(row)));

  // ---------- workbench cards: flip + tilt + charge ----------
  $$(".bench-card").forEach((card) => {
    const flip = $(".flip", card);
    $$("[data-flip]", card).forEach((b) => b.addEventListener("click", () => {
      const on = card.classList.toggle("flipped");
      flip.style.transform = "";
      $(".back", card).setAttribute("aria-hidden", String(!on));
      $(".front", card).setAttribute("aria-hidden", String(on));
      $$(".back a, .back button", card).forEach((x) => (x.tabIndex = on ? 0 : -1));
    }));
    if (calm) return;
    card.addEventListener("pointermove", (e) => {
      if (card.classList.contains("flipped")) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      flip.style.transform = `rotateX(${((0.5 - y) * 8).toFixed(2)}deg) rotateY(${((x - 0.5) * 10).toFixed(2)}deg)`;
      card.style.setProperty("--mx", `${x * 100}%`); card.style.setProperty("--my", `${y * 100}%`);
    });
    card.addEventListener("pointerleave", () => { if (!card.classList.contains("flipped")) flip.style.transform = ""; });
  });
  $$("[data-charge]").forEach((c) => {
    const done = store.get("missions:" + c.dataset.charge, []);
    const total = done.length || 1, n = done.filter(Boolean).length;
    const cells = $$("i", c), lit = Math.round((n / total) * cells.length);
    cells.forEach((i, k) => i.classList.toggle("on", k < lit));
    c.title = `${n} missions done`;
  });

  // ---------- missions (unit pages) ----------
  const missions = $("[data-missions]");
  if (missions) {
    const key = "missions:" + missions.dataset.missions;
    const boxes = $$("input[data-mission]", missions);
    const saved = store.get(key, []);
    boxes.forEach((b, k) => (b.checked = !!saved[k]));
    const update = (celebrate) => {
      const state = boxes.map((b) => b.checked);
      store.set(key, state);
      const n = state.filter(Boolean).length;
      $$(".meter-cells i", missions).forEach((i, k) => i.classList.toggle("on", k < n));
      $("[data-meter-text]", missions).textContent = n === boxes.length ? "Fully charged!" : `${n} of ${boxes.length}`;
      $(".meter", missions).classList.toggle("full", n === boxes.length);
      if (celebrate && n === boxes.length) sparks($(".meter", missions));
    };
    boxes.forEach((b) => b.addEventListener("change", () => update(true)));
    update(false);
  }
  // little LED sparks burst
  function sparks(el) {
    if (calm || !el) return;
    const r = el.getBoundingClientRect();
    for (let k = 0; k < 26; k++) {
      const s = document.createElement("span");
      const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 120;
      Object.assign(s.style, { position: "fixed", left: `${r.left + r.width / 2}px`, top: `${r.top + r.height / 2}px`, width: "7px", height: "7px", borderRadius: "50%", zIndex: 80, pointerEvents: "none",
        background: ["#22d3ee", "#a78bfa", "#f472d0", "#f6d28a"][k % 4], boxShadow: "0 0 8px currentColor", transition: "transform .9s cubic-bezier(.1,.8,.3,1), opacity .9s" });
      document.body.append(s);
      requestAnimationFrame(() => { s.style.transform = `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px)`; s.style.opacity = "0"; });
      setTimeout(() => s.remove(), 1000);
    }
  }

  // ---------- screws: click to spin; take out all four and the panel wobbles ----------
  document.addEventListener("click", (e) => {
    const screw = e.target.closest(".screw");
    if (!screw) return;
    screw.classList.toggle("spun");
    const plate = screw.parentElement, all = $$(":scope > .screw", plate);
    if (all.length === 4 && all.every((s) => s.classList.contains("spun")) && !calm) {
      plate.animate([{ transform: "rotate(0)" }, { transform: "rotate(-2.5deg) translateY(6px)" }, { transform: "rotate(1.5deg)" }, { transform: "rotate(0)" }], { duration: 900, easing: "ease-out" });
    }
  });

  // ---------- Sprocket's loose gears ----------
  const TOTAL = $$(".jar-slot").length;
  const modal = $("#sprocket-modal");
  const renderJar = () => {
    const got = store.get("gears", []);
    $$(".jar-slot").forEach((s) => s.classList.toggle("full", got.includes(s.dataset.slot)));
    const note = $("[data-jar-note]");
    if (note && got.length) note.textContent = got.length >= TOTAL ? "All gears found. Sprocket is fixed (for now)." : `${got.length} of ${TOTAL} gears found. Keep looking on the unit pages.`;
    $$(".loose-gear").forEach((g) => { if (got.includes(g.dataset.gear)) g.hidden = true; });
  };
  $$(".loose-gear").forEach((g) => g.addEventListener("click", () => {
    const got = new Set(store.get("gears", []));
    got.add(g.dataset.gear);
    store.set("gears", [...got]);
    g.classList.add("got");
    sparks(g);
    setTimeout(() => { renderJar(); if (got.size >= TOTAL) modal?.showModal(); }, 700);
  }));
  $("[data-jar-reset]")?.addEventListener("click", () => { store.set("gears", []); modal.close(); location.reload(); });
  $$("[data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog")?.close()));
  renderJar();

  // ---------- pixel peeper (home) ----------
  const cv = $("[data-peeper]");
  if (cv) {
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    const img = new Image();
    let original = null;
    const CODE = {
      none: "# the original picture\n# every pixel is (red, green, blue), 0 to 255",
      gray: "for pixel in image:\n    avg = (pixel.red + pixel.green + pixel.blue) // 3\n    pixel.red = pixel.green = pixel.blue = avg",
      invert: "for pixel in image:\n    pixel.red   = 255 - pixel.red\n    pixel.green = 255 - pixel.green\n    pixel.blue  = 255 - pixel.blue",
      gullwing: "# dark pixels go cyan, bright pixels go pink\nfor pixel in image:\n    bright = (pixel.red + pixel.green + pixel.blue) / 765\n    pixel.red   = int(34 + 210 * bright)\n    pixel.green = int(211 - 97 * bright)\n    pixel.blue  = int(238 - 30 * bright)",
      pixel: "# copy one pixel over a 12 x 12 block\nfor y in range(0, height, 12):\n    for x in range(0, width, 12):\n        fill_block(x, y, 12, image.get(x, y))",
    };
    const apply = (f) => {
      if (!original) return;
      const d = new ImageData(new Uint8ClampedArray(original.data), original.width, original.height), p = d.data;
      if (f === "pixel") {
        const B = 12, W = d.width;
        for (let y = 0; y < d.height; y += B) for (let x = 0; x < W; x += B) {
          const o = (y * W + x) * 4;
          for (let yy = y; yy < Math.min(y + B, d.height); yy++) for (let xx = x; xx < Math.min(x + B, W); xx++) { const q = (yy * W + xx) * 4; p[q] = original.data[o]; p[q + 1] = original.data[o + 1]; p[q + 2] = original.data[o + 2]; }
        }
      } else for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], b = p[i + 2];
        if (f === "gray") { const a = (r + g + b) / 3; p[i] = p[i + 1] = p[i + 2] = a; }
        if (f === "invert") { p[i] = 255 - r; p[i + 1] = 255 - g; p[i + 2] = 255 - b; }
        if (f === "gullwing") { const t = (r + g + b) / 765; p[i] = 34 + 210 * t; p[i + 1] = 211 - 97 * t; p[i + 2] = 238 - 30 * t; }
      }
      ctx.putImageData(d, 0, 0);
      $("[data-filter-code]").textContent = CODE[f];
    };
    img.onload = () => {
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      try { original = ctx.getImageData(0, 0, cv.width, cv.height); apply("none"); } catch { /* blocked: leave the picture as is */ }
    };
    img.src = cv.dataset.src;
    $$("[data-filter]").forEach((b) => b.addEventListener("click", () => {
      $$("[data-filter]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      apply(b.dataset.filter);
    }));
    const loupe = $("[data-loupe]");
    cv.addEventListener("pointermove", (e) => {
      const r = cv.getBoundingClientRect();
      const x = Math.floor(((e.clientX - r.left) / r.width) * cv.width), y = Math.floor(((e.clientY - r.top) / r.height) * cv.height);
      let px; try { px = ctx.getImageData(x, y, 1, 1).data; } catch { return; }
      loupe.hidden = false;
      loupe.style.left = `${e.clientX - r.left}px`; loupe.style.top = `${e.clientY - r.top}px`;
      $(".swatch", loupe).style.background = `rgb(${px[0]},${px[1]},${px[2]})`;
      $("[data-rgb]", loupe).textContent = `x ${x} y ${y} · R ${px[0]} G ${px[1]} B ${px[2]}`;
    });
    cv.addEventListener("pointerleave", () => (loupe.hidden = true));
  }

  // ---------- workshop agreement ----------
  const form = $("[data-sign-form]"), pass = $("[data-pass]");
  const showPass = (s) => {
    if (!pass) return;
    pass.hidden = !s; form.hidden = !!s;
    if (s) { $("[data-pass-name]").textContent = s.name; $("[data-pass-date]").textContent = `Signed ${s.date}`; }
  };
  if (form) {
    showPass(store.get("signed", null));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = form.name.value.trim().split(/\s+/)[0].slice(0, 24);
      if (!name) return;
      const s = { name, date: new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) };
      store.set("signed", s); showPass(s); sparks($(".stamp", pass));
    });
    $("[data-unsign]")?.addEventListener("click", () => { store.set("signed", null); showPass(null); });
  }

  // ---------- handout checkboxes + print ----------
  $$("[data-ticks]").forEach((art) => {
    const key = "ticks:" + art.dataset.ticks, boxes = $$("input.tick", art), saved = store.get(key, []);
    boxes.forEach((b, k) => { b.checked = !!saved[k]; b.addEventListener("change", () => store.set(key, boxes.map((x) => x.checked))); });
  });
  $$("[data-print]").forEach((b) => b.addEventListener("click", () => print()));

  // ---------- blueprint mode: label the page's HTML parts ----------
  const bp = $("[data-blueprint]");
  let note = null;
  bp?.addEventListener("click", () => {
    const on = document.body.classList.toggle("blueprint");
    bp.setAttribute("aria-pressed", String(on));
    if (on) {
      $$("main section, main article, main header, main nav, main aside, main h1, main h2, main h3, main ul, main ol, main a.button, main canvas").forEach((el) => {
        const cls = [...el.classList].find((c) => !["reveal", "in", "lit", "js"].includes(c));
        el.dataset.tag = el.tagName.toLowerCase() + (cls ? `.${cls}` : "");
      });
      note = Object.assign(document.createElement("p"), { className: "blueprint-note", textContent: "Blueprint mode: every dashed box is one HTML element. You build these in Unit 1." });
      document.body.append(note);
    } else { note?.remove(); }
  });

  // ---------- secret: the Konami code turns on turbo fans ----------
  const seq = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let pos = 0;
  document.addEventListener("keydown", (e) => {
    pos = e.key === seq[pos] ? pos + 1 : e.key === seq[0] ? 1 : 0;
    if (pos === seq.length) { pos = 0; turbo = turbo > 1 ? 1 : 12; sparks($(".wordmark")); }
  });
})();

// ---------- TEMPORARY gradient trials (parallax 2026-12-17): six numbered lines under the navbar ----------
// Line 1 = what the site uses now; lines 2-6 = candidates leading into AP CSP's cyan. Remove once one is picked.
(function () {
  var top = document.querySelector(".top");
  if (!top) return;
  var TRIALS = [
    ["#22d3ee", "#a78bfa 55%", "#f472d0"],
    ["#f472d0", "#a78bfa 50%", "#22d3ee"],
    ["#f6b94a", "#f472d0 50%", "#22d3ee"],
    ["#f6d28a", "#f472d0 35%", "#a78bfa 65%", "#22d3ee"],
    ["#fc4db7", "#d949f5 35%", "#6366f1 70%", "#22d3ee"],
    ["#f6b94a", "#f472d0 33%", "#a855f7 66%", "#38bdf8"]
  ];
  var box = document.createElement("div");
  box.className = "grad-trials";
  box.innerHTML = TRIALS.map(function (s, i) {
    var g = "linear-gradient(90deg, " + s.join(", ") + ")";
    return '<div class="grad-trial"><span class="n">' + (i + 1) + (i === 0 ? " (site now)" : "") + '</span><span class="bar" style="background:' + g + '"></span><span class="hex">' + s.join(" &rarr; ") + "</span></div>";
  }).join("");
  top.parentNode.insertBefore(box, top.nextSibling);
})();
