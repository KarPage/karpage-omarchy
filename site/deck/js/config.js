// One JSON config in localStorage. Validated on load and import; unknown fields dropped.
const KEY = 'omakardeck.config.v1';
export const THEMES = ['jade', 'amber', 'purple', 'red', 'clear'];
export const TYPES = ['clock', 'world', 'markets', 'chart', 'news', 'golf', 'x', 'frame'];
export const DEFAULT_FEEDS = ['bbc', 'nyt', 'ars', 'verge', 'coindesk', 'hn'];

export const DEFAULTS = {
  v: 1,
  theme: 'jade',
  clock: { hour12: false, seconds: true, blink: true },
  wakeLock: true,
  zones: [
    { label: 'New York', tz: 'America/New_York', friend: false },
    { label: 'London', tz: 'Europe/London', friend: false },
    { label: 'Sofia', tz: 'Europe/Sofia', friend: false },
    { label: 'Dubai', tz: 'Asia/Dubai', friend: false },
    { label: 'Tokyo', tz: 'Asia/Tokyo', friend: false },
    { label: 'Sydney', tz: 'Australia/Sydney', friend: false },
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
  ],
};

const str = (v, max = 120) => typeof v === 'string' ? v.slice(0, max) : '';
const int = (v, a, b, d) => Number.isInteger(v) && v >= a && v <= b ? v : d;
const https = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
const validTz = tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } };
const PAIR = /^[A-Za-z0-9.]{1,16}\/[A-Z]{3,5}$/;

export function sanitize(c) {
  const d = structuredClone(DEFAULTS);
  if (!c || typeof c !== 'object') return d;
  const o = { v: 1 };
  o.theme = THEMES.includes(c.theme) ? c.theme : d.theme;
  o.clock = { hour12: !!c.clock?.hour12, seconds: c.clock?.seconds !== false, blink: c.clock?.blink !== false };
  o.wakeLock = c.wakeLock !== false;
  o.zones = Array.isArray(c.zones) ? c.zones.filter(z => z && validTz(z.tz)).slice(0, 12).map(z => ({ label: str(z.label, 24) || z.tz.split('/').pop().replace(/_/g, ' '), tz: z.tz, friend: !!z.friend })) : d.zones;
  o.symbols = Array.isArray(c.symbols) ? c.symbols.filter(s => s && PAIR.test(s.pair)).slice(0, 16).map(s => ({ sym: str(s.sym, 8).toUpperCase() || s.pair.split('/')[0], name: str(s.name, 24), pair: s.pair, stock: !!s.stock })) : d.symbols;
  o.selected = str(c.selected, 8) || d.selected;
  o.chartRange = ['1H', '24H', '7D', '30D', '1Y'].includes(c.chartRange) ? c.chartRange : d.chartRange;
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
  return o;
}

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
