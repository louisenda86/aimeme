// Aimeme crawler: read every source, group coverage of the same event into stories,
// find each story's primary source and neighbours, lay stories out on a map, write data/latest.json.
// Node 20+, no dependencies.   node crawler/crawl.mjs [--debug]

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCES, X_ACCOUNTS, DOMAIN_NAMES, PRIMARY_HOSTS, AI_RE } from './sources.mjs';
import { parseFeed, stripHtml, hrefs, decode } from './feed.mjs';
import { keysOf, hashStr } from '../assets/text.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEBUG = process.argv.includes('--debug');
const NOW = Date.now();
const H = 3600e3;
const KEEP_H = 96;
const SINCE = NOW - KEEP_H * H;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';
// some feeds refuse browser-looking clients from data centres but accept a plain feed reader
const UA_ALT = 'aimeme/1.0 (feed reader)';
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

const log = (...a) => console.log(...a);

// ---------------------------------------------------------------- fetching

async function get(url, as = 'text', tries = 3, ua = UA) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, {
        headers: { 'user-agent': ua, accept: 'application/rss+xml,application/atom+xml,application/xml,text/xml,application/json;q=0.9,*/*;q=0.8' },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
      return as === 'json' ? await r.json() : await r.text();
    } catch (e) {
      if (i === tries - 1) throw e;
      if (e.status === 403 || e.status === 429) ua = ua === UA ? UA_ALT : UA;
      await sleep(900 * (i + 1));
    }
  }
}

async function pool(list, n, fn) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < list.length) { const j = i++; out[j] = await fn(list[j], j); }
  }));
  return out;
}

// ---------------------------------------------------------------- urls

const DROP_PARAMS = /^(utm_|fbclid|gclid|mc_|ref$|ref_|cmpid|smid|src$|source$|taid|guccounter|sref|partner|rss|feed|ito|mod$|tpcc|_hsenc|_hsmi|leadsource)/i;

function canon(u) {
  try {
    const url = new URL(u);
    const host = url.hostname.toLowerCase().replace(/^(www|m|amp)\./, '');
    const params = [...url.searchParams.entries()].filter(([k]) => !DROP_PARAMS.test(k)).sort();
    const qs = params.length ? '?' + params.map(([k, v]) => `${k}=${v}`).join('&') : '';
    let p = url.pathname.replace(/\/amp\/?$/, '/').replace(/\/+$/, '');
    return host + p + qs;
  } catch { return u; }
}

const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

function outletForHost(host) {
  for (const s of SOURCES) if (host === s.home || host.endsWith('.' + s.home)) return s;
  return null;
}

function primaryOf(u) {
  const host = hostOf(u);
  if (!host) return null;
  let url;
  try { url = new URL(u); } catch { return null; }
  const segs = url.pathname.split('/').filter(Boolean);
  for (const [re, name, type, pathRe] of PRIMARY_HOSTS) {
    if (!re.test(host)) continue;
    if (pathRe && !pathRe.test(url.pathname)) return null;
    if (name === 'arXiv') {
      const id = (url.pathname.match(/\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5})/) || [])[1];
      return id ? { u: `https://arxiv.org/abs/${id}`, s: 'arXiv', y: 'paper', id } : null;
    }
    if (name === 'GitHub') {
      const bad = /^(features|topics|sponsors|orgs|about|marketplace|login|settings|collections|trending|site|pricing|enterprise|security|readme|apps|customer-stories|events)$/;
      if (segs.length < 2 || bad.test(segs[0])) return null;
      return { u: `https://github.com/${segs[0]}/${segs[1]}`, s: 'GitHub', y: 'repo', id: `${segs[0]}/${segs[1]}` };
    }
    if (name === 'Hugging Face') {
      if (segs[0] === 'papers' && /^\d{4}\.\d{4,5}$/.test(segs[1] || '')) return { u: `https://arxiv.org/abs/${segs[1]}`, s: 'arXiv', y: 'paper', id: segs[1] };
      if (segs.length < 2 || /^(blog|docs|learn|pricing|join|login|models|tasks|posts|settings|organizations|enterprise)$/.test(segs[0])) return null;
      if (segs[0] === 'spaces' || segs[0] === 'datasets') {
        if (segs.length < 3) return null;
        return { u: `https://huggingface.co/${segs[0]}/${segs[1]}/${segs[2]}`, s: 'Hugging Face', y: segs[0] === 'spaces' ? 'demo' : 'dataset', id: `${segs[1]}/${segs[2]}` };
      }
      return { u: `https://huggingface.co/${segs[0]}/${segs[1]}`, s: 'Hugging Face', y: 'model card', id: `${segs[0]}/${segs[1]}` };
    }
    // lab announcement: must be a real post, not a homepage or policy page
    if (segs.length < 1 || segs.join('/').length < 8) return null;
    if (/(privacy|terms|policies|careers|jobs|pricing|login|signup|contact|legal|cookie|subscribe|tag|category|author)/i.test(url.pathname)) return null;
    return { u: `${url.origin}${url.pathname}`.replace(/\/$/, ''), s: name, y: type };
  }
  return null;
}

// ---------------------------------------------------------------- images

// Only https images: the site is served over https, and anything else would be blocked as mixed content.
function imageUrl(src, base) {
  if (!src) return null;
  try {
    const u = new URL(decode(String(src)).trim(), base);
    if (u.protocol === 'http:') u.protocol = 'https:';
    if (u.protocol !== 'https:') return null;
    // ask image hosts for a preview-sized rendition: the page shows images at 320 CSS px
    if (u.hostname === 'pbs.twimg.com') u.searchParams.set('name', 'small');
    else if (u.pathname.includes('/wp-content/uploads/')) { u.searchParams.delete('resize'); u.searchParams.set('w', '720'); }
    // BBC feeds point at 240px renditions; the same path serves 800px
    return u.href.replace(/(ichef\.bbci\.co\.uk\/(?:ace|news)\/(?:standard|ws)\/)\d+\//, '$1800/');
  } catch { return null; }
}

// The article's own preview image (og:image), read from the page head only.
async function ogImage(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html' }, signal: AbortSignal.timeout(8000), redirect: 'follow' });
  if (!r.ok || !/html/i.test(r.headers.get('content-type') || '')) { r.body?.cancel().catch(() => {}); return null; }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let html = '';
  try {
    while (html.length < 200000) {
      const { done, value } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
  } finally { reader.cancel().catch(() => {}); }
  const metas = html.match(/<meta\b[^>]*>/gi) || [];
  for (const key of ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']) {
    for (const m of metas) {
      const prop = (m.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1];
      if (!prop || prop.toLowerCase() !== key) continue;
      const c = (m.match(/content\s*=\s*["']([^"']+)["']/i) || [])[1];
      const img = imageUrl(c, r.url);
      if (img) return img;
    }
  }
  return null;
}

// ---------------------------------------------------------------- text helpers

function cut(s, n) {
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length <= n) return s;
  const i = s.lastIndexOf(' ', n);
  return s.slice(0, i > n * 0.6 ? i : n).replace(/[\s,;:–—-]+$/, '') + '…';
}

function cleanTitle(t, outlet) {
  t = decode(t).replace(/\s+/g, ' ').trim();
  for (const sep of [' - ', ' | ', ' — ', ' – ']) {
    const i = t.lastIndexOf(sep);
    if (i > 20) {
      const tail = t.slice(i + sep.length).toLowerCase();
      if (outlet && (tail === outlet.toLowerCase() || tail.length < 22 && /news|times|journal|post|daily|tech/i.test(tail))) t = t.slice(0, i);
    }
  }
  return t.replace(/^(Show|Ask|Launch|Tell) HN:\s*/i, '').trim();
}

function cleanExcerpt(text, title) {
  let s = text
    .replace(/The post .{0,300}? appeared first on .{0,80}?\.?$/i, '')
    .replace(/(Continue reading|Read more|Read the full story|Read full article|Comments)\s*(\.\.\.|…)?\s*$/i, '')
    .replace(/\[(…|\.\.\.)\]/g, '…')
    .replace(/^(by|from)\s+[A-Z][\w.' -]{2,40}\s+/, '')
    .trim();
  if (s.toLowerCase().startsWith(title.toLowerCase().slice(0, 40))) s = s.slice(title.length).replace(/^[\s:.–—-]+/, '');
  if (s.length < 40) return '';
  return cut(s, 230);
}

// ---------------------------------------------------------------- collect

const items = [];
const byCanon = new Map();
const sourceReport = [];

function addItem(it) {
  const c = canon(it.url);
  const prev = byCanon.get(c);
  if (prev) {
    // same article reached twice (feed + HN): keep one, merge discussion
    prev.disc.push(...it.disc);
    if (!prev.excerpt && it.excerpt) prev.excerpt = it.excerpt;
    if (!prev.image && it.image) prev.image = it.image;
    if (it.w > prev.w && it.kind !== 'community') Object.assign(prev, { outlet: it.outlet, kind: it.kind, w: it.w });
    return prev;
  }
  it.canon = c;
  byCanon.set(c, it);
  items.push(it);
  return it;
}

async function readSource(src) {
  try {
    const xml = await get(src.url);
    const raw = parseFeed(xml);
    let n = 0;
    for (const r of raw) {
      let t = Date.parse(r.date);
      if (!Number.isFinite(t)) continue;
      if (t > NOW + H) t = NOW;
      if (t < SINCE) continue;
      const title = cleanTitle(r.title, src.name);
      if (!title || !r.link) continue;
      const text = stripHtml(r.html);
      if (src.filter && !AI_RE.test(title + ' ' + text.slice(0, 500))) continue;
      let url = r.link, outlet = src.name, kind = src.kind, w = src.w;
      const disc = [];
      if (src.linkOut) {
        // Lobsters: the item is the external article; the feed item is the discussion
        const host = hostOf(url);
        const known = outletForHost(host);
        outlet = known ? known.name : DOMAIN_NAMES[host] || host;
        kind = known ? known.kind : 'community';
        w = known ? known.w * 0.9 : 0.45;
        if (r.comments) disc.push({ s: 'lobsters', u: r.comments, t });
      }
      addItem({
        src: src.id, outlet, kind, w, title, url, time: t,
        author: cut(r.author || '', 40),
        excerpt: src.linkOut ? '' : cleanExcerpt(text, title),
        body: text.slice(0, 600),
        links: src.linkOut ? [] : hrefs(r.html),
        roundup: !!src.roundup, disc,
        image: src.linkOut ? null : imageUrl(r.image, url),
      });
      n++;
    }
    sourceReport.push({ name: src.name, ok: true, n });
  } catch (e) {
    sourceReport.push({ name: src.name, ok: false, n: 0, err: e.message });
  }
}

async function readHN() {
  const qs = ['AI', 'LLM', 'OpenAI', 'Anthropic', 'Claude', 'GPT', 'Gemini', 'DeepSeek', 'Nvidia', 'language model',
    'agents', 'Llama', 'Qwen', 'Mistral', 'machine learning', 'Copilot', 'ChatGPT', 'Grok', 'xAI', 'Cursor', 'inference', 'GPU'];
  const since = Math.floor(SINCE / 1000);
  const hits = new Map();
  await pool(qs, 6, async (q) => {
    try {
      const j = await get(`https://hn.algolia.com/api/v1/search_by_date?tags=story&query=${encodeURIComponent(q)}&numericFilters=created_at_i>${since},points>10&hitsPerPage=100`, 'json');
      for (const h of j.hits || []) hits.set(h.objectID, h);
    } catch { /* one query failing is fine */ }
  });
  let n = 0;
  for (const h of hits.values()) {
    const title = cleanTitle(h.title || '', '');
    if (!title || !AI_RE.test(title)) continue;
    const hnUrl = `https://news.ycombinator.com/item?id=${h.objectID}`;
    const url = h.url || hnUrl;
    const t = h.created_at_i * 1000;
    const d = { s: 'hn', u: hnUrl, p: h.points || 0, c: h.num_comments || 0, t };
    const host = hostOf(url);
    const known = outletForHost(host);
    const prim = primaryOf(url);
    addItem({
      src: 'hn', title, url, time: t, author: '', excerpt: '', body: '', links: [], roundup: false, disc: [d],
      outlet: known ? known.name : prim ? prim.s : DOMAIN_NAMES[host] || (host === 'news.ycombinator.com' ? 'Hacker News' : host.replace(/\.substack\.com$/, '')),
      kind: known ? known.kind : prim ? (prim.y === 'paper' ? 'paper' : 'community') : 'community',
      w: known ? known.w * 0.9 : prim ? 0.6 : 0.45,
    });
    n++;
  }
  sourceReport.push({ name: 'Hacker News', ok: hits.size > 0, n });
}

const papers = [];
async function readHFPapers() {
  const days = [0, 1, 2, 3].map((d) => new Date(NOW - d * 24 * H).toISOString().slice(0, 10));
  const seen = new Map();
  await pool(['', ...days], 4, async (d) => {
    try {
      const j = await get(`https://huggingface.co/api/daily_papers?limit=100${d ? '&date=' + d : ''}`, 'json');
      for (const e of j) if (e.paper?.id) seen.set(e.paper.id, e);
    } catch { /* keep going */ }
  });
  let n = 0;
  for (const e of seen.values()) {
    const p = e.paper;
    const t = Date.parse(e.submittedOnDailyAt || e.publishedAt || p.publishedAt);
    if (!Number.isFinite(t) || t < SINCE) continue;
    const up = p.upvotes || 0;
    const rec = {
      title: cleanTitle(p.title || e.title || '', ''), url: `https://arxiv.org/abs/${p.id}`, time: t, up,
      c: e.numComments || 0, hf: `https://huggingface.co/papers/${p.id}`,
      authors: (p.authors || []).slice(0, 3).map((a) => a.name).filter(Boolean),
    };
    papers.push(rec);
    if (up >= 8) {
      addItem({
        src: 'hfpapers', outlet: 'arXiv', kind: 'paper', w: 0.55, title: rec.title, url: rec.url, time: t,
        author: rec.authors[0] ? rec.authors[0] + (rec.authors.length > 1 ? ' et al.' : '') : '',
        excerpt: cut((p.summary || '').replace(/\s+/g, ' '), 230), body: (p.summary || '').slice(0, 600),
        links: [], roundup: false, disc: [{ s: 'hf', u: rec.hf, p: up, c: rec.c, t }],
        image: imageUrl(e.thumbnail, rec.hf),
      });
      n++;
    }
  }
  papers.sort((a, b) => b.up - a.up);
  sourceReport.push({ name: 'Hugging Face Papers', ok: seen.size > 0, n });
}

// ---------------------------------------------------------------- X

const xReport = [];
function postText(s) {
  return String(s.text || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^(@\w+\s+)+/, '')
    .replace(/[\s:→-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function postImage(s) {
  const m = s.media?.all?.[0] || s.quote?.media?.all?.[0];
  if (!m) return null;
  return m.type === 'photo' ? m.url : m.thumbnail_url || null;
}

async function readX() {
  await pool(X_ACCOUNTS, 5, async (acc) => {
    try {
      const j = await get(`https://api.fxtwitter.com/2/profile/${acc.h}/statuses`, 'json', 3, UA_ALT);
      let n = 0;
      for (const s of j.results || []) {
        if (s.type !== 'status' || s.reposted_by || s.replying_to) continue;
        const t = (s.created_timestamp || 0) * 1000 || Date.parse(s.created_at);
        if (!Number.isFinite(t) || t < SINCE || t > NOW + H) continue;
        const text = postText(s);
        const quoted = s.quote?.text ? ' ' + postText(s.quote) : '';
        if (text.length < 24 || (s.likes || 0) < 15) continue;
        if (acc.filter && !AI_RE.test(text + quoted)) continue;
        const links = (s.raw_text?.facets || []).filter((f) => f.type === 'url' && f.replacement).map((f) => f.replacement);
        if (s.quote?.url) links.push(s.quote.url);
        const handle = s.author?.screen_name || acc.h;
        addItem({
          src: 'x', outlet: '@' + handle, kind: 'social', w: acc.w, title: cut(text, 220), url: s.url, time: t,
          author: s.author?.name || handle, excerpt: '', body: (text + quoted).slice(0, 600), links, roundup: false, disc: [],
          x: [s.likes || 0, s.reposts || 0, s.replies || 0, s.views || 0],
          image: imageUrl(postImage(s), s.url),
        });
        n++;
      }
      xReport.push({ h: acc.h, ok: true, n });
    } catch (e) {
      xReport.push({ h: acc.h, ok: false, n: 0, err: e.message });
    }
    await sleep(150);
  });
}

// ---------------------------------------------------------------- carry forward
// A source that refuses this run keeps the stories it had in the last published snapshot,
// so one blocked request doesn't wipe it off the page.

async function loadPrev() {
  const src = process.env.AIMEME_PREV;
  try {
    if (src) return await get(src + (src.includes('?') ? '&' : '?') + 'cb=' + NOW, 'json', 2);
    return JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'latest.json'), 'utf8'));
  } catch {
    return null;
  }
}

function carryForward(prev, names) {
  const counts = new Map();
  if (!prev?.stories || !names.size) return counts;
  for (const st of prev.stories) {
    for (const it of st.it) {
      const o = prev.outlets[it.o];
      if (!o || !names.has(o.n) || it.t * 1000 < SINCE) continue;
      addItem({
        src: 'carried', outlet: o.n, kind: o.k, w: o.w, title: it.h, url: it.u, time: it.t * 1000,
        author: it.a || '', excerpt: it.x || '', body: it.x || '', links: [], roundup: false, disc: [], x: it.p,
        image: it.i || null,
      });
      counts.set(o.n, (counts.get(o.n) || 0) + 1);
    }
  }
  return counts;
}

log(`reading ${SOURCES.length} feeds, ${X_ACCOUNTS.length} X accounts, Hacker News and Hugging Face papers…`);
const prevSnapshot = loadPrev();
await pool(SOURCES, 12, readSource);
await Promise.all([readHN(), readHFPapers(), readX()]);
{
  const prev = await prevSnapshot;
  const failedFeeds = sourceReport.filter((s) => !s.ok && SOURCES.some((x) => x.name === s.name));
  const failedX = xReport.filter((x) => !x.ok);
  const kept = carryForward(prev, new Set([...failedFeeds.map((s) => s.name), ...failedX.map((x) => '@' + x.h)]));
  for (const s of failedFeeds) s.kept = kept.get(s.name) || 0;
  for (const x of failedX) x.kept = kept.get('@' + x.h) || 0;
  const xok = xReport.filter((x) => x.ok).length;
  sourceReport.push({ name: 'X', ok: xok > 0, n: xReport.reduce((s, x) => s + x.n, 0), accounts: `${xok}/${xReport.length}` });
  log(`  ${items.length} items from ${sourceReport.filter((s) => s.ok).length}/${sourceReport.length} sources (X: ${xok}/${xReport.length} accounts, ${sourceReport.at(-1).n} posts)`);
  for (const s of failedFeeds) log(`  ✗ ${s.name}: ${s.err || 'no items'}${s.kept ? `, kept ${s.kept} items from the last snapshot` : ''}`);
  for (const x of failedX) log(`  ✗ @${x.h}: ${x.err}${x.kept ? `, kept ${x.kept} posts` : ''}`);
}

// ---------------------------------------------------------------- vectors

const df = new Map();
for (const it of items) {
  const tf = new Map();
  const add = (keys, w) => { for (const k of keys) tf.set(k, (tf.get(k) || 0) + w * (k.startsWith('e:') ? 1.25 : 1)); };
  add(keysOf(it.title), 2);
  if (!it.roundup) add(keysOf((it.excerpt || it.body).slice(0, 320)), 1);
  it.tf = tf;
  for (const k of tf.keys()) df.set(k, (df.get(k) || 0) + 1);
}
const N = items.length;
const idf = (k) => Math.log((N + 1) / ((df.get(k) || 0) + 1)) + 1;
for (const it of items) {
  const v = new Map();
  let nn = 0;
  for (const [k, f] of it.tf) {
    const x = (1 + Math.log(f)) * idf(k);
    v.set(k, x);
    nn += x * x;
  }
  nn = Math.sqrt(nn) || 1;
  for (const [k, x] of v) v.set(k, x / nn);
  it.v = v;
}

const dot = (a, b) => {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0;
  for (const [k, x] of a) { const y = b.get(k); if (y) s += x * y; }
  return s;
};
const normed = (m) => {
  let nn = 0;
  for (const x of m.values()) nn += x * x;
  nn = Math.sqrt(nn) || 1;
  const o = new Map();
  for (const [k, x] of m) o.set(k, x / nn);
  return o;
};
const sharesEntity = (a, b) => { for (const k of a.keys()) if (k.startsWith('e:') && b.has(k)) return true; return false; };
// a distinctive shared term (not an entity, rare across the corpus) is strong evidence of the same event
const RARE = Math.max(8, N * 0.025);
const sharesRare = (a, b) => { for (const k of a.keys()) if (!k.startsWith('e:') && b.has(k) && (df.get(k) || 0) <= RARE) return true; return false; };

// ---------------------------------------------------------------- clustering

const JOIN = 0.27, JOIN_LOOSE = 0.40, MERGE = 0.44, MERGE_LOOSE = 0.28, SPAN_H = 60;
items.sort((a, b) => a.time - b.time);
let clusters = [];
for (const it of items) {
  if (it.kind === 'social') continue;
  let best = null, bs = 0;
  for (const c of clusters) {
    if (it.time - c.last > SPAN_H * H) continue;
    const s = dot(it.v, c.cv);
    if (s > bs) { bs = s; best = c; }
  }
  let ok = best && (bs >= JOIN_LOOSE || (bs >= JOIN && sharesRare(it.v, best.cv) && (sharesEntity(it.v, best.cv) || bs >= 0.33)));
  // one outlet publishing several posts on a theme is not a story many outlets are covering
  if (ok && best.items.every((x) => x.outlet === it.outlet) && bs < 0.55) ok = false;
  if (ok && !it.roundup) {
    best.items.push(it);
    for (const [k, x] of it.v) best.sum.set(k, (best.sum.get(k) || 0) + x);
    best.cv = normed(best.sum);
    best.last = Math.max(best.last, it.time);
  } else {
    clusters.push({ items: [it], sum: new Map(it.v), cv: it.v, first: it.time, last: it.time });
  }
}
// merge pass for stories that started apart
for (let changed = true; changed;) {
  changed = false;
  clusters.sort((a, b) => b.items.length - a.items.length);
  outer: for (let i = 0; i < clusters.length; i++) {
    for (let j = i + 1; j < clusters.length; j++) {
      const a = clusters[i], b = clusters[j];
      if (b.first - a.last > 36 * H || a.first - b.last > 36 * H) continue;
      if (b.items.every((x) => x.roundup)) continue;
      const s = dot(a.cv, b.cv);
      if (s < MERGE && !(s >= MERGE_LOOSE && sharesEntity(a.cv, b.cv) && sharesRare(a.cv, b.cv))) continue;
      const outs = new Set([...a.items, ...b.items].map((x) => x.outlet));
      if (outs.size === 1 && s < 0.55) continue;
      for (const it of b.items) a.items.push(it);
      for (const [k, x] of b.sum) a.sum.set(k, (a.sum.get(k) || 0) + x);
      a.cv = normed(a.sum);
      a.first = Math.min(a.first, b.first);
      a.last = Math.max(a.last, b.last);
      clusters.splice(j, 1);
      changed = true;
      break outer;
    }
  }
}

// posts from X join the story they link to or clearly talk about, otherwise they stand alone
{
  const clusterOf = new Map();
  for (const c of clusters) for (const it of c.items) clusterOf.set(it, c);
  for (const it of items) {
    if (it.kind !== 'social') continue;
    let target = null;
    for (const l of it.links) {
      const hit = byCanon.get(canon(l));
      if (hit && clusterOf.has(hit)) { target = clusterOf.get(hit); break; }
    }
    if (!target) {
      let best = null, bs = 0;
      for (const c of clusters) {
        if (it.time - c.last > SPAN_H * H || c.first - it.time > 24 * H) continue;
        const s = dot(it.v, c.cv);
        if (s > bs) { bs = s; best = c; }
      }
      if (best && bs >= 0.34 && sharesRare(it.v, best.cv) && (bs >= 0.42 || sharesEntity(it.v, best.cv))) target = best;
    }
    if (target) {
      target.items.push(it);
      target.first = Math.min(target.first, it.time);
      target.last = Math.max(target.last, it.time);
    } else {
      target = { items: [it], sum: new Map(it.v), cv: it.v, first: it.time, last: it.time };
      clusters.push(target);
    }
    clusterOf.set(it, target);
  }
}

// ---------------------------------------------------------------- per-story facts

for (const c of clusters) {
  c.items.sort((a, b) => a.time - b.time);
  // id from the first newsroom item, so a story keeps its id whether or not X posts are included
  c.id = 's' + hashStr((c.items.find((i) => i.kind !== 'social') || c.items[0]).canon).toString(36);
  // how central each item is to the story: the lead should be the most typical headline, not an outlier
  for (const it of c.items) it.cen = c.items.length > 1 ? dot(it.v, c.cv) : 1;

  const ent = new Map();
  for (const it of c.items) for (const k of new Set(keysOf(it.title))) if (k.startsWith('e:')) ent.set(k, (ent.get(k) || 0) + 1);
  c.ent = [...ent].filter(([, n]) => n >= Math.max(1, c.items.length * 0.3)).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k]) => k.slice(2));
  c.terms = [...c.cv].filter(([k]) => !k.startsWith('e:')).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k]) => k);

  // primary source: a lab post or paper in the cluster, or a primary link several items point to
  const cand = new Map();
  const vote = (p, w, t) => { if (!p) return; const o = cand.get(p.u) || { ...p, w: 0, t }; o.w += w; o.t = Math.min(o.t, t); cand.set(p.u, o); };
  for (const it of c.items) {
    if (it.kind === 'lab' || it.kind === 'paper') {
      const p = primaryOf(it.url) || { u: it.url, s: it.outlet, y: it.kind === 'paper' ? 'paper' : 'announcement' };
      vote(p, 3, it.time);
    } else {
      vote(primaryOf(it.url), 2, it.time);
    }
    const own = hostOf(it.url);
    const seen = new Set();
    for (const l of it.links) {
      const p = primaryOf(l);
      if (!p || seen.has(p.u) || hostOf(p.u) === own) continue;
      seen.add(p.u);
      vote(p, 1, it.time);
    }
  }
  const best = [...cand.values()].sort((a, b) => b.w - a.w || a.t - b.t)[0];
  c.primary = best && best.w >= 2 ? { u: best.u, s: best.s, y: best.y, id: best.id } : null;

  const disc = new Map();
  for (const it of c.items) for (const d of it.disc) {
    const prev = disc.get(d.u);
    if (!prev || (d.p || 0) > (prev.p || 0)) disc.set(d.u, d);
  }
  c.disc = [...disc.values()].sort((a, b) => (b.p || 0) - (a.p || 0)).slice(0, 6);
}

// neighbours: stories that share vocabulary, for the attention view
const inv = new Map();
clusters.forEach((c, i) => { for (const k of c.cv.keys()) { if (!inv.has(k)) inv.set(k, []); inv.get(k).push(i); } });
clusters.forEach((c, i) => {
  const acc = new Map();
  for (const [k, x] of c.cv) {
    const list = inv.get(k);
    if (list.length > clusters.length * 0.2) continue;
    for (const j of list) if (j !== i) acc.set(j, (acc.get(j) || 0) + x * clusters[j].cv.get(k));
  }
  c.nb = [...acc].filter(([, s]) => s >= 0.1).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([j, s]) => [j, +s.toFixed(3)]);
});

// ---------------------------------------------------------------- map layout (force-directed, deterministic)

{
  const n = clusters.length;
  const P = clusters.map((c) => {
    const h = hashStr(c.id);
    const a = (h % 6283) / 1000, r = 0.3 + ((h >>> 13) % 1000) / 1400;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const mass = clusters.map((c) => 1 + Math.log(c.items.length));
  const ITER = n > 700 ? 220 : 320;
  for (let it = 0; it < ITER; it++) {
    const cool = 1 - it / ITER;
    const F = P.map(() => [0, 0]);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1];
        let d2 = dx * dx + dy * dy + 1e-4;
        const f = (0.0009 * mass[i] * mass[j]) / d2;
        const d = Math.sqrt(d2);
        dx /= d; dy /= d;
        F[i][0] += dx * f; F[i][1] += dy * f;
        F[j][0] -= dx * f; F[j][1] -= dy * f;
      }
      for (const [j, w] of clusters[i].nb) {
        const dx = P[j][0] - P[i][0], dy = P[j][1] - P[i][1];
        const d = Math.hypot(dx, dy) + 1e-6;
        const f = 0.9 * w * (d - 0.08);
        F[i][0] += (dx / d) * f; F[i][1] += (dy / d) * f;
      }
      F[i][0] -= P[i][0] * 0.06; F[i][1] -= P[i][1] * 0.06;
    }
    const step = 0.06 * cool + 0.004;
    for (let i = 0; i < n; i++) {
      let [fx, fy] = F[i];
      const m = Math.hypot(fx, fy);
      if (m > 1) { fx /= m; fy /= m; }
      P[i][0] += fx * step; P[i][1] += fy * step;
    }
  }
  const cx = P.reduce((s, p) => s + p[0], 0) / n, cy = P.reduce((s, p) => s + p[1], 0) / n;
  const rs = P.map((p) => Math.hypot(p[0] - cx, p[1] - cy)).sort((a, b) => a - b);
  const R = rs[Math.floor(rs.length * 0.96)] || 1;
  clusters.forEach((c, i) => { c.xy = [+((P[i][0] - cx) / R).toFixed(4), +((P[i][1] - cy) / R).toFixed(4)]; });
}

// ---------------------------------------------------------------- story images
// Stories without a feed image get the og:image of one of their articles. Bounded to the stories most
// likely to be seen, reusing images found in earlier runs.
{
  const prev = await prevSnapshot;
  const known = new Map();
  if (prev?.stories) for (const st of prev.stories) for (const it of st.it) if (it.i) known.set(it.u, it.i);
  for (const it of items) if (!it.image && known.has(it.url)) it.image = imageUrl(known.get(it.url));
  const need = clusters
    .filter((c) => !c.items.some((i) => i.image))
    .sort((a, b) => b.items.length - a.items.length || b.last - a.last)
    .slice(0, 140);
  let found = 0;
  await pool(need, 8, async (c) => {
    const cands = c.items.filter((i) => i.kind !== 'social' && !/news\.ycombinator\.com|arxiv\.org/.test(i.url))
      .sort((a, b) => b.w - a.w).slice(0, 2);
    for (const it of cands) {
      try {
        const img = await ogImage(it.url);
        if (img) { it.image = img; found++; return; }
      } catch { /* blocked or slow: try the next article */ }
    }
  });
  // an outlet's stock image on every article is not a picture of the story
  const uses = new Map();
  for (const it of items) if (it.image) uses.set(it.image, (uses.get(it.image) || 0) + 1);
  let generic = 0;
  for (const it of items) if (it.image && uses.get(it.image) >= 3) { it.image = null; generic++; }
  const withImage = clusters.filter((c) => c.items.some((i) => i.image)).length;
  log(`  images: ${withImage}/${clusters.length} stories (${found} from article pages, ${generic} stock images dropped)`);
}

// ---------------------------------------------------------------- write

const outlets = [];
const oIndex = new Map();
const oi = (it) => {
  const key = it.outlet + '|' + it.kind;
  if (!oIndex.has(key)) { oIndex.set(key, outlets.length); outlets.push({ n: it.outlet, k: it.kind, w: +it.w.toFixed(2) }); }
  return oIndex.get(key);
};
const sec = (ms) => Math.round(ms / 1000);

const out = {
  v: 1,
  generatedAt: NOW,
  sources: sourceReport.map(({ name, ok, n, kept, accounts }) => ({ name, ok, n, kept: kept || undefined, accounts })),
  xAccounts: xReport.sort((a, b) => a.h.localeCompare(b.h)).map(({ h, ok, n, kept }) => ({ h, ok, n, kept: kept || undefined })),
  outlets,
  stories: clusters.map((c) => ({
    id: c.id,
    it: c.items.map((it) => ({ o: oi(it), t: sec(it.time), h: it.title, u: it.url, a: it.author || undefined, x: it.excerpt || undefined, c: +it.cen.toFixed(2), p: it.x || undefined, i: it.image || undefined })),
    d: c.disc.length ? c.disc.map((d) => ({ s: d.s, u: d.u, p: d.p, c: d.c, t: sec(d.t) })) : undefined,
    e: c.ent,
    k: c.terms,
    pr: c.primary || undefined,
    nb: c.nb,
    xy: c.xy,
  })),
  labs: items.filter((it) => it.kind === 'lab' && SOURCES.some((s) => s.id === it.src))
    .sort((a, b) => b.time - a.time).slice(0, 30).map((it) => ({ o: oi(it), t: sec(it.time), h: it.title, u: it.url })),
  papers: papers.slice(0, 30).map((p) => ({ h: p.title, u: p.url, hf: p.hf, up: p.up, c: p.c, t: sec(p.time), a: p.authors })),
};

await fs.mkdir(path.join(ROOT, 'data'), { recursive: true });
const file = path.join(ROOT, 'data', 'latest.json');
await fs.writeFile(file, JSON.stringify(out));
const multi = clusters.filter((c) => c.items.length > 1).length;
log(`  ${clusters.length} stories (${multi} with more than one source) → data/latest.json ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);

if (DEBUG) {
  const top = [...clusters].sort((a, b) => new Set(b.items.map((x) => x.outlet)).size - new Set(a.items.map((x) => x.outlet)).size).slice(0, 40);
  for (const c of top) {
    log(`\n[${c.items.length}] ${c.ent.join(',')} | ${c.terms.slice(0, 6).join(' ')}${c.primary ? ' | PRIMARY ' + c.primary.s + ' ' + (c.primary.id || c.primary.u) : ''}`);
    for (const it of c.items.slice(0, 9)) log(`    ${new Date(it.time).toISOString().slice(5, 16)} ${it.outlet.padEnd(22).slice(0, 22)} ${it.title.slice(0, 96)}`);
  }
}
