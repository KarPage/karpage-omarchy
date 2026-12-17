// 0.7.12 preview: futures on 04 Markets. Quotes are Yahoo =F front-month symbols through the deck's own /api/markets proxy (keyless, cached server side), the same source as the tape's ES / NQ / CL.
// A futures row is { sym: 'ES', name: 'S&P 500 futures', pair: 'ES=F', src: 'yahoo' }; the pair is the Yahoo symbol.
// 0.7.41: keyless US stocks use this same proxy. Their src is 'ystock' and their pair is the Yahoo ticker (ASST, not ASST/USD). isFut stays src === 'yahoo' only.
export const FUTURES = [
  ['ES', 'S&P 500 futures', 'ES=F', 'E-mini S&P 500 · CME'], ['NQ', 'Nasdaq 100 futures', 'NQ=F', 'E-mini Nasdaq 100 · CME'], ['YM', 'Dow futures', 'YM=F', 'E-mini Dow · CBOT'],
  ['RTY', 'Russell 2000 futures', 'RTY=F', 'E-mini Russell 2000 · CME'], ['CL', 'Crude oil futures', 'CL=F', 'WTI crude · NYMEX'], ['GC', 'Gold futures', 'GC=F', 'Gold · COMEX'],
  ['SI', 'Silver futures', 'SI=F', 'Silver · COMEX'], ['NG', 'Natural gas futures', 'NG=F', 'Natural gas · NYMEX'], ['ZN', '10-yr T-note futures', 'ZN=F', '10-year Treasury note · CBOT'],
];
export const isFut = s => s?.src === 'yahoo';
const proxy = cfg => (cfg.newsProxy || '/api/rss').replace(/[^/]*$/, 'markets');
// { 'ES=F': { q:{p,pct,pc,h,l,sp}, s } } for up to 3 symbols per call
export async function futQuotes(cfg, pairs) {
  const out = {};
  for (let i = 0; i < pairs.length; i += 3) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 14000);
    try { const r = await fetch(proxy(cfg) + '?y=' + encodeURIComponent(pairs.slice(i, i + 3).join(',')), { signal: ctl.signal }); const j = r.ok ? await r.json() : null; if (j?.x) Object.assign(out, j.x); } catch {} finally { clearTimeout(tm); }
  }
  return out;
}
