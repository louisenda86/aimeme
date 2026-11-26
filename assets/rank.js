// The front page as a probability distribution.
// Each story gets a score (a logit) from its coverage, discussion, posts on X and freshness at a moment in time.
// A softmax at the reader's temperature turns scores into shares of attention; the page keeps the
// stories whose share is at least `minP` of the leader's (min-p sampling) and sizes type by share.

export const H = 3600e3;

export function prepare(data) {
  const outlets = data.outlets;
  const stories = data.stories.map((s, index) => {
    const items = s.it.map((i) => ({ ...i, t: i.t * 1000, out: outlets[i.o] }));
    const disc = (s.d || []).map((d) => ({ ...d, t: d.t * 1000 }));
    const keys = new Set([...(s.e || []).map((e) => 'e:' + e), ...(s.k || [])]);
    return { id: s.id, index, items, disc, ent: s.e || [], terms: s.k || [], keys, pr: s.pr || null, nb: s.nb || [], xy: s.xy || [0, 0] };
  });
  return { ...data, stories };
}

function pickLead(its) {
  let best = its[0], bs = -1e9;
  its.forEach((i, n) => {
    const k = i.out.k;
    const s = i.out.w + 1.4 * (i.c ?? 1) + (n < 2 ? 0.2 : 0) + (i.x ? 0.15 : 0)
      - (k === 'community' ? 0.4 : 0) - (k === 'lab' ? 0.15 : 0) - (k === 'paper' ? 0.1 : 0) - (k === 'analysis' ? 0.1 : 0)
      // a post leads only when no newsroom has the story; then the most-liked post leads
      - (k === 'social' ? 0.6 - 0.12 * Math.log10(1 + (i.p?.[0] || 0)) : 0);
    if (s > bs) { bs = s; best = i; }
  });
  return best;
}

// relevance of a story to the reader's steering keys, 0..1
export function relevance(story, lead, qkeys) {
  if (!qkeys.length) return 0;
  const text = (lead.h + ' ' + (lead.x || '')).toLowerCase();
  let hit = 0;
  for (const q of qkeys) {
    if (story.keys.has(q)) { hit += q.startsWith('e:') ? 1 : 0.9; continue; }
    const bare = q.startsWith('e:') ? q.slice(2) : q;
    if (text.includes(bare)) { hit += 0.6; continue; }
    if (story.items.some((i) => i.h.toLowerCase().includes(bare))) hit += 0.45;
  }
  return Math.min(1, hit / qkeys.length);
}

export function frame(model, { now, T = 1, minP = 0.03, qkeys = [], maxStories = 72, staleH = 48, x = true }) {
  const rows = [];
  for (const s of model.stories) {
    const its = s.items.filter((i) => i.t <= now && (x || i.out.k !== 'social'));
    if (!its.length) continue;
    const first = its[0].t, last = its[its.length - 1].t;
    if (now - last > staleH * H) continue;
    const byOutlet = new Map();
    for (const i of its) byOutlet.set(i.out.n, Math.max(byOutlet.get(i.out.n) || 0, i.out.w));
    let W = 0;
    for (const w of byOutlet.values()) W += w;
    // newsroom outlets and posts on X are counted apart; likes on X add weight of their own
    const posts = its.filter((i) => i.out.k === 'social').sort((a, b) => (b.p?.[0] || 0) - (a.p?.[0] || 0));
    const likes = posts.reduce((t, i) => t + (i.p?.[0] || 0), 0);
    const outlets = new Set(its.filter((i) => i.out.k !== 'social').map((i) => i.out.n)).size;
    const fresh = new Set(its.filter((i) => now - i.t < 6 * H).map((i) => i.out.n)).size;
    let hn = 0, up = 0;
    const disc = s.disc.filter((d) => d.t <= now);
    for (const d of disc) { if (d.s === 'hn') hn = Math.max(hn, d.p || 0); if (d.s === 'hf') up = Math.max(up, d.p || 0); }
    const ageH = (now - (0.35 * first + 0.65 * last)) / H;
    const z = 1.6 * Math.log(1 + W) + 0.45 * Math.log(1 + hn / 40) + 0.35 * Math.log(1 + up / 25)
      + 0.45 * Math.log(1 + likes / 2000)
      + (s.pr ? 0.2 : 0) + 0.35 * Math.log(1 + fresh) - 1.0 * Math.log(1 + Math.max(0, ageH) / 12);
    const lead = pickLead(its);
    const rel = relevance(s, lead, qkeys);
    rows.push({ s, its, lead, disc, first, last, n: outlets, posts, likes, W, fresh, hn, up, z, rel, b: rel * 5.5 });
  }
  rows.sort((a, b) => (b.z + b.b) - (a.z + a.b));
  if (!rows.length) return { rows: [], shown: [], total: 0 };
  // Temperature-scaled softmax over every live story, then min-p: show the stories whose share is at
  // least minP of the leader's. Low temperature keeps only the consensus; high temperature lets the long tail in.
  const SPREAD = 0.9;
  const m = rows[0].z + rows[0].b;
  let sum = 0;
  for (const r of rows) { r.e = Math.exp(((r.z + r.b - m) * SPREAD) / T); sum += r.e; }
  let cum = 0;
  const shown = [];
  for (const r of rows) {
    r.p = r.e / sum;
    if (shown.length < maxStories && r.e >= minP) { shown.push(r); cum += r.p; }
  }
  return { rows, shown, total: rows.length, mass: cum };
}

// map a share of attention to 0..1 typographic mass (log scale: 0.3% → 0, 30% → 1)
export function massOf(p) {
  const lo = Math.log10(0.003), hi = Math.log10(0.3);
  return Math.max(0, Math.min(1, (Math.log10(Math.max(p, 1e-6)) - lo) / (hi - lo)));
}
