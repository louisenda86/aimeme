// Minimal RSS/Atom reader. No dependencies: feeds are regular enough for a careful regex pass.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', middot: '·',
  eacute: 'é', egrave: 'è', aacute: 'á', oacute: 'ó', uacute: 'ú', iacute: 'í', ntilde: 'ñ', uuml: 'ü', ouml: 'ö', auml: 'ä' };

export function decode(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const unCdata = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');

function tag(block, names) {
  for (const n of names) {
    const re = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i');
    const m = block.match(re);
    if (m && m[1].trim()) return unCdata(m[1]).trim();
  }
  return '';
}

function atomLink(block) {
  const links = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => m[1]);
  let best = '';
  for (const attrs of links) {
    const href = (attrs.match(/href\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (!href) continue;
    const rel = (attrs.match(/rel\s*=\s*["']([^"']+)["']/i) || [])[1] || 'alternate';
    if (rel === 'alternate') return href;
    if (!best) best = href;
  }
  return best;
}

export function stripHtml(html) {
  return decode(String(html || '')
    .replace(/<(script|style|figure|figcaption)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function hrefs(html) {
  const out = [];
  for (const m of String(html || '').matchAll(/href\s*=\s*["']([^"']+)["']/gi)) out.push(decode(m[1]));
  return out;
}

export function parseFeed(xml) {
  const items = [];
  const blocks = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi), ...xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)];
  for (const [block] of blocks) {
    const title = stripHtml(decode(tag(block, ['title'])));
    let link = tag(block, ['link']);
    if (!link || /^\s*$/.test(link) || link.includes('<')) link = atomLink(block);
    if (!link) {
      const guid = tag(block, ['guid', 'id']);
      if (/^https?:/.test(guid)) link = guid;
    }
    link = decode(link).trim();
    const date = tag(block, ['pubDate', 'published', 'dc:date', 'updated', 'a10:updated']);
    const body = tag(block, ['content:encoded', 'content', 'description', 'summary', 'media:description']);
    const bodyHtml = decode(body).includes('<') ? decode(body) : body;
    let author = tag(block, ['dc:creator', 'author']);
    if (author.includes('<name>')) author = tag(author, ['name']);
    author = stripHtml(decode(author)).replace(/^by\s+/i, '');
    const comments = tag(block, ['comments']);
    items.push({ title, link, date, html: bodyHtml, author, comments });
  }
  return items;
}
