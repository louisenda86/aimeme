import { prepare, frame, massOf, H } from './rank.js';
import { segments, queryKeys, hashStr, ENTITY_LABEL } from './text.js';

const $ = (id) => document.getElementById(id);
const els = Object.fromEntries(['status', 'temp', 'tempOut', 'dist', 'time', 'timeOut', 'volume', 'steer', 'steerClear',
  'page', 'reading', 'field', 'attention', 'regions', 'stream', 'labs', 'papers', 'first', 'sources', 'xSwitch', 'xSection',
  'xposts', 'xsources'].map((k) => [k, $(k)]));
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const T_MIN = 0.3, T_MAX = 1.6;
const tFromSlider = (u) => T_MIN * Math.pow(T_MAX / T_MIN, u / 1000);
const sliderFromT = (T) => Math.round((1000 * Math.log(T / T_MIN)) / Math.log(T_MAX / T_MIN));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const state = { T: 1, back: 0, steer: '', qkeys: [], view: 'list', x: true, focus: null, hover: null, pin: null, src: null, rel: new Map() };
let model = null;
let F = null;
let marks = null;
let cooling = true;
let SZ = { min: 15, max: 80, mapMax: 40 };
const nodes = new Map();

// ---------------------------------------------------------------- formatting

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pct = (p) => (p >= 0.095 ? Math.round(p * 100) + '%' : (p * 100).toFixed(1) + '%');
const num = (n) => Number(n).toLocaleString('en-US');
const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1) + 'k' : String(n)).replace('.0', '');
const isPost = (i) => i.out.k === 'social';
function ago(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? '1 day ago' : `${d} days ago`;
}
function lasted(ms) {
  const h = ms / H;
  if (h < 1) return 'under an hour';
  if (h < 36) return `${Math.round(h)} hours`;
  return `${Math.round(h / 24)} days`;
}
const clock = (ms) => new Date(ms).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
const shortClock = (ms) => new Date(ms).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
const nowT = () => model.generatedAt - state.back * H;
const ext = (u) => `href="${esc(u)}" target="_blank" rel="noopener"`;

function headlineHTML(text) {
  return segments(text).map(({ t, k }) => (k
    ? `<span class="w" data-k="${esc(k)}" style="--h:var(--t${hashStr(k) % 6})">${esc(t)}</span>`
    : esc(t))).join('');
}

function byline(a) {
  a = a.replace(/…$/, '').trim();
  const names = a.split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean);
  if (names.length > 2) return `${names[0]} and others`;
  return a.length > 44 ? names[0] : a;
}

function primaryLabel(pr) {
  switch (pr.y) {
    case 'paper': return pr.id ? `${pr.s} ${pr.id}` : `${pr.s} paper`;
    case 'repo': return `GitHub ${pr.id}`;
    case 'model card': return `${pr.id} on Hugging Face`;
    case 'demo': return `${pr.id} demo on Hugging Face`;
    case 'dataset': return `${pr.id} dataset`;
    case 'post': return `${pr.s} post`;
    default: return `${pr.s} announcement`;
  }
}

function discLink(d) {
  if (d.s === 'hn') return `<a ${ext(d.u)}>Hacker News, ${num(d.p)} points</a>`;
  if (d.s === 'hf') return `<a ${ext(d.u)}>Hugging Face, ${num(d.p)} upvotes</a>`;
  if (d.s === 'lobsters') return `<a ${ext(d.u)}>Lobsters thread</a>`;
  return '';
}

function spreadSVG(r, now) {
  const W = 112, Hh = 14;
  const span = Math.max(now - r.first, H);
  const ticks = r.its.map((i, k) => {
    const x = 1 + ((i.t - r.first) / span) * (W - 3);
    return k === 0
      ? `<rect class="first" x="${x.toFixed(1)}" y="0" width="2" height="14"/>`
      : `<rect x="${x.toFixed(1)}" y="5" width="1.25" height="9"/>`;
  }).join('');
  return `<svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" aria-hidden="true"><line x1="0" x2="${W}" y1="13.5" y2="13.5"/>${ticks}</svg>`;
}

// ---------------------------------------------------------------- story nodes

function makeNode(r) {
  const el = document.createElement('li');
  el.className = 'story d0';
  el.dataset.id = r.s.id;
  el.tabIndex = -1;
  el.innerHTML = '<div class="mark"></div><h2 class="hl"></h2><p class="by"></p><p class="ex"></p><div class="facts"></div><p class="also"></p>';
  const q = (s) => el.querySelector(s);
  return { id: r.s.id, el, hl: q('.hl'), mark: q('.mark'), by: q('.by'), ex: q('.ex'), facts: q('.facts'), also: q('.also'),
    cov: null, m: cooling ? 0.22 : 0, tm: 0, applied: -1, x: 0, y: 0, tx: 0, ty: 0, leadU: '', sig: '', markSig: '', open: false, r, d: -1 };
}

function markFor(r) {
  if (!marks || state.back) return { isNew: false, grew: 0 };
  const prev = marks.n[r.s.id];
  if (prev == null) return { isNew: true, grew: 0 };
  return { isNew: false, grew: Math.max(0, r.its.length - prev) };
}

function fill(n, r, now) {
  const lead = r.lead;
  if (n.leadU !== lead.u) {
    const srcLabel = isPost(lead) ? `${lead.out.n} on X` : lead.out.n;
    n.hl.innerHTML = `<a ${ext(lead.u)}>${headlineHTML(lead.h)}</a><span class="src">${esc(srcLabel)}</span>`;
    n.leadU = lead.u;
  }
  n.img = storyImage(r);
  const { isNew, grew } = markFor(r);
  const markSig = `${pct(r.p)}|${isNew}|${grew}`;
  if (markSig !== n.markSig) {
    n.mark.innerHTML = (isNew ? '<span class="new" title="New since your last visit"></span><span class="sr">New since your last visit. </span>' : '')
      + `<span class="p">${pct(r.p)}</span><span class="sr"> of the attention</span>`
      + (grew ? `<span class="grew" title="Outlets added since your last visit">+${grew}</span>` : '');
    n.markSig = markSig;
  }
  const sig = `${lead.u}|${r.its.length}|${r.disc.length}|${Math.round(now / 300000)}|${n.open}|${state.x}`;
  if (sig === n.sig) return;
  n.sig = sig;

  const by = [`<span class="outlet">${esc(lead.out.n)}</span>`];
  if (lead.a) by.push(`<span>${esc(byline(lead.a))}</span>`);
  by.push(`<time datetime="${new Date(lead.t).toISOString()}">${ago(now - lead.t)}</time>`);
  if (isPost(lead)) by.push(`<span>${compact(lead.p?.[0] || 0)} likes</span>`);
  if (r.n > 1) by.push(`<span class="x1">${r.n} outlets</span>`);
  if (r.posts.length && !isPost(lead)) by.push(`<span class="x1">${r.posts.length} ${r.posts.length === 1 ? 'post' : 'posts'} on X</span>`);
  if (r.hn) by.push(`<span class="x1">${num(r.hn)} points on Hacker News</span>`);
  n.by.innerHTML = by.join('');

  const central = r.its.filter((i) => i.x && (i.c ?? 1) >= 0.42).sort((a, b) => (b.c ?? 1) - (a.c ?? 1))[0];
  const x = lead.x || central?.x || '';
  n.ex.textContent = x;
  n.ex.hidden = !x;

  const facts = [];
  const pr = r.s.pr;
  if (pr) facts.push(`<p class="primary">Primary source: <a ${ext(pr.u)}>${esc(primaryLabel(pr))}</a></p>`);
  const named = r.its.filter((i) => i.out.k !== 'community' && !isPost(i));
  const firstNamed = named[0] || r.its[0];
  const firstPost = r.posts.length ? r.posts.reduce((a, b) => (a.t <= b.t ? a : b)) : null;
  let spreadText;
  if (r.n > 1) {
    spreadText = `${r.n} outlets in ${lasted(r.last - r.first)}. ${esc(firstNamed.out.n)} was first.`;
    if (firstPost && firstPost.t < firstNamed.t) spreadText += ` ${esc(firstPost.out.n)} posted ${lasted(firstNamed.t - firstPost.t)} before that.`;
  } else if (r.n === 1) {
    spreadText = `Only ${esc(firstNamed.out.n)} so far.`;
  } else {
    spreadText = `Only on X so far.`;
  }
  facts.push(`<div class="spread">${spreadSVG(r, now)}<span>${spreadText}</span></div>`);
  const bySite = new Map();
  for (const d of r.disc) { const a = bySite.get(d.s); if (!a) bySite.set(d.s, { top: d, more: 0 }); else a.more++; }
  const talk = [...bySite.values()].map(({ top, more }) => discLink(top) + (more ? `<span class="also-n"> and ${more} more ${more === 1 ? 'thread' : 'threads'}</span>` : '')).filter(Boolean).join('');
  if (talk) facts.push(`<p class="talk">${talk}</p>`);
  n.facts.innerHTML = facts.join('');

  const shownPosts = r.posts.filter((i) => i !== lead).slice(0, 3);
  if (shownPosts.length) {
    if (!n.xp) { n.xp = document.createElement('ul'); n.xp.className = 'xposts'; n.facts.after(n.xp); }
    const more = r.posts.filter((i) => i !== lead).length - shownPosts.length;
    n.xp.innerHTML = shownPosts.map((i) => `<li><a class="xh" ${ext(i.u)}>${esc(i.out.n)}</a><a ${ext(i.u)}>${esc(i.h.length > 170 ? i.h.slice(0, 168).replace(/\s+\S*$/, '') + '…' : i.h)}</a><span class="xn">${compact(i.p?.[0] || 0)} likes</span></li>`).join('')
      + (more > 0 ? `<li>and ${more} more ${more === 1 ? 'post' : 'posts'} on X</li>` : '');
  } else if (n.xp) { n.xp.remove(); n.xp = null; }

  // other outlets, strongest first
  const seen = new Set([lead.out.n]);
  const others = [];
  for (const i of [...r.its].sort((a, b) => b.out.w - a.out.w || a.t - b.t)) {
    if (seen.has(i.out.n) || isPost(i)) continue;
    seen.add(i.out.n);
    others.push(i);
  }
  if (others.length) {
    const head = others.slice(0, 6).map((i) => `<a ${ext(i.u)}>${esc(i.out.n)}</a>`).join(', ');
    const rest = others.length - 6;
    const label = n.open ? 'Hide headlines' : rest > 0 ? `and ${rest} more` : 'See every headline';
    n.also.innerHTML = `Also ${head} <button type="button" class="more" aria-expanded="${n.open}">${label}</button>`;
    n.also.hidden = false;
  } else {
    n.also.innerHTML = '';
    n.also.hidden = true;
  }

  if (n.open) {
    if (!n.cov) { n.cov = document.createElement('ol'); n.cov.className = 'coverage'; n.el.appendChild(n.cov); }
    n.cov.innerHTML = [...r.its].reverse().map((i) => `<li><span class="o">${esc(i.out.n)}</span><a ${ext(i.u)}>${esc(i.h)}</a><time>${ago(now - i.t)}</time></li>`).join('');
  } else if (n.cov) { n.cov.remove(); n.cov = null; }
}

// the story's picture: the lead's own, else the strongest newsroom's, else a post's
function storyImage(r) {
  if (r.lead.i) return r.lead.i;
  const press = r.its.filter((i) => i.i && !isPost(i)).sort((a, b) => b.out.w - a.out.w)[0];
  return press?.i || r.its.find((i) => i.i)?.i || null;
}

function applyType(n) {
  if (Math.abs(n.applied - n.m) < 0.0005) return;
  n.applied = n.m;
  const m = n.m;
  const map = state.view === 'map';
  const lo = map ? 12 : SZ.min, hi = map ? SZ.mapMax : SZ.max;
  const size = lo + (hi - lo) * Math.pow(m, 1.15);
  const lh = 1.3 - 0.33 * m;
  const s = n.hl.style;
  s.fontSize = size.toFixed(2) + 'px';
  s.fontWeight = Math.round(360 + 520 * m);
  s.fontStretch = (76 + 46 * m).toFixed(1) + '%';
  s.lineHeight = lh.toFixed(3);
  s.letterSpacing = (-0.024 * m).toFixed(4) + 'em';
  n.el.style.setProperty('--m', m.toFixed(3));
  n.el.style.setProperty('--lh', (size * lh).toFixed(1) + 'px');
}

function setDetail(n, rank) {
  const d = rank === 0 || n.tm >= 0.6 ? 2 : n.tm >= 0.38 ? 1 : 0;
  if (d === n.d) return;
  n.d = d;
  n.el.classList.remove('d0', 'd1', 'd2');
  n.el.classList.add('d' + d);
  n.el.classList.toggle('heavy', d === 2);
}

// ---------------------------------------------------------------- render

function render(opts = {}) {
  if (!model) return;
  const now = nowT();
  F = frame(model, { now, T: state.T, qkeys: state.qkeys, x: state.x });
  const list = state.view === 'list';
  const animate = list && !opts.instant && !RM.matches;

  const before = new Map();
  if (animate) for (const n of nodes.values()) if (n.el.isConnected) before.set(n.id, n.el.getBoundingClientRect().top);

  const keep = new Set();
  F.shown.forEach((r, i) => {
    let n = nodes.get(r.s.id);
    if (!n) { n = makeNode(r); nodes.set(r.s.id, n); }
    keep.add(n.id);
    n.r = r;
    n.tm = massOf(r.p);
    fill(n, r, now);
    setDetail(n, i);
  });
  for (const n of nodes.values()) if (!keep.has(n.id) && n.el.isConnected) n.el.remove();

  let prev = null;
  for (const r of F.shown) {
    const el = nodes.get(r.s.id).el;
    const want = prev ? prev.nextSibling : els.stream.firstChild;
    if (el !== want) els.stream.insertBefore(el, want);
    prev = el;
  }

  if (animate) {
    for (const r of F.shown) {
      const n = nodes.get(r.s.id);
      if (before.has(n.id)) {
        const dy = before.get(n.id) - n.el.getBoundingClientRect().top;
        if (Math.abs(dy) > 1.5) n.el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.75,.25,1)' });
      } else {
        n.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
      }
    }
  }

  if (state.focus && !keep.has(state.focus)) state.focus = null;
  if (state.pin && !keep.has(state.pin)) state.pin = null;
  if (!list) layoutMap();
  applyAttention();
  renderReading(now);
  renderRail(now);
  drawDist();
  drawVolume(now);
  kick();
}

let raf = 0;
const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
function tick() {
  raf = 0;
  let moving = false;
  const map = state.view === 'map';
  const k = RM.matches ? 1 : cooling ? 0.07 : 0.2;
  const kp = RM.matches ? 1 : 0.13;
  for (const n of nodes.values()) {
    if (!n.el.isConnected) continue;
    if (Math.abs(n.tm - n.m) > 0.002) { n.m += (n.tm - n.m) * k; moving = true; } else n.m = n.tm;
    if (!map) applyType(n);
    else {
      if (Math.abs(n.tx - n.x) > 0.4 || Math.abs(n.ty - n.y) > 0.4) { n.x += (n.tx - n.x) * kp; n.y += (n.ty - n.y) * kp; moving = true; } else { n.x = n.tx; n.y = n.ty; }
      n.el.style.transform = `translate(${n.x.toFixed(1)}px, ${n.y.toFixed(1)}px)`;
    }
  }
  if (state.src) drawAttention();
  if (moving) kick(); else cooling = false;
}

// ---------------------------------------------------------------- map

function layoutMap() {
  const shown = F.shown.map((r) => nodes.get(r.s.id));
  const W = els.field.clientWidth;
  for (const n of shown) {
    n.m = n.tm;
    n.applied = -1;
    applyType(n);
    n.el.style.setProperty('--mw', Math.round(150 + 250 * n.m) + 'px');
  }
  const dims = shown.map((n) => [n.el.offsetWidth, n.el.offsetHeight]);
  const area = dims.reduce((s, [w, h]) => s + (w + 18) * (h + 14), 0);
  const Hh = Math.round(Math.max(560, Math.min(W * 0.66, innerHeight * 1.2), (area * 1.9) / W));
  els.field.style.height = Hh + 'px';

  // place by the latent layout of every live story, so the headlines sit among the long tail
  const all = F.rows;
  const xs = all.map((r) => r.s.xy[0]), ys = all.map((r) => r.s.xy[1]);
  const q = (arr, f) => { const a = [...arr].sort((m, n) => m - n); return a[Math.floor(f * (a.length - 1))]; };
  const x0 = q(xs, 0.03), x1 = q(xs, 0.97), y0 = q(ys, 0.03), y1 = q(ys, 0.97);
  const pad = 16;
  const px = (x, w = 0) => (x1 > x0 ? pad + w / 2 + clamp((x - x0) / (x1 - x0), 0, 1) * Math.max(0, W - 2 * pad - w) : W / 2);
  const py = (y, h = 0) => (y1 > y0 ? pad + h / 2 + clamp((y - y0) / (y1 - y0), 0, 1) * Math.max(0, Hh - 2 * pad - h) : Hh / 2);
  const boxes = shown.map((n, i) => {
    const [w, h] = dims[i];
    const bx = px(n.r.s.xy[0], w), by = py(n.r.s.xy[1], h);
    return { n, w, h, bx, by, cx: bx, cy: by, mass: 1 + 8 * n.m };
  });
  for (let it = 0; it < 220; it++) {
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const dx = b.cx - a.cx, dy = b.cy - a.cy;
        const ox = (a.w + b.w) / 2 + 18 - Math.abs(dx);
        const oy = (a.h + b.h) / 2 + 12 - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        const wa = b.mass / (a.mass + b.mass), wb = 1 - wa;
        if (ox / (a.w + b.w) < oy / (a.h + b.h)) {
          const s = Math.sign(dx) || ((i + j) % 2 ? 1 : -1);
          a.cx -= s * ox * wa * 0.5; b.cx += s * ox * wb * 0.5;
        } else {
          const s = Math.sign(dy) || 1;
          a.cy -= s * oy * wa * 0.5; b.cy += s * oy * wb * 0.5;
        }
      }
    }
    for (const b of boxes) {
      b.cx += (b.bx - b.cx) * 0.008;
      b.cy += (b.by - b.cy) * 0.008;
      b.cx = clamp(b.cx, b.w / 2 + 2, W - b.w / 2 - 2);
      b.cy = clamp(b.cy, b.h / 2 + 2, Hh - b.h / 2 - 2);
    }
  }
  for (const b of boxes) { b.n.tx = b.cx - b.w / 2; b.n.ty = b.cy - b.h / 2; b.n.w = b.w; b.n.h = b.h; }

  // region names: where each company's stories gather
  const agg = new Map();
  for (const b of boxes) for (const e of b.n.r.s.ent.slice(0, 2)) {
    const a = agg.get(e) || { e, w: 0, x: 0, y: 0, c: 0 };
    const w = b.n.r.p + 0.002;
    a.w += w; a.x += b.cx * w; a.y += b.cy * w; a.c++;
    agg.set(e, a);
  }
  const regions = [...agg.values()].filter((a) => a.c >= 2).sort((a, b) => b.w - a.w).slice(0, 6);
  const shownIds = new Set(shown.map((n) => n.id));
  const pmax = all[0]?.p || 1;
  const dots = all.filter((r) => !shownIds.has(r.s.id)).map((r) => {
    const rad = 1.4 + 3.2 * Math.sqrt(r.p / pmax);
    return `<circle cx="${px(r.s.xy[0]).toFixed(1)}" cy="${py(r.s.xy[1]).toFixed(1)}" r="${rad.toFixed(1)}"/>`;
  }).join('');
  const labels = regions.map((a) => {
    const label = ENTITY_LABEL[a.e] || a.e;
    const fs = Math.round(clamp(40 + 160 * Math.sqrt(a.w), 40, Math.min(140, W * 0.11)));
    const half = (label.length * fs * 0.66) / 2;
    const x = clamp(a.x / a.w, Math.min(W / 2, half + 4), Math.max(W / 2, W - half - 4));
    const y = clamp(a.y / a.w, fs * 0.5, Hh - fs * 0.5);
    return `<span class="region" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;font-size:${fs}px">${esc(label)}</span>`;
  }).join('');
  els.regions.innerHTML = `<svg class="tail" width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}">${dots}</svg>${labels}`;
}

function setView(v, initial = false) {
  if (v === state.view && !initial) return;
  const fr = els.field.getBoundingClientRect();
  const rects = new Map();
  for (const n of nodes.values()) if (n.el.isConnected) {
    const r = n.el.getBoundingClientRect();
    rects.set(n.id, { x: r.left - fr.left, y: r.top - fr.top });
  }
  state.view = v;
  els.page.classList.toggle('is-map', v === 'map');
  document.querySelectorAll('.view').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  if (v === 'map') {
    for (const n of nodes.values()) {
      const r = rects.get(n.id);
      if (r && !initial) { n.x = r.x; n.y = r.y; }
      n.el.style.transform = `translate(${n.x}px, ${n.y}px)`;
    }
    layoutMap();
    if (initial || RM.matches) for (const n of nodes.values()) { n.x = n.tx; n.y = n.ty; n.el.style.transform = `translate(${n.x}px, ${n.y}px)`; }
  } else {
    els.field.style.height = '';
    els.regions.innerHTML = '';
    for (const n of nodes.values()) { n.el.style.transform = ''; n.el.style.removeProperty('--mw'); n.applied = -1; if (n.el.isConnected) applyType(n); }
    if (!RM.matches && !initial) {
      const fr2 = els.field.getBoundingClientRect();
      for (const n of nodes.values()) {
        const r0 = rects.get(n.id);
        if (!r0 || !n.el.isConnected) continue;
        const r1 = n.el.getBoundingClientRect();
        const dx = r0.x - (r1.left - fr2.left), dy = r0.y - (r1.top - fr2.top);
        n.el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 640, easing: 'cubic-bezier(.2,.75,.25,1)' });
      }
    }
  }
  applyAttention();
  writeURL();
  kick();
}

// ---------------------------------------------------------------- attention

const attendId = () => state.hover || state.focus || state.pin;

function applyAttention() {
  const id = attendId();
  const src = id && nodes.get(id)?.el.isConnected ? nodes.get(id) : null;
  const lit = new Set(state.qkeys);
  const rel = new Map();
  if (src) {
    for (const k of src.r.s.keys) lit.add(k);
    for (const [j, w] of src.r.s.nb) {
      const other = model.stories[j] && nodes.get(model.stories[j].id);
      if (other?.el.isConnected) rel.set(other.id, w);
    }
    const ents = src.r.s.ent.map((e) => 'e:' + e);
    for (const n of nodes.values()) {
      if (!n.el.isConnected || n === src || rel.has(n.id)) continue;
      if (ents.some((e) => n.r.s.keys.has(e))) rel.set(n.id, 0.1);
    }
  }
  state.src = src;
  state.rel = rel;
  els.field.classList.toggle('attending', !!src);
  for (const n of nodes.values()) {
    if (!n.el.isConnected) continue;
    n.el.classList.toggle('rel', !!src && (n === src || rel.has(n.id)));
    n.el.classList.toggle('is-focus', n.id === state.focus);
    for (const w of n.hl.querySelectorAll('.w')) w.classList.toggle('lit', lit.size > 0 && n !== src && lit.has(w.dataset.k));
  }
  drawAttention();
}

function drawAttention() {
  const svg = els.attention;
  const src = state.src;
  if (!src || !state.rel.size) { if (svg.firstChild) svg.innerHTML = ''; return; }
  const map = state.view === 'map';
  const max = Math.max(...state.rel.values(), 0.1);
  const anchor = (n) => {
    if (map) return [n.x + (n.w || n.el.offsetWidth) / 2, n.y + (n.h || n.el.offsetHeight) / 2];
    const lh = parseFloat(n.el.style.getPropertyValue('--lh')) || 22;
    return [22, n.el.offsetTop + Math.min(lh, n.hl.offsetHeight) / 2];
  };
  const [sx, sy] = anchor(src);
  let out = '';
  for (const [id, w] of state.rel) {
    const n = nodes.get(id);
    if (!n?.el.isConnected) continue;
    const [x, y] = anchor(n);
    const wn = w / max;
    const sw = (0.75 + 2 * wn).toFixed(2), op = (0.28 + 0.72 * wn).toFixed(2);
    let d;
    if (map) {
      const mx = (sx + x) / 2, my = (sy + y) / 2, dx = x - sx, dy = y - sy;
      d = `M${sx.toFixed(1)},${sy.toFixed(1)} Q${(mx - dy * 0.18).toFixed(1)},${(my + dx * 0.18).toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
    } else {
      const k = Math.min(60, 10 + Math.abs(y - sy) * 0.1);
      d = `M${sx},${sy.toFixed(1)} C${sx - k},${sy.toFixed(1)} ${x - k},${y.toFixed(1)} ${x},${y.toFixed(1)}`;
    }
    out += `<path d="${d}" stroke-width="${sw}" opacity="${op}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" opacity="${op}"/>`;
  }
  out += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="3.6"/>`;
  svg.innerHTML = out;
}

// ---------------------------------------------------------------- page furniture

function renderReading(now) {
  const n = F.shown.length;
  const mass = Math.round((F.mass || 0) * 100);
  const when = state.back ? `as of ${clock(now)}` : 'right now';
  if (!n) {
    els.reading.innerHTML = state.back ? `Nothing had been published yet at ${esc(clock(now))}.` : 'No stories yet.';
    return;
  }
  let steer = '';
  if (state.steer) {
    steer = F.rows.some((r) => r.rel > 0)
      ? `, steered toward “${esc(state.steer)}”`
      : `. Nothing here matches “${esc(state.steer)}”, so the page is unsteered. Try a company, a model or a topic`;
  }
  els.reading.innerHTML = `<b>${n} ${n === 1 ? 'story' : 'stories'}</b>, holding ${mass}% of the attention ${when}${steer}.`;
}

function renderRail(now) {
  const per = new Map();
  const titles = new Set();
  const labs = model.labs.filter((l) => {
    if (l.t * 1000 > now || titles.has(l.h)) return false;
    titles.add(l.h);
    const c = per.get(l.o) || 0;
    per.set(l.o, c + 1);
    return c < 2;
  }).slice(0, 7);
  els.labs.innerHTML = labs.length
    ? labs.map((l) => `<li><a ${ext(l.u)}>${esc(l.h)}</a><span class="meta">${esc(model.outlets[l.o].n)}, ${ago(now - l.t * 1000)}</span></li>`).join('')
    : '<li class="empty">Nothing from the labs in the last four days.</li>';
  const papers = model.papers.filter((p) => p.t * 1000 <= now).sort((a, b) => b.up - a.up).slice(0, 6);
  els.papers.innerHTML = papers.length
    ? papers.map((p) => `<li><a ${ext(p.u)}>${esc(p.h)}</a><span class="meta"><a ${ext(p.hf)}>${num(p.up)} upvotes</a>${p.a?.length ? `, ${esc(p.a[0])}${p.a.length > 1 ? ' et al.' : ''}` : ''}</span></li>`).join('')
    : '<li class="empty">No papers yet.</li>';
  els.xSection.hidden = !state.x;
  if (state.x) {
    const posts = [];
    for (const s of model.stories) for (const i of s.items) if (isPost(i) && i.t <= now && now - i.t < 36 * H) posts.push(i);
    posts.sort((a, b) => (b.p?.[0] || 0) - (a.p?.[0] || 0));
    els.xposts.innerHTML = posts.length
      ? posts.slice(0, 6).map((i) => `<li><a ${ext(i.u)}>${esc(i.h.length > 140 ? i.h.slice(0, 138).replace(/\s+\S*$/, '') + '…' : i.h)}</a><span class="meta">${esc(i.out.n)}, ${compact(i.p?.[0] || 0)} likes, ${ago(now - i.t)}</span></li>`).join('')
      : '<li class="empty">No posts from tracked accounts in the last day and a half.</li>';
  }
  const tally = new Map();
  for (const r of F.rows) {
    if (r.n < 2) continue;
    const firstNamed = r.its.find((i) => i.out.k !== 'community' && !isPost(i));
    if (!firstNamed) continue;
    tally.set(firstNamed.out.n, (tally.get(firstNamed.out.n) || 0) + 1);
  }
  const top = [...tally].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);
  els.first.innerHTML = top.length
    ? top.map(([o, c]) => `<li><span>${esc(o)}</span><span class="n">${c} ${c === 1 ? 'story' : 'stories'}</span></li>`).join('')
    : '<li class="empty">No story has a second outlet yet.</li>';
}

function drawDist() {
  const svg = els.dist;
  const W = svg.clientWidth || 260, Hh = 22, N = 56;
  const rows = F.rows.slice(0, N);
  const pmax = rows[0]?.p || 1;
  const bw = W / N;
  svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
  svg.innerHTML = rows.map((r, i) => {
    const h = Math.max(1, (r.p / pmax) * Hh);
    return `<rect class="${i < F.shown.length ? 'on' : ''}" x="${(i * bw).toFixed(1)}" y="${(Hh - h).toFixed(1)}" width="${Math.max(1, bw - 1.4).toFixed(1)}" height="${h.toFixed(1)}"/>`;
  }).join('');
}

let volBins = null;
function drawVolume(now) {
  const svg = els.volume;
  const W = svg.clientWidth || 230, Hh = 22, N = 48;
  if (!volBins) {
    volBins = new Array(N).fill(0);
    const start = model.generatedAt - 48 * H;
    for (const s of model.stories) for (const i of s.items) {
      if (isPost(i)) continue;
      const b = Math.floor((i.t - start) / H);
      if (b >= 0 && b < N) volBins[b]++;
    }
  }
  const max = Math.max(...volBins, 1);
  const bw = W / N;
  const cut = 48 - state.back;
  svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`);
  svg.innerHTML = volBins.map((c, i) => {
    const h = Math.max(1, (c / max) * Hh);
    return `<rect class="${i < cut ? 'on' : ''}" x="${(i * bw).toFixed(1)}" y="${(Hh - h).toFixed(1)}" width="${Math.max(1, bw - 1.2).toFixed(1)}" height="${h.toFixed(1)}"/>`;
  }).join('');
}

function setStatus() {
  const ok = model.sources.filter((s) => s.ok).length;
  const age = Date.now() - model.generatedAt;
  const when = age < 24 * H
    ? `Updated ${ago(age)}`
    : `Last updated ${new Date(model.generatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
  let extra = '';
  if (marks) {
    const fresh = model.stories.filter((s) => marks.n[s.id] == null).length;
    if (fresh) extra = `<br>${fresh} new ${fresh === 1 ? 'story' : 'stories'} since you were here ${ago(Date.now() - marks.at)}`;
  }
  els.status.innerHTML = `${when} from ${ok} sources${extra}`;
}

function renderSources() {
  const label = (name, ok, kept) => (ok ? esc(name)
    : kept ? `${esc(name)} <span class="off">(kept from the last fetch)</span>` : `<span class="off">${esc(name)} (unavailable)</span>`);
  els.sources.innerHTML = model.sources.filter((s) => s.name !== 'X').map((s) => label(s.name, s.ok, s.kept)).join(', ') + '.';
  const xa = model.xAccounts || [];
  els.xsources.innerHTML = xa.length
    ? `On X, through FxTwitter: ${xa.map((a) => label('@' + a.h, a.ok, a.kept)).join(', ')}.`
    : '';
}

function initMarks() {
  const counts = Object.fromEntries(model.stories.map((s) => [s.id, s.items.length]));
  let seen = store.get('aimeme.seen', null);
  if (!seen || !seen.n) seen = { g: model.generatedAt, at: Date.now(), n: counts, base: null };
  else if (seen.g !== model.generatedAt) seen = { g: model.generatedAt, at: Date.now(), n: counts, base: { at: seen.at, n: seen.n } };
  store.set('aimeme.seen', seen);
  marks = seen.base;
}

function sizes() {
  const w = els.field.clientWidth || 800;
  const gut = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')) || 92;
  const avail = w - gut;
  return {
    min: w < 560 ? 14 : 15,
    max: Math.round(clamp(avail * 0.105, 30, 84)),
    mapMax: Math.round(clamp(w * 0.036, 22, 44)),
  };
}

// ---------------------------------------------------------------- state in the URL

function readURL() {
  const q = new URLSearchParams(location.search);
  if (q.has('t')) state.T = clamp(parseFloat(q.get('t')) || 1, T_MIN, T_MAX);
  if (q.has('back')) state.back = clamp(parseFloat(q.get('back')) || 0, 0, 48);
  if (q.has('steer')) state.steer = q.get('steer').slice(0, 80);
  if (q.get('view') === 'map') state.view = 'map';
  if (q.get('x') === '0') state.x = false;
}
let urlTimer = 0;
function writeURL() {
  clearTimeout(urlTimer);
  urlTimer = setTimeout(() => {
    const q = new URLSearchParams();
    if (Math.abs(state.T - 1) > 0.005) q.set('t', state.T.toFixed(2));
    if (state.back) q.set('back', String(state.back));
    if (state.steer) q.set('steer', state.steer);
    if (state.view === 'map') q.set('view', 'map');
    if (!state.x) q.set('x', '0');
    const s = q.toString();
    history.replaceState(null, '', s ? '?' + s : location.pathname);
  }, 300);
}

// ---------------------------------------------------------------- input

let pending = false;
function schedule() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; render(); });
}

function syncControls() {
  els.temp.value = sliderFromT(state.T);
  els.tempOut.value = state.T.toFixed(2);
  els.time.value = -state.back;
  els.timeOut.value = state.back ? shortClock(nowT()) : 'Now';
  els.steer.value = state.steer;
  els.steerClear.hidden = !state.steer;
  els.xSwitch.setAttribute('aria-checked', String(state.x));
}

function setX(on) {
  state.x = on;
  syncControls();
  writeURL();
  render();
}
els.xSwitch.addEventListener('click', () => setX(!state.x));

function setT(T) {
  state.T = clamp(T, T_MIN, T_MAX);
  syncControls();
  writeURL();
  schedule();
}
function setBack(h) {
  state.back = clamp(Math.round(h * 4) / 4, 0, 48);
  syncControls();
  writeURL();
  schedule();
}

els.temp.addEventListener('input', () => setT(tFromSlider(+els.temp.value)));
els.time.addEventListener('input', () => setBack(-els.time.value));

let steerTimer = 0;
function setSteer(v) {
  if (els.steer.value !== v) els.steer.value = v;
  state.steer = v.trim().slice(0, 80);
  state.qkeys = queryKeys(state.steer);
  els.steerClear.hidden = !state.steer;
  writeURL();
  render();
}
els.steer.addEventListener('input', () => { clearTimeout(steerTimer); steerTimer = setTimeout(() => setSteer(els.steer.value), 140); });
els.steerClear.addEventListener('click', () => { els.steer.value = ''; setSteer(''); els.steer.focus(); });
document.querySelectorAll('.view').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

// ---------------------------------------------------------------- image peek
// Pointing at a headline brings the story's picture in beside the pointer. Images load only on hover,
// and only on devices with a real hover (no touch screens).

const peek = (() => {
  const FINE = matchMedia('(hover: hover) and (pointer: fine)');
  const W = 320, MAXH = 220, GAP = 22, EDGE = 12;
  const fig = document.createElement('figure');
  fig.className = 'peek';
  fig.setAttribute('aria-hidden', 'true');
  fig.innerHTML = '<img alt="" referrerpolicy="no-referrer"><img alt="" referrerpolicy="no-referrer">';
  document.body.appendChild(fig);
  const layers = [...fig.querySelectorAll('img')];
  const failed = new Set();
  const cache = new Map(); // url → Promise<decoded image>
  const load = (url) => {
    if (!cache.has(url)) {
      const im = new Image();
      im.referrerPolicy = 'no-referrer';
      im.src = url;
      cache.set(url, im.decode().then(() => im));
    }
    return cache.get(url);
  };
  let front = 0, want = null, shown = false, h = 180, raf = 0, hideTimer = 0;
  const cur = { x: 0, y: 0 }, pos = { x: 0, y: 0 }, tgt = { x: 0, y: 0 };

  const aim = () => {
    let x = cur.x + GAP, y = cur.y + GAP;
    if (x + W > innerWidth - EDGE) x = cur.x - GAP - W;
    if (y + h > innerHeight - EDGE) y = Math.max(EDGE, cur.y - GAP - h);
    tgt.x = x; tgt.y = y;
  };
  const paint = () => { fig.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`; };
  const loop = () => {
    raf = 0;
    const k = RM.matches ? 1 : 0.2;
    pos.x += (tgt.x - pos.x) * k;
    pos.y += (tgt.y - pos.y) * k;
    paint();
    if (shown && (Math.abs(tgt.x - pos.x) > 0.3 || Math.abs(tgt.y - pos.y) > 0.3)) raf = requestAnimationFrame(loop);
  };

  return {
    move(x, y) {
      cur.x = x; cur.y = y;
      aim();
      if (shown && !raf) raf = requestAnimationFrame(loop);
    },
    async show(url) {
      clearTimeout(hideTimer);
      if (!FINE.matches || !url || failed.has(url)) { this.hide(); return; }
      if (url === want) return;
      want = url;
      let im;
      try { im = await load(url); } catch { failed.add(url); if (want === url) this.hide(); return; }
      if (want !== url) return; // the pointer moved on while it loaded
      if (im.naturalWidth < 160) { failed.add(url); this.hide(); return; } // an icon, not a picture
      h = Math.round(Math.min(MAXH, W * (im.naturalHeight / im.naturalWidth)));
      const next = layers[1 - front];
      next.src = url;
      next.classList.add('on');
      layers[front].classList.remove('on');
      front = 1 - front;
      fig.style.height = h + 'px';
      aim();
      if (!shown) { pos.x = tgt.x; pos.y = tgt.y; paint(); } // appear at the pointer, don't fly in
      shown = true;
      fig.classList.add('on');
      if (!raf) raf = requestAnimationFrame(loop);
    },
    // start loading before the pointer reaches the headline
    prefetch(url) { if (FINE.matches && url && !failed.has(url)) load(url).catch(() => failed.add(url)); },
    hide(now = false) {
      clearTimeout(hideTimer);
      const off = () => { want = null; shown = false; fig.classList.remove('on'); layers.forEach((l) => l.classList.remove('on')); };
      // a short grace period so crossing the gap between two lines of a headline doesn't flicker
      if (now) off(); else hideTimer = setTimeout(off, 110);
    },
  };
})();

els.stream.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') peek.move(e.clientX, e.clientY); });
els.stream.addEventListener('pointerover', (e) => {
  if (e.pointerType && e.pointerType !== 'mouse') return;
  const story = e.target.closest('.story');
  if (story) peek.prefetch(nodes.get(story.dataset.id)?.img);
  const a = e.target.closest('.hl a');
  const li = a?.closest('.story');
  if (!li) { peek.hide(); return; }
  peek.move(e.clientX, e.clientY);
  peek.show(nodes.get(li.dataset.id)?.img);
});
els.field.addEventListener('pointerleave', () => peek.hide(true));
addEventListener('scroll', () => peek.hide(true), { passive: true });

let hoverTimer = 0;
els.stream.addEventListener('pointerover', (e) => {
  if (e.pointerType && e.pointerType !== 'mouse') return;
  const id = e.target.closest('.story')?.dataset.id || null;
  clearTimeout(hoverTimer);
  if (id) { if (id !== state.hover) { state.hover = id; applyAttention(); } }
  else hoverTimer = setTimeout(() => { if (state.hover) { state.hover = null; applyAttention(); } }, 140);
});
els.field.addEventListener('pointerleave', () => {
  clearTimeout(hoverTimer);
  if (state.hover) { state.hover = null; applyAttention(); }
});

function toggleCoverage(id) {
  const n = nodes.get(id);
  if (!n) return;
  n.open = !n.open;
  fill(n, n.r, nowT());
}

els.stream.addEventListener('click', (e) => {
  const more = e.target.closest('.more');
  if (more) { toggleCoverage(more.closest('.story').dataset.id); return; }
  if (e.target.closest('a')) return;
  const li = e.target.closest('.story');
  if (!li) return;
  state.pin = state.pin === li.dataset.id ? null : li.dataset.id;
  applyAttention();
});

function move(d) {
  const ids = F.shown.map((r) => r.s.id);
  if (!ids.length) return;
  const cur = state.focus ? ids.indexOf(state.focus) : -1;
  const next = ids[clamp(cur < 0 ? (d > 0 ? 0 : ids.length - 1) : cur + d, 0, ids.length - 1)];
  state.focus = next;
  const n = nodes.get(next);
  n.el.focus({ preventScroll: true });
  n.el.scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' });
  applyAttention();
}

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches('input[type="text"], textarea')) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  const onLink = e.target.closest('a, button');
  switch (e.key) {
    case 'j': move(1); break;
    case 'k': move(-1); break;
    case 'o':
    case 'Enter': {
      if (onLink && e.key === 'Enter') return;
      const n = state.focus && nodes.get(state.focus);
      if (!n) return;
      window.open(n.r.lead.u, '_blank', 'noopener');
      break;
    }
    case 'x': if (state.focus) toggleCoverage(state.focus); else return; break;
    case 'm': setView(state.view === 'map' ? 'list' : 'map'); break;
    case 'p': setX(!state.x); break;
    case '[': setT(tFromSlider(+els.temp.value - 45)); break;
    case ']': setT(tFromSlider(+els.temp.value + 45)); break;
    case ',': setBack(state.back + 1); break;
    case '.': setBack(state.back - 1); break;
    case '/': els.steer.focus(); break;
    case 'Escape': state.focus = null; state.pin = null; applyAttention(); break;
    default: return;
  }
  e.preventDefault();
});

let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    SZ = sizes();
    for (const n of nodes.values()) n.applied = -1;
    render({ instant: true });
  }, 120);
});

// ---------------------------------------------------------------- boot

async function load() {
  const res = await fetch('data/latest.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

async function refresh() {
  try {
    const data = await load();
    if (data.generatedAt === model.generatedAt) return;
    model = prepare(data);
    volBins = null;
    initMarks();
    renderSources();
    setStatus();
    render();
  } catch { /* keep showing what we have */ }
}

async function boot() {
  let data;
  try {
    data = await load();
  } catch {
    els.status.textContent = 'No stories loaded';
    els.reading.textContent = 'The story data didn’t load. If you’re running Aimeme yourself, run npm run crawl, then reload this page.';
    return;
  }
  model = prepare(data);
  readURL();
  state.qkeys = queryKeys(state.steer);
  syncControls();
  initMarks();
  renderSources();
  setStatus();
  SZ = sizes();
  if (RM.matches) cooling = false;
  render({ instant: true });
  if (state.view === 'map') setView('map', true);
  (window.requestIdleCallback || setTimeout)(() => F.shown.slice(0, 3).forEach((r) => peek.prefetch(nodes.get(r.s.id)?.img)), { timeout: 2500 });
  document.fonts?.ready.then(() => {
    for (const n of nodes.values()) n.applied = -1;
    if (state.view === 'map') layoutMap();
    kick();
  });
  setInterval(setStatus, 60e3);
  setInterval(refresh, 10 * 60e3);
  // a dev/test handle; harmless in production
  window.__aimeme = { state, get frame() { return F; }, setT, setBack, setSteer, setView, setX, nodes, peek };
}

boot();
