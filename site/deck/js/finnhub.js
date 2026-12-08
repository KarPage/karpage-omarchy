// Optional Finnhub quotes (official REST API, https://finnhub.io/docs/api/quote). The key is entered by the user
// in build mode and stored locally only. Free plan: quotes yes, stock candles are premium, so no chart/sparkline.
const cache = new Map();
export async function quote(sym, key) {
  const hit = cache.get(sym);
  if (hit && Date.now() - hit.at < 30000) return hit.q;
  const u = new URL('https://finnhub.io/api/v1/quote');
  u.searchParams.set('symbol', sym); u.searchParams.set('token', key);
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(u, { signal: ctl.signal, referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const q = await r.json();
    if (!(q.c > 0)) throw new Error('no quote');
    cache.set(sym, { at: Date.now(), q });
    return q;
  } finally { clearTimeout(tm); }
}
