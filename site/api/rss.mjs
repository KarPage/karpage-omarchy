// OmaKarDeck news proxy. Vercel-style Node function: GET /api/rss?f=bbc,ars
// Not an open proxy: callers pass feed IDs, never URLs. Only hosts in FEEDS are fetched.
// Returns { items:[{s,t,l,d,m?}], errors:[id] } with titles/links/dates and the feed's own plain-text summary (m); no HTML, no page scraping.

export const FEEDS = {
  'bbc':        { tag: 'WORLD',   name: 'BBC',          url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  'nyt':        { tag: 'WORLD',   name: 'NYT',          url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
  'guardian':   { tag: 'WORLD',   name: 'Guardian',     url: 'https://www.theguardian.com/world/rss' },
  'aljazeera':  { tag: 'WORLD',   name: 'Al Jazeera',   url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  'npr':        { tag: 'NEWS',    name: 'NPR',          url: 'https://feeds.npr.org/1001/rss.xml' },
  'ars':        { tag: 'TECH',    name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index' },
  'verge':      { tag: 'TECH',    name: 'The Verge',    url: 'https://www.theverge.com/rss/index.xml' },
  'hn':         { tag: 'HN',      name: 'Hacker News',  url: 'https://hnrss.org/frontpage' },
  'techcrunch': { tag: 'TECH',    name: 'TechCrunch',   url: 'https://techcrunch.com/feed/' },
  'coindesk':   { tag: 'CRYPTO',  name: 'CoinDesk',     url: 'https://www.coindesk.com/arc/outboundfeeds/rss' },
  'cointelegraph': { tag: 'CRYPTO', name: 'Cointelegraph', url: 'https://cointelegraph.com/rss' },
};

const MAX_FEEDS = 8;          // per request
const MAX_BYTES = 1_500_000;  // per upstream feed
const MAX_ITEMS = 12;         // per feed
const TIMEOUT_MS = 6000;
const TTL_MS = 5 * 60_000;
const cache = new Map();      // id -> { at, items }

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
      return ENT[e.toLowerCase()] ?? m;
    })
    .replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i'));
  return m ? decode(m[1]) : '';
}
function safeLink(u) {
  try { const x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') ? x.href : ''; } catch { return ''; }
}
export function parseFeed(xml, id) {
  const out = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks.slice(0, MAX_ITEMS)) {
    const t = tag(b, 'title').slice(0, 220);
    let l = tag(b, 'link');
    if (!l) { const m = b.match(/<link[^>]*href="([^"]+)"/i); l = m ? m[1] : ''; }
    l = safeLink(l.replace(/&amp;/g, '&'));
    const ds = tag(b, 'pubDate') || tag(b, 'updated') || tag(b, 'published') || tag(b, 'dc:date');
    const d = Date.parse(ds) || 0;
    // Reader mode: the feed's own description / summary as plain text (no page scraping). Skipped when it only repeats the title or is a stub.
    let m = (tag(b, 'description') || tag(b, 'summary') || tag(b, 'content')).slice(0, 700);
    if (m.length < 30 || m.toLowerCase().startsWith(t.slice(0, 40).toLowerCase())) m = '';
    if (t && l) out.push(m ? { s: id, t, l, d, m } : { s: id, t, l, d });
  }
  return out;
}
async function readCapped(res) {
  const reader = res.body.getReader(); const chunks = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > MAX_BYTES) { reader.cancel(); throw new Error('too large'); }
    chunks.push(value);
  }
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks));
}
async function getFeed(id) {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.items;
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(FEEDS[id].url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'OmaKarDeck-news/0.1 (+https://apps.karpage.com)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const len = +r.headers.get('content-length') || 0;
    if (len > MAX_BYTES) throw new Error('too large');
    const items = parseFeed(await readCapped(r), id);
    cache.set(id, { at: Date.now(), items });
    return items;
  } catch (e) {
    if (hit) return hit.items;      // serve stale on failure
    throw e;
  } finally { clearTimeout(tm); }
}

export default async function handler(req, res) {
  const send = (code, obj, maxAge) => {
    res.statusCode = code;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('cache-control', maxAge ? `public, max-age=60, s-maxage=${maxAge}, stale-while-revalidate=600` : 'no-store');
    res.end(JSON.stringify(obj));
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { error: 'method' });
  const q = new URL(req.url, 'http://x').searchParams;
  if (q.has('list')) return send(200, { feeds: Object.fromEntries(Object.entries(FEEDS).map(([k, v]) => [k, { tag: v.tag, name: v.name }])) }, 3600);
  const ids = [...new Set((q.get('f') || '').split(',').map(s => s.trim()).filter(Boolean))];
  if (!ids.length || ids.length > MAX_FEEDS || ids.some(id => !Object.hasOwn(FEEDS, id))) return send(400, { error: 'unknown or too many feeds' });
  const results = await Promise.allSettled(ids.map(getFeed));
  const items = []; const errors = [];
  results.forEach((r, i) => r.status === 'fulfilled' ? items.push(...r.value) : errors.push(ids[i]));
  items.sort((a, b) => b.d - a.d);
  send(200, { items: items.slice(0, 60), errors, at: Date.now() }, 300);
}
