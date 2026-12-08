import { h, bus, setChip, fmtPrice, fmtCompact, pathPoints, clamp } from '../util.js';
import { tickers, ohlc } from '../kraken.js';
import { getFinnhubKey } from '../config.js';
import * as btc from '../btc.js';

const RANGES = { '1H': [1, 60], '24H': [15, 96], '7D': [60, 168], '30D': [240, 180], '1Y': [1440, 365] };
export const meta = { title: 'Chart', serial: 'CHT-0001', chip: true };
const W = 500, H = 200, TOP = 14, BOT = 44;

export function mount(body, { cfg, panel, save }) {
  const ttl = panel.querySelector('.ttl'), st = panel.querySelector('.chip-st');
  const btns = Object.keys(RANGES).map(r => h('button', { class: 'kc sm', 'aria-pressed': String(cfg.chartRange === r), onclick: () => { cfg.chartRange = r; save(); btns.forEach(b => b.setAttribute('aria-pressed', String(b.textContent === r))); load(); } }, r));
  const styles = [['line', 'Line'], ['candles', 'Candles']].map(([k, lab]) => h('button', { class: 'kc sm cstyle', type: 'button', 'aria-pressed': String((cfg.chartStyle || 'line') === k), onclick: () => { cfg.chartStyle = k; save(); styles.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); draw(); }, 'data-k': k }, lab));
  panel.querySelector('.ph .sp').after(h('span', { class: 'range styles', role: 'group', 'aria-label': 'Chart style' }, styles), h('span', { class: 'range' }, btns));
  const grid = h('svg:g', { class: 'cg' }), area = h('svg:polygon', { class: 'carea' }), vol = h('svg:g', { class: 'cvol' }), line = h('svg:polyline', { class: 'cline' });
  const cx1 = h('svg:line', { class: 'cross' }), cx2 = h('svg:line', { class: 'cross' });
  const cand = h('svg:g', { class: 'ccand' });
  const svg = h('svg:svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' }, grid, area, vol, line, cand, cx1, cx2);
  const ylab = h('div', { class: 'ylab' }), xlab = h('div', { class: 'xlab' });
  const mhi = h('div', { class: 'mark' }), mlo = h('div', { class: 'mark lo' }), dot = h('div', { class: 'cdot' }), tip = h('div', { class: 'ctip' });
  const msg = h('div', { class: 'cmsg' }, 'Loading…');
  const wrap = h('div', { class: 'chart-wrap' }, svg, ylab, xlab, mhi, mlo, dot, tip, msg);
  const stat = (lab, i) => { const b = h('b', null, '—'); return [h('div', { class: 'stat' }, h('span', { class: 'tidx' }, '.0' + i), h('label', null, lab), b), b]; };
  const S = ['Last', 'Open', 'High', 'Low', 'Volume'].map((l, i) => stat(l, i + 1));
  // BTC dashboard strip (BTC only): on-chain + market context. Real fetched values or an explicit unavailable state.
  const cell = (k, lab) => { const b = h('b', null, '—'), s = h('small', null, ''); return [k, h('div', { class: 'bx-c', 'data-k': k }, h('label', null, lab), b, s), b, s]; };
  const BX = Object.fromEntries([['ma', '200W MA'], ['vs', 'vs 200W MA'], ['height', 'Block'], ['hash', 'Hash EH/s'], ['adj', 'Diff adj'], ['size', 'Chain size'], ['dom', 'Dominance'], ['fng', 'Fear/Greed'], ['etf', 'ETF flows']].map(([k, l]) => { const c = cell(k, l); return [k, { el: c[1], b: c[2], s: c[3] }]; }));
  const fgBar = h('span', { class: 'fgbar', 'aria-hidden': 'true' }, Array.from({ length: 10 }, () => h('i')));
  BX.fng.el.append(fgBar);
  BX.etf.b.textContent = 'N/A'; BX.etf.s.textContent = '7·14·30D · no API'; BX.etf.el.classList.add('na');
  BX.etf.el.title = 'Spot ETF net flows (7 / 14 / 30 days, in / out) have no free, keyless, CORS-enabled public API, so nothing is shown rather than an estimate.';
  const bx = h('div', { class: 'bx', hidden: true, 'aria-label': 'Bitcoin dashboard' }, Object.values(BX).map(c => c.el));
  body.append(wrap, h('div', { class: 'stats' }, S.map(s => s[0])), bx);
  let bdata = null, bseq = 0;
  const isBTC = () => /^(BTC|XBT)\/USD$/.test(pairOf() || '');
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm ago' : Math.round(m / 60) + 'h ago'; };
  function setCell(k, val, sub, title, bad) { const c = BX[k]; c.b.textContent = val; c.s.textContent = sub || ''; c.el.classList.toggle('na', !!bad); if (title) c.el.title = title; }
  function paintVs() {
    const ma = bdata?.ma?.v?.ma, last = tickers.get(pairOf())?.last;
    if (!ma || !last) return setCell('vs', '—', 'needs MA + live price', null, true);
    const d = (last / ma - 1) * 100;
    setCell('vs', (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(1) + '%', d >= 0 ? 'premium' : 'discount', null);
    BX.vs.el.dataset.dir = d >= 0 ? 'up' : 'dn';
  }
  function paintBtc() {
    const d = bdata || {}; const NA = (k, why) => setCell(k, 'N/A', why || 'unavailable', null, true);
    const st = (e, src) => (e?.stale ? 'stale · ' : '') + src + (e?.at ? ' · fetched ' + ago(e.at) : '');
    d.ma?.v ? setCell('ma', '$' + Math.round(d.ma.v.ma).toLocaleString('en-US'), '200 weeks', st(d.ma, 'Kraken weekly OHLC, 200 closes incl. current week')) : NA('ma');
    paintVs();
    d.height?.v ? setCell('height', d.height.v.toLocaleString('en-US'), 'tip', st(d.height, 'mempool.space')) : NA('height');
    d.hash?.v ? setCell('hash', btc.fmtHash(d.hash.v.hr), '1W avg', st(d.hash, 'mempool.space')) : NA('hash');
    d.adj?.v ? setCell('adj', (d.adj.v.pct >= 0 ? '+' : '−') + Math.abs(d.adj.v.pct).toFixed(2) + '%', d.adj.v.left + ' left', st(d.adj, 'mempool.space · estimate')) : NA('adj');
    d.size?.v ? setCell('size', btc.fmtSize(d.size.v.mb), 'full chain', st(d.size, 'blockchain.com charts')) : NA('size');
    d.dom?.v ? setCell('dom', d.dom.v.v.toFixed(1) + '%', 'of mkt cap', st(d.dom, 'CoinGecko /global')) : NA('dom');
    if (d.fng?.v) { setCell('fng', String(d.fng.v.v), d.fng.v.c.replace('Extreme', 'Ext.'), st(d.fng, 'alternative.me')); const n = Math.round(d.fng.v.v / 10); [...fgBar.children].forEach((x, i) => x.classList.toggle('on', i < n)); BX.fng.el.dataset.lvl = d.fng.v.v < 25 ? 'xf' : d.fng.v.v < 45 ? 'f' : d.fng.v.v <= 55 ? 'n' : d.fng.v.v <= 75 ? 'g' : 'xg'; }
    else NA('fng');
  }
  async function loadBtc() {
    const on = isBTC(); bx.hidden = !on; panel.classList.toggle('btc', on);
    if (!on) return; const my = ++bseq;
    const d = await btc.load(); if (my !== bseq || !isBTC()) return;
    bdata = d; paintBtc();
    clearTimeout(bRetry); if (Object.values(d).some(e => e.err)) bRetry = setTimeout(() => !document.hidden && loadBtc(), 60000);   // one quick retry for a failed source
  }
  let bRetry;
  let rows = [], sym, lo, hi, vmax, seq = 0, hover = -1;
  const sx = i => cfg.chartStyle === 'candles' ? (i + 0.5) * W / rows.length : i * W / Math.max(1, rows.length - 1);
  const sy = v => TOP + (hi - v) / (hi - lo || 1) * (H - TOP - BOT);
  function pct(el, x, y) { el.style.left = (x / W * 100) + '%'; el.style.top = (y / H * 100) + '%'; }
  function draw() {
    if (!rows.length) return;
    const closes = rows.map(r => r.c);
    lo = Math.min(...rows.map(r => r.l)); hi = Math.max(...rows.map(r => r.h)); vmax = Math.max(...rows.map(r => r.v)) || 1;
    const pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    const pts = closes.map((c, i) => `${sx(i).toFixed(1)},${sy(c).toFixed(1)}`).join(' ');
    const candles = cfg.chartStyle === 'candles';
    line.setAttribute('points', candles ? '' : pts); area.setAttribute('points', candles ? '' : `0,${H} ${pts} ${W},${H}`);
    if (candles) {
      const slot = W / rows.length, bw = Math.max(1, slot * 0.62);
      cand.replaceChildren(...rows.map((r, i) => {
        const x = (i + 0.5) * slot, up = r.c >= r.o;
        const yo = sy(r.o), yc = sy(r.c), top = Math.min(yo, yc), bh = Math.max(0.8, Math.abs(yo - yc));
        return h('svg:g', { class: up ? 'up' : 'dn' },
          h('svg:line', { class: 'wick', x1: x.toFixed(1), x2: x.toFixed(1), y1: sy(r.h).toFixed(1), y2: sy(r.l).toFixed(1) }),
          h('svg:rect', { class: 'body', x: (x - bw / 2).toFixed(1), y: top.toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1) }));
      }));
    } else cand.replaceChildren();
    const bw = Math.max(0.8, W / rows.length * 0.6);
    vol.replaceChildren(...rows.map((r, i) => h('svg:rect', { x: (sx(i) - bw / 2).toFixed(1), y: (H - r.v / vmax * 34).toFixed(1), width: bw.toFixed(1), height: (r.v / vmax * 34).toFixed(1) })));
    // grid + labels: 4 nice price levels
    const step = nice((hi - lo) / 4); const lines = [], labs = [];
    let lastY = -1e9; const yh = ylab.clientHeight || 1; const minGap = Math.max(14, parseFloat(getComputedStyle(ylab).fontSize) * 1.6) * (H / yh);
    for (let v = Math.ceil(lo / step) * step; v < hi; v += step) {
      const ypx = sy(v); if (Math.abs(ypx - lastY) < minGap) continue; lastY = ypx;
      lines.push(h('svg:line', { x1: 0, x2: W, y1: sy(v).toFixed(1), y2: sy(v).toFixed(1) }));
      const s = h('span', null, fmtAxis(v)); s.style.top = (sy(v) / H * 100) + '%'; labs.push(s);
    }
    const xl = [];
    for (let k = 0; k < 6; k++) {
      const i = Math.round(k * (rows.length - 1) / 5); const x = sx(i);
      lines.push(h('svg:line', { y1: 0, y2: H, x1: x.toFixed(1), x2: x.toFixed(1) }));
      const s = h('span', null, fmtT(rows[i].t, ['1H', '24H'].includes(cfg.chartRange) ? 'hm' : 'day')); s.style.left = clamp(x / W * 100, 3, 97) + '%'; xl.push(s);
    }
    grid.replaceChildren(...lines); ylab.replaceChildren(...labs); xlab.replaceChildren(...xl);
    const ih = closes.indexOf(Math.max(...closes)), il = closes.indexOf(Math.min(...closes));
    mhi.textContent = 'H ' + fmtPrice(rows[ih].h); pct(mhi, sx(ih), sy(rows[ih].h));
    mlo.textContent = 'L ' + fmtPrice(rows[il].l); pct(mlo, sx(il), sy(rows[il].l));
    cursor(hover >= 0 ? hover : rows.length - 1);
    const k = tickers.get(pairOf());
    S[0][1].textContent = fmtPrice(k?.last ?? closes.at(-1));   // always the live price, even while hovering an older candle
    S[1][1].textContent = fmtPrice(rows[0].o);
    S[2][1].textContent = fmtPrice(Math.max(...rows.map(r => r.h)));
    S[3][1].textContent = fmtPrice(Math.min(...rows.map(r => r.l)));
    S[4][1].textContent = fmtCompact(rows.reduce((a, r) => a + r.v, 0)) + ' ' + (sym || '');
  }
  function cursor(i) {
    const r = rows[i]; if (!r) return;
    const x = sx(i), y = sy(r.c);
    for (const [l, a] of [[cx1, ['x1', x, 'x2', x, 'y1', 0, 'y2', H]], [cx2, ['x1', 0, 'x2', W, 'y1', y, 'y2', y]]]) for (let j = 0; j < a.length; j += 2) l.setAttribute(a[j], a[j + 1]);
    pct(dot, x, y); pct(tip, x, y);
    tip.classList.toggle('flip', x > W * 0.7);
    tip.replaceChildren(h('b', null, fmtPrice(r.c)), h('em', null, fmtT(r.t, 'tip')));
  }
  wrap.addEventListener('pointermove', e => { if (!rows.length) return; const b = wrap.getBoundingClientRect(); hover = clamp(Math.round((e.clientX - b.left) / b.width * (rows.length - 1)), 0, rows.length - 1); cursor(hover); });
  wrap.addEventListener('pointerleave', () => { hover = -1; cursor(rows.length - 1); });
  function pairOf() { return (cfg.symbols.find(s => s.sym === cfg.selected) || cfg.symbols[0])?.pair; }
  async function load() {
    const pair = pairOf(); const my = ++seq;
    if (!pair) { msg.textContent = 'No symbols · press E'; return; }
    const sel = cfg.symbols.find(s => s.pair === pair);
    if (sel?.src === 'finnhub') {
      rows = []; line.setAttribute('points', ''); area.setAttribute('points', ''); cand.replaceChildren(); vol.replaceChildren();
      ttl.textContent = 'Chart · ' + sel.sym;
      msg.textContent = getFinnhubKey() ? `${sel.sym} · Finnhub free plan has no chart candles (price shows in Markets)` : `${sel.sym} · needs data key · add your free Finnhub key in build mode (E)`;
      setChip(st, 'off', 'No candles'); return;
    }
    sym = pair.split('/')[0].replace(/x$/, ''); ttl.textContent = 'Chart · ' + pair.replace('x/', ' x / ').replace('/', ' / ');
    const [iv, n] = RANGES[cfg.chartRange];
    setChip(st, 'connecting', 'OHLC');
    try {
      const r = await ohlc(pair, iv); if (my !== seq) return;
      rows = r.slice(-n); msg.textContent = rows.length ? '' : 'No data for this range';
      setChip(st, 'live', 'Kraken OHLC · ' + cfg.chartRange); draw();
    } catch (e) {
      if (my !== seq) return;
      setChip(st, navigator.onLine ? 'error' : 'offline', 'OHLC · ' + (navigator.onLine ? 'unavailable' : 'offline'));
      if (!rows.length) msg.textContent = 'Chart data unavailable · retrying';
      setTimeout(() => my === seq && load(), 30000);
    }
  }
  const offSel = bus.on('select', () => { lastPx = null; load(); loadBtc(); });
  const bIv = setInterval(() => !document.hidden && loadBtc(), 5 * 60000);
  let tickDirty = false;
  // LAST follows the live ticker immediately on every tick (Nik, Dec 8); the chart line redraws at most once a second.
  let lastPx = null;
  const offTick = bus.on('tick', ({ pair, t }) => {
    if (pair !== pairOf()) return;
    const b = S[0][1]; if (lastPx != null && t.last !== lastPx) { b.dataset.dir = t.last > lastPx ? 'up' : 'dn'; b.classList.remove('blip'); void b.offsetWidth; b.classList.add('blip'); }
    lastPx = t.last; b.textContent = fmtPrice(t.last);
    if (bdata) paintVs();
    if (rows.length) { const r = rows.at(-1); r.c = t.last; r.h = Math.max(r.h, t.last); r.l = Math.min(r.l, t.last); tickDirty = true; }
  });
  const iv = setInterval(() => { if (tickDirty) { tickDirty = false; draw(); } }, 1000);
  const re = setInterval(() => !document.hidden && load(), 5 * 60000);
  load(); loadBtc();
  return { unmount() { offSel(); offTick(); clearInterval(iv); clearInterval(re); clearInterval(bIv); clearTimeout(bRetry); } };
}
function nice(x) { const p = 10 ** Math.floor(Math.log10(x || 1)); const f = x / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
function fmtAxis(v) { return v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 10 ? v.toFixed(1) : v.toFixed(3); }
function fmtT(t, mode) {
  const d = new Date(t); const p = n => String(n).padStart(2, '0');
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`, md = `${p(d.getMonth() + 1)}/${p(d.getDate())}`;
  return mode === 'tip' ? `${md} ${hm}` : mode === 'day' ? md : hm;
}
