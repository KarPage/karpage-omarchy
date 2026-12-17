// OmaKarDeck market-tape proxy (0.6.2: quotes + context stats). Vercel-style Node function: GET /api/markets
// Keyless and allowlisted: callers pass nothing (or, since 0.6.5, up to 3 validated Yahoo symbols in ?y=), so there is no URL to abuse.
// Quotes: S&P 500, NASDAQ, gold, dollar index from Yahoo Finance's public chart endpoint, cached 4 minutes.
// Stats (cached 6 hours, they barely move): 200-day MA, all-time high and 52-week high/low from Yahoo daily history (range=10y, interval=1d);
// Bitcoin 200-week MA from Kraken weekly OHLC (the same source and formula as the chart panel's 200W MA) and BTC all-time high from Yahoo BTC-USD daily history.
// Returns { q:{SPX,IXIC,GOLD,DXY:{p,pct,t}}, s:{SPX,IXIC,GOLD,DXY,BTC:{ma,maKind,ath,hi52,lo52}}, at, sat }. Missing stats are simply absent.
// 0.6.5: GET /api/markets?y=^FTSE,^GDAXI (max 3 Yahoo symbols, validated, cached 4 minutes, 40 kept) returns { x:{SYM:{q:{p,pct,t},s:{ma,maKind,ath,hi52,lo52}}}, at } from one daily-history call per symbol
// (the tape's regional indices and the symbol-focus stats for the 04 MARKETS rows).

const QUOTES = { SPX: '^GSPC', IXIC: '^IXIC', GOLD: 'GC=F', DXY: 'DX-Y.NYB', CL: 'CL=F', ES: 'ES=F', NQ: 'NQ=F' };   // 0.6.7: crude oil (WTI front-month future); 0.6.9: E-mini S&P 500 / Nasdaq 100 futures shown after the indices
const DAY = new Set(['SPX', 'IXIC']);   // 0.6.9: index day stats OPEN / HIGH / LOW / PREV CLOSE / VOLUME
// 0.6.7: world-clock FX. Allowlisted "local currency per 1 USD" pairs; EUR is USDEUR=X. Returned as q.FX_<CUR> next to the usual quotes.
const FX = ['EUR', 'GBP', 'GIP', 'CHF', 'DKK', 'NOK', 'SEK', 'ISK', 'PLN', 'CZK', 'HUF', 'RON', 'RSD', 'BAM', 'MKD', 'ALL', 'MDL', 'UAH', 'BYN', 'RUB', 'TRY', 'JPY', 'CNY', 'HKD', 'MOP', 'TWD', 'KRW', 'INR', 'PKR', 'BDT', 'LKR', 'NPR', 'BTN', 'PHP', 'IDR', 'MYR', 'SGD', 'BND', 'THB', 'VND', 'KHR', 'LAK', 'MMK', 'MNT', 'AUD', 'NZD', 'CAD', 'MXN', 'BRL', 'ARS', 'CLP', 'COP', 'PEN', 'UYU', 'PYG', 'BOB', 'VES', 'ZAR', 'EGP', 'MAD', 'TND', 'DZD', 'NGN', 'KES', 'GHS', 'ETB', 'TZS', 'UGX', 'AED', 'SAR', 'QAR', 'KWD', 'BHD', 'OMR', 'JOD', 'ILS', 'LBP', 'IQD', 'IRR', 'KZT', 'UZS', 'AZN', 'GEL', 'AMD', 'AFN', 'FJD', 'PGK', 'MUR', 'SCR', 'MVR', 'JMD', 'TTD', 'BSD', 'BBD', 'DOP', 'CRC', 'GTQ', 'HNL', 'NIO', 'CUP', 'HTG', 'XPF', 'XOF', 'XAF'];
const fxcache = new Map();   // CUR -> { at, v }
const HIST = { SPX: '^GSPC', IXIC: '^IXIC', GOLD: 'GC=F', DXY: 'DX-Y.NYB', CL: 'CL=F', BTC: 'BTC-USD' };
const TTL_MS = 4 * 60_000, STATS_TTL_MS = 6 * 3600_000, TIMEOUT_MS = 8000, MAX_BYTES = 4_000_000;
const UA = 'Mozilla/5.0 (compatible; OmaKarDeck-tape/0.6; +https://apps.karpage.com)';
let cache = null, stats = null, statsAt = 0, statsJob = null;
const xcache = new Map();   // Yahoo symbol -> { at, v }, newest 40 kept

const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
const r2 = v => Math.round(v * 100) / 100;
export const ySymbols = s => [...new Set(String(s || '').toUpperCase().split(',').filter(t => /^[\^A-Z0-9.=-]{1,12}$/.test(t)))].slice(0, 3);
async function getJSON(url) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': UA, accept: 'application/json' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const txt = await r.text(); if (txt.length > MAX_BYTES) throw new Error('too large');
    return JSON.parse(txt);
  } finally { clearTimeout(tm); }
}
const yurl = (sym, q) => 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?' + q;
async function quote(sym, day = false) {
  const res = (await getJSON(yurl(sym, 'interval=1d&range=5d')))?.chart?.result?.[0], m = res?.meta; if (!m) throw new Error('no meta');
  const p = num(m.regularMarketPrice); if (p == null) throw new Error('no price');
  let pct = num(m.regularMarketChangePercent);
  if (pct == null) { const c = num(m.chartPreviousClose); if (c) pct = (p - c) / c * 100; }
  const out = { p, pct: pct == null ? null : +pct.toFixed(3), t: (num(m.regularMarketTime) || 0) * 1000 };
  if (day) Object.assign(out, dayStats(res, m));
  return out;
}
// 0.6.9: the latest session's open / high / low / volume from the daily bars, previous close = the close of the session before it
async function quoteDay(sym) { return quote(sym, true); }
function dayStats(res, m) {
  const ts = res.timestamp || [], Q = res.indicators?.quote?.[0] || {};
  let i = ts.length - 1; while (i >= 0 && num(Q.close?.[i]) == null) i--;
  if (i < 0) return {};
  const d = {}, o = num(Q.open?.[i]), hi = num(Q.high?.[i]) ?? num(m.regularMarketDayHigh), lo = num(Q.low?.[i]) ?? num(m.regularMarketDayLow), v = num(Q.volume?.[i]) ?? num(m.regularMarketVolume);
  let j = i - 1; while (j >= 0 && num(Q.close?.[j]) == null) j--;
  const pc = j >= 0 ? num(Q.close[j]) : null;
  if (o != null) d.o = r2(o); if (hi != null) d.hi = r2(hi); if (lo != null) d.lo = r2(lo); if (pc != null) d.pc = r2(pc); if (v != null && v > 0) d.v = v;
  return d;
}
async function series(sym) {
  const res = (await getJSON(yurl(sym, 'interval=1d&range=10y')))?.chart?.result?.[0]; if (!res) throw new Error('no history');
  const ts = res.timestamp || [], Q = res.indicators?.quote?.[0] || {};
  const rows = ts.map((t, i) => ({ t: t * 1000, c: num(Q.close?.[i]), h: num(Q.high?.[i]), l: num(Q.low?.[i]) })).filter(r => r.c != null);
  const meta = res.meta || {};
  // 0.7.41: a new listing (SATS, ~41 daily rows) still returns a quote. Stats that need 200 rows are omitted, not failed.
  if (!rows.length && num(meta.regularMarketPrice) == null) throw new Error('no history');
  return { rows, meta };
}
function statsOf(rows, withMa = true) {
  const out = {};
  if (withMa && rows.length >= 200) { const c = rows.slice(-200).map(r => r.c); const ma = c.reduce((a, b) => a + b, 0) / c.length; if (Number.isFinite(ma)) { out.ma = r2(ma); out.maKind = '200D'; } }
  const highs = rows.map(r => r.h ?? r.c).filter(v => Number.isFinite(v));
  if (highs.length) out.ath = r2(Math.max(...highs));
  const cut = Date.now() - 365 * 86400_000, yr = rows.filter(r => r.t >= cut);
  if (yr.length > 200) { const hi = Math.max(...yr.map(r => r.h ?? r.c)), lo = Math.min(...yr.map(r => r.l ?? r.c)); if (Number.isFinite(hi) && Number.isFinite(lo)) { out.hi52 = r2(hi); out.lo52 = r2(lo); } }
  return out;
}
const hist = async (k) => statsOf((await series(HIST[k])).rows, k !== 'BTC');
// any one Yahoo symbol: quote (price from the chart meta, day change vs the previous daily close) + the same stats
async function xsym(sym) {
  const { rows, meta } = await series(sym);
  const last = rows.at(-1);
  const p = num(meta.regularMarketPrice) ?? last?.c;
  if (p == null) throw new Error('no price');
  const prev = rows.length >= 2 ? rows.at(-2).c : num(meta.chartPreviousClose) ?? num(meta.previousClose);
  const q = { p, pct: prev ? +((p - prev) / prev * 100).toFixed(3) : null, t: (num(meta.regularMarketTime) || 0) * 1000 };
  // Futures and keyless US stocks (plain tickers) need the previous close, the day range and a short intraday line. Indices stay quote + stats.
  if (/=F$/.test(sym) || /^[A-Z][A-Z0-9.]{0,7}$/.test(sym)) {
    if (prev != null) q.pc = r2(prev); const hi = num(meta.regularMarketDayHigh) ?? last?.h, lo = num(meta.regularMarketDayLow) ?? last?.l; if (hi != null) q.h = r2(hi); if (lo != null) q.l = r2(lo);
    try { const r = (await getJSON(yurl(sym, 'interval=60m&range=2d')))?.chart?.result?.[0]; const c = (r?.indicators?.quote?.[0]?.close || []).map(num).filter(v => v != null).slice(-24); if (c.length > 3) q.sp = c.map(r2); } catch {}
  }
  return { q, s: statsOf(rows) };
}
async function btcMa() {
  const j = await getJSON('https://api.kraken.com/0/public/OHLC?pair=BTC/USD&interval=10080');
  const k = Object.keys(j.result || {}).find(k => k !== 'last'); const rows = k ? j.result[k] : [];
  if (rows.length < 200) throw new Error('short history');
  const c = rows.slice(-200).map(r => +r[4]);
  return r2(c.reduce((a, b) => a + b, 0) / 200);
}
async function buildStats() {
  const keys = Object.keys(HIST);
  const res = await Promise.allSettled(keys.map(hist));
  const s = {};
  keys.forEach((k, i) => { if (res[i].status === 'fulfilled') s[k] = res[i].value; else if (stats?.[k]) s[k] = stats[k]; });
  try { const ma = await btcMa(); s.BTC = { ...(s.BTC || {}), ma, maKind: '200W' }; }
  catch { if (stats?.BTC?.ma) s.BTC = { ...(s.BTC || {}), ma: stats.BTC.ma, maKind: '200W' }; }
  if (Object.keys(s).length) { stats = s; statsAt = Date.now(); }
}
function statsFresh() {
  if (Date.now() - statsAt < STATS_TTL_MS && stats) return Promise.resolve();
  if (!statsJob) statsJob = buildStats().catch(() => {}).finally(() => { statsJob = null; });
  return stats ? Promise.resolve() : statsJob;   // first load waits for the stats; later refreshes run in the background
}

export default async function handler(req, res) {
  const send = (code, obj) => {
    res.statusCode = code;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('cache-control', code === 200 ? 'public, max-age=60, s-maxage=240, stale-while-revalidate=600' : 'no-store');
    res.end(JSON.stringify(obj));
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { error: 'method' });
  const url = new URL(req.url, 'http://x');
  const ys = ySymbols(url.searchParams.get('y'));
  const fx = [...new Set(String(url.searchParams.get('fx') || '').toUpperCase().split(',').filter(c => FX.includes(c)))].slice(0, 12);
  if (ys.length) {
    const x = {};
    await Promise.all(ys.map(async y => {
      const hit = xcache.get(y);
      try {
        if (hit && Date.now() - hit.at < TTL_MS) x[y] = hit.v;
        else { const v = await xsym(y); xcache.delete(y); xcache.set(y, { at: Date.now(), v }); x[y] = v; if (xcache.size > 40) xcache.delete(xcache.keys().next().value); }
      } catch { if (hit) x[y] = hit.v; }
    }));
    return Object.keys(x).length ? send(200, { x, at: Date.now() }) : send(502, { error: 'upstream' });
  }
  try {
    if (!(cache && Date.now() - cache.at < TTL_MS)) {
      const keys = Object.keys(QUOTES);
      const qs = await Promise.allSettled(keys.map(k => DAY.has(k) ? quoteDay(QUOTES[k]) : quote(QUOTES[k])));
      const q = {}; keys.forEach((k, i) => { if (qs[i].status === 'fulfilled') q[k] = qs[i].value; else if (cache?.q[k]) q[k] = cache.q[k]; });
      if (Object.keys(q).length) cache = { q, at: Date.now() };
    }
    await Promise.race([statsFresh(), new Promise(r => setTimeout(r, 9000))]);
    if (!cache && !stats) return send(502, { error: 'upstream' });
    const q = { ...(cache?.q || {}) };
    if (fx.length) await Promise.all(fx.map(async c => {
      const hit = fxcache.get(c);
      try {
        if (hit && Date.now() - hit.at < TTL_MS) q['FX_' + c] = hit.v;
        else { const v = await quote('USD' + c + '=X'); fxcache.set(c, { at: Date.now(), v }); q['FX_' + c] = v; }
      } catch { if (hit) q['FX_' + c] = hit.v; }
    }));
    send(200, { q, s: stats || {}, at: cache?.at || 0, sat: statsAt });
  } catch { cache || stats ? send(200, { q: cache?.q || {}, s: stats || {}, at: cache?.at || 0, sat: statsAt }) : send(502, { error: 'upstream' }); }
}
