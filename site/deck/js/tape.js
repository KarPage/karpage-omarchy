// OmaKarDeck 0.6.6 · market tape: one edge-to-edge LED bar between the clock band and the chart row (PRO board only).
// Loop: for each of S&P 500 · NASDAQ · GOLD · DXY (Yahoo via /api/markets) and BITCOIN (the deck's Kraken feed): symbol, price, ▲/▼, day change and a tiny 1D tag (24H for BTC),
// then 2–3 compact two-line stat cells (200D / 200W MA, % from ATH, regime / cycle / trend tag, DXY 52W range); then one MACRO CALENDAR section (next 4 events, js/macro.js).
// The bar frame shows the sessions: NYSE colour on the left edge + left/middle top and bottom lines, EU (LSE/XETRA) and HK segments around the right end, and the sessions are PINNED (never scroll):
// a NYSE block at the left end, LDN·FRA / HK tags notched into the top / bottom lines at the right end, live countdowns every second (js/session.js, js/focus.js).
// 0.6.5: clickable frame segments, pinned blocks and tags (and Esc to reset) refocus the bar on NY, EU or HK (regional indices first, js/focus.js); a click on a 04 MARKETS row refocuses the whole bar on that symbol (second click or Esc returns).
// Stats come from /api/markets (history computed server-side, cached hours) and are kept in localStorage. A stat that is missing hides its cell.
// Scrolls right to left with requestAnimationFrame + transform; pauses on hover / focus; L (or Enter / Space on the tape) pauses it.
// Phone: same transform loop as desktop / the top ticker (scrollLeft fractions freeze on iPhone Safari). Hover-pause only on a fine pointer.
// Last good quotes and stats are painted at once on load, so numbers show immediately while fresh data is fetched.
import { h, bus, alertLane } from './util.js';
import { loadChain, fmtHash } from './btc.js';
import { halving } from './halving.js';
import { tickers } from './kraken.js';
import { nextEvents, countdown } from './macro.js';
import { clFront } from './cl-front.js';
import { coinLogo } from './coins.js';
import { futSession, futMargin, ptStamp, ptClock } from './session.js';
import { num, sgn, fin, REGIONAL, STATE_COLOR, SOON_MS, WARN_MS, slots, marketInfo, cd, yahooSym, wantY, itemKeys, toggleSym, focusCells } from './focus.js';

const CACHE = 'omakardeck.tape.v2', EVERY = 4 * 60000, SPEED = 30, BIG_PCT = 2, KEYS = ['SPX', 'IXIC', 'GOLD', 'DXY', 'CL', 'ES', 'NQ'], ORDER = [...KEYS.filter(k => k !== 'ES' && k !== 'NQ'), 'BTC'];   // 0.6.7 (Nik): tape 30 px/s, ~2.3x slower than the 70 px/s header news ticker, not an exact multiple so the two never lock in step
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const mobq = matchMedia('(max-width: 760px)');   // web mobile: the tape auto-scrolls under the session strip with a transform, like the top ticker
const hoverFine = matchMedia('(hover: hover) and (pointer: fine)');
const pctTxt = sgn;
const dirOf = p => p == null || !isFinite(p) ? 'na' : p > 0.004 ? 'up' : p < -0.004 ? 'dn' : 'flat';
const NAMES = { SPX: 'S&P 500', IXIC: 'NASDAQ', GOLD: 'GOLD', DXY: 'DXY', CL: 'CRUDE', ES: 'ES', NQ: 'NQ', BTC: 'BTC', FTSE: 'FTSE 100', DAX: 'DAX', HSI: 'HANG SENG' };
const FKEY = 'omakardeck.tape.focus.v1', XKEY = 'omakardeck.tape.x.v1', FULL = { NY: 'New York', EU: 'Europe', HK: 'Hong Kong' };

export function createTape(getCfg) {
  const run = h('div', { class: 'tp-run' });
  const track = h('div', { class: 'tp-track' }, run);
  const el = h('section', { class: 'tape', tabindex: '0', role: 'region', 'aria-label': 'Market tape. L or Enter pauses and resumes it.', 'aria-keyshortcuts': 'L' }, track);
  let data = null, timer = 0, calTimer = 0, sesTimer = 0, active = false, paused = false, hold = false, ok = false;
  let x = 0, half = 0, last = performance.now(), raf = 0, sig = '', idleTimer = 0;
  // 0.7.25: 0.6.9 lead-in (11rem, NYSE tab 10.2rem + margin) applied as a constant offset, so each loop still starts clear of the NYSE tab but no empty lead sits between loops
  const LEAD = () => mobq.matches ? 0 : 11 * (parseFloat(getComputedStyle(root).fontSize) || 16);   // phone tape sits under the session strip, so no NYSE-tab lead-in
  let touching = false, holdUntil = 0, muteScroll = false;
  const mobileAuto = () => mobq.matches && !reduce.matches;
  const place = () => {
    if (mobq.matches) {
      // Same iPhone Safari fix as the top ticker: transform moves smoothly; scrollLeft steps under 1 px round to 0 and freeze the strip.
      if (mobileAuto() && !touching) {
        if (track.scrollLeft) { muteScroll = true; track.scrollLeft = 0; }
        run.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
      } else run.style.transform = '';
      return;
    }
    run.style.transform = 'translate3d(' + (x + LEAD()).toFixed(1) + 'px,0,0)';
  };
  let mkt = 'NY', fsym = null, xd = {};   // market focus (light localStorage preference), symbol focus (never persisted), Yahoo extras by symbol
  try { const j = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (j && (j.q || j.s)) data = { q: j.q || {}, s: j.s || {}, at: j.at || 0 }; } catch {}
  try { const f = localStorage.getItem(FKEY); if (f === 'EU' || f === 'HK') mkt = f; xd = JSON.parse(localStorage.getItem(XKEY) || '{}') || {}; } catch {}

  // ---------- values ----------
  const tri = () => h('i', { class: 'tp-tri', 'aria-hidden': 'true' });
  const sep = () => h('i', { class: 'tp-sep', 'aria-hidden': 'true' });
  // 0.7.10 (Nik): once the visitor edits 04 Markets (cfg.tapeMine), the loop shows their picks instead of the preloaded indices; sessions, futures pins and the macro calendar stay
  const mine = () => { const c = getCfg(); return c.tapeMine && c.symbols?.length ? c.symbols.map(s => ({ ...s, k: '$' + s.sym, y: yahooSym(s) })) : null; };
  const mineOf = k => mine()?.find(s => s.k === k);
  const mineLabel = s => s.sym;   // 0.7.15 (Nik): short symbols (BTC, ETH, ADA), never BITCOIN / ETHEREUM / CARDANO
  // 0.7.15 (Nik): the coin's logo sits in front of its short name (BTC, ETH, ADA...) on crypto labels; stocks and indices have none
  const logoOf = k => { const s = k === '@' ? fsym : k[0] === '$' ? mineOf(k) : null, sym = k === 'BTC' ? 'BTC' : s && !s.stock ? s.sym : ''; return sym ? coinLogo(sym) : null; };
  function prices() {
    const q = data?.q || {}, out = {};
    const MS = !fsym && mine(); if (MS) for (const s of MS) { const t = tickers.get(s.pair), x = xd[s.y]?.q; if (t && t.last > 0) out[s.k] = { p: t.last, pct: t.pct, d: '24H' }; else if (x) out[s.k] = s.src === 'yahoo' ? { p: x.p, pct: x.pct, d: 'FUT' } : { p: x.p, pct: x.pct }; }
    for (const k of KEYS) if (q[k]) out[k] = { p: q[k].p, pct: q[k].pct };
    const b = tickers.get('BTC/USD') || tickers.get('XBT/USD');
    if (b) out.BTC = { p: b.last, pct: b.pct };
    for (const k in REGIONAL) { const x = xd[REGIONAL[k]]?.q; if (x) out[k] = { p: x.p, pct: x.pct }; }
    if (fsym) { const t = fsym.pair && tickers.get(fsym.pair), x = xd[fsym.y]?.q;   // same Kraken price as the row and the chart; Yahoo only when Kraken has none
      if (t && t.last > 0) out['@'] = { p: t.last, pct: t.pct, d: '24H' }; else if (x) out['@'] = { p: x.p, pct: x.pct }; }
    return out;
  }
  const statOf = k => k[0] === '$' ? (k === '$BTC' ? data?.s?.BTC : xd[mineOf(k)?.y]?.s) : k === '@' ? (fsym?.sym === 'BTC' ? data?.s?.BTC : xd[fsym?.y]?.s) : REGIONAL[k] ? xd[REGIONAL[k]]?.s : data?.s?.[k];
  // stat cells for one symbol from its price and server stats: [{ lab, val, tone, kind }]
  function cells(k, p, s) {
    if (k === '@') return focusCells(p, s, !fsym.stock && fsym.src !== 'yahoo');
    if (k[0] === '$') return focusCells(p, s, !mineOf(k)?.stock && mineOf(k)?.src !== 'yahoo');
    const out = []; if (!fin(p)) return out;
    const maPct = s && fin(s.ma) && s.ma > 0 ? (p / s.ma - 1) * 100 : null;
    const athPct = s && fin(s.ath) && s.ath > 0 ? (p / s.ath - 1) * 100 : null;
    const ma = lab => { if (maPct == null) return; out.push({ lab, val: num(s.ma, k === 'DXY' ? 2 : p >= 10000 ? 0 : p >= 1000 ? 0 : 2) + ' ' + sgn(maPct), tone: maPct >= 0 ? 'up' : 'dn' }); };
    const ath = () => { if (athPct == null) return; out.push({ lab: 'ATH ' + num(s.ath, 0), val: athPct > -0.05 ? '0.00%' : sgn(athPct), tone: athPct > -0.05 ? 'hot' : athPct > -10 ? 'up' : athPct > -20 ? 'warn' : 'dn' }); };
    if (k === 'BTC') {
      ma('200W MA'); ath();
      if (athPct != null && athPct >= -5) out.push({ lab: 'CYCLE', val: 'ATH ZONE', tone: 'hot' });
      else if (maPct != null) out.push({ lab: 'CYCLE', val: maPct < 0 ? 'BEAR' : 'BULL', tone: maPct < 0 ? 'dn' : 'up' });
    } else if (k === 'GOLD' || k === 'CL') {   // 0.6.7: crude gets gold's cells
      ma('200D MA'); ath();
      if (maPct != null) out.push({ lab: 'TREND', val: maPct >= 0 ? 'UP' : 'DOWN', tone: maPct >= 0 ? 'up' : 'dn' });
    } else if (k === 'SPX' || k === 'IXIC') {   // 0.6.9 (Nik): indices drop 200D MA / ATH / REGIME; day stats instead
      const d = data?.q?.[k] || {}, px = v => num(v, v >= 1000 ? 0 : 2);
      if (fin(d.o)) out.push({ lab: 'OPEN', val: px(d.o), tone: 'dim' });
      if (fin(d.hi)) out.push({ lab: 'HIGH', val: px(d.hi), tone: 'dim' });
      if (fin(d.lo)) out.push({ lab: 'LOW', val: px(d.lo), tone: 'dim' });
      if (fin(d.pc)) out.push({ lab: 'PREV CLOSE', val: px(d.pc), tone: 'dim' });
      if (fin(d.v) && d.v > 0) out.push({ lab: 'VOL', val: fmtVol(d.v), tone: 'dim' });
    } else if (REGIONAL[k]) {
      ma('200D MA'); ath();
      if (athPct != null) out.push({ lab: 'REGIME', val: athPct > -10 ? 'BULL' : athPct > -20 ? 'CORRECTION' : 'BEAR', tone: athPct > -10 ? 'up' : athPct > -20 ? 'warn' : 'dn' });
    } else if (k === 'DXY') {
      ma('200D MA');
      if (s && fin(s.hi52) && fin(s.lo52) && s.hi52 > s.lo52) {
        const pos = Math.max(0, Math.min(100, (p - s.lo52) / (s.hi52 - s.lo52) * 100));
        out.push({ lab: '52W RANGE', val: num(s.lo52) + '–' + num(s.hi52), tone: 'dim' });
        out.push({ lab: '52W POS', val: Math.round(pos) + '%', tone: pos >= 50 ? 'up' : 'dn' });
      }
    }
    return out;
  }
  function cellEl(c) {
    return h('span', { class: 'tp-cell', 'data-tone': c.tone }, h('small', { class: 'tp-cl' }, c.lab), h('span', { class: 'tp-cv' + (/[A-Z]{2,}/.test(c.val) ? '' : ' dseg') }, c.val));
  }
  // 0.6.6: Bitcoin chain cells at the end of the BTC section (mixed bar) and of the BTC focus bar: BLOCK, HASH EH/S, DIFF ADJ (moved from the chart's BTC row) and the halving countdown
  let chain = {};
  const isBtc = k => k === 'BTC' || k === '$BTC' || (k === '@' && fsym?.sym === 'BTC');
  const hc = (lab, val, title, tone = 'warn') => { const c = h('span', { class: 'tp-cell tp-hv', 'data-tone': tone }, h('small', { class: 'tp-cl' }, lab), h('span', { class: 'tp-cv' }, val)); if (title) c.title = title; return c; };
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm ago' : Math.round(m / 60) + 'h ago'; };
  const src = (e, name) => (e?.stale ? 'stale · ' : '') + name + (e?.at ? ' · fetched ' + ago(e.at) : '');
  function halvingCells() {
    const out = [], H = chain.height, R = chain.hash, A = chain.adj;
    if (H?.v) out.push(hc('BLOCK', H.v.toLocaleString('en-US') + ' TIP', src(H, 'mempool.space'), 'dim'));
    if (R?.v) out.push(hc('HASH EH/S · 1W AVG', fmtHash(R.v.hr), src(R, 'mempool.space'), 'dim'));
    if (A?.v) out.push(hc('DIFF ADJ · ' + A.v.left + ' LEFT', (A.v.pct >= 0 ? '+' : '−') + Math.abs(A.v.pct).toFixed(2) + '%', src(A, 'mempool.space · estimate'), 'dim'));
    const v = halving(H?.v); if (!v) return out;
    const ht = src(H, 'mempool.space · block height') + ' · 10 min blocks';
    return [...out, hc('NEXT HALVING −' + v.days + 'D', v.date + ' · ' + v.left.toLocaleString('en-US') + ' BLK', ht), hc('HALVING #' + v.idx + '/33 · ' + v.remaining + ' LEFT', v.from + ' → ' + v.to + ' BTC', ht),
      hc('NEXT: ' + v.dates.join(' · '), v.subsidies.join(' → ') + ' BTC', ht), hc('LAST ' + v.last, '21M CAP', ht)];
  }
  const chainSig = () => [chain.height?.v || 0, chain.hash?.v ? 1 : 0, chain.adj?.v ? chain.adj.v.left : ''].join(',');
  async function loadTip() {
    if (!active) return;
    try { const d = await loadChain(), before = chainSig(); chain = { ...chain, ...Object.fromEntries(Object.entries(d).filter(([, e]) => e?.v)) }; if (chainSig() !== before) refresh(); } catch {}
    setTimeout(loadTip, 5 * 60000);
  }
  // PREVIEW (Nik, Dec 15, 2026): desktop LED market bar gets the same small sparkline as the approved phone ticker, after each quote's change
  // (after the change and its 1D / 24H / FUT tag). Green #2dff7a when the quote is up, red #ff3b30 when down, dashed baseline at the first point,
  // soft fade under the line, sharp joins. Desktop only (> 760px). Real history only; a quote without a series gets no chart:
  //  - GOLD (GC=F), CRUDE (CL=F), ES, NQ: /api/markets?y= returns q.sp = the last 24 hourly Yahoo closes for =F futures. One call every 4 min.
  //  - BTC and 04 MARKETS picks / a focused symbol on Kraken: that symbol's 04 MARKETS tile sparkline (24 hourly Kraken closes), only once the
  //    tile's real history has arrived (the tile marks its estimate with class "est").
  //  - a futures pick / focused future: q.sp already kept by the tape in xd (loadX).
  //  - S&P 500, NASDAQ, DXY, FTSE, DAX, HANG SENG: the deck has no series for them, so no chart.
  const dkq = matchMedia('(min-width: 761px)');
  const dkSpark = new Map();
  let dkFutAt = 0, dkFutBusy = false, dkGrad = 0, dkT = 0;
  const DK_FUT = { GOLD: 'GC=F', CL: 'CL=F', ES: 'ES=F', NQ: 'NQ=F' };
  const dkPts = v => { v = (v || []).filter(n => isFinite(n)); if (v.length < 4) return null;
    let top = Math.max(...v), bot = Math.min(...v); if (!(top > bot)) { top = bot * 1.001 + 1e-9; bot *= .999; }
    return v.map((n, i) => (i / (v.length - 1) * 100).toFixed(1) + ',' + (27 - (n - bot) / (top - bot) * 24).toFixed(1)).join(' '); };
  const dkTile = sym => { for (const t of document.querySelectorAll('.w-markets .tile:not(.addtile)')) { if (t.querySelector('.sym')?.textContent.trim() !== sym) continue;
      const sp = t.querySelector('.spark'), pts = sp?.querySelector('polyline')?.getAttribute('points') || ''; return sp && !sp.classList.contains('est') && pts.split(' ').length >= 3 ? pts : null; } return null; };
  function dkSeries(k) {
    if (DK_FUT[k]) return dkSpark.get(DK_FUT[k]) || null;
    if (k === 'BTC' || k === '$BTC') return dkTile('BTC');
    if (k[0] === '$' || k === '@') { const s = k === '@' ? fsym : mineOf(k); if (!s) return null;
      if (s.src === 'yahoo') return dkPts(xd[s.y]?.q?.sp);
      return dkTile(s.sym); }
    return null;
  }
  async function dkFutures() {
    if (dkFutBusy || Date.now() - dkFutAt < EVERY) return;
    dkFutBusy = true; dkFutAt = Date.now();
    try {
      const ys = Object.values(DK_FUT), x = {};   // the proxy takes 3 symbols per call
      for (let i = 0; i < ys.length; i += 3) {
        const r = await fetch(proxy() + '?y=' + ys.slice(i, i + 3).join(','), { signal: AbortSignal.timeout(14000) });
        const j = r.ok ? await r.json() : null; if (j?.x) Object.assign(x, j.x);
      }
      for (const y of ys) { if (!(y in x)) continue; const pts = dkPts(x[y]?.q?.sp); if (pts) dkSpark.set(y, pts); else dkSpark.delete(y); }
      dkSync();
    } catch {} finally { dkFutBusy = false; }
  }
  function dkEl(pts, d) {
    const ys = pts.split(' ').map(t => t.split(',')), y0 = ys[0][1], id = 'tp-sg' + (++dkGrad);
    const col = d === 'up' ? '#2dff7a' : d === 'dn' ? '#ff3b30' : '#9fb3ad';
    const line = ys.map(a => a.join(',')).join(' L');
    const svg = h('svg:svg', { class: 'tp-spark', viewBox: '0 0 100 30', preserveAspectRatio: 'none', 'aria-hidden': 'true', style: { color: col } },
      h('svg:defs', null, h('svg:linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 },
        h('svg:stop', { offset: '0', 'stop-color': col, 'stop-opacity': '.38' }),
        h('svg:stop', { offset: '1', 'stop-color': col, 'stop-opacity': '0' }))),
      h('svg:path', { class: 'tp-sparkf', d: 'M' + line + ' L100,30 L0,30Z', fill: 'url(#' + id + ')' }),
      h('svg:line', { class: 'tp-sparkb', x1: 0, x2: 100, y1: y0, y2: y0 }),
      h('svg:polyline', { class: 'tp-sparkl', points: pts }));
    svg.dataset.sig = pts + '|' + d;
    return svg;
  }
  function dkSync() {   // add, update or remove sparks in place, so the scroll never jumps
    if (!active || AL) return;
    const desk = dkq.matches; if (desk) dkFutures();
    let changed = false;
    for (const q of run.querySelectorAll('.tp-q[data-k]')) {
      const k = q.dataset.k; if (k === 'CLF') continue;
      const pts = desk && q.querySelector('.tp-c') ? dkSeries(k) : null, cur = q.querySelector('.tp-spark'), d = q.dataset.dir || 'flat';
      if (!pts) { if (cur) { cur.remove(); changed = true; } continue; }
      const sig = pts + '|' + d; if (cur && cur.dataset.sig === sig) continue;
      const svg = dkEl(pts, d);
      if (cur) cur.replaceWith(svg); else (q.querySelector('.tp-d') || q.querySelector('.tp-c')).after(svg);
      changed = true;
    }
    // the cloned second loop must not repeat gradient ids
    const gs = [...run.children]; if (gs.length > 1) for (const sv of gs.slice(1).flatMap(g => [...g.querySelectorAll('.tp-spark')])) {
      const gr = sv.querySelector('linearGradient'), pa = sv.querySelector('.tp-sparkf'); if (!gr || gr.id.endsWith('c')) continue;
      const id = gr.id + 'c'; gr.id = id; pa.setAttribute('fill', 'url(#' + id + ')'); }
    if (changed) measure();
  }
  const dkSoon = () => { clearTimeout(dkT); dkT = setTimeout(dkSync, 60); };
  dkq.addEventListener('change', dkSoon);
  setInterval(() => { if (active && dkq.matches) dkSync(); }, 3000);   // tile histories arrive on their own schedule

  function quote(k, v, s) {
    const dir = dirOf(v?.pct);
    const q = h('span', { class: 'tp-q' + (k[0] === '$' && mineOf(k)?.src === 'yahoo' ? ' tp-fut' : ''), 'data-k': k, 'data-dir': dir, 'data-big': v?.pct != null && Math.abs(v.pct) >= BIG_PCT ? '1' : '0' },
      h('b', { class: 'tp-l' }, logoOf(k), k === '@' ? fsym.name : k[0] === '$' ? mineLabel(mineOf(k) || { sym: k.slice(1) }) : NAMES[k]),
      h('span', { class: 'tp-p dseg' }, num(v?.p)),
      h('span', { class: 'tp-c dseg' }, dir === 'up' || dir === 'dn' ? tri() : null, pctTxt(v?.pct)),
      h('small', { class: 'tp-d' }, v?.d || (k === 'BTC' ? '24H' : '1D')));
    const cs = cells(k, v?.p, s);
    // 0.6.20 (Nik): CRUDE is Yahoo CL=F, the NYMEX WTI front-month future: a CL + FUT sticker in the ES futures style, then its contract cells
    const cl = k === 'CL' ? clFront() : null;
    const clTag = cl ? [h('span', { class: 'tp-q tp-fut tp-clf', 'data-k': 'CLF', title: 'NYMEX WTI crude oil front-month future · ' + cl.code + ' · last trade ' + cl.last },
      h('b', { class: 'tp-l' }, 'CL'), h('small', { class: 'tp-d' }, 'FUT'))] : [];
    const clCells = cl ? [h('span', { class: 'tp-cells tp-clc' }, ...[
      { lab: 'CONTRACT', val: cl.code + ' · ' + cl.mon }, { lab: 'EXCHANGE', val: 'NYMEX' }, { lab: 'LAST TRADE', val: cl.days + 'D' }].map(c => cellEl({ ...c, tone: 'dim' })))] : [];
    const fut = FUT[k] && data?.q?.[FUT[k]];   // 0.6.9 (Nik): ES after the S&P 500, NQ after the NASDAQ
    return [q, ...clTag, ...clCells, ...(fut ? futNodes(FUT[k], fut) : []), ...(cs.length ? [h('span', { class: 'tp-cells' }, ...cs.map(cellEl))] : []), ...(isBtc(k) ? halvingCells() : [])];
  }
  const FUT = { SPX: 'ES', IXIC: 'NQ' };
  const fmtVol = v => v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : String(Math.round(v));
  function futNodes(k, v) {
    const dir = dirOf(v.pct);
    return [h('span', { class: 'tp-q tp-fut', 'data-k': k, 'data-dir': dir }, h('b', { class: 'tp-l' }, NAMES[k]), h('span', { class: 'tp-p dseg' }, num(v.p, 0)),
      h('span', { class: 'tp-c dseg' }, dir === 'up' || dir === 'dn' ? tri() : null, pctTxt(v.pct)), h('small', { class: 'tp-d' }, 'FUT'))];
  }
  function macro() {
    const ev = nextEvents(4); if (!ev.length) return [];
    return [h('span', { class: 'tp-q tp-mac' }, h('b', { class: 'tp-l tp-macro' }, 'MACRO')),
      h('span', { class: 'tp-cells' }, ...ev.map(e => h('span', { class: 'tp-cell tp-ev', 'data-imp': e.impact, 'data-today': e.days <= 0 ? '1' : '0' },
        h('small', { class: 'tp-cl' }, h('b', null, e.k), ' ' + e.label),
        h('span', { class: 'tp-cv' + (e.days > 1 ? ' dseg' : '') }, countdown(e.days), h('em', { class: 'tp-imp' }, e.impact)))))];
  }
  // crypto trades around the clock: its own cell in the symbol-focus loop (a stock's session is the pinned NYSE block)
  const always = () => [h('span', { class: 'tp-q' }, h('b', { class: 'tp-l tp-sl' }, 'CRYPTO')),
    h('span', { class: 'tp-cells' }, h('span', { class: 'tp-cell tp-ses', 'data-st': 'open' }, h('small', { class: 'tp-cl' }, 'OPEN · 24/7'), h('span', { class: 'tp-cv' }, 'NEVER CLOSES')))];
  // Frame + pinned session blocks (they never scroll). The focused market (NYSE by default) owns the left block and the left ~2/3 of the frame (slot m);
  // the other two sit on the right end as tags notched into the top (a) and bottom (b) lines. Blocks, tags and frame segments are the click / Enter targets for the market focus.
  const FULL = { NY: 'New York', EU: 'Europe', HK: 'Hong Kong' }, SLOTS = ['m', 'a', 'b'];
  const view = () => fsym?.stock ? 'NY' : mkt;   // a stock's session is NYSE
  const pins = {}, infos = {};
  const SEG = { m: ['m-l', 'm-t', 'm-b'], a: ['a-t', 'a-r'], b: ['b-r', 'b-b'] };
  for (const k of SLOTS) {
    const e = h('button', { class: 'tp-pin tp-pin-' + k, type: 'button', 'data-s': k }, h('b', { class: 'tp-pl' }), h('span', { class: 'tp-pt' }, h('small', { class: 'tp-ps' }, h('i', { class: 'tp-pd', 'aria-hidden': 'true' }), ' '), h('span', { class: 'tp-pw' }, h('i', { class: 'tp-pv' }), h('span', { class: 'tp-pc' + (k === 'm' ? ' dseg' : '') }))));
    pins[k] = { e, l: e.querySelector('.tp-pl'), s: e.querySelector('.tp-ps'), v: e.querySelector('.tp-pv'), c: e.querySelector('.tp-pc') };
  }
  const frameEl = h('div', { class: 'tp-frame' },
    ...['m-l', 'm-t', 'm-b', 'a-t', 'a-r', 'b-r', 'b-b'].map(k => h('i', { class: 'tp-fs tp-fs-' + k, 'data-s': k[0], 'aria-hidden': 'true' })), ...SLOTS.map(k => pins[k].e));
  // 0.7.2: small FUT sticker tab on the tape's top edge (was a full frame beside NYSE in 0.7.1). Rules in New York time (js/session.js), shown in PT. Information only.
  const fl = { cd: h('b', { class: 'tf-cd' }), hr: h('span', { class: 'tf-hr' }), st: h('i', { class: 'tf-st' }) };
  const futEl = h('div', { class: 'tp-gx', role: 'group', 'aria-label': 'CME Globex futures session' }, fl.tag = h('em', { class: 'tf-tag' }, 'FUT'), fl.st, fl.hr, fl.cd);
  el.append(futEl);
  let fut = null, shownTone = null;
  // 0.7.24 (Nik, Dec 15): LA time of the next session change for the LONDON, FRANKFURT / HONG KONG corner tags, following the clock's 12/24 setting.
  const laDay = ms => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  function laTagTime(ms, now) {
    const h12 = !!getCfg().clock?.hour12;
    const o = {}; for (const q of new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: h12 ? 'h12' : 'h23', hour: h12 ? 'numeric' : '2-digit', minute: '2-digit' }).formatToParts(ms)) o[q.type] = q.value;
    const t = h12 ? (+o.hour % 12 || 12) + ':' + o.minute + (/p/i.test(o.dayPeriod) ? 'P' : 'A') : o.hour + ':' + o.minute;
    return laDay(ms) === laDay(now) ? t : new Date(ms).toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short' }).toUpperCase() + ' ' + t;
  }
  // 0.7.40 (Nik, Dec 16, 2026): the FUT sticker becomes a futures margin warning clock (js/session.js futMargin). Countdown runs to the next margin change.
  const hmsT = ms => { const t = Math.ceil(ms / 1000), m = Math.floor(t / 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  function tickFut(now) {
    if (!fut) return;
    if (fut.cdEnd - now <= 0 || futMargin(now).tone !== fut.tone) { updateFut(now); return; }
    fut.left = fut.cdEnd - now;
    fl.cd.textContent = hmsT(fut.left) + (fut.cdLeft ? ' LEFT' : '');
  }
  function updateFut(now) {
    fut = futMargin(now);
    futEl.dataset.st = fut.session; futEl.dataset.tone = fut.tone;
    fl.tag.textContent = fut.tag; fl.st.textContent = fut.st; fl.hr.textContent = fut.hr; fl.hr.hidden = !fut.hr;
    const words = (fut.tag + ' ' + fut.st + ' ' + fut.hr).trim();
    futEl.title = 'CME Globex futures margin clock · ' + words; futEl.setAttribute('aria-label', 'CME Globex futures margin clock: ' + words.toLowerCase().replace(/ pt\b/g, ' Pacific time'));
    if (shownTone !== null && shownTone !== fut.tone) { futEl.classList.remove('fm-flip'); void futEl.offsetWidth; futEl.classList.add('fm-flip'); }   // 220 ms flash on a state change
    shownTone = fut.tone;
    tickFut(now);
  }
  el.append(frameEl);
  frameEl.addEventListener('click', e => { const t = e.target.closest('[data-s]'); if (t && t.dataset.s !== 'm') setMkt(slots(view())[t.dataset.s]); });
  frameEl.addEventListener('keydown', e => {   // arrows hop between the pinned blocks (main <-> tags); everything else keeps the deck's spatial navigation
    const t = e.target.closest?.('.tp-pin'), i = t ? SLOTS.indexOf(t.dataset.s) : -1, j = e.key === 'ArrowRight' ? Math.min(i + 1, 2) : e.key === 'ArrowLeft' ? Math.max(i - 1, 0) : i;
    if (i < 0 || j === i || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    e.preventDefault(); e.stopPropagation(); pins[SLOTS[j]].e.focus();
  });
  function updateSession() {   // states, colours and labels (on every change and focus switch); tickPins then fills the live countdowns
    const sl = slots(view()), now = Date.now();
    for (const k of SLOTS) {
      const i = infos[k] = marketInfo(sl[k], now), p = pins[k], c = STATE_COLOR[i.tone];
      el.style.setProperty('--f' + k, c); p.e.style.setProperty('--pc', c); p.e.dataset.st = i.tone;
      p.e.dataset.tone = i.tone; p.e.classList.toggle('tp-tr', i.tone === 'pre' || i.tone === 'after' || i.tone === 'lunch');
      p.e.style.setProperty('--pn', STATE_COLOR[i.next] || c);
      p.e.toggleAttribute('data-po', k !== 'm' && i.tone === 'closed' && /^PRE-OPEN\b/.test(i.verb));   // 0.7.17: corner tag closed, upcoming state PRE-OPEN -> amber right third
      for (const g of SEG[k]) { const seg = frameEl.querySelector('.tp-fs-' + g); seg.dataset.tone = i.tone; seg.classList.toggle('tp-tr', i.tone === 'pre' || i.tone === 'after' || i.tone === 'lunch'); seg.style.setProperty('--pn', STATE_COLOR[i.next] || c); }
      p.l.textContent = k === 'm' ? i.name : ({ EU: 'LONDON, FRANKFURT', HK: 'HONG KONG' }[i.m] || i.tag);   // 0.7.13: corner tags show LONDON, FRANKFURT / HONG KONG in full
      if (k === 'm') p.s.replaceChildren(h('i', { class: 'tp-pd', 'aria-hidden': 'true' }), ' ' + i.full);
      else p.s.replaceChildren(h('i', { class: 'tp-pd', 'aria-hidden': 'true' }), h('span', { class: 'tp-sn' }, i.short), h('i', { class: 'tp-sx', 'aria-hidden': 'true' }), h('span', { class: 'tp-sv' }, i.verb.replace(/ IN$/, '')));   // 0.7.13: corner tags = current state (filled) > upcoming state (outlined) > countdown p.v.textContent = k === 'm' ? i.verb.replace(/ IN$/, '') + ' ' + ptStamp(i.end, now) + ' PT' : '';
      if (k === 'm' && mobq.matches) p.v.textContent = i.verb.replace(/ IN$/, '') + ' ' + ptStamp(i.end, now) + ' PT';   // 0.7.32: phone NYSE tab shows the XPS line (PRE-MKT 1:00A PT); desktop web unchanged
      if (k !== 'm') p.v.textContent = laTagTime(i.end, now);   // 0.7.24: corner tags show the LA clock time of the upcoming change
      if (k !== 'm') { const host = mobq.matches ? p.s : p.v.parentNode; if (p.v.parentNode !== host) host.append(p.v); }   // 0.7.24 web: on the phone the time sits after the upcoming-state box on the second line
      p.e.title = FULL[i.m] + ' · ' + i.full;
      p.e.setAttribute('aria-label', (k === 'm' ? FULL[i.m] + ' markets, focused, ' : 'Focus the bar on ' + FULL[i.m] + ', ') + i.full.toLowerCase());
      p.e.setAttribute('aria-pressed', String(k === 'm'));
    }
    el.dataset.focus = fsym ? fsym.sym : mkt;
    updateFut(now);
    tickPins();
  }
  function tickPins() {   // every second: only the countdown text; the next change re-reads the sessions
    const now = Date.now(); tickFut(now);
    for (const k of SLOTS) { const i = infos[k]; if (!i) continue; const left = i.end - now; if (left <= 0) { updateSession(); return; } pins[k].c.textContent = cd(left, k === 'm');
      if (pins[k].e.hasAttribute('data-po')) pins[k].e.style.setProperty('--pob', Math.min(1, Math.max(0, 1 - left / 3600000)).toFixed(3));   // 0.7.17: brighten over the last hour before pre-open
      const soon = left <= SOON_MS, warn = i.closing && left <= WARN_MS; pins[k].e.classList.toggle('tp-soon', soon); pins[k].e.classList.toggle('tp-warn', warn); for (const g of SEG[k]) { const sg = frameEl.querySelector('.tp-fs-' + g); sg.classList.toggle('tp-soon', soon); sg.classList.toggle('tp-warn', warn); } }
  }
  function sectionNodes() {
    const P = prices(), out = [];   // 0.7.25: the 0.6.9 lead-in is no longer a spacer inside every loop (it showed as a wide gap at each loop seam); it is a fixed offset of the whole run instead (see LEAD)
    if (fsym) { if (P['@']) out.push(...quote('@', P['@'], statOf('@')), sep()); if (!fsym.stock) out.push(...always(), sep()); return out; }
    const MS = mine();
    if (MS) { for (const s of MS) { if (!P[s.k]) continue; out.push(...quote(s.k, P[s.k], statOf(s.k)), sep()); } }
    else for (const k of itemKeys(mkt, null, ORDER)) { if (!P[k]) continue; out.push(...quote(k, P[k], statOf(k)), sep()); }
    const m = macro(); if (m.length) out.push(...m, sep());
    return out.length ? out : [h('span', { class: 'tp-q' }, h('b', { class: 'tp-l' }, 'MARKETS'))];
  }
  // structure changes (stats arriving, calendar day rolling over) rebuild; price ticks update in place
  const structure = () => { const P = prices(), cf = clFront(); return (cf ? cf.code + cf.days : '') + '|' + chainSig() + '|' + ['ES', 'NQ'].map(k => data?.q?.[k] ? 1 : 0).join('') + ['SPX', 'IXIC'].map(k => { const d = data?.q?.[k] || {}; return ['o', 'hi', 'lo', 'pc', 'v'].map(f => d[f] != null ? 1 : 0).join(''); }).join('') + '|' + mkt + (fsym?.sym || '') + itemKeys(mkt, fsym, ORDER).map(k => k + (P[k] ? ':' + cells(k, P[k].p, statOf(k)).length : '')).join('|') + '#' + nextEvents(4).map(e => e.k + e.date + e.days).join(',') + '$' + (mine() || []).map(s => s.k + (P[s.k] ? ':' + cells(s.k, P[s.k].p, statOf(s.k)).length : '')).join(','); };
  // 0.6.13 timer alert: swap the lane content for the note; originals are kept detached and put back exactly (same nodes, same scroll offset)
  let AL = null;
  function fillAlert() {
    const w = track.clientWidth || 1; let n = 0;
    while (AL.g.getBoundingClientRect().width < w && n++ < 40) AL.g.append(AL.item());
    run.replaceChildren(AL.g, AL.clone());
    half = AL.g.getBoundingClientRect().width;
  }
  function setAlert(on, text) {
    if (on) {
      if (AL && AL.text === text) return;
      if (!AL) AL = { kids: [...run.childNodes], x, half, text };
      AL.text = text; const L = alertLane(text, 'tp-g'); AL.g = L.g; AL.item = L.item; AL.clone = L.clone;
      // 0.7.25: alert lane uses the same fixed run offset instead of an in-loop lead spacer
      x = 0; run.replaceChildren(AL.g); fillAlert(); el.classList.add('tm-alert'); el.setAttribute('aria-label', 'Timer finished: ' + text);
    } else if (AL) {
      const a = AL; AL = null; run.replaceChildren(...a.kids); x = a.x; half = a.half; el.classList.remove('tm-alert');
      el.setAttribute('aria-label', 'Market tape. L or Enter pauses and resumes it.');
      place(); measure(); if (a.dirty) paint();
    }
  }
  bus.on('timer:alert', ({ on, text }) => setAlert(on, text));
  bus.emit('timer:alert?');

  function paint() {
    if (AL) { AL.dirty = true; return; }   // 0.6.13: alert showing; rebuild the real tape when it ends
    sig = structure(); updateSession();   // frame colours follow NYSE / EU / HK
    const g1 = h('div', { class: 'tp-g' }, ...sectionNodes());
    run.replaceChildren(g1);
    const w = track.clientWidth || 1; let n = 0;
    while (g1.getBoundingClientRect().width < w && n++ < 8) g1.append(...sectionNodes());
    const g2 = g1.cloneNode(true); g2.setAttribute('aria-hidden', 'true');
    run.append(g2);
    dkSync();
    requestAnimationFrame(measure);
  }
  function measure() {
    if (AL) { fillAlert(); return; }
    const g = run.firstElementChild; half = g ? g.getBoundingClientRect().width : 0;
    if (half > 0 && half < track.clientWidth) paint();   // window grew: refill
  }
  function refresh() { if (!active) return; if (structure() !== sig) { paint(); return; } updatePrices(); }
  // update prices and stat values in place (no rebuild) so the scroll never jumps
  function updatePrices() {
    const P = prices();
    for (const q of run.querySelectorAll('.tp-q[data-k]')) {
      const k = q.dataset.k, v = P[k]; if (!v) continue;
      const dir = dirOf(v.pct);
      q.querySelector('.tp-p').textContent = num(v.p);
      q.querySelector('.tp-c').replaceChildren(...(dir === 'up' || dir === 'dn' ? [tri()] : []), pctTxt(v.pct));
      q.dataset.dir = dir; q.dataset.big = v.pct != null && Math.abs(v.pct) >= BIG_PCT ? '1' : '0';
      const box = q.nextElementSibling; if (!box || !box.classList.contains('tp-cells')) continue;
      const cs = cells(k, v.p, statOf(k)), els = box.children;
      cs.forEach((c, i) => { const e = els[i]; if (!e) return; e.dataset.tone = c.tone; e.firstElementChild.textContent = c.lab; e.lastElementChild.textContent = c.val; });
    }
    dkSync();
  }
  let bt = 0; const offTick = bus.on('tick', ({ pair }) => { if (!active || !(fsym ? pair === fsym.pair : /^(BTC|XBT)\/USD$/.test(pair) || !!mine()?.some(s => s.pair === pair)) || bt) return; bt = setTimeout(() => { bt = 0; refresh(); }, 1000); });

  // ---------- focus ----------
  // Regional indices and the stats of a focused symbol come from /api/markets?y=... (one Yahoo daily-history call per symbol, cached 4 min server side, kept in localStorage)
  async function loadX() {
    const ys = [...new Set([...wantY(mkt, fsym), ...(fsym ? [] : (mine() || []).filter(s => s.sym !== 'BTC').map(s => s.y))])];   // 0.7.10: stats for the visitor's picks too (BTC has its own)
    const need = ys.filter(y => y && !(xd[y] && Date.now() - xd[y].at < EVERY)); if (!active || !need.length) return;
    try {
      for (let i = 0; i < need.length && i < 18; i += 3) {   // the proxy takes 3 symbols per call
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 14000);
        const r = await fetch(proxy() + '?y=' + encodeURIComponent(need.slice(i, i + 3).join(',')), { signal: ctl.signal }).finally(() => clearTimeout(tm));
        const j = r.ok ? await r.json() : null; if (!j?.x) continue;
        for (const y of Object.keys(j.x)) xd[y] = { ...j.x[y], at: Date.now() };
      }
      xd = Object.fromEntries(Object.entries(xd).sort((a, b) => b[1].at - a[1].at).slice(0, 24));
      try { localStorage.setItem(XKEY, JSON.stringify(xd)); } catch {}
      refresh();
    } catch {}
  }
  function swap() {   // instant content swap + short crossfade; the scroll position is kept
    if (!active) { updateSession(); return; }
    sig = ''; paint(); loadX();
    if (!reduce.matches) run.animate({ opacity: [0.15, 1] }, { duration: 200, easing: 'ease-out' });
  }
  function setMkt(m) {
    if (m === mkt && !fsym) return;
    mkt = m; fsym = null;
    try { m === 'NY' ? localStorage.removeItem(FKEY) : localStorage.setItem(FKEY, m); } catch {}
    swap();
  }
  const setSym = f => { fsym = toggleSym(fsym, f); swap(); };
  function reset() { mkt = 'NY'; fsym = null; try { localStorage.removeItem(FKEY); } catch {} swap(); }
  const offSym = bus.on('tape:sym', f => { if (active) setSym({ ...f, y: yahooSym(f) }); });
  // 0.7.10 edit mode: a tag on the tape says whose picks it shows; DEFAULT puts the preloaded tape back
  const edBtn = h('button', { class: 'tp-ed-b', type: 'button' }, 'Default tape');
  const edTxt = h('span', { class: 'tp-ed-t' });
  const edTag = h('div', { class: 'tp-ed' }, edTxt, edBtn);
  el.append(edTag);
  const paintTag = () => { const m = !!getCfg().tapeMine; edTxt.textContent = m ? 'Tape · follows 04 Markets' : 'Tape · preloaded · edit 04 Markets to make it yours'; edBtn.hidden = !m; };
  edBtn.addEventListener('click', e => { e.stopPropagation(); getCfg().tapeMine = false; bus.emit('cfg:save'); paintTag(); swap(); });
  paintTag();
  const offMine = bus.on('tape:mine', () => { paintTag(); fsym = null; swap(); });
  const onEsc = e => { if (e.key === 'Escape' && active && (mkt !== 'NY' || fsym) && !e.defaultPrevented && !document.querySelector('dialog[open]')) { e.preventDefault(); reset(); } };
  document.addEventListener('keydown', onEsc);

  // ---------- data ----------
  const proxy = () => (getCfg().newsProxy || '/api/rss').replace(/[^/]*$/, 'markets');
  let tries = 0;
  async function load() {
    clearTimeout(timer); if (!active) return;
    ok = false; loadX();
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 14000);
      const r = await fetch(proxy(), { signal: ctl.signal, cache: 'no-cache' }).finally(() => clearTimeout(tm));
      if (r.ok) {
        const j = await r.json();
        if (j && (j.q || j.s)) {
          const q = { ...(data?.q || {}) }; for (const k of KEYS) if (j.q?.[k]) q[k] = j.q[k];   // keep the last good value of any quote that failed this round
          const s = { ...(data?.s || {}) }; for (const k of ORDER) if (j.s?.[k]) s[k] = { ...(s[k] || {}), ...j.s[k] };
          data = { q, s, at: j.at || Date.now() }; ok = KEYS.some(k => j.q?.[k]);
          try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch {}
        }
      }
    } catch {}
    refresh();
    tries = ok ? 0 : tries + 1;
    timer = setTimeout(load, ok ? EVERY : Math.min(60000, 5000 * tries));   // retry soon after a failed fetch
  }

  // ---------- scrolling ----------
  function frame(t) {
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (active && half > 0) {
      if (mobq.matches) {
        if (mobileAuto() && !touching && !paused && t >= holdUntil && !document.hidden) {
          if (!run.style.transform && track.scrollLeft) x = -track.scrollLeft;   // back from a swipe: carry on from where the finger left it
          x -= SPEED * dt;
          x = ((x % half) - half) % half;
          place();
        } else if (mobq.matches && reduce.matches && run.style.transform) run.style.transform = '';
      } else {
        if (!hold && !paused && !reduce.matches) x -= SPEED * dt;
        x = ((x % half) - half) % half;
        place();
      }
    }
    raf = requestAnimationFrame(frame);
  }
  function grab() {
    if (!mobileAuto()) return;
    touching = true;
    run.style.transform = '';
    track.scrollLeft = Math.max(0, -x);
  }
  function release() {
    if (!mobileAuto()) return;
    touching = false; holdUntil = performance.now() + 3000;
  }
  function idle() {   // after a swipe, fold scrollLeft back into the transform so auto-scroll can resume
    if (!mobileAuto() || touching || run.style.transform) return;
    x = -track.scrollLeft; track.scrollLeft = 0; place();
  }
  const shift = d => { if (half > 0) { x = (((x + d) % half) - half) % half; place(); } };
  function setPaused(p) { paused = p; el.classList.toggle('paused', p); el.setAttribute('data-paused', p ? '1' : '0'); }
  const toggle = () => setPaused(!paused);
  el.addEventListener('pointerenter', () => { if (hoverFine.matches) hold = true; });   // iOS tap can stick :hover / pointerenter; only pause on a real mouse
  el.addEventListener('pointerleave', () => { hold = false; });
  // 0.6.6 (Nik): scrub the tape while hovered: click-drag, or mouse wheel / trackpad. A drag past 4 px is not a click, so the frame / tag targets keep working.
  let drag = null, blockClick = false;
  el.addEventListener('pointerdown', e => { if (e.button !== 0 || mobq.matches) return; drag = { id: e.pointerId, x0: e.clientX, last: e.clientX, moved: false }; });
  el.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x0) > 4) { drag.moved = true; el.setPointerCapture?.(e.pointerId); el.classList.add('scrub'); }
    if (drag.moved) { shift(e.clientX - drag.last); drag.last = e.clientX; }
  });
  const endDrag = e => { if (!drag || (e && e.pointerId !== drag.id)) return; blockClick = drag.moved; drag = null; el.classList.remove('scrub'); };
  el.addEventListener('pointerup', endDrag); el.addEventListener('pointercancel', endDrag);
  el.addEventListener('click', e => { if (blockClick) { blockClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
  el.addEventListener('dragstart', e => e.preventDefault());
  el.addEventListener('wheel', e => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (!d || !active) return;
    e.preventDefault(); shift(-d * (e.deltaMode === 1 ? 16 : 1));
  }, { passive: false });
  el.addEventListener('focusin', () => { if (hoverFine.matches) hold = true; });
  el.addEventListener('focusout', () => { hold = false; });
  track.addEventListener('touchstart', grab, { passive: true });
  track.addEventListener('touchend', release, { passive: true });
  track.addEventListener('touchcancel', release, { passive: true });
  track.addEventListener('scroll', () => {
    if (muteScroll) { muteScroll = false; return; }
    if (mobileAuto() && run.style.transform) return;
    if (half > track.clientWidth && track.scrollLeft >= half) track.scrollLeft -= half;
    if (mobq.matches) x = -track.scrollLeft;
  }, { passive: true });
  idleTimer = setInterval(() => { if (active) idle(); }, 3000);
  el.addEventListener('keydown', e => {
    if (e.target !== el) return;   // the frame buttons keep Enter and the deck's arrow navigation
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); toggle(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); shift((e.key === 'ArrowRight' ? 1 : -1) * 240); }
  });
  const offKey = bus.on('key:tape', toggle);
  const ro = new ResizeObserver(() => measure()); ro.observe(track);
  document.fonts?.ready.then(measure);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && active) { last = performance.now(); if (!ok) load(); } });

  // PRO board only: start / stop with the layout mode (classic and the other layouts never fetch or animate)
  function sync() {
    const on = (root.dataset.pro === '1' && root.dataset.layout === 'standard') || mobq.matches;
    if (on === active) return;
    active = on;
    if (on) { last = performance.now(); paint(); load(); loadTip(); raf = requestAnimationFrame(frame); calTimer = setInterval(refresh, 15 * 60000); sesTimer = setInterval(tickPins, 1000); }
    else { clearTimeout(timer); clearInterval(calTimer); clearInterval(sesTimer); cancelAnimationFrame(raf); run.style.transform = ''; }
  }
  const offH12 = bus.on('clock:hour12', () => { if (active) updateSession(); });   // 0.7.24: corner-tag times follow the 12/24 toggle
  const offMode = bus.on('layoutmode', sync);
  mobq.addEventListener('change', () => { touching = false; holdUntil = 0; sync(); if (active) paint(); });
  mobq.addEventListener('change', () => { for (const k of ['a', 'b']) { const p = pins[k]; const host = mobq.matches ? p.s : p.c.parentNode; if (p.v.parentNode !== host) { if (mobq.matches) host.append(p.v); else host.insertBefore(p.v, p.c); } } if (active) updateSession(); });   // 0.7.24 web: move the corner-tag time between the phone and desktop spots
  return { el, sync, toggle, destroy() { offH12(); offMine(); offTick(); offKey(); offMode(); offSym(); document.removeEventListener('keydown', onEsc); ro.disconnect(); clearTimeout(timer); clearInterval(calTimer); clearInterval(sesTimer); clearInterval(idleTimer); cancelAnimationFrame(raf); } };
}
