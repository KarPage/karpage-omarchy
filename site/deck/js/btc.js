// BTC dashboard data (chart panel, BTC only). Public, keyless, CORS-enabled APIs; every value is real or shown as unavailable.
// Cached in localStorage with a per-source TTL, so a reload never hammers anyone. No polling faster than the TTLs below.
import { ohlc } from './kraken.js';
import { bus } from './util.js';

const KEY = 'omakardeck.btc.v1';
const MIN = 60000;
let store = {}; try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };

async function getJSON(url) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(url, { signal: ctl.signal, referrerPolicy: 'no-referrer', cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(tm); }
}
async function cached(k, ttl, fn) {
  const hit = store[k];
  if (hit && Date.now() - hit.at < ttl) return hit;
  try { const v = await fn(); store[k] = { v, at: Date.now() }; persist(); return store[k]; }
  catch { return hit ? { ...hit, stale: true } : { v: null, at: 0, err: true }; }   // keep the last good value, flagged stale
}

// Each source: [ttl, fetcher]. Sources: mempool.space (height, hashrate, difficulty), blockchain.com charts (chain size),
// alternative.me (Fear & Greed), CoinGecko /global (dominance), Kraken weekly OHLC (200-week MA).
const SRC = {
  height: [5 * MIN, async () => { const v = +(await getJSON('https://mempool.space/api/blocks/tip/height')); if (!v) throw 0; return v; }],
  hash: [30 * MIN, async () => { const j = await getJSON('https://mempool.space/api/v1/mining/hashrate/1w'); return { hr: j.currentHashrate, diff: j.currentDifficulty }; }],
  adj: [10 * MIN, async () => { const j = await getJSON('https://mempool.space/api/v1/difficulty-adjustment'); return { pct: j.difficultyChange, left: j.remainingBlocks, eta: j.estimatedRetargetDate }; }],
  size: [6 * 60 * MIN, async () => { const j = await getJSON('https://api.blockchain.info/charts/blocks-size?timespan=5days&format=json&cors=true'); const p = j.values?.at(-1); if (!p) throw 0; return { mb: p.y, t: p.x * 1000 }; }],
  fng: [60 * MIN, async () => { const j = await getJSON('https://api.alternative.me/fng/?limit=1'); const d = j.data?.[0]; if (!d) throw 0; return { v: +d.value, c: d.value_classification, t: +d.timestamp * 1000 }; }],
  dom: [30 * MIN, async () => { const j = await getJSON('https://api.coingecko.com/api/v3/global'); const v = j.data?.market_cap_percentage?.btc; if (!isFinite(v)) throw 0; return { v }; }],
  ma: [6 * 60 * MIN, async () => { const rows = await ohlc('BTC/USD', 10080); if (rows.length < 200) throw 0; const c = rows.slice(-200).map(r => r.c); return { ma: c.reduce((a, b) => a + b, 0) / 200, weeks: 200, t: rows.at(-1).t }; }],
};
// 0.6.6: the Bitcoin chain stats for the tape (block height, hash rate, difficulty adjustment), same cached mempool.space sources and TTLs the chart row used
export async function loadChain() {
  const out = {};
  await Promise.all(['height', 'hash', 'adj'].map(async k => { out[k] = await cached(k, ...SRC[k]); }));
  return out;
}
export async function load() {
  const out = {};
  await Promise.all(Object.entries(SRC).map(async ([k, [ttl, fn]]) => { out[k] = await cached(k, ttl, fn); }));
  bus.emit('btc:data', out);
  return out;
}
export const fmtHash = h => !isFinite(h) ? '—' : Math.round(h / 1e18).toLocaleString('en-US');   // EH/s
export const fmtSize = mb => !isFinite(mb) ? '—' : mb >= 1e6 ? (mb / 1e6).toFixed(2) + ' TB' : (mb / 1e3).toFixed(0) + ' GB';
