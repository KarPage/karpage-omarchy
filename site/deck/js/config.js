// One JSON config in localStorage. Validated on load and import; unknown fields dropped.
const KEY = 'omakardeck.config.v1';
export const THEMES = ['jade', 'clear', 'amber', 'red', 'purple'];
export const TYPES = ['clock', 'world', 'markets', 'chart', 'news', 'golf', 'x', 'frame', 'todo'];
export const DEFAULT_FEEDS = ['bbc', 'nyt', 'ars', 'verge', 'coindesk', 'hn'];

export const DEFAULTS = {
  v: 1,
  theme: 'jade',
  layoutMode: 'auto',   // 'auto' (from window size + aspect) | 'center' (near-square centre tile) | 'standard'
  clock: { hour12: false, seconds: true, blink: true },
  wakeLock: true,
  zones: [
    { label: 'New York', tz: 'America/New_York', friend: false, country: 'USA', lat: 40.71, lon: -74.01 },
    { label: 'Sofia', tz: 'Europe/Sofia', friend: false, country: 'Bulgaria', lat: 42.68, lon: 23.32 },
    { label: 'Mumbai', tz: 'Asia/Kolkata', friend: false, country: 'India', lat: 19.08, lon: 72.88 },
    { label: 'Manila', tz: 'Asia/Manila', friend: false, country: 'Philippines', lat: 14.59, lon: 120.97 },
    { label: 'Austin', tz: 'America/Chicago', friend: false, country: 'USA', lat: 30.27, lon: -97.74 },
  ],
  symbols: [
    { sym: 'BTC', name: 'Bitcoin', pair: 'BTC/USD' },
    { sym: 'ETH', name: 'Ethereum', pair: 'ETH/USD' },
    { sym: 'SOL', name: 'Solana', pair: 'SOL/USD' },
    { sym: 'XRP', name: 'XRP', pair: 'XRP/USD' },
    { sym: 'AAPL', name: 'Apple', pair: 'AAPLx/USD', stock: true },
    { sym: 'NVDA', name: 'Nvidia', pair: 'NVDAx/USD', stock: true },
    { sym: 'TSLA', name: 'Tesla', pair: 'TSLAx/USD', stock: true },
    { sym: 'SPY', name: 'S&P 500 ETF', pair: 'SPYx/USD', stock: true },
  ],
  selected: 'BTC',
  chartRange: '24H',
  chartStyle: 'line',   // 'line' | 'candles'
  feeds: DEFAULT_FEEDS,
  newsProxy: '/api/rss',
  golf: { queue: [], viz: 'bars', vol: 70, loop: false, float: { x: null, y: null, w: 480 } },
  x: { enabled: false, handle: 'XDevelopers' },
  frame: { url: 'https://karpage.app', label: 'Kar Page' },
  finnhubKey: '',   // reserved slot (v1.1); never exported
  bridge: { mode: 'auto', url: '', token: '' },   // OmaRaptor bridge (Omarchy package); token never exported
  layout: [
    { t: 'clock',   w: 5,  h: 4, pw: 12, ph: 5 },
    { t: 'world',   w: 7,  h: 4, pw: 12, ph: 5 },
    { t: 'chart',   w: 5,  h: 5, pw: 12, ph: 5 },
    { t: 'markets', w: 7,  h: 5, pw: 12, ph: 5 },
    { t: 'news',    w: 12, h: 1, pw: 12, ph: 1 },
    { t: 'golf',    w: 5,  h: 6, pw: 12, ph: 6 },
    { t: 'x',       w: 4,  h: 6, pw: 6,  ph: 5 },
    { t: 'frame',   w: 3,  h: 6, pw: 6,  ph: 5 },
    { t: 'todo',    w: 4,  h: 3, pw: 12, ph: 4 },
  ],
};

const str = (v, max = 120) => typeof v === 'string' ? v.slice(0, max) : '';
const int = (v, a, b, d) => Number.isInteger(v) && v >= a && v <= b ? v : d;
const https = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
const validTz = tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
const PAIR = /^[A-Za-z0-9.]{1,16}\/[A-Z]{3,5}$/;
const SYM = /^[A-Za-z0-9.]{1,16}(\/[A-Z]{3,5})?$/;   // Finnhub symbols have no quote currency

export function sanitize(c) {
  const d = structuredClone(DEFAULTS);
  if (!c || typeof c !== 'object') return d;
  const o = { v: 1 };
  o.theme = THEMES.includes(c.theme) ? c.theme : d.theme;
  o.layoutMode = ['auto', 'center', 'mobile', 'standard'].includes(c.layoutMode) ? c.layoutMode : 'auto';
  o.clock = { hour12: !!c.clock?.hour12, seconds: c.clock?.seconds !== false, blink: c.clock?.blink !== false };
  o.wakeLock = c.wakeLock !== false;
  const ll = (v, lim) => (typeof v === 'number' && isFinite(v) && Math.abs(v) <= lim ? Math.round(v * 100) / 100 : null);
  // Dec 8 (Nik): new default set. A saved set that is still the untouched old default moves to the new one; custom sets are kept.
  const OLD_DEFAULT = 'America/New_York,Europe/London,Europe/Sofia,Asia/Dubai,Asia/Tokyo,Australia/Sydney';
  if (Array.isArray(c.zones) && c.zones.map(z => z?.tz).join() === OLD_DEFAULT) c = { ...c, zones: null };
  o.zones = Array.isArray(c.zones) ? c.zones.filter(z => z && validTz(z.tz)).slice(0, 12).map(z => {
    const o = { label: str(z.label, 24) || z.tz.split('/').pop().replace(/_/g, ' '), tz: z.tz, friend: !!z.friend };
    const la = ll(z.lat, 90), lo = ll(z.lon, 180);
    if (la != null && lo != null) { o.lat = la; o.lon = lo; }
    if (str(z.country, 40)) o.country = str(z.country, 40);
    return o;
  }) : d.zones;
  o.symbols = Array.isArray(c.symbols) ? c.symbols.filter(s => s && SYM.test(s.pair) && (s.src === 'finnhub' || PAIR.test(s.pair))).slice(0, 16).map(s => ({ sym: str(s.sym, 8).toUpperCase() || s.pair.split('/')[0], name: str(s.name, 24), pair: s.pair, stock: !!s.stock, src: s.src === 'finnhub' ? 'finnhub' : 'kraken' })) : d.symbols.map(s => ({ ...s, src: 'kraken' }));
  o.selected = str(c.selected, 8) || d.selected;
  o.chartRange = ['1H', '24H', '7D', '30D', '1Y'].includes(c.chartRange) ? c.chartRange : d.chartRange;
  o.chartStyle = c.chartStyle === 'candles' ? 'candles' : 'line';
  o.feeds = Array.isArray(c.feeds) ? c.feeds.filter(f => typeof f === 'string' && /^[a-z0-9-]{1,24}$/.test(f)).slice(0, 8) : d.feeds;
  o.newsProxy = typeof c.newsProxy === 'string' && (/^\/[\w/.-]*$/.test(c.newsProxy) || https(c.newsProxy)) ? c.newsProxy : d.newsProxy;
  const g = c.golf || {};
  o.golf = {
    queue: Array.isArray(g.queue) ? g.queue.map(https).filter(Boolean).slice(0, 50) : [],
    viz: ['bars', 'mirror', 'scope'].includes(g.viz) ? g.viz : 'bars',
    vol: int(g.vol, 0, 100, 70), loop: !!g.loop,
    float: { x: Number.isFinite(g.float?.x) ? g.float.x : null, y: Number.isFinite(g.float?.y) ? g.float.y : null, w: int(g.float?.w, 220, 1600, 480) },
  };
  o.x = { enabled: !!c.x?.enabled, handle: /^\w{1,15}$/.test(c.x?.handle || '') ? c.x.handle : d.x.handle };
  o.frame = { url: https(c.frame?.url) || d.frame.url, label: str(c.frame?.label, 24) || d.frame.label };
  o.finnhubKey = '';
  o.bridge = { mode: c.bridge?.mode === 'off' ? 'off' : 'auto', url: /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(c.bridge?.url || '') ? c.bridge.url : '', token: /^[A-Za-z0-9_-]{16,128}$/.test(c.bridge?.token || '') ? c.bridge.token : '' };
  o.layout = Array.isArray(c.layout) ? c.layout.filter(l => l && TYPES.includes(l.t)).slice(0, 16).map(l => ({
    t: l.t, w: int(l.w, 2, 12, 4), h: int(l.h, 1, 10, 4), pw: int(l.pw, 3, 12, 12), ph: int(l.ph, 1, 10, 4) })) : d.layout;
  // 0.4.0: the Oma Year checklist panel is added once to an existing saved layout (and stays removable in build mode).
  o.evaTodo = 1;
  if (c.evaTodo !== 1 && !o.layout.some(l => l.t === 'todo') && o.layout.length < 16) o.layout.push({ t: 'todo', w: 4, h: 3, pw: 12, ph: 4 });
  return o;
}

// Finnhub key: its own localStorage slot, never part of the exported/imported config JSON.
const FH_KEY = 'omakardeck.finnhub.v1';
export function getFinnhubKey() { try { const k = localStorage.getItem(FH_KEY) || ''; return /^[A-Za-z0-9_-]{8,80}$/.test(k) ? k : ''; } catch { return ''; } }
export function setFinnhubKey(k) { try { k = String(k || '').trim(); if (/^[A-Za-z0-9_-]{8,80}$/.test(k)) localStorage.setItem(FH_KEY, k); else localStorage.removeItem(FH_KEY); } catch {} }

export function load() {
  try { const raw = localStorage.getItem(KEY); return sanitize(raw ? JSON.parse(raw) : null); } catch { return sanitize(null); }
}
let t;
export function save(cfg) {
  clearTimeout(t);
  t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {} }, 150);
}
export function exportJSON(cfg) {
  const { finnhubKey, ...pub } = cfg;   // keys never leave the device
  pub.bridge = { ...cfg.bridge, token: '' };
  const blob = new Blob([JSON.stringify(pub, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'omakardeck-config.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function importJSON(file) {
  if (file.size > 200_000) throw new Error('File too large');
  return sanitize(JSON.parse(await file.text()));
}
