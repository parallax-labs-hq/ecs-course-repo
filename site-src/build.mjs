// ECS edition of the Parallax Labs course-site build.
// Builds https://ecs.parallax-labs.org from this repo's Markdown into ../site/,
// which Spacefast publishes (Space "Exploring CS", output directory "site").
//
// Usage (from this folder):  npm install   then   npm run build
//
// Same pipeline as the AP course repos (marked + gray-matter, course.json, site/),
// but its own layout and features: the ECS "workshop" theme. Do not copy this file
// to or from the AP repos.
//
// Content:
//   README.md                         course facts
//   units/NN-name/README.md           front matter (title, weeks, missions...) + Markdown
//   course-guide/*.md                 start page parts and the calendar
//   handouts/*.md                     printable sheets
// Any "## ..." section whose heading mentions "teacher" is left off the site.

import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "marked";
import matter from "gray-matter";

const SRC = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(SRC, "..");
const OUT = join(REPO, "site");
const COURSE = JSON.parse(readFileSync(join(SRC, "course.json"), "utf8"));

// ---------- helpers ----------
const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const read = (rel) => readFileSync(join(REPO, rel), "utf8");
const exists = (rel) => existsSync(join(REPO, rel));
const plain = (html) => html.replace(/<[^>]*>/g, " ").replace(/&[a-z0-9#]+;/g, " ").replace(/\s+/g, " ").trim();
const slugify = (text) =>
  text.toLowerCase().replace(/<[^>]*>/g, "").replace(/&[a-z0-9#]+;/g, "").replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
const art = (name) => (existsSync(join(SRC, "assets", "art", `${name}.webp`)) ? `/assets/art/${name}.webp` : null);

// ---------- routes ----------
const routes = new Map();
const unitDirs = readdirSync(join(REPO, "units")).filter((d) => /^\d\d-/.test(d)).sort();
const units = unitDirs.map((dir, i) => {
  const n = String(Number(dir.slice(0, 2)));
  const url = `/unit-${n}/`;
  routes.set(`units/${dir}/README.md`, url);
  return { dir, n, i, url, file: `units/${dir}/README.md` };
});
const handouts = (exists("handouts") ? readdirSync(join(REPO, "handouts")) : []).filter((f) => f.endsWith(".md")).sort().map((f) => {
  const url = `/handouts/${f.replace(/\.md$/, "")}/`;
  routes.set(`handouts/${f}`, url);
  return { file: `handouts/${f}`, url };
});
routes.set("README.md", "/");
for (const s of COURSE.start) routes.set(s.file, "/start/");
routes.set(COURSE.calendar, "/calendar/");

function resolveHref(href, from) {
  if (!href || /^[a-z]+:|^#|^\//i.test(href)) return href;
  const [p, hash] = href.split("#");
  let target = posix.normalize(posix.join(posix.dirname(from), p));
  if (p.endsWith("/") || !posix.extname(target)) target = posix.join(target, "README.md");
  if (routes.has(target)) return routes.get(target) + (hash ? `#${hash}` : "");
  return `https://github.com/${COURSE.repo}/blob/main/${target}${hash ? `#${hash}` : ""}`;
}

// ---------- markdown ----------
let usedIds = new Map();
let currentFile = "";
marked.use({
  walkTokens(token) {
    if (token.type === "link" || token.type === "image") token.href = resolveHref(token.href, currentFile);
  },
  renderer: {
    heading({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      let id = slugify(html);
      const k = usedIds.get(id) || 0;
      usedIds.set(id, k + 1);
      if (k) id = `${id}-${k}`;
      return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${html}</h${depth}>\n`;
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      const ext = /^https?:/.test(href) && !href.startsWith(COURSE.host);
      return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ""}${ext ? ' rel="noopener"' : ""}>${text}</a>`;
    },
    // Task-list checkboxes become real, saveable checkboxes (course.js stores them per page).
    checkbox({ checked }) {
      return `<input type="checkbox" class="tick"${checked ? " checked" : ""}> `;
    },
  },
});
function sections(body) {
  const out = [{ heading: null, lines: [] }];
  let fence = false;
  for (const line of body.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (!fence && /^## /.test(line)) out.push({ heading: line.slice(3).trim(), lines: [line] });
    else out[out.length - 1].lines.push(line);
  }
  return out;
}
function doc(rel) {
  const { data, content } = matter(read(rel));
  let body = content.replace(/\r\n/g, "\n");
  const h1 = body.match(/^# (.+)$/m);
  if (h1) body = body.replace(h1[0], "");
  const parts = sections(body).filter((s) => !(s.heading && /teacher/i.test(s.heading)));
  return { data, title: h1 ? h1[1].trim() : data.title || rel, parts, md: parts.map((s) => s.lines.join("\n")).join("\n") };
}
function md(text, from, { fresh = true } = {}) {
  if (fresh) usedIds = new Map();
  currentFile = from;
  return marked.parse(text);
}
const section = (d, heading) => {
  const s = d.parts.find((p) => p.heading === heading);
  return s ? s.lines.slice(1).join("\n") : "";
};

// ---------- course facts ----------
const readme = read("README.md");
const fact = (label) => (readme.match(new RegExp(`\\| \\*\\*${label}\\*\\* \\| (.+?) \\|\\n`)) || [])[1] || "";

// ---------- unit details ----------
const MONTHS = ["august", "september", "october", "november", "december", "january", "february", "march", "april", "may", "june", "july"];
const monthSpan = (text = "") => {
  const found = (text.toLowerCase().match(/[a-z]+/g) || []).map((w) => MONTHS.findIndex((m) => m.startsWith(w.slice(0, 3)))).filter((i) => i >= 0);
  return found.length ? [Math.min(...found), Math.max(...found)] : null;
};
// Each unit gets its own stop on the ECS gradient, cyan (unit 1) to pink (unit 6).
const mixHex = (a, b, t) => "#" + [0, 2, 4].map((o) => Math.round(parseInt(a.substr(o + 1, 2), 16) * (1 - t) + parseInt(b.substr(o + 1, 2), 16) * t).toString(16).padStart(2, "0")).join("");
for (const u of units) {
  const d = doc(u.file);
  Object.assign(u, d.data, { doc: d });
  u.title = d.data.title || d.title.replace(/^Unit \d+ · /, "");
  u.missions = (d.data.missions || []).map(([name, what]) => ({ name, what }));
  u.span = monthSpan(u.months);
  u.color = mixHex("#22d3ee", "#f472d0", units.length > 1 ? u.i / (units.length - 1) : 0);
}

// ---------- vector parts ----------
// Gadget icons: 48x48 line drawings, stroked with the unit color (currentColor) + a brass detail.
const GADGETS = {
  browser: '<rect x="5" y="8" width="38" height="32" rx="3"/><path d="M5 15h38"/><circle class="brass" cx="10" cy="11.5" r="1.3"/><circle class="brass" cx="14.5" cy="11.5" r="1.3"/><path class="acc" d="M17 24l-5 4 5 4M31 24l5 4-5 4M26 22l-4 12"/>',
  chip: '<rect x="13" y="13" width="22" height="22" rx="2"/><rect class="acc" x="19" y="19" width="10" height="10" rx="1"/><path d="M18 13V7M24 13V7M30 13V7M18 41v-6M24 41v-6M30 41v-6M13 18H7M13 24H7M13 30H7M41 18h-6M41 24h-6M41 30h-6"/><circle class="brass" cx="16.5" cy="16.5" r="1.2"/>',
  shield: '<path d="M24 5l15 6v11c0 10-7 17-15 21C16 39 9 32 9 22V11z"/><rect class="acc" x="18" y="21" width="12" height="10" rx="2"/><path class="acc" d="M20.5 21v-3a3.5 3.5 0 0 1 7 0v3"/><circle class="brass" cx="24" cy="26" r="1.3"/>',
  terminal: '<rect x="5" y="9" width="38" height="30" rx="3"/><path d="M5 16h38"/><path class="acc" d="M12 24l5 4-5 4M21 32h9"/><circle class="brass" cx="38" cy="12.5" r="1.3"/>',
  brain: '<path d="M24 9c-3-4-11-3-11 3-5 1-6 8-2 10-3 4 0 10 5 9 1 5 8 6 8 1V9z"/><path d="M24 9c3-4 11-3 11 3 5 1 6 8 2 10 3 4 0 10-5 9-1 5-8 6-8 1"/><path class="acc" d="M17 18h4l2 4M31 18h-4M29 28h-5M19 27l3-3"/><circle class="brass" cx="24" cy="40" r="1.5"/>',
  robot: '<rect x="12" y="14" width="24" height="18" rx="4"/><path d="M24 14V8"/><circle class="brass" cx="24" cy="7" r="2"/><circle class="acc" cx="19" cy="22" r="2.5"/><circle class="acc" cx="29" cy="22" r="2.5"/><path d="M19 28h10M8 20v8M40 20v8"/><circle cx="16" cy="38" r="4"/><circle cx="32" cy="38" r="4"/><path d="M20 38h8"/>',
  gear: '<path d="M24 6l3 5 6-1 1 6 5 3-3 5 3 5-5 3-1 6-6-1-3 5-3-5-6 1-1-6-5-3 3-5-3-5 5-3 1-6 6 1z"/><circle class="acc" cx="24" cy="24" r="6"/>',
  calendar: '<rect x="6" y="10" width="36" height="31" rx="3"/><path d="M6 19h36M15 6v8M33 6v8"/><path class="acc" d="M13 26h4M22 26h4M31 26h4M13 33h4M22 33h4"/>',
  print: '<path d="M14 18V6h20v12"/><rect x="6" y="18" width="36" height="16" rx="3"/><path d="M14 28h20v14H14z"/><path class="acc" d="M18 33h12M18 37h8"/>',
  wrench: '<path d="M30 6a9 9 0 0 0-8 12L7 33a4 4 0 0 0 6 6l15-15a9 9 0 0 0 12-8l-6 3-4-1-1-4z"/><circle class="brass" cx="10" cy="36" r="1.3"/>',
  key: '<circle cx="15" cy="24" r="8"/><circle class="brass" cx="15" cy="24" r="2.5"/><path class="acc" d="M23 24h19M36 24v6M41 24v5"/>',
};
const gadget = (name, cls = "") => `<svg class="gadget ${cls}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${GADGETS[name] || GADGETS.gear}</svg>`;

// A gear as an SVG path (teeth n, outer radius r).
function gearPath(n, r) {
  const ri = r * 0.8, pts = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, w = Math.PI / n;
    pts.push([ri, a - w * 0.55], [r, a - w * 0.3], [r, a + w * 0.3], [ri, a + w * 0.55]);
  }
  return "M" + pts.map(([rr, a]) => `${(rr * Math.cos(a)).toFixed(2)} ${(rr * Math.sin(a)).toFixed(2)}`).join("L") + "Z";
}
const gearSvg = (n, r, cls = "") => `<g class="gear ${cls}"><path d="${gearPath(n, r)}"/><circle r="${(r * 0.32).toFixed(1)}" class="hub"/><circle r="${(r * 0.1).toFixed(1)}" class="axle"/></g>`;

// Section divider: a brass gear train with an LED strip. The gears turn as you scroll
// (course.js), the LEDs light left to right in the unit color. Two variants alternate.
let dividerCount = 0;
const divider = (label = "") => {
  const v = dividerCount++ % 2;
  return `<div class="divider divider-${v}" aria-hidden="true">
  <svg viewBox="0 0 1200 70" preserveAspectRatio="xMidYMid meet">
    <path class="trace" d="M0 35H${v ? 470 : 520}M${v ? 730 : 680} 35H1200"/>
    ${Array.from({ length: 10 }, (_, k) => `<circle class="led" cx="${(v ? 60 : 40) + k * 42}" cy="35" r="4.5" style="--k:${k}"/><circle class="led" cx="${1160 - (v ? 20 : 0) - k * 42}" cy="35" r="4.5" style="--k:${k}"/>`).join("")}
    <g transform="translate(${v ? 540 : 560} 35)" data-spin="1">${gearSvg(12, 30, "g1")}</g>
    <g transform="translate(${v ? 600 : 621} ${v ? 23 : 47})" data-spin="-1.5">${gearSvg(8, 20, "g2")}</g>
    <g transform="translate(${v ? 655 : 650} ${v ? 44 : 20})" data-spin="2">${gearSvg(6, 14, "g3")}</g>
  </svg>${label ? `<span class="divider-label">${esc(label)}</span>` : ""}</div>`;
};

// Sprocket's loose gears: one hidden on every unit page. Collect all six (course.js).
const looseGear = (id) => `<button class="loose-gear" type="button" data-gear="${id}" aria-label="A loose gear! Pick it up"><svg viewBox="-16 -16 32 32" aria-hidden="true"><path d="${gearPath(8, 14)}"/><circle r="4"/></svg></button>`;

// Header pieces
const PX_MARK = `<svg class="px-mark" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="px-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee"/><stop offset="0.5" stop-color="#a78bfa"/><stop offset="1" stop-color="#f472d0"/></linearGradient></defs><rect width="32" height="32" rx="7" fill="#0f1020"/><path d="M6 25 L16 8 L26 25" fill="none" stroke="url(#px-g)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="25" r="2.8" fill="#22d3ee"/><circle cx="26" cy="25" r="2.8" fill="#f472d0"/><circle cx="16" cy="8" r="2.8" fill="#a78bfa"/></svg>`;
const WORDMARK = `<span class="wm-gear" aria-hidden="true"><svg viewBox="-16 -16 32 32"><path d="${gearPath(10, 15)}"/><circle r="5"/></svg></span><span class="wm-ecs">ECS</span><span class="wm-sub"><span>Exploring</span><span>Computer Science</span></span>`;

// ---------- page shell ----------
const NAV = [["/", "Home"], ["/start/", "Start here"], ["/#workbench", "Units"], ["/calendar/", "Calendar"], ["/handouts/", "Handouts"], ["/tools/", "Tools"]];
const searchIndex = [];
function page({ url, title, body, lede = "", search = "", cls = "", accent = "" }) {
  const full = url === "/" ? `${COURSE.name} · Student site` : `${title} · ECS`;
  const desc = plain(lede || COURSE.lede).slice(0, 200);
  if (search !== null) searchIndex.push({ url, title, text: (search || plain(body)).slice(0, 4000) });
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(full)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="#0b0c1a">
  <link rel="icon" href="/assets/logo.svg" type="image/svg+xml">
  <link rel="canonical" href="${COURSE.host}${url}">
  <link rel="preload" href="/assets/fonts/bungee.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/fonts/atkinson-hyperlegible-regular.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/assets/ecs.css">
  <script src="/assets/ecs.js" defer></script>
</head>
<body class="${cls}"${accent ? ` style="--unit:${accent}"` : ""}>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="top">
    <div class="top-inner">
      <a class="px-home" href="https://parallax-labs.org/" title="Back to Parallax Labs" aria-label="Back to Parallax Labs">
        <svg class="px-back" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 L5 8 L10 13"/></svg>${PX_MARK}
      </a>
      <a class="wordmark" href="/" aria-label="${esc(COURSE.name)} home">${WORDMARK}</a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="top-nav">Menu</button>
      <nav id="top-nav" aria-label="Main"><ul>
        ${NAV.map(([h, t]) => `<li><a href="${h}"${h === url ? ' aria-current="page"' : ""}>${t}</a></li>`).join("")}
      </ul></nav>
      <div class="top-tools">
        <button class="tool-btn" type="button" data-blueprint aria-pressed="false" title="Blueprint mode: see how this page is built">${gadget("browser")}<span>Blueprint</span></button>
        <div class="search" role="search">
          <label class="sr-only" for="q">Search the course</label>
          <input id="q" type="search" placeholder="Search… ( / )" autocomplete="off">
          <ol id="q-results" class="q-results" hidden></ol>
        </div>
      </div>
    </div>
  </header>
  <main id="main">
${body}
  </main>
  <footer class="foot">
    ${divider()}
    <div class="foot-grid">
      <div>
        <p class="foot-title">ECS workshop</p>
        <p>Part of the <a href="${COURSE.curriculum}">AI Education curriculum</a>. Source: <a href="https://github.com/${COURSE.repo}">${COURSE.repo}</a> · MIT License.</p>
        <p class="muted"><a class="foot-px" href="https://parallax-labs.org/">${PX_MARK.replaceAll("px-g", "px-g2")} Parallax Labs</a> · an independent project.</p>
      </div>
      <div class="gear-jar" data-gear-jar>
        <p class="foot-title">Sprocket's gear jar</p>
        <p class="jar-row">${units.map((u) => `<span class="jar-slot" data-slot="u${u.n}" title="Unit ${u.n}"></span>`).join("")}</p>
        <p class="muted small" data-jar-note>Sprocket, the workshop's wind-up gremlin, hid a loose gear on every unit page. Find all ${units.length}.</p>
      </div>
    </div>
  </footer>
  <dialog class="modal" id="sprocket-modal" aria-labelledby="sprocket-t">
    <div class="modal-bar"><span>Workshop alert</span><button class="modal-close" type="button" data-close aria-label="Close">✕</button></div>
    <div class="modal-body">
      <div class="sprocket-face" aria-hidden="true">${gadget("robot")}</div>
      <h3 id="sprocket-t">You fixed Sprocket!</h3>
      <p>All ${units.length} gears are back. Sprocket promises to stop hiding them. (Sprocket is lying.)</p>
      <p class="actions"><button class="button" type="button" data-close>Wind it up</button><button class="button button-ghost" type="button" data-jar-reset>Hide them again</button></p>
    </div>
  </dialog>
</body>
</html>
`;
  const dir = join(OUT, url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html);
}

// ---------- build ----------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "assets", "fonts"), { recursive: true });
mkdirSync(join(OUT, "assets", "art"), { recursive: true });
for (const f of readdirSync(join(SRC, "assets"), { recursive: true })) {
  if (/\.(css|js|svg|woff2|txt|webp)$/.test(f)) copyFileSync(join(SRC, "assets", f), join(OUT, "assets", f));
}

// Unit card for the workbench: flips over to show the mission list.
const unitCard = (u) => {
  const pic = art(`unit-${u.n}`);
  return `<article class="bench-card reveal" style="--unit:${u.color}" data-tilt>
    <div class="flip">
      <div class="face front">
        <a class="bench-art" href="${u.url}" tabindex="-1" aria-hidden="true"${pic ? ` style="background-image:url('${pic}')"` : ""}><span class="bench-num">${u.n}</span></a>
        <div class="plate">
          <span class="screw s1"></span><span class="screw s2"></span>
          <p class="plate-top"><span class="code">${esc(u.code)}</span><span>${esc(u.months)}</span></p>
          <h3><a href="${u.url}">${gadget(u.gadget)}<span>${esc(u.title)}</span></a></h3>
          <p>${esc(u.tagline)}</p>
          <p class="plate-foot"><span class="charge" data-charge="${u.url}"><i></i><i></i><i></i><i></i><i></i></span><button class="flip-btn" type="button" data-flip aria-label="Show the missions for unit ${u.n}">Missions ↻</button></p>
        </div>
      </div>
      <div class="face back" aria-hidden="true">
        <p class="plate-top"><span class="code">${esc(u.code)}</span><span>Blueprint</span></p>
        <h3>${esc(u.project)}</h3>
        <ol class="mission-mini">${u.missions.map((m) => `<li><b>${esc(m.name)}</b></li>`).join("")}</ol>
        <p class="plate-foot"><a class="button button-small" href="${u.url}" tabindex="-1">Open unit ${u.n}</a><button class="flip-btn" type="button" data-flip tabindex="-1" aria-label="Flip back">↺</button></p>
      </div>
    </div>
  </article>`;
};

// ---------- Home ----------
{
  const hero = `<section class="hero" data-power="on">
    <div class="hero-art" style="background-image:url('${art("hero")}')" data-depth="0.6" aria-hidden="true"></div>
    <div class="hero-grid-lines" aria-hidden="true"></div>
    <svg class="hero-gears" viewBox="0 0 400 400" aria-hidden="true" data-depth="1.6">
      <g transform="translate(300 90)" data-spin="0.6">${gearSvg(16, 70, "g1")}</g>
      <g transform="translate(196 150)" data-spin="-1.1">${gearSvg(9, 40, "g2")}</g>
      <g transform="translate(350 220)" data-spin="1.4">${gearSvg(7, 30, "g3")}</g>
    </svg>
    <div class="hero-inner">
      <div class="hero-copy">
        <p class="eyebrow">${esc(COURSE.eyebrow)}</p>
        <h1 class="hero-title"><span class="ht-1">Exploring</span><span class="ht-2" data-text="Computer">Computer</span><span class="ht-3" data-text="Science">Science</span></h1>
        <p class="lede">${esc(COURSE.lede)}</p>
        <p class="actions"><a class="button" href="/start/">Start here</a><a class="button button-ghost" href="#workbench">Open the workbench</a></p>
      </div>
      <div class="device" aria-label="Course status panel">
        <div class="device-top"><span class="screw s1"></span><span class="screw s2"></span><span>Gizmo status</span>
          <button class="power-switch" type="button" data-power-switch aria-pressed="true" title="Lights on, lights off"><span class="knob"></span><span class="sr-only">Power</span></button>
        </div>
        <ol class="led-list">
          ${units.map((u) => `<li${u.span ? ` data-from="${u.span[0]}" data-to="${u.span[1]}"` : ""} style="--unit:${u.color}"><span class="bulb"></span><a href="${u.url}"><b>U${u.n}</b> ${esc(u.title)}</a><span class="state" data-state>Queued</span></li>`).join("")}
        </ol>
        <div class="battery" aria-hidden="true"><span class="battery-fill" data-year-fill></span><span class="battery-label" data-year-label>School year</span></div>
      </div>
    </div>
  </section>`;

  const drawers = [
    ["/start/", "Start here", "Workshop rules, AI rules and the workshop agreement.", "start", "key"],
    ["/calendar/", "Calendar", "Which build happens when.", "calendar", "calendar"],
    ["/handouts/", "Handouts", "Tinker log, AI disclosure, portfolio checklist.", "handouts", "print"],
    ["/tools/", "Tools", "Google Sites, CodeHS, RoboBlocky and the rest.", "tools", "wrench"],
  ].map(([href, t, text, pic, ico]) => `<a class="drawer reveal" href="${href}"><span class="drawer-art" style="background-image:url('${art(pic)}')" aria-hidden="true"></span><span class="drawer-front"><span class="handle" aria-hidden="true"></span>${gadget(ico)}<b>${t}</b><span>${text}</span></span></a>`).join("");

  const body = `${hero}
  <div class="wrap">
    <section class="drawers" aria-label="Quick links">${drawers}</section>
    ${divider("The workbench")}
    <section id="workbench" class="workbench">
      <div class="section-head"><p class="eyebrow">Six builds · one portfolio</p><h2>The workbench</h2><p class="muted">Every unit is one build. Flip a card to see its missions. The battery fills as you check missions off on the unit page.</p></div>
      <div class="bench-grid">${units.map(unitCard).join("\n")}</div>
    </section>
    ${divider("Pixel peeper")}
    <section class="peeper reveal" aria-labelledby="peeper-t">
      <div class="peeper-copy">
        <p class="eyebrow">Unit 4 preview</p>
        <h2 id="peeper-t">Every picture is just numbers</h2>
        <p>Move over the picture. Every dot is three numbers: red, green and blue. A filter is a little program that changes those numbers. In Unit 4 you write your own in Python.</p>
        <div class="filter-bank" role="group" aria-label="Filters">
          <button class="chip-btn" type="button" data-filter="none" aria-pressed="true">Original</button>
          <button class="chip-btn" type="button" data-filter="gray" aria-pressed="false">Grayscale</button>
          <button class="chip-btn" type="button" data-filter="invert" aria-pressed="false">Invert</button>
          <button class="chip-btn" type="button" data-filter="gullwing" aria-pressed="false">Gullwing</button>
          <button class="chip-btn" type="button" data-filter="pixel" aria-pressed="false">Chunky</button>
        </div>
        <pre class="code-peek" aria-live="polite"><code data-filter-code># pick a filter</code></pre>
      </div>
      <div class="peeper-stage">
        <canvas width="640" height="360" data-peeper data-src="${art("unit-4")}" aria-label="A picture you can run filters on"></canvas>
        <div class="loupe" data-loupe hidden><span class="swatch"></span><span data-rgb>R 0 · G 0 · B 0</span></div>
      </div>
    </section>
    ${divider("About the course")}
    <section class="spec-sheet reveal">
      <div class="plate plate-wide"><span class="screw s1"></span><span class="screw s2"></span><span class="screw s3"></span><span class="screw s4"></span>
        <p class="plate-top"><span class="code">SPEC</span><span>Model ECS-8</span></p>
        <dl class="facts">${["Course", "Length", "Approach", "Tools", "Leads to"].map((f) => `<div><dt>${f}</dt><dd>${esc(fact(f))}</dd></div>`).join("")}</dl>
      </div>
    </section>
  </div>`;
  page({ url: "/", title: COURSE.name, body, cls: "home" });
}

// ---------- Unit pages ----------
for (const u of units) {
  const d = u.doc;
  const prev = units[u.i - 1], next = units[u.i + 1];
  const build = section(d, "The build"), ai = section(d, "AI in this unit"), scored = section(d, "How it is scored");
  usedIds = new Map();
  const pic = art(`unit-${u.n}`);
  const body = `<section class="unit-hero" style="--unit:${u.color}">
    <div class="unit-hero-art" style="background-image:url('${pic || art("hero")}')" data-depth="0.5" aria-hidden="true"></div>
    <div class="hero-grid-lines" aria-hidden="true"></div>
    <div class="wrap unit-hero-inner">
      <p class="eyebrow"><a href="/#workbench">Workbench</a> · Unit ${u.n} of ${units.length}</p>
      <h1>${gadget(u.gadget, "big")}<span>${esc(u.title)}</span></h1>
      <p class="lede">${esc(u.tagline)}</p>
      <ul class="spec-chips">
        <li><span>Code</span><b>${esc(u.code)}</b></li>
        <li><span>When</span><b>${esc(u.months)}</b></li>
        <li><span>Weeks</span><b>S${esc(String(u.semester))} · ${esc(u.weeks)}</b></li>
        <li><span>Hours</span><b>~${esc(String(u.hours))}</b></li>
      </ul>
    </div>
  </section>
  <div class="wrap unit-layout">
    <div class="unit-main">
      <section class="plate plate-wide reveal">
        <span class="screw s1"></span><span class="screw s2"></span><span class="screw s3"></span><span class="screw s4"></span>
        <p class="plate-top"><span class="code">BUILD</span><span>${esc(u.project)}</span></p>
        <div class="prose">${md(build, u.file, { fresh: false })}</div>
        <p class="deliverable"><b>You hand in:</b> ${esc(u.deliverable)}</p>
      </section>
      ${divider("Missions")}
      <section class="missions reveal" data-missions="${u.url}">
        <div class="missions-head"><h2>Missions</h2>
          <div class="meter" aria-live="polite"><span class="meter-cells">${u.missions.map(() => "<i></i>").join("")}</span><b data-meter-text>0 of ${u.missions.length}</b></div>
        </div>
        <ol class="mission-list">
          ${u.missions.map((m, k) => `<li><label><input type="checkbox" data-mission="${k}"><span class="switch" aria-hidden="true"></span><span class="m-num">${String(k + 1).padStart(2, "0")}</span><span class="m-text"><b>${esc(m.name)}</b><span>${esc(m.what)}</span></span></label></li>`).join("")}
        </ol>
        <p class="muted small">Your checks are saved in this browser only. They're for you, not a grade.</p>
      </section>
      ${divider()}
      <section class="two-col reveal">
        <div class="prose panel-soft"><h2>AI in this unit</h2>${md(ai, u.file, { fresh: false })}</div>
        <div class="prose panel-soft"><h2>How it is scored</h2>${md(scored, u.file, { fresh: false })}</div>
      </section>
    </div>
    <aside class="unit-side">
      <div class="plate side-plate"><p class="plate-top"><span class="code">PARTS BIN</span></p>
        <ul class="parts">${(u.skills || []).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      </div>
      <div class="plate side-plate"><p class="plate-top"><span class="code">TOOLS</span></p>
        <ul class="tool-list">${(u.tools || []).map((t) => `<li>${gadget("wrench")}${esc(t)}</li>`).join("")}</ul>
      </div>
      <div class="plate side-plate"><p class="plate-top"><span class="code">AI SKILLS</span></p>
        <p class="small">Grade 8 AI milestones this unit works on:</p>
        <p class="milestones">${(u.milestones || []).map((m) => `<span>${esc(m)}</span>`).join("")}</p>
        <p class="small"><a href="${COURSE.curriculum}">What the milestones mean</a></p>
      </div>
      ${looseGear(`u${u.n}`)}
    </aside>
  </div>
  <nav class="wrap conveyor" aria-label="Other units">
    ${prev ? `<a class="belt prev" href="${prev.url}" style="--unit:${prev.color}"><span>← Unit ${prev.n}</span><b>${esc(prev.title)}</b></a>` : "<span></span>"}
    ${next ? `<a class="belt next" href="${next.url}" style="--unit:${next.color}"><span>Unit ${next.n} →</span><b>${esc(next.title)}</b></a>` : "<span></span>"}
  </nav>`;
  page({ url: u.url, title: `Unit ${u.n} · ${u.title}`, lede: u.tagline, body, cls: "unit-page", accent: u.color, search: `${u.title} ${u.tagline} ${plain(md(d.md, u.file))} ${u.missions.map((m) => `${m.name} ${m.what}`).join(" ")}` });
}

// ---------- simple page header ----------
const pageHead = (eyebrow, title, lede, pic, ico) => `<section class="page-hero">
  <div class="unit-hero-art" style="background-image:url('${pic}')" aria-hidden="true"></div>
  <div class="hero-grid-lines" aria-hidden="true"></div>
  <div class="wrap"><p class="eyebrow">${eyebrow}</p><h1>${gadget(ico, "big")}<span>${esc(title)}</span></h1>${lede ? `<p class="lede">${lede}</p>` : ""}</div>
</section>`;

// ---------- Start here ----------
{
  usedIds = new Map();
  const parts = COURSE.start.map((s) => {
    const d = doc(s.file);
    // The agreement section becomes an interactive sign-off.
    const agree = d.parts.find((p) => p.heading === "Workshop agreement");
    const mdText = d.parts.filter((p) => p !== agree).map((p) => p.lines.join("\n")).join("\n");
    return { id: slugify(s.heading), heading: s.heading, html: md(mdText, s.file, { fresh: false }), agree: agree ? agree.lines.slice(1).join("\n").split("\n").filter((l) => l.trim() && !/^Name:/.test(l)).join(" ") : "" };
  });
  const agreeText = parts.find((p) => p.agree)?.agree || "";
  const body = `${pageHead("Week 1", "Start here", "Read these before your first build. Then sign the workshop agreement at the bottom.", art("start"), "key")}
  <div class="wrap narrow">
    <nav class="toc plate"><p class="plate-top"><span class="code">ON THIS PAGE</span></p><ol>${parts.map((p) => `<li><a href="#${p.id}">${esc(p.heading)}</a></li>`).join("")}<li><a href="#sign">Sign the agreement</a></li></ol></nav>
    ${parts.map((p, k) => `${k ? divider() : ""}<article class="prose reveal"><h2 id="${p.id}">${esc(p.heading)}</h2>${p.html}</article>`).join("\n")}
    ${divider("Sign here")}
    <section id="sign" class="agreement plate plate-wide reveal" data-agreement>
      <span class="screw s1"></span><span class="screw s2"></span><span class="screw s3"></span><span class="screw s4"></span>
      <p class="plate-top"><span class="code">AGREEMENT</span><span>Workshop pass</span></p>
      <p class="agree-text">${esc(agreeText)}</p>
      <form class="sign-form" data-sign-form>
        <label for="sign-name">First name only</label>
        <div class="sign-row"><input id="sign-name" name="name" maxlength="24" autocomplete="off" required placeholder="Your first name"><button class="button" type="submit">Sign</button></div>
      </form>
      <div class="pass" data-pass hidden>
        <p class="pass-top">Gullwing Middle · ECS workshop pass</p>
        <p class="pass-name" data-pass-name></p>
        <p class="pass-date" data-pass-date></p>
        <span class="stamp" aria-hidden="true">Signed</span>
        <p class="no-print actions"><button class="button button-small" type="button" data-print>Print my pass</button><button class="button button-ghost button-small" type="button" data-unsign>Start over</button></p>
      </div>
      <p class="muted small">Your name stays in this browser. Nothing is sent anywhere. Your teacher collects the signed paper copy.</p>
    </section>
  </div>`;
  page({ url: "/start/", title: "Start here", body, lede: "Workshop rules, AI rules and the workshop agreement." });
}

// ---------- Calendar ----------
{
  const cal = read(COURSE.calendar);
  const rows = [...cal.matchAll(/^\| (Semester \d, weeks? [\d-]+) \(([^)]+)\) \| (.+?) \| (.+?) \|$/gm)].map((m) => ({ when: m[1], months: m[2], unit: m[3], build: m[4] }));
  const body = `${pageHead("The year", "Course calendar", "Two semesters, six builds. The glowing node is where the class is right now.", art("calendar"), "calendar")}
  <div class="wrap narrow">
    <ol class="timeline">
      ${rows.map((r) => {
        const u = units.find((x) => r.unit.startsWith(`Unit ${x.n} `));
        const span = monthSpan(r.months);
        return `<li class="t-row reveal"${span && u ? ` data-from="${span[0]}" data-to="${span[1]}"` : ""} style="--unit:${u ? u.color : "#8b8fb5"}">
        <span class="t-node">${u ? gadget(u.gadget) : gadget("gear")}</span>
        <div class="t-card"><p class="plate-top"><span class="code">${u ? esc(u.code) : "FINALS"}</span><span>${esc(r.when)} · ${esc(r.months)}</span></p>
        <h3>${u ? `<a href="${u.url}">${esc(r.unit)}</a>` : esc(r.unit)}</h3><p>${esc(r.build)}</p><span class="now-tag">Now</span></div>
      </li>`;
      }).join("\n")}
    </ol>
  </div>`;
  page({ url: "/calendar/", title: "Course calendar", body });
}

// ---------- Handouts ----------
{
  for (const h of handouts) {
    const d = doc(h.file);
    h.title = d.title;
    h.intro = plain(md(sections(d.md)[0].lines.join("\n"), h.file)).slice(0, 160);
    page({
      url: h.url, title: d.title, lede: h.intro,
      body: `${pageHead(`<a href="/handouts/">Handouts</a>`, d.title, esc(h.intro), art("handouts"), "print")}
      <div class="wrap narrow"><p class="no-print"><button class="button" type="button" data-print>Print this handout</button></p>
      <article class="prose handout paper" data-ticks="${h.url}">${md(d.md.replace(sections(d.md)[0].lines.join("\n"), ""), h.file)}</article></div>`,
    });
  }
  const body = `${pageHead("Print", "Handouts", "Sheets you use all year. Each one prints on one page.", art("handouts"), "print")}
  <div class="wrap"><div class="drawers">${handouts.map((h) => `<a class="drawer reveal" href="${h.url}"><span class="drawer-art" style="background-image:url('${art("handouts")}')" aria-hidden="true"></span><span class="drawer-front"><span class="handle" aria-hidden="true"></span>${gadget("print")}<b>${esc(h.title)}</b><span>${esc(h.intro)}</span></span></a>`).join("")}</div></div>`;
  page({ url: "/handouts/", title: "Handouts", body });
}

// ---------- Tools ----------
{
  const body = `${pageHead("Use", "Tools", "Everything you use in the workshop, with official links only. Use your school account, and only on devices your teacher approves.", art("tools"), "wrench")}
  <div class="wrap"><div class="tool-grid">
    ${COURSE.tools.map(([name, href, text, when]) => `<div class="plate tool reveal"><span class="screw s1"></span><span class="screw s2"></span>
      <p class="plate-top"><span class="code">${esc(when)}</span></p>
      <h3>${href ? `<a href="${href}" rel="noopener">${esc(name)}</a>` : esc(name)}</h3><p>${esc(text)}</p></div>`).join("")}
  </div></div>`;
  page({ url: "/tools/", title: "Tools", body });
}

// ---------- 404 ----------
{
  const body = `${pageHead("Error 404", "Sprocket unscrewed this page", "The page you wanted isn't here. Sprocket, the workshop's wind-up gremlin, has probably hidden it with the gears.", art("hero"), "gear")}
  <div class="wrap narrow"><p class="actions"><a class="button" href="/">Back to the workshop</a><a class="button button-ghost" href="/#workbench">Open the workbench</a></p></div>`;
  page({ url: "/404/", title: "Page not found", body, search: null });
  copyFileSync(join(OUT, "404", "index.html"), join(OUT, "404.html"));
}

writeFileSync(join(OUT, "search.json"), JSON.stringify(searchIndex));
writeFileSync(join(OUT, "robots.txt"), "User-agent: *\nDisallow: /\n");
console.log(`Built ${searchIndex.length} pages into site/`);
