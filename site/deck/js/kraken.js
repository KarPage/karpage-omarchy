// Kraken public market data. WebSocket v2 for live tickers, REST OHLC for charts. No key.
import { bus, backoff } from './util.js';

const WS_URL = 'wss://ws.kraken.com/v2';
const REST = 'https://api.kraken.com/0/public/OHLC';
const CACHE_KEY = 'omakardeck.tickers.v1';

export const tickers = new Map();           // pair -> { last, chg, pct, high, low, vol, vwap, at }
export const feed = { state: 'connecting' };
try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'))) tickers.set(k, { ...v, stale: true }); } catch {}

let ws, pairs = [], tries = 0, watchdog, retryT, hiddenT, lastSave = 0;
function setState(s) { if (feed.state !== s) { feed.state = s; bus.emit('kraken:state', s); } }

export function watch(list) {
  const next = [...new Set(list)].sort();
  if (next.join() === pairs.join() && ws && ws.readyState <= 1) return;
  pairs = next;
  connect();
}
function connect() {
  clearTimeout(retryT); clearTimeout(watchdog);
  if (ws) { ws.onclose = null; try { ws.close(); } catch {} }
  if (!pairs.length) return;
  if (!navigator.onLine) { setState('offline'); retryT = setTimeout(connect, 5000); return; }
  setState(tickers.size ? 'stale' : 'connecting');
  ws = new WebSocket(WS_URL);
  ws.onopen = () => ws.send(JSON.stringify({ method: 'subscribe', params: { channel: 'ticker', symbol: pairs } }));
  ws.onmessage = e => {
    kick();
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.channel === 'ticker' && Array.isArray(m.data)) {
      tries = 0; setState('live');
      for (const d of m.data) {
        const t = { last: d.last, chg: d.change, pct: d.change_pct, high: d.high, low: d.low, vol: d.volume, vwap: d.vwap, at: Date.now() };
        tickers.set(d.symbol, t);
        bus.emit('tick', { pair: d.symbol, t });
      }
      if (Date.now() - lastSave > 10000) { lastSave = Date.now(); try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(tickers))); } catch {} }
    } else if (m.method === 'subscribe' && m.success === false) {
      bus.emit('kraken:bad', m.symbol || m.error);
    } else if (m.channel === 'status' && m.data?.[0]?.system && m.data[0].system !== 'online') {
      setState('stale');
    }
  };
  ws.onclose = () => { setState(tickers.size ? 'stale' : 'offline'); retryT = setTimeout(connect, backoff(tries++)); };
  ws.onerror = () => {};
  kick();
}
function kick() { clearTimeout(watchdog); watchdog = setTimeout(() => { setState('stale'); connect(); }, 20000); }

addEventListener('online', () => connect());
addEventListener('offline', () => setState('offline'));
document.addEventListener('visibilitychange', () => {
  // Hidden for 5+ minutes: drop the socket to save power; reconnect when visible again.
  clearTimeout(hiddenT);
  if (document.hidden) hiddenT = setTimeout(() => { if (ws) { ws.onclose = null; ws.close(); clearTimeout(watchdog); } setState('stale'); }, 300000);
  else if (!ws || ws.readyState > 1) connect();
});

// ---- REST OHLC, serialized ~1 req/s, cached per interval ----
const ohlcCache = new Map();
let chain = Promise.resolve();
export function ohlc(pair, interval) {
  const key = pair + '|' + interval;
  const hit = ohlcCache.get(key);
  if (hit && Date.now() - hit.at < Math.max(60, interval * 60) * 1000 / 2) return Promise.resolve(hit.rows);
  const p = chain.then(async () => {
    const u = new URL(REST);
    u.searchParams.set('pair', pair); u.searchParams.set('interval', interval);
    if (/x\//.test(pair)) u.searchParams.set('asset_class', 'tokenized_asset');
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(u, { signal: ctl.signal, referrerPolicy: 'no-referrer' });
      const j = await r.json();
      if (j.error?.length) throw new Error(j.error[0]);
      const k = Object.keys(j.result).find(k => k !== 'last');
      const rows = j.result[k].map(r => ({ t: r[0] * 1000, o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[6] }));
      ohlcCache.set(key, { at: Date.now(), rows });
      return rows;
    } finally { clearTimeout(tm); }
  });
  chain = p.catch(() => {}).then(() => new Promise(r => setTimeout(r, 1100)));
  return p.catch(e => { if (hit) return hit.rows; throw e; });
}
