import { h, bus, setChip, fmtPrice, fmtCompact, clamp } from '../util.js';
import { tickers, ohlc } from '../kraken.js';
import { getFinnhubKey } from '../config.js';
import { loadChain } from '../btc.js';
import { EPOCH, etaOf } from '../halving.js';

const RANGES = { '1H': [1, 60], '24H': [15, 96], '7D': [60, 168], '30D': [240, 180], '1Y': [1440, 365], '5Y': [10080, 260], 'ALL': [10080, 0] };   // 5Y and ALL are weekly candles (Kraken serves ~690 weeks, back to Oct 2013); ALL = every candle Kraken has
export const meta = { title: 'Chart', serial: 'CHT-0001', chip: true };
// 0.3.7 preview: quick sketches (horizontal line · rectangle · freehand pen) live only in memory for this page load: never saved, never exported.
// Shapes are anchored to time + price, so they follow the chart when it is panned or the range changes. Cleared on reload, on symbol change, or with the clear key.
const sketches = [];
const W = 500, H = 200, TOP = 14, MIN_N = 12;
// volume toggle revision (Nik, Dec 15): with volume off the price area takes the volume band too (bottom gap 6 instead of 44)
let BOT = 44;

export function mount(body, { cfg, panel, save, toast }) {
  const ttl = panel.querySelector('.ttl'), st = panel.querySelector('.chip-st');
  const btns = Object.keys(RANGES).map(r => h('button', { class: 'kc sm', 'aria-pressed': String(cfg.chartRange === r), onclick: () => { cfg.chartRange = r; zoomN = null; yScale = 1; save(); btns.forEach(b => b.setAttribute('aria-pressed', String(b.textContent === r))); load(); } }, r));
  panel.querySelector('.ph .sp').after(h('span', { class: 'range' }, btns));
  const cycG = h('svg:g', { class: 'cyc-g', 'aria-hidden': 'true' }), grid = h('svg:g', { class: 'cg' }), vol = h('svg:g', { class: 'cvol' });
  const cx1 = h('svg:line', { class: 'cross' }), cx2 = h('svg:line', { class: 'cross' }), hv = h('svg:line', { class: 'hcross' }), hx = h('svg:line', { class: 'hcross' });
  const cand = h('svg:g', { class: 'ccand' }), sk = h('svg:g', { class: 'sketch', 'clip-path': 'url(#skclip)' });
  const svg = h('svg:svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' }, cycG, grid, vol, cand, sk, cx1, cx2, hv, hx, h('svg:clipPath', { id: 'skclip' }, h('svg:rect', { x: 0, y: 0, width: W, height: H })));
  const ylab = h('div', { class: 'ylab plad-usd' }), xlab = h('div', { class: 'xlab' }), slab = h('div', { class: 'slab plad-sats' });
  const UNIT_KEY = 'omakardeck.chart.unit.v1';
  let unit = 'usd'; try { const u = localStorage.getItem(UNIT_KEY); if (u === 'sats' || u === 'usd') unit = u; } catch {}
  const ticksL = h('div', { class: 'plad-tk l', 'aria-hidden': 'true' }), ticksR = h('div', { class: 'plad-tk r', 'aria-hidden': 'true' });
  const capUp = h('div', { class: 'plad-cap up', 'aria-hidden': 'true' }, ...Array.from({ length: 8 }, () => h('i')));
  const capDn = h('div', { class: 'plad-cap dn', 'aria-hidden': 'true' }, ...Array.from({ length: 8 }, () => h('i')));
  const elUp = h('i', { class: 'plad-el up', 'aria-hidden': 'true' }), elDn = h('i', { class: 'plad-el dn', 'aria-hidden': 'true' });
  const trUp = h('i', { class: 'plad-tr up', 'aria-hidden': 'true' }), trDn = h('i', { class: 'plad-tr dn', 'aria-hidden': 'true' });
  const railPx = h('div', { class: 'plad-rail' }, ticksL, ticksR, h('i', { class: 'plad-dat', 'aria-hidden': 'true' }), h('i', { class: 'plad-scan', 'aria-hidden': 'true' }), capUp, capDn, trUp, trDn, elUp, elDn);
  const ptag = h('button', { class: 'ptag', type: 'button', 'aria-label': 'Live price · click to switch USD / SATS', 'data-unit': unit });
  const mom = h('span', { class: 'plad-mom', 'aria-hidden': 'true' }, ...Array.from({ length: 5 }, () => h('i')));
  const plad = h('div', { class: 'plad', 'data-unit': unit }, h('span', { class: 'plad-hd usd' }, 'USD'), mom, h('span', { class: 'plad-hd sats' }, 'SATS'), ylab, railPx, slab, ptag);
  const mhi = h('div', { class: 'mark hi' }), mlo = h('div', { class: 'mark lo' }), dot = h('div', { class: 'cdot ptr' }), plink = h('div', { class: 'plink' }), tip = h('div', { class: 'ctip' });
  const msg = h('div', { class: 'cmsg' }, 'Loading…');
  // sketch tool bar (square keys, top-left of the plot) + full screen
const ic = (...d) => h('svg:svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt' }, d.map(x => h('svg:path', { d: x })));
  const tools = { h: ['Horizontal line', ic('M1 7H13', 'M1 4.5V9.5', 'M13 4.5V9.5')], r: ['Rectangle', ic('M2.5 3.5H11.5V10.5H2.5Z')], p: ['Freehand pen', ic('M1.5 11L4.5 5L7.5 9L10 3.5L12.5 8')] };
  let tool = null;
  const toolBtns = Object.entries(tools).map(([k, [lab, icon]]) => h('button', { class: 'sk-b', type: 'button', 'data-tool': k, 'aria-pressed': 'false', 'aria-label': lab, title: lab + ' (H / R / P in full screen)', onclick: () => pickTool(k) }, icon));
  const clearBtn = h('button', { class: 'sk-b', type: 'button', 'aria-label': 'Clear sketches', title: 'Clear sketches (C in full screen)', onclick: () => clearSketch() }, ic('M3 3L11 11', 'M11 3L3 11'));
  const icExpand = ['M5.6 5.6L1.5 1.5', 'M1.5 5V1.5H5', 'M8.4 5.6L12.5 1.5', 'M9 1.5H12.5V5', 'M5.6 8.4L1.5 12.5', 'M1.5 9V12.5H5', 'M8.4 8.4L12.5 12.5', 'M9 12.5H12.5V9'], icClose = ['M3 3L11 11', 'M11 3L3 11'];
  const fsBtn = h('button', { class: 'ch-fs', type: 'button', 'aria-label': 'Full screen chart', title: 'Full screen chart', onclick: () => setFs(!fs) }, ic(...icExpand));
  // 0.7.17 chart reset: square button beside the full-screen button; shown only once the chart has been zoomed, panned or stretched
  const icReset = ['M3 4.5H9.5L11.5 6.5V11.5H3V4.5', 'M5.6 2L3 4.5L5.6 7'];
  const rsBtn = h('button', { class: 'ch-fs ch-reset', type: 'button', 'aria-label': 'Reset chart view', title: 'Reset chart view (Home)', hidden: true, onclick: () => { resetView(); if (document.documentElement.dataset.layout !== 'mobile') fsBtn.focus(); } }, ic(...icReset));
  function resetView() { zoomN = null; yScale = 1; panX = 0; panY = 0; win(); draw(); catchRoll(); }
  function syncReset() {
    const moved = (zoomN != null && Math.abs(visNf() - clampN(baseN())) > 1e-6) || Math.abs(yScale - 1) > 1e-6 || Math.abs(panX) > 1e-6 || Math.abs(panY) > 1e-6;
    const show = moved && rows.length > 0;
    if (rsBtn.hidden === !show) return;
    if (!show && document.activeElement === rsBtn) fsBtn.focus();
    rsBtn.hidden = !show;
  }
  const axY = h('div', { class: 'ax-y', 'aria-hidden': 'true', title: 'Drag or scroll up / down: stretch the price scale · double-click: reset' }), axX = h('div', { class: 'ax-x', 'aria-hidden': 'true', title: 'Drag left / right: stretch the time scale · double-click: reset' });
  // volume toggle preview (Nik, Dec 15): short hint under the centered tools, full screen only
  const skRow = h('div', { class: 'sk-row' }, h('span', { class: 'sk-lab' }, 'Sketch'), toolBtns, clearBtn);
  const bar = h('div', { class: 'sk-bar', role: 'group', 'aria-label': 'Sketch tools' }, skRow,
    h('span', { class: 'sk-hint', title: 'Wheel: zoom · Drag or arrows: pan · Drag the axes: stretch · H R P: draw · C: clear · G: grid · B: BTC cycles · V: volume · Home: reset · Esc: exit' }, 'Wheel zoom · Drag pan · H R P draw · G grid · B cycles · V volume · Esc exit'));
  // 0.7.18 preview (Nik, Dec 15): full-screen layer toggles on the left: GRID (clean slate) and BTC CYCLES (weekly bull / bear overlay, log scale). Memory only, off by default.
  const cycLay = h('div', { class: 'cyc-lay', 'aria-hidden': 'true' });
  const lbtn = (lab, icon, title, fn, on) => h('button', { class: 'fl-b', type: 'button', 'aria-pressed': String(!!on), title, onclick: fn }, icon, h('span', null, lab));
  const gridBtn = lbtn('Grid', ic('M1.5 1.5H12.5V12.5H1.5Z', 'M1.5 5.2H12.5', 'M1.5 8.8H12.5', 'M5.2 1.5V12.5', 'M8.8 1.5V12.5'), 'Background grid on / off (G)', () => setGrid(!gridOff));
  const cycBtn = lbtn('BTC cycles', ic('M1.5 1.5V12.5', 'M5.5 1.5V12.5', 'M9 1.5V12.5', 'M1.5 11L5.5 3L9 9.5L12.5 2.5'), 'Bitcoin bull and bear cycles: weekly, full history, log scale (B)', () => setCyc(!cycOn));
  const cycKey = h('div', { class: 'fl-key', hidden: true });
  // volume toggle preview (Nik, Dec 15): VOLUME layer toggle, on by default, remembered like the chart range / style (cfg.chartVolume)
  const volIcon = () => ic('M2 12.5V8', 'M5 12.5V4', 'M8 12.5V6.5', 'M11 12.5V2.5', 'M1 12.5H13');
  const volBtn = lbtn('Volume', volIcon(), 'Volume bars on / off (V)', () => setVol(!volOff));
  const rail = h('div', { class: 'fl-rail', role: 'group', 'aria-label': 'Chart layers' }, h('span', { class: 'fl-lab' }, 'Layers'), gridBtn, cycBtn, volBtn, cycKey);
  // board chart: small square volume toggle just left of the full-screen button (left of the reset button when it shows)
  const vbBtn = h('button', { class: 'ch-fs ch-vol', type: 'button', 'aria-label': 'Volume bars', 'aria-pressed': 'true', title: 'Volume bars on / off', onclick: () => setVol(!volOff) }, volIcon());
  const fx = h('canvas', { class: 'ch-fx', 'aria-hidden': 'true' });
  const wrap = h('div', { class: 'chart-wrap' }, svg, cycLay, plad, xlab, mhi, mlo, plink, dot, tip, msg, bar, axY, axX, fsBtn, rsBtn, vbBtn, rail, fx);
  const stat = (lab, i, cls, sub) => { const b = h('b', null, '—'); return [h('div', { class: 'stat' + (cls ? ' ' + cls : '') }, h('span', { class: 'tidx' }, '.0' + i), h('label', null, lab), b, sub), b, sub]; };
  const lastSub = h('small', { class: 'st-sub' }, '');
  const S = [['Open', 'st-open'], ['High', 'st-high'], ['Low', 'st-low'], ['Volume', 'st-vol'], ['Last', 'st-last']].map(([l, c], i) => stat(l, i + 1, c, c === 'st-last' ? lastSub : null));
  body.append(wrap, h('div', { class: 'stats' }, S.map(s => s[0])));   // 0.6.6 (Nik): the BTC stats row under the chart is gone; its cells moved to the tape, the freed height goes to the chart
  const lastB = S[4][1];
  let gridOff = true, volOff = cfg.chartVolume === false, cycOn = false, cycSave = null, cycM = null, nextHalv = null, xr = 1, logY = false, ladLv = [];
  let rows = [], all = [], loadedPair = '', sym, lo, hi, vmax, seq = 0, hp = null, panX = 0, panY = 0, fs = false, cur = null, drag = null, zoomN = null, yScale = 1, rq = 0;
  // window of `all` that is on screen: the selected range, shifted back in time by panX candles (full screen only)
  const baseN = () => (cycOn ? 0 : RANGES[cfg.chartRange][1]) || all.length || 1;
  const capN = () => Math.max(1, all.length), clampN = v => Math.min(capN(), Math.max(Math.min(MIN_N, capN()), v));
  const visNf = () => clampN(zoomN ?? baseN());
  const rangeN = () => Math.round(visNf());
  // 0.7.16: smooth redraw (one per frame) for wheel zoom, drag pan and axis stretch
  const sched = () => { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; win(); draw(); }); };
  // zoom the time window by factor f (>1 shows more candles), keeping the candle under the cursor fraction fr (0..1) in place
  function zoomAt(f, fr) { if (!all.length) return; const n = visNf(), n2 = clampN(n * f), end = all.length - panX, idx = end - n + fr * n, end2 = idx + (1 - fr) * n2; zoomN = n2; panX = all.length - end2; sched(); }
  function win() { const n = rangeN(); panX = clamp(panX, 0, Math.max(0, all.length - n)); const end = all.length - Math.round(panX); rows = all.slice(Math.max(0, end - n), end); }
  const sx = i => (i + 0.5) * W * xr / rows.length;   // xr < 1 only with BTC cycles on: leaves room on the right for the next halving
  const tv = v => logY ? Math.log10(Math.max(v, 1e-9)) : v, sy = v => TOP + (hi - tv(v)) / (hi - lo || 1) * (H - TOP - BOT);   // logY (BTC cycles only): lo / hi are log10 prices
  function pct(el, x, y) { el.style.left = (x / W * 100) + '%'; el.style.top = (y / H * 100) + '%'; }
  const wbLeft = () => wrap.getBoundingClientRect().left;
  // 0.7.9 preview (Nik, Dec 15): how long ago the high / low happened, on a very thin line that continues the level line (HIGH runs right, LOW runs left).
  // The age comes from the candle timestamps already in the series. If the box sits on the same side as the line, the text starts after the box; if there is no room, the line flips to the other side.
  function age(el, i, want) {
    el.querySelector('.mk-age')?.remove();
    const ln = el.querySelector('.mk-ln'), tx = el.querySelector('.mk-tx'); if (!ln || !tx) return;
    const t = h('span', { class: 'mk-at' }, ageText(rows[i].t, i === rows.length - 1 && panX === 0));
    const a = h('i', { class: 'mk-age' }, h('u'), t); el.append(a);
    const wr = wrap.getBoundingClientRect(), e0 = el.getBoundingClientRect(), lr = ln.getBoundingClientRect(), br = tx.getBoundingClientRect();
    const tw = t.getBoundingClientRect().width, gap = lr.width * 0.28, side = el.dataset.side;
    const plan = d => {
      const same = d === side, x0 = d === 'r' ? lr.right : lr.left;
      const tStart = d === 'r' ? (same ? br.right : lr.right) + gap : (same ? br.left : lr.left) - gap - tw;
      const end = d === 'r' ? tStart + tw + gap : tStart - gap;
      const room = d === 'r' ? wr.right - end - 2 : end - wr.left - 2;
      return { d, x0, tStart, end, room };
    };
    let p = plan(want); if (p.room < 0) { const q = plan(want === 'r' ? 'l' : 'r'); if (q.room >= 0) p = q; else { a.remove(); return; } }
    // revision (Nik, Dec 15): the thin line runs a little longer past the age text; the extra length shrinks if the chart edge is close
    const u = lr.width / 2.6 || 8, edge = 3;   // u = level-line height unit (var --yf)
    const extra = p.d === 'r' ? Math.max(0, Math.min(u * 2.4, wr.right - edge - p.end)) : Math.max(0, Math.min(u * 2.4, p.end - wr.left - edge));
    p.end += p.d === 'r' ? extra : -extra;
    const dpr = window.devicePixelRatio || 1, snap = v => Math.round(v * dpr) / dpr;   // snap to device pixels so the 1px stroke stays crisp
    const lo = snap(Math.min(p.x0, p.end)), len = snap(Math.abs(p.end - p.x0));
    const half = 0.5 / dpr, yTop = snap(lr.top + lr.height / 2 - half) - e0.top;   // centre the stroke on the level line, on a whole device pixel
    a.style.cssText = 'left:' + (lo - e0.left) + 'px;width:' + len + 'px';
    a.querySelector('u').style.top = yTop + 'px';
    t.style.left = (p.tStart - lo) + 'px';
    a.dataset.d = p.d;
  }
  function draw() {
    if (!rows.length) return;
    BOT = volOff ? 6 : 44;
    const closes = rows.map(r => r.c);
    lo = Math.min(...rows.map(r => r.l)); hi = Math.max(...rows.map(r => r.h)); vmax = Math.max(...rows.map(r => r.v)) || 1;
    if (cycOn) { const fut = nextHalv && rows.at(-1) === all.at(-1) ? Math.max(0, (nextHalv.t - rows.at(-1).t) / WK) + 16 : 0; xr = rows.length > 1 ? (rows.length - 1) / (rows.length - 1 + fut) : 1; } else xr = 1;
    logY = cycOn; if (logY) { lo = Math.log10(Math.max(lo, 1e-9)); hi = Math.log10(Math.max(hi, 1e-9)); }
    const pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    { const mid = (lo + hi) / 2, sp0 = (hi - lo) * yScale; lo = mid - sp0 / 2; hi = mid + sp0 / 2; const sp = hi - lo; lo += panY * sp; hi += panY * sp; }   // price-axis stretch, then vertical pan
    {
      const slot = W * xr / rows.length, bw = Math.max(1, slot * 0.62);
      cand.replaceChildren(...rows.map((r, i) => {
        const x = (i + 0.5) * slot, up = r.c >= r.o;
        const yo = sy(r.o), yc = sy(r.c), top = Math.min(yo, yc), bh = Math.max(0.8, Math.abs(yo - yc));
        return h('svg:g', { class: up ? 'up' : 'dn' },
          h('svg:line', { class: 'wick', x1: x.toFixed(1), x2: x.toFixed(1), y1: sy(r.h).toFixed(1), y2: sy(r.l).toFixed(1) }),
          h('svg:rect', { class: 'body', x: (x - bw / 2).toFixed(1), y: top.toFixed(1), width: bw.toFixed(1), height: bh.toFixed(1) }));
      }));
    }
    const bw = Math.max(0.8, W * xr / rows.length * 0.6);
    if (volOff) vol.replaceChildren(); else vol.replaceChildren(...rows.map((r, i) => h('svg:rect', { x: (sx(i) - bw / 2).toFixed(1), y: (H - r.v / vmax * 34).toFixed(1), width: bw.toFixed(1), height: (r.v / vmax * 34).toFixed(1) })));

    const levels = [];
    if (!fs) {
    // grid + labels: 4 nice price levels
    const step = nice((hi - lo) / 8); const lines = [], labs = [];
    let lastY = -1e9; const yh = ylab.clientHeight || 1; const minGap = Math.max(12, parseFloat(getComputedStyle(ylab).fontSize) * 1.4) * (H / yh);
    for (let v = Math.ceil(lo / step) * step; v < hi; v += step) {
      const ypx = sy(v); if (Math.abs(ypx - lastY) < minGap) continue; lastY = ypx;
      lines.push(h('svg:line', { x1: 0, x2: W, y1: sy(v).toFixed(1), y2: sy(v).toFixed(1) }));
      const s = h('span', null, fmtAxis(v)); s.style.top = (sy(v) / H * 100) + '%'; labs.push(s);
      levels.push({ v: logY ? 10 ** v : v, y: sy(v) });
    }
    const xl = [];
    for (let k = 0; k < 6; k++) {
      const i = Math.round(k * (rows.length - 1) / 5); const x = sx(i);
      lines.push(h('svg:line', { y1: 0, y2: H, x1: x.toFixed(1), x2: x.toFixed(1) }));
      const s = h('span', null, fmtT(rows[i].t, ['1H', '24H'].includes(cfg.chartRange) ? 'hm' : ['5Y', 'ALL'].includes(cfg.chartRange) ? 'my' : 'day')); s.style.left = clamp(x / W * 100, 3, 97) + '%'; xl.push(s);
    }
    grid.replaceChildren(...(fs && gridOff ? [] : lines)); ylab.replaceChildren(...labs); xlab.replaceChildren(...xl);
    } else {
    // full screen: a proper price scale (levels follow the zoom, minor lines between) and a calendar timeline
    const yh = ylab.clientHeight || 1, target = clamp(Math.floor(yh / 22), 8, 36), raw = (hi - lo) / target || 1;
    const pw = 10 ** Math.floor(Math.log10(raw)), mm = raw / pw, mant = [1, 2, 2.5, 5, 10].find(m => m >= mm - 1e-9) || 10, step = mant * pw, sub = mant === 2 ? 4 : 5, ms = step / sub;
    let dec = 0; while (dec < 8 && Math.abs(step * 10 ** dec - Math.round(step * 10 ** dec)) > 1e-7 * Math.max(1, step * 10 ** dec)) dec++;
    const fmtL = v => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const lp = (cycOn ? null : tickers.get(pairOf())?.last) ?? closes.at(-1), tagH = ptag.offsetHeight || 22, lvY = sy(lp) / H * yh;
    const lines = [], labs = [], xl = [];
    if (logY) logLevels(lines, labs, yh, lvY, tagH, levels); else for (let k = Math.ceil(lo / ms - 1e-9); k * ms < hi && lines.length < 400; k++) {
      const v = k * ms, major = k % sub === 0, y = sy(v);
      lines.push(h('svg:line', { class: major ? 'mj' : 'mn', x1: 0, x2: W, y1: y.toFixed(1), y2: y.toFixed(1) }));
      if (major && Math.abs(y / H * yh - lvY) > tagH / 2 + 8) { const t = h('span', null, fmtL(k * ms)); t.style.top = (y / H * 100) + '%'; labs.push(t); levels.push({ v, y }); }
    }
    const tk = timeTicks(rows[0].t, xr < 1 ? xT(W) : rows.at(-1).t, clamp(Math.floor((xlab.clientWidth || 800) / 92), 3, 16));
    for (const t of tk) { const x = tX(t.t); if (!(x >= 0 && x <= W)) continue; lines.push(h('svg:line', { class: t.major ? 'mj' : '', y1: 0, y2: H, x1: x.toFixed(1), x2: x.toFixed(1) })); const t2 = h('span', { class: t.major ? 'mj' : '' }, t.text); t2.style.left = clamp(x / W * 100, 3, 97) + '%'; xl.push(t2); }
    grid.replaceChildren(...(fs && gridOff ? [] : lines)); ylab.replaceChildren(...labs); xlab.replaceChildren(...xl);
    }
    ladLv = levels;
    // high / low of the visible time range: a short level line at the wick, label beside it (HIGH above, LOW below)
    let ih = 0, il = 0; rows.forEach((r, i) => { if (r.h > rows[ih].h) ih = i; if (r.l < rows[il].l) il = i; });
    const mk = (el, i, v, lab, txt) => {
      const x = sx(i), y = sy(v), side = x > W * 0.62 ? 'l' : 'r';
      el.replaceChildren(h('i', { class: 'mk-ln' }), h('span', { class: 'mk-tx' }, h('b', null, lab), ' ' + txt));
      el.dataset.side = side; pct(el, x, y);
      const bar = wrap.querySelector('.sk-bar'); el.style.removeProperty('--mkx'); el.style.removeProperty('--mkl');
      if (bar) {
        const bb = bar.getBoundingClientRect(), tb = el.querySelector('.mk-tx').getBoundingClientRect();
        if (tb.left < bb.right && tb.right > bb.left && tb.top < bb.bottom && tb.bottom > bb.top) { el.dataset.side = 'r'; const dx = bb.right - (wbLeft(el) + x / W * wrap.clientWidth) + 8; el.style.setProperty('--mkx', dx + 'px'); el.style.setProperty('--mkl', dx + 'px'); }
      }
    };
    mhi.style.display = mlo.style.display = cycOn ? 'none' : '';   // BTC cycles marks its own tops and bottoms
    if (!cycOn) {
    mk(mhi, ih, rows[ih].h, 'HIGH', fmtPrice(rows[ih].h));
    mk(mlo, il, rows[il].l, 'LOW', fmtPrice(rows[il].l));
    clampMarks();
    age(mhi, ih, 'r'); age(mlo, il, 'l');
    clampMarks();
    }
    live(); paintLadder(ladLv); if (waveOn) paintCandleWave(performance.now()); hov();
    drawSketch(); syncReset(); syncVol(); drawCyc();
    sizeFx(true); if (xfOn || surgeKind || weldOn) paintFrame(performance.now());
    const k = tickers.get(pairOf());
    paintLast(k?.last ?? closes.at(-1));   // always the live price, even while hovering an older candle
    S[0][1].textContent = fmtPrice(rows[0].o);
    S[1][1].textContent = fmtPrice(Math.max(...rows.map(r => r.h)));
    S[2][1].textContent = fmtPrice(Math.min(...rows.map(r => r.l)));
    S[3][1].textContent = fmtCompact(rows.reduce((a, r) => a + r.v, 0)) + ' ' + (sym || '');
  }
  // 0.7.5 (Nik): the live price lives on the right price axis (a solid tag that rides up and down with the live price, clamped to the edge with an arrow when it is off screen);
  // the mouse gets its own label that follows the pointer and reads the price under it. The live tag never moves with the mouse.
  let ptP = null, ptPair = null, ptTimer = 0;
  function live() {
    const k = cycOn ? null : tickers.get(pairOf()), p = k?.last ?? all.at(-1)?.c; if (p == null || !rows.length) return;
    const y = sy(p), off = y < 0 ? 'up' : y > H ? 'dn' : '', cur = rows.at(-1) === all.at(-1), x = sx(rows.length - 1);
    const t = unit === 'sats' ? fmtSatsLive(satsAt(p)) : fmtPrice(p);
    if (ptag.dataset.v !== t) {
      // 0.7.9 (Nik): a real move (same pair, price changed) blinks the corner arrow + half the frame and tints only the digits that changed
      const prev = ptag.dataset.v || '', pair = pairOf(), dir = ptP != null && ptPair === pair && prev && p !== ptP ? (p > ptP ? 'up' : 'dn') : '';
      ptag.dataset.v = t;
      const face = ' dseg';
      const lv = h('span', { class: 'pt-l' + face }, ...[...t].map((c, i) => { const j = i - (t.length - prev.length); return h('span', { class: dir && /[\d.]/.test(c) && prev[j] !== c ? 'pt-c ' + dir : 'pt-c' }, c); }));
      ptag.replaceChildren(h('i', { class: 'pt-w l', 'aria-hidden': 'true' }), h('i', { class: 'pt-w r', 'aria-hidden': 'true' }), h('i', { class: 'pt-n usd', 'aria-hidden': 'true' }), h('i', { class: 'pt-n sats', 'aria-hidden': 'true' }), h('span', { class: 'pt-d' + face }, lv));
      if (dir) { ptag.removeAttribute('data-tick'); void ptag.offsetWidth; ptag.dataset.tick = dir; clearTimeout(ptTimer); ptTimer = setTimeout(() => ptag.removeAttribute('data-tick'), 1100); firePulse(dir); }
    }
    if (ptP != null && ptPair === pairOf() && p !== ptP) bumpHeat(p, p > ptP ? 'up' : 'dn');
    else if (heatI < 0) bumpHeat(p, '');
    ptP = p; ptPair = pairOf();
    ptag.dataset.dir = off;
    ptag.style.top = (clamp(y, 0, H) / H * 100) + '%'; ptag.dataset.off = off;
    for (const [l, a] of [[cx1, ['x1', x, 'x2', x, 'y1', 0, 'y2', H]], [cx2, ['x1', 0, 'x2', W, 'y1', y, 'y2', y]]]) for (let j = 0; j < a.length; j += 2) l.setAttribute(a[j], a[j + 1]);
    cx1.style.display = cur ? '' : 'none'; cx2.style.display = off ? 'none' : '';
    const show = cur && !off;
    dot.style.display = 'none'; plink.style.display = show ? '' : 'none';
    const slot = W / rows.length, half = slot * 0.31 + 3;
    pct(dot, Math.min(W, x + half), y);
    const wr = wrap.getBoundingClientRect(), gapPx = Math.max(0, ptag.getBoundingClientRect().left - wr.right);
    plink.style.left = '100%'; plink.style.top = (y / H * 100) + '%';
    plink.style.width = gapPx + 'px';
    if (ladLv.length) paintLadder(ladLv);
  }
  function hov() {
    if (!hp || !rows.length) { hv.style.display = hx.style.display = tip.style.display = 'none'; return; }
    const n = rows.length, i = clamp(Math.floor(hp.x / xr / W * n), 0, n - 1), x = sx(i);
    for (const [l, a] of [[hv, ['x1', x, 'x2', x, 'y1', 0, 'y2', H]], [hx, ['x1', 0, 'x2', W, 'y1', hp.y, 'y2', hp.y]]]) for (let j = 0; j < a.length; j += 2) l.setAttribute(a[j], a[j + 1]);
    hv.style.display = hx.style.display = tip.style.display = '';
    pct(tip, hp.x, hp.y); tip.classList.toggle('flip', hp.x > W * 0.7); tip.classList.toggle('low', hp.y < H * 0.18);
    tip.replaceChildren(h('b', null, fmtPrice(yP(hp.y))), h('em', null, cycOn || ['5Y', 'ALL'].includes(cfg.chartRange) ? 'wk ' + fmtT(rows[i].t, 'full') : fmtT(rows[i].t, 'tip')));
  }
  wrap.addEventListener('pointermove', e => { if (!rows.length) return; if (mobChart() && e.pointerType !== 'mouse' && wrap.classList.contains('panning')) { hp = null; hov(); return; } if (e.target.closest?.('.ax-y, .ax-x, .ch-fs, .sk-bar, .fl-rail, .ptag, .plad')) { hp = null; hov(); return; } const r = wrap.getBoundingClientRect(); hp = { x: clamp((e.clientX - r.left) / r.width * W, 0, W), y: clamp((e.clientY - r.top) / r.height * H, 0, H) }; hov(); });
  wrap.addEventListener('pointerleave', () => { hp = null; hov(); });
  // ----- sketches (memory only) -----
  const tX = t => { const t0 = rows[0].t, t1 = rows.at(-1).t; return sx(t1 > t0 ? (t - t0) / (t1 - t0) * (rows.length - 1) : 0); };
  const xT = x => { const n = rows.length, t0 = rows[0].t, t1 = rows.at(-1).t, f = x / xr * n / W - 0.5; return n > 1 ? t0 + f / (n - 1) * (t1 - t0) : t0; };
  const pY = p => sy(p), yP = y => { const u = hi - (y - TOP) / (H - TOP - BOT) * (hi - lo); return logY ? 10 ** u : u; };
  function drawSketch() {
    if (!rows.length) { sk.replaceChildren(); return; }
    const f = v => v.toFixed(1);
    sk.replaceChildren(...[...sketches, ...(cur ? [cur] : [])].map(o => {
      if (o.k === 'h') return h('svg:line', { x1: 0, x2: W, y1: f(pY(o.p)), y2: f(pY(o.p)) });
      if (o.k === 'r') { const xa = tX(o.t1), xb = tX(o.t2), ya = pY(o.p1), yb = pY(o.p2); return h('svg:rect', { x: f(Math.min(xa, xb)), y: f(Math.min(ya, yb)), width: f(Math.abs(xa - xb)), height: f(Math.abs(ya - yb)) }); }
      return h('svg:polyline', { points: o.pts.map(([t, p]) => `${f(tX(t))},${f(pY(p))}`).join(' ') });
    }));
  }
  function pickTool(k) {
    tool = tool === k ? null : k; wrap.dataset.tool = tool || '';
    for (const b of toolBtns) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
  }
  function clearSketch() { sketches.length = 0; cur = null; drawSketch(); toast?.('Sketches cleared'); }
  function setFs(on) {
    if (!on && cycOn) setCyc(false, true);
    fs = on; panel.classList.toggle('fs', on); fsBtn.replaceChildren(ic(...(on ? icClose : icExpand)));
    fsBtn.setAttribute('aria-label', on ? 'Close full screen' : 'Full screen chart'); fsBtn.title = on ? 'Close full screen (Esc)' : 'Full screen chart';
    if (on) window.addEventListener('keydown', onKey, true); else { window.removeEventListener('keydown', onKey, true); drag = null; wrap.classList.remove('panning', 'stretching'); }
    win(); draw(); requestAnimationFrame(() => { draw(); requestAnimationFrame(draw); });
    fsBtn.focus();
  }
  function onKey(e) {
    if (!fs || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
    const k = e.key, n = rangeN(), stepX = Math.max(1, Math.round(n * 0.1)); let hit = true;
    if (k === 'Escape') { setFs(false); e.preventDefault(); e.stopPropagation(); return; }
    else if (k === 'ArrowLeft') panX += stepX; else if (k === 'ArrowRight') panX -= stepX;
    else if (k === 'ArrowUp') panY += 0.1; else if (k === 'ArrowDown') panY -= 0.1;
    else if (k === 'Home') { panX = 0; panY = 0; zoomN = null; yScale = 1; } else if (k === '+' || k === '=') zoomAt(1 / 1.25, 0.5); else if (k === '-' || k === '_') zoomAt(1.25, 0.5);
    else if (k.toLowerCase() === 'h') pickTool('h'); else if (k.toLowerCase() === 'r') pickTool('r'); else if (k.toLowerCase() === 'p') pickTool('p');
    else if (k.toLowerCase() === 'c') clearSketch();
    else if (k.toLowerCase() === 'v') setVol(!volOff); else if (k.toLowerCase() === 'g') setGrid(!gridOff); else if (k.toLowerCase() === 'b') setCyc(!cycOn);
    else hit = false;
    if (hit) { e.preventDefault(); e.stopPropagation(); win(); draw(); catchRoll(); }
  }
  // 0.7.60: keep HIGH / LOW callouts inside the mobile plot, above the time labels and clear of the stats strip and ladder.
  const mobChart = () => document.documentElement.dataset.layout === 'mobile';
  function clampMarks() {
    if (!mobChart() || cycOn) return;
    const wr = wrap.getBoundingClientRect();
    if (wr.width < 8 || wr.height < 8) return;
    const inset = 5;
    for (const el of [mhi, mlo]) {
      el.classList.remove('mk-in');
      el.style.removeProperty('--mkdx'); el.style.removeProperty('--mkdy');
      const tx = el.querySelector('.mk-tx'); if (!tx) continue;
      const boxOf = () => {
        const bits = [tx, el.querySelector('.mk-age'), el.querySelector('.mk-at')].filter(Boolean);
        let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
        for (const n of bits) {
          const r = n.getBoundingClientRect();
          if (r.width < 0.5 && r.height < 0.5) continue;
          L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom);
        }
        return { L, T, R, B };
      };
      let box = boxOf();
      if (!isFinite(box.L)) continue;
      if (el.classList.contains('lo') && box.B > wr.bottom - inset) el.classList.add('mk-in');
      if (el.classList.contains('hi') && box.T < wr.top + inset) el.classList.add('mk-in');
      box = boxOf();
      let dx = 0, dy = 0;
      if (box.L < wr.left + inset) dx += wr.left + inset - box.L;
      if (box.R + dx > wr.right - inset) dx -= box.R + dx - (wr.right - inset);
      if (box.T < wr.top + inset) dy += wr.top + inset - box.T;
      if (box.B + dy > wr.bottom - inset) dy -= box.B + dy - (wr.bottom - inset);
      if (dx) el.style.setProperty('--mkdx', dx.toFixed(1) + 'px');
      if (dy) el.style.setProperty('--mkdy', dy.toFixed(1) + 'px');
    }
  }
  wrap.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.sk-bar, .ch-fs, .fl-rail, .ptag') || !rows.length) return;
    if (e.target.closest('.plad') && !(mobChart() && e.pointerType !== 'mouse')) return;
    if (mobChart() && e.pointerType !== 'mouse') { mobDown(e); return; }
    const b = wrap.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W, y = (e.clientY - b.top) / b.height * H;
    const ax = e.target.closest('.ax-y, .ax-x');
    if (ax) {   // axis gestures: drag the price scale up / down to stretch vertically, the timeline left / right to stretch horizontally
      e.preventDefault(); wrap.setPointerCapture(e.pointerId); wrap.classList.add('stretching');
      drag = { axis: ax.classList.contains('ax-y') ? 'y' : 'x', x: e.clientX, y: e.clientY, ys0: yScale, n0: visNf(), b };
    } else if (tool) {
      e.preventDefault(); wrap.setPointerCapture(e.pointerId);
      cur = tool === 'h' ? { k: 'h', p: yP(y) } : tool === 'r' ? { k: 'r', t1: xT(x), p1: yP(y), t2: xT(x), p2: yP(y) } : { k: 'p', pts: [[xT(x), yP(y)]] };
      drag = { b }; drawSketch();
    } else {
      e.preventDefault(); wrap.setPointerCapture(e.pointerId); wrap.classList.add('panning');
      drag = { pan: true, x: e.clientX, y: e.clientY, px: panX, py: panY, b };
    }
  });
  wrap.addEventListener('pointermove', e => {
    if (mobChart() && e.pointerType !== 'mouse') return;   // window listeners own the phone gesture so a finger can leave the plot
    if (!drag) return;
    const b = drag.b;
    if (drag.axis === 'y') { yScale = clamp(drag.ys0 * Math.exp(-(e.clientY - drag.y) / 220), 0.02, 40); sched(); return; }
    if (drag.axis === 'x') { zoomN = clampN(drag.n0 * Math.exp(-(e.clientX - drag.x) / 260)); sched(); return; }
    if (drag.pan) { panX = drag.px + (e.clientX - drag.x) / (b.width / Math.max(1, rows.length)); panY = drag.py + (e.clientY - drag.y) / (b.height * (H - TOP - BOT) / H); sched(); return; }
    const x = clamp((e.clientX - b.left) / b.width * W, 0, W), y = clamp((e.clientY - b.top) / b.height * H, 0, H);
    if (cur.k === 'h') cur.p = yP(y); else if (cur.k === 'r') { cur.t2 = xT(x); cur.p2 = yP(y); } else cur.pts.push([xT(x), yP(y)]);
    drawSketch();
  });
  const endDrag = e => {
    if (mobChart() && e && e.pointerType !== 'mouse') return;
    if (!drag) return;
    if (cur && (cur.k !== 'p' || cur.pts.length > 1) && (cur.k !== 'r' || cur.t1 !== cur.t2 || cur.p1 !== cur.p2)) sketches.push(cur);
    cur = null; drag = null; wrap.classList.remove('panning', 'stretching'); drawSketch(); catchRoll();
  };
  wrap.addEventListener('pointerup', endDrag); wrap.addEventListener('pointercancel', endDrag);
  // 0.7.60 mobile chart gestures: vertical page scroll stays native; a horizontal drag pans; two fingers pinch-zoom.
  const ptrs = new Map();
  let gest = null;
  const pinchSpan = () => { const a = [...ptrs.values()]; return a.length < 2 ? 0 : Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
  const pinchMid = () => { const a = [...ptrs.values()]; return a.length < 2 ? null : { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 }; };
  function mobUnlock() { wrap.style.touchAction = ''; wrap.classList.remove('panning'); }
  function mobDown(e) {
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size >= 2) {
      e.preventDefault();
      gest = { kind: 'pinch', d0: pinchSpan() || 1, n0: visNf() };
      wrap.style.touchAction = 'none'; wrap.classList.add('panning');
      for (const id of ptrs.keys()) try { wrap.setPointerCapture(id); } catch {}
      return;
    }
    gest = { kind: 'pending', id: e.pointerId, x: e.clientX, y: e.clientY, px: panX, py: panY };
  }
  function mobMove(e) {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gest || !rows.length) return;
    if (gest.kind === 'pinch' || ptrs.size >= 2) {
      e.preventDefault();
      const d = pinchSpan(), mid = pinchMid(); if (!(d > 8) || !mid) return;
      const b = wrap.getBoundingClientRect();
      const f = gest.d0 / d; if (!isFinite(f) || f <= 0) return;
      zoomAt(f, clamp((mid.x - b.left) / Math.max(1, b.width), 0, 1));
      gest.d0 = d;
      return;
    }
    if (gest.kind === 'pending' && e.pointerId === gest.id) {
      const dx = e.clientX - gest.x, dy = e.clientY - gest.y;
      if (Math.hypot(dx, dy) < 9) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.12) { gest.kind = 'scroll'; return; }
      gest.kind = 'pan'; wrap.style.touchAction = 'none'; wrap.classList.add('panning');
      try { wrap.setPointerCapture(e.pointerId); } catch {}
    }
    if (gest.kind === 'scroll') return;
    if (gest.kind === 'pan' && e.pointerId === gest.id) {
      e.preventDefault();
      const b = wrap.getBoundingClientRect();
      panX = gest.px + (e.clientX - gest.x) / (Math.max(1, b.width) / Math.max(1, rows.length));
      panY = gest.py + (e.clientY - gest.y) / Math.max(1, b.height * (H - TOP - BOT) / H);
      if (!isFinite(panX)) panX = gest.px; else panX = clamp(panX, 0, Math.max(0, all.length - rangeN()));
      if (!isFinite(panY)) panY = gest.py; else panY = clamp(panY, -1.35, 1.35);
      sched();
    }
  }
  function mobUp(e) {
    ptrs.delete(e.pointerId);
    if (ptrs.size >= 2) return;
    if (gest?.kind === 'pinch' && ptrs.size === 1) {
      const left = [...ptrs.entries()][0];
      gest = { kind: 'pan', id: left[0], x: left[1].x, y: left[1].y, px: panX, py: panY };
      return;
    }
    gest = null; ptrs.clear(); mobUnlock(); hp = null; hov();
  }
  const onMobPtrMove = e => { if (mobChart() && e.pointerType !== 'mouse' && (gest || ptrs.has(e.pointerId))) mobMove(e); };
  const onMobPtrUp = e => { if (mobChart() && e.pointerType !== 'mouse' && (gest || ptrs.has(e.pointerId))) mobUp(e); };
  const onMobTouchMove = e => {
    if (!mobChart()) return;
    if (gest && (gest.kind === 'pan' || gest.kind === 'pinch')) e.preventDefault();
  };
  window.addEventListener('pointermove', onMobPtrMove);
  window.addEventListener('pointerup', onMobPtrUp);
  window.addEventListener('pointercancel', onMobPtrUp);
  window.addEventListener('touchmove', onMobTouchMove, { passive: false });
  // wheel / trackpad pinch (ctrl+wheel): zoom the time window around the pointer; over the price scale it stretches the price axis instead; sideways swipes pan
  wrap.addEventListener('wheel', e => {
    if (!rows.length || e.target.closest?.('.sk-bar, .ch-fs, .fl-rail, .ptag')) return;
    const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1, dy = e.deltaY * u, dx = e.deltaX * u;
    if (mobChart() && !e.ctrlKey && Math.abs(dy) >= Math.abs(dx)) return;   // vertical wheel / page scroll stays with the page on phones
    e.preventDefault();
    if (e.target.closest?.('.ax-y')) { yScale = clamp(yScale * Math.exp(dy * 0.0016), 0.02, 40); sched(); return; }
    const b = wrap.getBoundingClientRect();
    if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy)) { panX -= dx / (b.width / Math.max(1, rows.length)); sched(); return; }
    zoomAt(Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0016)), clamp((e.clientX - b.left) / b.width, 0, 1));
  }, { passive: false });
  wrap.addEventListener('dblclick', e => {
    if (e.target.closest('.sk-bar, .ch-fs, .fl-rail, .ptag, .plad')) return;
    if (e.target.closest('.ax-y')) { yScale = 1; panY = 0; } else if (e.target.closest('.ax-x')) zoomN = null; else if (!tool) { zoomN = null; yScale = 1; panX = 0; panY = 0; } else return;
    sched(); catchRoll();
  });
  // ----- 0.7.18 preview: layers (grid / BTC cycles) -----
  function setVol(off) { volOff = off; cfg.chartVolume = !off; save(); draw(); }
  function syncVol() { volBtn.setAttribute('aria-pressed', String(!volOff)); vbBtn.setAttribute('aria-pressed', String(!volOff)); vbBtn.classList.toggle('rs-on', !rsBtn.hidden); }
  function setGrid(off) { gridOff = off; gridBtn.setAttribute('aria-pressed', String(!off)); draw(); }
  async function setCyc(on, quiet) {
    if (on === cycOn) return;
    if (on) {
      cycBtn.setAttribute('aria-pressed', 'true'); cycBtn.classList.add('busy');
      let r; try { r = await ohlc(CYC_PAIR, 10080); } catch { r = null; }
      cycBtn.classList.remove('busy');
      if (!r?.length || !fs || cycOn) { cycBtn.setAttribute('aria-pressed', String(cycOn)); if (!r?.length) toast?.('BTC weekly data unavailable'); return; }
      cycSave = { all, zoomN, panX, panY, yScale }; cycOn = true; cycM = cycleModel(r);
      all = r; zoomN = null; panX = 0; panY = 0; yScale = 1; wrap.classList.add('cyc-on'); setChip(st, 'live', 'Kraken OHLC · 1W · cycles');
      nextHalv = estHalving(0); renderKey();
      loadChain().then(c => { const hgt = c?.height?.v; if (cycOn && hgt > 0) { nextHalv = estHalving(hgt); win(); draw(); } }).catch(() => {});
    } else {
      cycOn = false; cycBtn.setAttribute('aria-pressed', 'false'); wrap.classList.remove('cyc-on'); cycKey.hidden = true;
      if (cycSave) ({ all, zoomN, panX, panY, yScale } = cycSave);
      cycSave = null; logY = false; xr = 1; setChip(st, 'live', 'Kraken OHLC · ' + cfg.chartRange);
    }
    win(); draw(); if (!quiet) requestAnimationFrame(draw);
  }
  function renderKey() {
    if (!cycM) return;
    const now = cycM.phases.some(p => p.ongoing);
    cycKey.replaceChildren(
      h('span', { class: 'k-bull' }, h('i'), 'Bull run'), h('span', { class: 'k-bear' }, h('i'), 'Bear market'), h('span', { class: 'k-acc' }, h('i'), 'Accumulation'), h('span', { class: 'k-hv' }, h('i'), 'Halving'),
      h('span', { class: 'k-sum' }, h('b', null, cycM.bulls + ' bull runs'), ' · ', h('b', null, cycM.bears + ' bear markets'), now ? ' (1 now)' : ''),
      h('span', { class: 'k-src' }, 'BTC/USD · weekly · log'), h('span', { class: 'k-src' }, 'Kraken OHLC · ' + cmy(all[0]?.t) + ' → now'));
    cycKey.hidden = false;
  }
  function logLevels(lines, labs, yh, lvY, tagH, levels) {
    for (let e = Math.floor(lo) - 1; e <= Math.ceil(hi) + 1; e++) for (let m = 1; m <= 9; m++) {
      const v = m * 10 ** e, u = Math.log10(v); if (u < lo || u > hi) continue;
      const major = m === 1 || m === 2 || m === 5, y = sy(v);
      lines.push(h('svg:line', { class: major ? 'mj' : 'mn', x1: 0, x2: W, y1: y.toFixed(1), y2: y.toFixed(1) }));
      if (major && Math.abs(y / H * yh - lvY) > tagH / 2 + 8) { const t = h('span', null, v.toLocaleString('en-US', { maximumFractionDigits: 2 })); t.style.top = (y / H * 100) + '%'; labs.push(t); levels?.push({ v, y }); }
    }
  }
  function drawCyc() {
    if (!cycOn || !cycM || !rows.length) { cycG.replaceChildren(); cycLay.replaceChildren(); return; }
    const f = v => v.toFixed(1), xp = x => x / W * 100, g = [], lay = [];
    const span = (a, b) => { let mn = H, mx = 0; for (const r of rows) { if (r.t < a || r.t > b) continue; const y = sy(r.c); if (y < mn) mn = y; if (y > mx) mx = y; } return [mn, mx]; };
    if (xr < 1) { const xn = sx(rows.length - 1); g.push(h('svg:rect', { class: 'cy-fut', x: f(xn), y: 0, width: f(W - xn), height: H })); }
    const links = [];
    for (const p of cycM.phases) {
      const xa = clamp(tX(p.a.t), 0, W), xb = clamp(tX(p.endT), 0, W); if (xb - xa < 0.3) continue;
      const xk = p.acc ? clamp(tX(p.acc.t), 0, W) : xa;
      if (p.acc && xk - xa > 0.3) {
        g.push(h('svg:rect', { class: 'cy-band acc', x: f(xa), y: 0, width: f(xk - xa), height: H }));
        g.push(h('svg:line', { class: 'cy-brk', x1: f(xk), x2: f(xk), y1: 0, y2: H }));
      }
      g.push(h('svg:rect', { class: 'cy-band ' + p.kind, x: f(xk), y: 0, width: f(xb - xk), height: H }));
      // connector: bottom marker -> top marker (bull) or top -> bottom (bear), with level ticks and price tags at both ends
      const x1 = tX(p.a.t), y1 = sy(p.a.v), x2 = tX(p.b.t), y2 = sy(p.b.v);
      if (x2 > x1 && x2 >= 0 && x1 <= W) links.push({ p, x1, y1, x2, y2 });
      const d = p.endT - p.a.t, [mn, mx] = span(p.a.t + d * 0.15, p.endT - d * 0.15), up = mn - TOP > (H - BOT) - mx;
      // cycle-clean preview (Nik, Dec 15): one short plain label per zone, no detail lines
      const L = [h('b', null, (p.kind === 'bull' ? 'Bull run ' : 'Bear market ') + p.n + (p.ongoing ? ' · now' : '')), h('strong', null, pctTxt(p))];
      const el = h('div', { class: 'cy-lab ' + p.kind }, L);
      // sit the label on its connector (midpoint), so the % reads as the move along that line
      const lk = links.find(l => l.p === p);
      if (lk) { el.style.left = xp((lk.x1 + lk.x2) / 2) + '%'; el.style.top = ((lk.y1 + lk.y2) / 2 / H * 100) + '%'; el.dataset.link = p.kind + p.n; }
      else { el.style.left = xp((xa + xb) / 2) + '%'; el.style.top = ((up ? (TOP + mn) / 2 : (mx + H - BOT) / 2) / H * 100) + '%'; }
      el.dataset.za = f(p.kind === 'bull' ? xk : xa); el.dataset.zb = f(xb); el.dataset.acc = p.acc ? '1' : '';   // cycle-clean: bull label stays in its green part, not over the blue accumulation el.dataset.zk = p.kind;
      lay.push(el);
      if (p.acc && xk - xa > 0.3) {
        const al = h('div', { class: 'cy-acc' }, h('b', null, 'Accumulation'));
        al.style.left = xp((xa + xk) / 2) + '%'; al.dataset.za = f(xa); al.dataset.zb = f(xk); lay.push(al);
      }
    }
    // cycle-clean preview: dashed start-to-end connectors and level ticks removed (clutter)
    for (const q of cycM.pivots) {
      const x = tX(q.t); if (x < 0 || x > W) continue;
      const el = h('div', { class: 'cy-pt ' + q.k }, h('i'));   // cycle-clean preview: top / bottom text removed, marker kept
      pct(el, x, sy(q.v)); lay.push(el);
    }
    const hv = HALVINGS.map(([dt, n]) => ({ t: Date.parse(dt + 'T00:00:00Z'), n, past: true }));
    if (nextHalv) hv.push({ t: nextHalv.t, n: nextHalv.idx, past: false });
    for (const v of hv) {
      const x = tX(v.t); if (x < 0 || x > W) continue;
      g.push(h('svg:line', { class: 'cy-hv' + (v.past ? '' : ' next'), x1: f(x), x2: f(x), y1: 0, y2: H }));
      g.push(h('svg:rect', { class: 'cy-hv-mk' + (v.past ? '' : ' next'), x: f(x - 1.8), y: 0, width: 3.6, height: 3.6 }));
      const el = h('div', { class: 'cy-hvt' + (v.past ? '' : ' next') }, h('b', null, v.past ? 'Halving ' + new Date(v.t).getUTCFullYear() : 'Next halving'));   // cycle-clean preview: one line
      el.style.left = xp(x) + '%'; lay.push(el);
    }
    cycG.replaceChildren(...g); cycLay.replaceChildren(...lay);
    // keep the labels inside the plot and clear of the layer rail, the sketch bar, the top / bottom tags and each other
    const wb = wrap.getBoundingClientRect(), obs = [rail, bar].map(e => e.getBoundingClientRect()).filter(r => r.width);
    const hit = (a, b) => a.left < b.right + 4 && a.right + 4 > b.left && a.top < b.bottom + 4 && a.bottom + 4 > b.top;
    const inX = r => r.left < wb.left + 4 ? wb.left + 4 - r.left : r.right > wb.right - 4 ? wb.right - 4 - r.right : 0;
    for (const e of cycLay.querySelectorAll('.cy-pt span, .cy-hvt')) { const dx = inX(e.getBoundingClientRect()); if (dx) e.style.marginLeft = dx + 'px'; }
    const placed = [...cycLay.querySelectorAll('.cy-pt span')].map(e => e.getBoundingClientRect());



    // cycle-clarity preview (Nik, Dec 15): place every phase label off the price line, off the dashed connectors, clear of the Layers panel,
    // and never on or against a halving line or halving label. Keep each label inside / next to its own zone.
    const kx = W / wrap.clientWidth, ky = H / wrap.clientHeight;
    const toV = r => ({ left: (r.left - wb.left) * kx, right: (r.right - wb.left) * kx, top: (r.top - wb.top) * ky, bottom: (r.bottom - wb.top) * ky });
    const railB = toV(rail.getBoundingClientRect()).bottom;
    const fixed = [...obs.map(toV), ...[...cycLay.querySelectorAll('.cy-pt span, .cy-pt i, .cy-hvt, .cy-acc')].map(e => toV(e.getBoundingClientRect()))];
    const hvX = [...cycG.querySelectorAll('.cy-hv')].map(e => +e.getAttribute('x1'));
    const price = rows.map((r, i) => ({ x: sx(i), hi: sy(r.h), lo: sy(r.l) }));
    const segs = links.map(l => [l.x1, l.y1, l.x2, l.y2]);
    const area = q => Math.max(0, q.right - q.left) * Math.max(0, q.bottom - q.top);
    const inter = (a, b) => area({ left: Math.max(a.left, b.left), right: Math.min(a.right, b.right), top: Math.max(a.top, b.top), bottom: Math.min(a.bottom, b.bottom) });
    const pad = (q, m) => ({ left: q.left - m, right: q.right + m, top: q.top - m, bottom: q.bottom + m });
    const segHits = (s4, q) => {
      const [x1, y1, x2, y2] = s4, n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
      for (let k = 0; k <= n; k++) { const x = x1 + (x2 - x1) * k / n, y = y1 + (y2 - y1) * k / n; if (x >= q.left && x <= q.right && y >= q.top && y <= q.bottom) return true; }
      return false;
    };
    const placedV = [];
    const cost = q => {
      let c = 0; const e = pad(q, 2.5);
      for (const o of fixed) c += inter(e, o) * 60;
      for (const o of placedV) c += inter(e, o) * 60;
      for (const pt of price) if (pt.x >= e.left - 1 && pt.x <= e.right + 1 && pt.lo >= e.top && pt.hi <= e.bottom) c += 60 + (Math.min(pt.lo, e.bottom) - Math.max(pt.hi, e.top)) * 30;
      for (const s4 of segs) if (segHits(s4, pad(q, 4))) c += 600;
      for (const x of hvX) if (x > q.left - 8 && x < q.right + 8) c += 20000;
      if (q.left < 1 || q.right > W - 1 || q.top < 1 || q.bottom > H - 36) c += 20000;
      return c;
    };
    const zones = [];
    const order = [...cycLay.querySelectorAll('.cy-lab')].sort((a, b) => ((a.dataset.link === 'bear1') ? -1 : +a.dataset.za) - ((b.dataset.link === 'bear1') ? -1 : +b.dataset.za));
    for (const el of order) {
      el.style.marginLeft = '0px'; el.style.marginTop = '0px';
      const r0 = toV(el.getBoundingClientRect()), w = r0.right - r0.left, hh = r0.bottom - r0.top;
      const za = +el.dataset.za, zb = +el.dataset.zb, zc = (za + zb) / 2;
      let best = null;
      for (let cx = w / 2 + 1; cx + w / 2 <= W - 1; cx += 1) {
        const outside = Math.max(0, za - (cx - w / 2)) + Math.max(0, (cx + w / 2) - zb);
        const gap = Math.max(0, za - (cx + w / 2), (cx - w / 2) - zb);
        for (let top = 2; top + hh <= H - 36; top += 1.5) {
          const q = { left: cx - w / 2, right: cx + w / 2, top, bottom: top + hh };
          const c = cost(q) + outside * 3 + gap * 60 + Math.abs(cx - zc) * 0.3;
          if (!best || c < best.c) best = { c, q, gap };
        }
      }
      const q = best.q;
      el.style.marginLeft = ((q.left + q.right) / 2 - (r0.left + r0.right) / 2) / kx + 'px';
      el.style.marginTop = ((q.top + q.bottom) / 2 - (r0.top + r0.bottom) / 2) / ky + 'px';
      placedV.push(pad(q, 1.5));
      el.dataset.cost = best.c.toFixed(0);
      zones.push({ el, q, za, zb, kind: el.dataset.zk, gap: best.gap });
    }
    // cycle-clean preview: an ACCUMULATION label shows only when it fits inside its own blue band
    for (const al of cycLay.querySelectorAll('.cy-acc')) {
      const q = toV(al.getBoundingClientRect());
      if (q.right - q.left > +al.dataset.zb - +al.dataset.za - 1) al.remove();
    }
    for (const z of zones) {
      if (!(z.gap > 0.5) || z.zb - z.za < 1) continue;
      const cx = (z.q.left + z.q.right) / 2, toLeft = cx > z.zb, ex = toLeft ? z.q.left : z.q.right, tx = toLeft ? z.zb - 1 : z.za + 1;
      const y = z.q.bottom + 2.5;
      const pts = [[ex, z.q.bottom], [ex, y], [tx, y], [tx, y - 3]].map(v => f(v[0]) + ',' + f(v[1])).join(' ');
    }
  }
  function pairOf() { return (cfg.symbols.find(s => s.sym === cfg.selected) || cfg.symbols[0])?.pair; }
  async function load(keep) {
    const pair = pairOf(); const my = ++seq; if (pair !== loadedPair) loadedPair = '';
    if (!pair) { msg.textContent = 'No symbols · press E'; return; }
    const sel = cfg.symbols.find(s => s.pair === pair);
    if (sel?.src === 'finnhub' || sel?.src === 'yahoo' || sel?.src === 'ystock') {
      rows = []; all = []; cand.replaceChildren(); vol.replaceChildren();
      ttl.textContent = 'Chart · ' + sel.sym;
      msg.textContent = sel.src === 'yahoo' ? sel.sym + ' · futures show in Markets and the market bar (no chart candles yet)' : sel.src === 'ystock' ? sel.sym + ' · US stock shows in Markets (no chart candles yet)' : getFinnhubKey() ? `${sel.sym} · Finnhub free plan has no chart candles (price shows in Markets)` : `${sel.sym} · needs data key · add your free Finnhub key in build mode (E)`;
      setChip(st, 'off', 'No candles'); return;
    }
    sym = pair.split('/')[0].replace(/x$/, ''); ttl.textContent = 'Chart · ' + pair.replace('x/', ' x / ').replace('/', ' / ');
    const [iv] = RANGES[cfg.chartRange];
    setChip(st, 'connecting', 'OHLC');
    try {
      const r = await ohlc(pair, iv); if (my !== seq) return;
      if (cycOn) { if (cycSave) cycSave.all = r; return; }
      const prevT = all.at(-1)?.t;
      if (keep && all.length && r.length) {
        const lastS = r.at(-1).t, extra = all.filter(c => c.t > lastS);
        all = extra.length ? r.concat(extra) : r;
      } else all = r;
      loadedPair = pair; if (!keep) { panX = 0; panY = 0; capT = 0; rolledT = 0; } win(); msg.textContent = rows.length ? '' : 'No data for this range';
      setChip(st, 'live', 'Kraken OHLC · ' + cfg.chartRange); draw();
      noteCandle(all.at(-1)?.t, !!(keep && prevT && all.at(-1)?.t > prevT));
      armRoll();
    } catch (e) {
      if (my !== seq) return;
      setChip(st, navigator.onLine ? 'error' : 'offline', 'OHLC · ' + (navigator.onLine ? 'unavailable' : 'offline'));
      if (!rows.length) msg.textContent = 'Chart data unavailable · retrying';
      setTimeout(() => my === seq && load(), 30000);
    }
  }
  const offSel = bus.on('select', () => { if (cycOn) setCyc(false, true); lastPx = null; sketches.length = 0; cur = null; zoomN = null; yScale = 1; load(); });
  let tickDirty = false;
  // LAST follows the live ticker immediately on every tick (Nik, Dec 8); the chart line redraws at most once a second.
  let lastPx = null;
  const offTick = bus.on('tick', ({ pair, t }) => {
    if ((pair === 'BTC/USD' || pair === 'XBT/USD') && pair !== pairOf()) { paintLast(lastPx ?? tickers.get(pairOf())?.last ?? all.at(-1)?.c); if (ladLv.length) paintLadder(ladLv); if (unit === 'sats') { ptag.dataset.v = ''; live(); } return; }
    if (pair !== pairOf()) return;
    const b = lastB; if (lastPx != null && t.last !== lastPx) { b.dataset.dir = t.last > lastPx ? 'up' : 'dn'; b.classList.remove('blip'); void b.offsetWidth; b.classList.add('blip'); }
    lastPx = t.last; paintLast(t.last);
    if (loadedPair !== pair) return;
    const opened = syncLiveCandle(Date.now());
    const arr = cycOn ? (cycSave?.all || []) : all; if (arr.length) {
      const r = arr.at(-1); let brk = '';
      if (!cycOn && !panX && rows.length && rows.at(-1) === r) {
        let hi = -Infinity, lo = Infinity;
        for (const row of rows) { if (row.h > hi) hi = row.h; if (row.l < lo) lo = row.l; }
        if (t.last > hi) brk = 'hi'; else if (t.last < lo) brk = 'lo';
      }
      r.c = t.last; r.h = Math.max(r.h, t.last); r.l = Math.min(r.l, t.last);
      if (opened) commitRoll(opened);
      else { tickDirty = true; live(); }
      if (brk) fireSurge(brk);
    }
  });
  const iv = setInterval(() => { const opened = syncLiveCandle(Date.now()); if (opened) commitRoll(opened); else if (tickDirty) { tickDirty = false; draw(); } else if (ladLv.length && heatLive()) paintProfile(); }, 1000);
  const re = setInterval(() => !document.hidden && load(true), 5 * 60000);
  const reduceMo = matchMedia('(prefers-reduced-motion: reduce)');
  const stackN = { up: 0, dn: 0 }; let decayT = 0, pulseT = 0, cascT = 0, ripT = 0, surgeClear = 0;
  let capT = 0, rolledT = 0, xfOn = false, xfHold = false, xfRaf = 0, xfT0 = 0, xfUp = 0, xfDn = 0, rollT = 0;
  let surgeKind = '', surgeHold = false, surgeT0 = 0, pulseHold = '', ripHold = '';
  const surgeAt = { hi: 0, lo: 0 };
  const momHist = [];
  let heatI = -1, heatBuy = 0, heatSell = 0, heatAt = 0, heatN = 0;
  // v5 (Nik, Dec 24): overlapping price signals layer instead of cancelling. Each tick launches its own highlight,
  // and each one travels and finishes on its own. At most MAX_WAVES travelling highlights run at once, and launches
  // are spaced by a short cooldown so a burst of ticks stays calm.
  const waves = [];   // active highlights: { dir, t0, hold }
  let waveRaf = 0, waveOn = false, waveClearT = 0, lastWaveT = -Infinity, lastWaveDir = '';
  const MAX_WAVES = 5, WAVE_COOLDOWN = 200, WAVE_FLIP_COOLDOWN = 140;
  function heatLive() { return heatAt && performance.now() - heatAt < 4600; }
  function bumpHeat(p, dir) {
    const n = heatN || Math.max(1, ticksL.childElementCount - 1);
    const i = clamp(Math.round(sy(p) / H * n), 0, n);
    const now = performance.now(), decay = heatAt ? Math.exp(-(now - heatAt) / 2400) : 0;
    heatBuy *= decay; heatSell *= decay;
    if (heatI >= 0 && i !== heatI) { heatBuy *= 0.28; heatSell *= 0.28; }
    heatI = i; heatN = n; heatAt = now;
    if (dir === 'dn') heatSell += 1; else heatBuy += 1;
  }
  function paintMom(dir) {
    if (dir === 'up' || dir === 'dn') { momHist.push(dir); if (momHist.length > 5) momHist.shift(); }
    [...mom.children].forEach((el, i) => { el.className = momHist[i - (5 - momHist.length)] || ''; });
  }
  function rungs() { return [...ticksL.children, ...ticksR.children]; }
  function paintNear() {
    const py = clamp(parseFloat(ptag.style.top) || 50, 0, 100);
    railPx.style.setProperty('--py', py + '%');
    for (const r of rungs()) r.classList.toggle('near', Math.abs((parseFloat(r.style.top) || 0) - py) < 12);
  }
  function cascade(dir, hold) {
    const py = clamp(parseFloat(ptag.style.top) || 50, 0, 100);
    const span = dir === 'up' ? py : 100 - py;
    for (const r of rungs()) {
      const ry = parseFloat(r.style.top) || 0;
      const hit = dir === 'up' ? ry <= py + 0.4 : ry >= py - 0.4;
      r.classList.remove('wv-up', 'wv-dn', 'wv-hold');
      if (!hit) continue;
      const dist = Math.abs(py - ry), front = hold ? span * (dir === 'up' ? 0.62 : 0.58) : span;
      if (hold && dist > front) continue;
      r.style.setProperty('--d', (span ? dist / span * 0.52 : 0) + 's');
      r.classList.add(dir === 'up' ? 'wv-up' : 'wv-dn');
      if (hold) r.classList.add('wv-hold');
    }
    if (!hold) { clearTimeout(cascT); cascT = setTimeout(() => { for (const r of rungs()) r.classList.remove('wv-up', 'wv-dn', 'wv-hold'); }, 780); }
  }
  function btcUsd() {
    const t = tickers.get('BTC/USD') || tickers.get('XBT/USD');
    if (t?.last > 0) return t.last;
    const pair = pairOf();
    if (pair === 'BTC/USD' || pair === 'XBT/USD' || cycOn) return all.at(-1)?.c ?? null;
    return null;
  }
  function satsAt(usd) {
    const b = btcUsd(); if (!(usd > 0) || !(b > 0)) return null;
    const pair = pairOf() || '';
    if (cycOn || pair === 'BTC/USD' || pair === 'XBT/USD') return 1e8 / usd;
    return usd / b * 1e8;
  }
  function paintLast(p) {
    if (p == null || !isFinite(p)) { lastB.textContent = '—'; lastSub.textContent = ''; return; }
    const sats = satsAt(p), pair = pairOf() || '';
    const satsLab = (cycOn || pair === 'BTC/USD' || pair === 'XBT/USD') ? 'SATS/$1' : 'SATS';
    if (unit === 'sats') { lastB.textContent = fmtSatsLive(sats); lastSub.textContent = fmtPrice(p) + ' USD'; }
    else { lastB.textContent = fmtPrice(p); lastSub.textContent = sats == null ? '' : fmtSatsLive(sats) + ' ' + satsLab; }
  }
  function paintStack() {
    [...capUp.children].forEach((el, i) => el.classList.toggle('on', i < stackN.up));
    [...capDn.children].forEach((el, i) => el.classList.toggle('on', i < stackN.dn));
  }
  function decayStack() {
    clearTimeout(decayT);
    decayT = setTimeout(() => {
      if (xfOn) { decayStack(); return; }
      if (stackN.up) stackN.up--; if (stackN.dn) stackN.dn--;
      paintStack();
      if (stackN.up || stackN.dn) decayStack();
    }, 2800);
  }
  function firePulse(dir, hold) {
    if (dir !== 'up' && dir !== 'dn') return;
    if (hold) pulseHold = pulseHold && pulseHold !== dir ? 'both' : dir;
    const y = clamp(parseFloat(ptag.style.top) || 50, 0, 100);
    railPx.style.setProperty('--py', y + '%');
    const el = dir === 'up' ? elUp : elDn, tr = dir === 'up' ? trUp : trDn;
    el.classList.remove('go', 'hold'); tr.classList.remove('go', 'hold'); void el.offsetWidth;
    if (!reduceMo.matches) { el.classList.add('go'); tr.classList.add('go'); cascade(dir, hold); }
    else cascade(dir, true);
    fireCandleWave(dir, hold);
    if (hold) { el.classList.add('hold'); tr.classList.add('hold'); }
    else { stackN[dir] = Math.min(8, stackN[dir] + 1); paintStack(); decayStack(); paintMom(dir); }
    if (!hold) { clearTimeout(pulseT); pulseT = setTimeout(() => { el.classList.remove('go'); tr.classList.remove('go'); }, 720); }
  }
  function clearCandleWave() {
    for (const g of cand.children) { g.classList.remove('cw-up', 'cw-dn'); g.style.removeProperty('--cw'); }
    waves.length = 0;
    waveOn = false;
  }
  // One highlight's strength on candle i, using the v4 shape: travel left from the live candle, stop at the range
  // HIGH candle on an up move or the range LOW candle on a down move, settle ~260 ms, ease out over ~620 ms.
  // Falls back to the original short 12-16 candle fade when the HIGH / LOW candle is the live candle or within 3 of it.
  function waveAmp(w, i, n, span, ih, il, now) {
    const live = n - 1;
    const targetSpan = live - (w.dir === 'dn' ? il : ih);
    const extended = !w.hold && targetSpan >= 4;
    const reach = extended ? targetSpan : span;
    const elapsed = Math.max(0, now - w.t0);
    const SETTLE = 260, OUT_MS = 620;
    const travelMs = 900 * reach / span;
    const p = w.hold ? 0.42 : clamp(elapsed / 900, 0, reach / span);
    const peak = p * span, fade = w.hold ? 1 : Math.exp(-1.25 * Math.min(p, 1));
    const levelAt = pk => Math.exp(-1.25 * Math.min(pk / span, 1)) * (1 - Math.min(pk, span) / (span + 6));
    const SUSTAIN = 0.58;
    const continuing = extended && levelAt(peak) < SUSTAIN;
    const env = SUSTAIN;
    let blend = 0;
    if (continuing) {
      let pk0 = peak;
      for (let k = 0; k < 40 && levelAt(pk0) < SUSTAIN; k++) pk0 -= 0.25;
      blend = clamp((peak - pk0) / 2.5, 0, 1);
    }
    let endFade = 1;
    if (extended && elapsed > travelMs + SETTLE) {
      const q = clamp((elapsed - travelMs - SETTLE) / OUT_MS, 0, 1);
      endFade = 1 - q * q * (3 - 2 * q);
    }
    const fromRight = n - 1 - i, d = fromRight - peak;
    const head = Math.exp(-(d * d) / 5.4);
    const tail = d < 0 ? Math.exp(d / 3.1) * 0.5 : 0;
    const shape = head + tail;
    let amp = 0;
    if (extended) {
      amp = clamp(shape * fade * (1 - fromRight / (span + 6)), 0, 1);
      if (blend > 0) amp = amp * (1 - blend) + clamp(shape * env, 0, 1) * blend;
      if (fromRight > reach) amp = 0;          // never lights candles past the HIGH / LOW candle
      amp *= endFade;
    } else if (fromRight <= span + 2) {
      amp = clamp(shape * fade * (1 - fromRight / (span + 6)), 0, 1);
    }
    const done = !w.hold && (extended ? elapsed >= travelMs + SETTLE + OUT_MS : p >= 1);
    return { amp, done };
  }
  function paintCandleWave(now) {
    if (!waves.length || !cand.childElementCount) return;
    const gs = cand.children, n = gs.length, span = Math.min(16, Math.max(12, Math.min(n, 16)));
    let ih = 0, il = 0;
    for (let i = 0; i < n && i < rows.length; i++) { if (rows[i].h > rows[ih].h) ih = i; if (rows[i].l < rows[il].l) il = i; }
    // drop highlights that have finished their trip
    const liveWaves = [];
    for (const w of waves) {
      let done = false;
      if (!w.hold) {
        const live = n - 1, targetSpan = live - (w.dir === 'dn' ? il : ih);
        const extended = targetSpan >= 4, reach = extended ? targetSpan : span;
        const elapsed = Math.max(0, now - w.t0);
        done = extended ? elapsed >= 900 * reach / span + 260 + 620 : elapsed >= 900;
      }
      if (!done) liveWaves.push(w);
    }
    if (liveWaves.length !== waves.length) { waves.length = 0; waves.push(...liveWaves); }
    if (!waves.length) {
      for (const g of gs) { g.classList.remove('cw-up', 'cw-dn'); g.style.removeProperty('--cw'); }
      waveOn = false;
      return;
    }
    for (let i = 0; i < n; i++) {
      let upAmp = 0, dnAmp = 0;
      for (const w of waves) {
        const a = waveAmp(w, i, n, span, ih, il, now).amp;
        if (w.dir === 'dn') { if (a > dnAmp) dnAmp = a; }
        else if (a > upAmp) upAmp = a;
      }
      const amp = Math.max(upAmp, dnAmp);
      const g = gs[i];
      g.style.setProperty('--cw', amp.toFixed(3));
      g.classList.toggle('cw-up', amp > 0.04 && upAmp >= dnAmp);
      g.classList.toggle('cw-dn', amp > 0.04 && dnAmp > upAmp);
    }
    waveOn = true;
  }
  function kickWave() {
    if (waveRaf) return;
    const step = now => {
      waveRaf = 0;
      paintCandleWave(now);
      if (waveOn && waves.some(w => !w.hold)) waveRaf = requestAnimationFrame(step);
    };
    waveRaf = requestAnimationFrame(step);
  }
  function fireCandleWave(dir, hold) {
    clearTimeout(waveClearT);
    if (reduceMo.matches && !hold) {
      // reduced motion: one still highlight on the live candle, as before
      cancelAnimationFrame(waveRaf); waveRaf = 0;
      waves.length = 0;
      for (const g of cand.children) { g.classList.remove('cw-up', 'cw-dn'); g.style.removeProperty('--cw'); }
      const g = cand.lastElementChild;
      if (g) { g.classList.add(dir === 'up' ? 'cw-up' : 'cw-dn'); g.style.setProperty('--cw', '0.5'); }
      waveOn = true;
      waveClearT = setTimeout(clearCandleWave, 420);
      return;
    }
    const now = performance.now();
    if (hold) {
      // hold stays a single still highlight, as before
      waves.length = 0;
      waves.push({ dir, t0: now, hold: true });
      waveOn = true;
      paintCandleWave(now);
      cancelAnimationFrame(waveRaf); waveRaf = 0;
      return;
    }
    const gap = lastWaveDir && lastWaveDir !== dir ? WAVE_FLIP_COOLDOWN : WAVE_COOLDOWN;
    if (now - lastWaveT < gap) return;   // too soon after the last launch: skip this tick, leave what is already travelling
    for (let k = waves.length - 1; k >= 0; k--) if (waves[k].hold) waves.splice(k, 1);
    lastWaveT = now; lastWaveDir = dir;
    let moving = 0;
    for (const w of waves) if (!w.hold) moving++;
    if (moving >= MAX_WAVES) {
      const oldest = waves.findIndex(w => !w.hold);
      if (oldest >= 0) waves.splice(oldest, 1);
    }
    waves.push({ dir, t0: now, hold: false });
    waveOn = true;
    paintCandleWave(now);
    kickWave();
  }
  function ripple(kind, hold) {
    const hi = kind === 'hi';
    for (const r of rungs()) {
      const ry = parseFloat(r.style.top) || 0;
      const hit = hi ? ry <= 46 : ry >= 54;
      r.classList.remove('rp-hi', 'rp-lo', 'rp-hold');
      if (!hit) continue;
      const dist = hi ? ry : 100 - ry;
      r.style.setProperty('--d', (dist / 46 * 0.42) + 's');
      r.classList.add(hi ? 'rp-hi' : 'rp-lo');
      if (hold) r.classList.add('rp-hold');
    }
    if (!hold) { clearTimeout(ripT); ripT = setTimeout(() => { for (const r of rungs()) r.classList.remove('rp-hi', 'rp-lo', 'rp-hold'); ripHold = ''; }, 820); }
    else ripHold = kind;
  }
  function sizeFx(clear) {
    const cssW = wrap.clientWidth + (plad.offsetWidth || 0) + 6, cssH = wrap.clientHeight || 1;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (fx.style.width !== cssW + 'px') fx.style.width = cssW + 'px';
    if (fx.style.height !== cssH + 'px') fx.style.height = cssH + 'px';
    const bw = Math.max(1, Math.round(cssW * dpr)), bh = Math.max(1, Math.round(cssH * dpr));
    if (fx.width !== bw || fx.height !== bh) { fx.width = bw; fx.height = bh; }
    const ctx = fx.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (clear) ctx.clearRect(0, 0, cssW, cssH);
    return ctx;
  }
  function mapPt(x, y) { return { x: x / W * wrap.clientWidth, y: y / H * wrap.clientHeight }; }
  function capOrigin(el) {
    const b = el.getBoundingClientRect(), w = wrap.getBoundingClientRect();
    return { x: b.left - w.left + 1, y: b.top - w.top + b.height / 2 };
  }
  function candleBox() {
    if (!rows.length) return null;
    const i = rows.length - 1, r = rows[i], slot = W * xr / rows.length, bw = Math.max(1, slot * 0.62);
    const x = sx(i), yo = sy(r.o), yc = sy(r.c), top = Math.min(yo, yc), bh = Math.max(0.8, Math.abs(yo - yc));
    const a = mapPt(x - bw / 2, top), b = mapPt(x + bw / 2, top + bh);
    return { l: a.x, r: b.x, t: a.y, b: b.y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }
  function drawBeam(ctx, x0, y0, x1, y1, p, color) {
    const head = clamp(p / 0.58, 0, 1), hx = x0 + (x1 - x0) * head, yy = Math.round(y0) + 0.5;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.25; ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(hx, yy); ctx.stroke();
    if (head >= 1) {
      const drop = clamp((p - 0.58) / 0.16, 0, 1);
      ctx.beginPath(); ctx.moveTo(Math.round(x1) + 0.5, y0); ctx.lineTo(Math.round(x1) + 0.5, y0 + (y1 - y0) * drop); ctx.stroke();
    }
    const hy = head >= 1 ? y0 + (y1 - y0) * clamp((p - 0.58) / 0.16, 0, 1) : y0;
    const hx2 = head >= 1 ? x1 : hx;
    ctx.fillRect(hx2 - 2, hy - 2, 4, 4);
    ctx.globalAlpha = 0.55;
    ctx.fillRect(hx2 + (x1 < x0 ? 5 : -8), hy - 1, 3, 2);
    ctx.fillRect(hx2 + (x1 < x0 ? 10 : -13), hy - 0.5, 2, 1);
    ctx.globalAlpha = 1;
  }
  function drawFill(ctx, box, p, color) {
    if (!box || p <= 0.62) return;
    let t = box.t, b = box.b;
    if (b - t < 12) { const m = (t + b) / 2; t = m - 6; b = m + 6; }
    const fill = clamp((p - 0.62) / 0.28, 0, 1), hgt = Math.max(1, b - t), sweep = hgt * fill;
    const l = box.l - 1, w = Math.max(3, box.r - box.l + 2);
    ctx.save(); ctx.beginPath(); ctx.rect(l, t, w, hgt); ctx.clip();
    ctx.globalAlpha = 0.34; ctx.fillStyle = color; ctx.fillRect(l, b - sweep, w, sweep);
    ctx.globalAlpha = 1; ctx.fillRect(l, b - sweep, w, 1.5);
    ctx.restore();
    ctx.globalAlpha = 0.45 + 0.5 * (1 - Math.abs(fill - 0.5));
    ctx.strokeStyle = color; ctx.lineWidth = 1;
    ctx.strokeRect(l - 0.5, t - 0.5, w + 1, hgt + 1);
    ctx.globalAlpha = 1;
  }
  function drawSurge(ctx, kind, p, now) {
    if (!rows.length) return;
    const hi = kind === 'hi';
    let bi = 0, v = hi ? -Infinity : Infinity;
    rows.forEach((r, i) => { if (hi ? r.h >= v : r.l <= v) { v = hi ? r.h : r.l; bi = i; } });
    const y = Math.round(mapPt(0, sy(v)).y) + 0.5;
    const x0 = mapPt(sx(bi), 0).x, x1 = wrap.clientWidth + 1;
    const head = clamp(p / 0.52, 0, 1), hx = x0 + (x1 - x0) * head;
    const color = hi ? '#3dff9a' : '#ff5a48';
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1; ctx.globalAlpha = 0.95;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(hx, y); ctx.stroke();
    ctx.fillRect(hx - 1, y - 2.5, 2, 5);
    const span = Math.max(1, hx - x0), n = Math.max(3, Math.floor(span / 15));
    for (let i = 0; i <= n; i++) {
      const x = x0 + span * (i / n), flick = (((now / 36) | 0) + i * 3) % 4 === 0;
      ctx.fillRect(x - 1, y - (flick ? 3.5 : 2), 2, flick ? 7 : 4);
      if (flick) { ctx.fillRect(x - 4, y - 0.5, 2.5, 1); ctx.fillRect(x + 2, y - 0.5, 2.5, 1); }
    }
    ctx.globalAlpha = 1;
  }
  // Weld sparks (preview v2, Nik Dec 22): when the live price prints a new range high, small welding sparks start at the
  // contact point where the last candle meets the HIGH line, spread leftward along that line, and fall off its left end
  // (the small end tick). A new range low mirrors it on the LOW line with amber-red, fiery sparks that fall downward.
  // One fixed pool of 24 particles reused every time; one shared fx canvas and the existing fx animation frame;
  // nothing is allocated per frame and no timers are added.
  const WELD_N = 24, WELD_MS = 1600, WELD_GAP = 2500;
  const weldP = Array.from({ length: WELD_N }, () => ({ on: false, t0: 0, x: 0, y: 0, vx: 0, vy: 0, tone: 0, fell: false, jit: 0, ft: 0, fx: 0, fy: 0, fvx: 0, fvy: 0, fl: 0 }));
  let weldOn = false, weldT0 = 0, weldSeq = 0, weldLast = -1e9, weldKind = 'hi', weldEdgeX = 0;
  const weldToneHi = ['#f4fff8', '#b9ffd8', '#3dff9a', '#ffc978'];
  const weldToneLo = ['#ffd9a0', '#ffb347', '#ff7a3c', '#ff5a48'];
  function weldGeom(kind) {
    const hi = kind === 'hi';
    let v = hi ? -Infinity : Infinity; for (const r of rows) { if (hi ? r.h > v : r.l < v) v = hi ? r.h : r.l; }
    const y = Math.round(mapPt(0, sy(v)).y) + 0.5;
    const box = candleBox();
    const x = box ? box.cx : mapPt(sx(rows.length - 1), 0).x;
    // left end of the drawn level line: the leftmost of the level tick and the thin age line
    const el = hi ? mhi : mlo, wr = wrap.getBoundingClientRect();
    let edge = Infinity;
    for (const n of [el.querySelector('.mk-ln'), el.querySelector('.mk-age')]) { if (!n) continue; const r = n.getBoundingClientRect(); if (r.width > 0) edge = Math.min(edge, r.left - wr.left); }
    if (!isFinite(edge) || edge > x - 12) edge = Math.max(2, x - 60);
    return { x, y, edge };
  }
  function weldEmit(now, c) {
    if (weldSeq >= WELD_N) return;
    const p = weldP[weldSeq++], k = weldSeq, hi = weldKind === 'hi';
    // deterministic variation (no random churn): each spark leaves leftward along the line, with a small hop
    const run = Math.max(20, c.x - weldEdgeX);
    p.on = true; p.fell = false; p.t0 = now;
    p.x = c.x + (((k * 3) % 5) - 2) * 0.6; p.y = c.y;
    p.vx = -(run / 0.58) * (0.72 + ((k * 7) % 9) * 0.07);           // reaches the left end in roughly 0.45-0.8 s
    p.jit = ((k * 5) % 7) / 6;
    p.vy = 0;
    p.tone = k % 7 === 0 ? 3 : k % 3;
  }
  function drawWeld(ctx, now) {
    if (!rows.length) { weldOn = false; return; }
    const age = now - weldT0, hi = weldKind === 'hi';
    const c = weldGeom(weldKind);
    const tones = hi ? weldToneHi : weldToneLo;
    // emission: a short burst at contact, then a brief trickle, so the spread reads as one weld pass
    const plan = age < 50 ? 6 : age < 160 ? 12 : age < 300 ? 18 : 24;
    if (age < 340) while (weldSeq < plan) weldEmit(now, c);
    let alive = 0;
    // weld bead at contact, cooling
    const bead = clamp(1 - age / 560, 0, 1);
    if (bead > 0) {
      ctx.globalAlpha = 0.85 * bead; ctx.fillStyle = age < 120 ? (hi ? '#f4fff8' : '#ffd9a0') : (hi ? '#9dffca' : '#ff9a4a');
      ctx.fillRect(c.x - 2, c.y - 1, 4, 2);
      ctx.globalAlpha = 0.35 * bead; ctx.fillStyle = hi ? '#3dff9a' : '#ff5a48';
      ctx.fillRect(c.x - 6, c.y - 0.5, 12, 1);
    }
    // faint hot trace on the line behind the leading sparks, fading as the pass ends
    const front = clamp(age / 650, 0, 1), trace = clamp(1 - (age - 300) / 600, 0, 1);
    if (trace > 0) {
      const x0 = c.x - (c.x - weldEdgeX) * front;
      ctx.globalAlpha = 0.28 * trace; ctx.fillStyle = hi ? '#3dff9a' : '#ff7a3c';
      ctx.fillRect(x0, c.y - 0.5, c.x - x0, 1);
    }
    ctx.lineWidth = 1.15; ctx.lineCap = 'butt';
    for (let i = 0; i < WELD_N; i++) {
      const p = weldP[i]; if (!p.on) continue;
      let x, y, vx, vy, alpha;
      if (!p.fell) {
        const t = (now - p.t0) / 1000;
        x = p.x + p.vx * t;
        // bounce along the line: small spits off it that fall back (high: upward spits, low: downward drips), so the
        // streaks tilt like real spatter instead of smearing flat along the line
        const v0 = hi ? -(34 + 40 * p.jit) : (26 + 34 * p.jit);
        const g = hi ? 300 : 240;
        const period = 2 * Math.abs(v0) / g;
        const tt = t % period;
        const off = Math.max(0, Math.abs(v0) * tt - 0.5 * g * tt * tt);
        y = hi ? c.y - 1 - off : c.y + 1 + off;
        vy = (tt < period / 2 ? -1 : 1) * (hi ? 1 : -1) * Math.abs(Math.abs(v0) - g * tt) * Math.exp(-t * 0.8);
        vx = p.vx;
        if (x <= weldEdgeX) {
          // falls off the left end: keeps some leftward drift and drops
          p.fell = true; p.ft = now; p.fx = weldEdgeX; p.fy = hi ? Math.min(y, c.y) : Math.max(y, c.y);
          p.fvx = p.vx * 0.22; p.fvy = hi ? 10 + 14 * p.jit : 26 + 26 * p.jit;
          p.fl = hi ? 420 + ((i * 5) % 5) * 45 : 520 + ((i * 5) % 5) * 50;
        }
        alpha = 0.95;
        if (now - p.t0 > 1100) { p.on = false; continue; }
      }
      if (p.fell) {
        const ft = (now - p.ft) / 1000, u = (now - p.ft) / p.fl;
        if (u >= 1) { p.on = false; continue; }
        x = p.fx + p.fvx * ft; y = p.fy + p.fvy * ft + (hi ? 300 : 380) * ft * ft;
        vx = p.fvx; vy = p.fvy + 2 * (hi ? 300 : 380) * ft;
        alpha = 0.95 * (1 - u * u);
      }
      alive++;
      const m = Math.hypot(vx, vy) || 1;
      const len = p.fell ? 2.5 + 3 * (1 - clamp((now - p.ft) / p.fl, 0, 1)) : 3 + 3.5 * (1 - clamp((now - p.t0) / 800, 0, 1));
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = tones[p.tone];
      if (p.fell) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - vx / m * len, y - vy / m * len); ctx.stroke(); }
      else { const tl = 2.2 + 1.6 * p.jit; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + tl, y + (hi ? tl * 0.7 : -tl * 0.7)); ctx.stroke(); ctx.fillStyle = tones[p.tone]; ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5); }
    }
    ctx.globalAlpha = 1;
    if (age >= WELD_MS || (age > 340 && !alive && bead <= 0)) { weldOn = false; for (let i = 0; i < WELD_N; i++) weldP[i].on = false; }
  }
  function fireWeld(kind) {
    if (reduceMo.matches || !rows.length || cycOn) return;
    const now = performance.now();
    if (now - weldLast < WELD_GAP) return;   // a run of new highs / lows does not turn into a continuous fountain
    weldLast = now; weldOn = true; weldT0 = now; weldSeq = 0; weldKind = kind === 'lo' ? 'lo' : 'hi';
    weldEdgeX = weldGeom(weldKind).edge;
    for (let i = 0; i < WELD_N; i++) weldP[i].on = false;
    paintFrame(now); kickFx();
  }
  function paintFrame(now) {
    const ctx = sizeFx(true);
    if (xfOn) {
      const p = xfHold ? 0.72 : clamp((now - xfT0) / 980, 0, 1);
      const drain = xfHold ? 0.42 : clamp((p - 0.12) / 0.7, 0, 1);
      stackN.up = Math.round(xfUp * (1 - drain)); stackN.dn = Math.round(xfDn * (1 - drain)); paintStack();
      const box = candleBox(), jade = '#3dff9a', red = '#ff5a48';
      if (xfUp) { const c = capOrigin(capUp); drawBeam(ctx, c.x, c.y, box ? box.r : c.x - 40, box ? box.t : c.y, p, jade); }
      if (xfDn) { const c = capOrigin(capDn); drawBeam(ctx, c.x, c.y, box ? box.r : c.x - 40, box ? box.b : c.y, p, red); }
      const dom = xfUp === xfDn ? (xfUp ? 'up' : 'dn') : xfUp > xfDn ? 'up' : 'dn';
      if (xfUp || xfDn) drawFill(ctx, box, p, dom === 'up' ? jade : red);
      if (!xfHold && p >= 1) { xfOn = false; stackN.up = 0; stackN.dn = 0; paintStack(); if (stackN.up || stackN.dn) decayStack(); }
    }
    if (surgeKind) {
      const p = surgeHold ? 0.78 : clamp((now - surgeT0) / 740, 0, 1);
      drawSurge(ctx, surgeKind, p, now);
      if (!surgeHold && p >= 1) surgeKind = '';
    }
    if (weldOn) drawWeld(ctx, now);
  }
  function kickFx() { if (!xfRaf) xfRaf = requestAnimationFrame(stepFx); }
  function stepFx(now) {
    xfRaf = 0; paintFrame(now);
    if ((xfOn && !xfHold) || (surgeKind && !surgeHold) || weldOn) xfRaf = requestAnimationFrame(stepFx);
  }
  function candleMs() { return (RANGES[cfg.chartRange]?.[0] || 15) * 60000; }
  function noteCandle(t, fire) {
    if (!t) return;
    if (fire && capT && t > capT && rolledT !== capT) { rolledT = capT; fireTransfer(false); }
    capT = t;
  }
  // 0.7.63: open the next candle on its own open timestamp, then discharge on that same frame.
  function syncLiveCandle(now) {
    if (cycOn || panX || !all.length || loadedPair !== pairOf()) return 0;
    const ms = candleMs();
    if (!(now >= all.at(-1).t + ms)) return 0;
    while (all.at(-1).t + ms <= now) {
      const last = all.at(-1), px = last.c;
      all.push({ t: last.t + ms, o: px, h: px, l: px, c: px, v: 0 });
    }
    win();
    return all.at(-1).t;
  }
  function commitRoll(newT) {
    if (!newT) return;
    draw();
    if (capT && newT > capT && rolledT !== capT) { rolledT = capT; fireTransfer(false); }
    capT = newT;
    tickDirty = false;
    armRoll();
  }
  function armRoll() {
    clearTimeout(rollT);
    if (cycOn || panX || !all.length) return;
    const next = all.at(-1).t + candleMs();
    rollT = setTimeout(() => { const opened = syncLiveCandle(Date.now()); if (opened) commitRoll(opened); else armRoll(); }, Math.max(16, next - Date.now() + 2));
  }
  function catchRoll() {
    const opened = syncLiveCandle(Date.now());
    if (opened) commitRoll(opened);
    else armRoll();
  }
  function fireTransfer(hold) {
    if (!stackN.up && !stackN.dn) {
      if (!hold) return;
      stackN.up = 6; stackN.dn = 4; paintStack();
    }
    if (reduceMo.matches && !hold) { stackN.up = 0; stackN.dn = 0; paintStack(); sizeFx(true); return; }
    xfUp = stackN.up; xfDn = stackN.dn; xfOn = true; xfHold = !!hold; xfT0 = performance.now();
    clearTimeout(decayT);
    paintFrame(xfT0);
    if (!hold) kickFx();
  }
  function fireSurge(kind, hold) {
    if (kind !== 'hi' && kind !== 'lo') return;
    const now = performance.now();
    if (!hold && now - surgeAt[kind] < 170) return;
    surgeAt[kind] = now;
    if (!hold && rows.length) { tickDirty = false; draw(); }
    const tag = kind === 'hi' ? mhi : mlo;
    tag.classList.remove('surge'); void tag.offsetWidth; tag.classList.add('surge');
    clearTimeout(surgeClear); surgeClear = setTimeout(() => tag.classList.remove('surge'), hold ? 4000 : 900);
    ripple(kind, hold);
    if (reduceMo.matches && !hold) return;
    surgeKind = kind; surgeHold = !!hold; surgeT0 = now;
    paintFrame(now);
    if (!hold) kickFx();
    if (!hold) fireWeld(kind);
  }
  function paintLadder(levels) {
    ladLv = levels || [];
    const yh = ylab.clientHeight || 1, tagH = ptag.offsetHeight || 18, lvY = (parseFloat(ptag.style.top) || 50) / 100 * yh;
    const hd = plad.querySelector('.plad-hd.usd'), hideTop = Math.max(7, ((hd ? hd.offsetTop + hd.offsetHeight : 8) + 4) / yh * 100);
    for (const s of ylab.querySelectorAll('span')) {
      const top = parseFloat(s.style.top) || 0;
      s.style.visibility = top < hideTop || Math.abs(top / 100 * yh - lvY) < tagH / 2 + 6 ? 'hidden' : '';
    }
    const satsLabs = [];
    for (const lv of ladLv) {
      if (lv.y / H * 100 < hideTop || Math.abs(lv.y / H * yh - lvY) < tagH / 2 + 6) continue;
      const s = h('span', null, fmtSats(satsAt(lv.v), fs)); s.style.top = (lv.y / H * 100) + '%'; satsLabs.push(s);
    }
    slab.replaceChildren(...satsLabs);
    const n = fs ? clamp(Math.floor(yh / 5), 48, 110) : clamp(Math.floor(yh / 4.2), 28, 64);
    heatN = n;
    if (ticksL.childElementCount !== n + 1 || ticksR.childElementCount !== n + 1) {
      const mk = () => Array.from({ length: n + 1 }, (_, i) => {
        const maj = i % (fs ? 5 : 6) === 0, mid = !maj && i % 2 === 0;
        const t = h('i', { class: maj ? 'mj' : mid ? 'md' : 'mn' }); t.style.top = (i / n * 100) + '%'; return t;
      });
      ticksL.replaceChildren(...mk()); ticksR.replaceChildren(...mk());
    }
    paintProfile();
    paintNear();
    if (pulseHold === 'both' || pulseHold === 'up') cascade('up', true);
    if (pulseHold === 'both' || pulseHold === 'dn') cascade('dn', true);
    if (waves.some(w => w.hold)) paintCandleWave(performance.now());
    if (ripHold) ripple(ripHold, true);
    plad.dataset.unit = unit; ptag.dataset.unit = unit;
    plad.querySelector('.plad-hd.sats').textContent = (cycOn || pairOf() === 'BTC/USD' || pairOf() === 'XBT/USD') ? 'SATS/$1' : 'SATS';
  }
  function heatTone(side, t, poc) {
    const u = clamp(t, 0, 1);
    if (side === 'buy') {
      if (poc) return '#ffe08a';
      if (u < 0.34) return '#1f7a5c';
      if (u < 0.68) return '#2fe39a';
      return '#7dffc0';
    }
    if (u < 0.34) return '#6e3430';
    if (u < 0.68) return '#e24a3c';
    return '#ffb15a';
  }
  function paintProfile() {
    const n = ticksL.childElementCount - 1;
    if (n < 1 || !rows.length) return;
    const buy = new Float64Array(n + 1), sell = new Float64Array(n + 1);
    for (const r of rows) {
      const ya = sy(r.h), yb = sy(r.l);
      let i0 = clamp(Math.floor(Math.min(ya, yb) / H * n), 0, n);
      let i1 = clamp(Math.ceil(Math.max(ya, yb) / H * n), 0, n);
      const share = (Number(r.v) || 0) / (i1 - i0 + 1);
      const bucket = r.c >= r.o ? buy : sell;
      for (let i = i0; i <= i1; i++) bucket[i] += share;
    }
    let maxBuy = 0, maxSell = 0, poc = 0, pocV = -1;
    for (let i = 0; i <= n; i++) {
      if (buy[i] > maxBuy) maxBuy = buy[i];
      if (sell[i] > maxSell) maxSell = sell[i];
      const tot = buy[i] + sell[i];
      if (tot > pocV) { pocV = tot; poc = i; }
    }
    const now = performance.now(), decay = heatAt ? Math.exp(-(now - heatAt) / 2400) : 0;
    const hb = heatBuy * decay, hs = heatSell * decay, live = heatI >= 0 && heatI <= n && heatAt && now - heatAt < 4200 && (hb > 0.04 || hs > 0.04);
    if (live) {
      buy[heatI] += maxBuy * 0.2 * Math.min(1, hb / 2.4);
      sell[heatI] += maxSell * 0.2 * Math.min(1, hs / 2.4);
      if (buy[heatI] > maxBuy) maxBuy = buy[heatI];
      if (sell[heatI] > maxSell) maxSell = sell[heatI];
    }
    const paint = (el, i, side, vol, max) => {
      const t = max > 0 ? Math.sqrt(vol / max) : 0;
      const isPoc = side === 'buy' && i === poc && pocV > 0;
      el.style.setProperty('--rw', (22 + 70 * t) + '%');
      el.style.setProperty('--ho', String(0.4 + 0.6 * Math.max(t, el.classList.contains('mj') ? 0.28 : 0)));
      el.style.setProperty('--rc', heatTone(side, t, isPoc));
      el.style.setProperty('--rg', isPoc || t > 0.78 ? (side === 'buy' ? '0 0 4px rgba(255,214,120,.75)' : '0 0 4px rgba(255,120,70,.7)') : 'none');
      el.classList.toggle('poc', isPoc);
      el.classList.toggle('live', live && i === heatI);
      el.classList.toggle('hot', t > 0.72);
    };
    for (let i = 0; i <= n; i++) {
      paint(ticksL.children[i], i, 'buy', buy[i], maxBuy);
      paint(ticksR.children[i], i, 'sell', sell[i], maxSell);
    }
    plad.dataset.vp = '1';
    plad.dataset.poc = String(poc);
  }
  function setUnit(next) {
    unit = next === 'sats' ? 'sats' : 'usd';
    try { localStorage.setItem(UNIT_KEY, unit); } catch {}
    plad.dataset.unit = unit; ptag.dataset.unit = unit; ptag.dataset.v = '';
    live(); paintLast(lastPx ?? tickers.get(pairOf())?.last ?? all.at(-1)?.c); if (rows.length) draw();
  }
  ptag.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setUnit(unit === 'usd' ? 'sats' : 'usd'); });
  ptag.addEventListener('pointerdown', e => e.stopPropagation());
  // 0.7.61: tap / click the left ladder half for USD, the right half for SATS. A swipe still scrolls the page.
  let ladTap = null;
  const ladMoved = (a, e) => Math.hypot(e.clientX - a.x, e.clientY - a.y) > 8;
  plad.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.ptag')) { ladTap = null; return; }
    ladTap = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  plad.addEventListener('pointerup', e => {
    if (!ladTap || ladTap.id !== e.pointerId) return;
    const moved = ladMoved(ladTap, e); ladTap = null;
    if (moved || e.target.closest('.ptag')) return;
    const r = plad.getBoundingClientRect();
    setUnit((e.clientX - r.left) < r.width / 2 ? 'usd' : 'sats');
  });
  plad.addEventListener('pointercancel', () => { ladTap = null; });
  panel.addEventListener('omakar-proof', e => {
    const d = e.detail || {};
    if (d.unit) setUnit(d.unit);
    if (d.pulse === 'both' || d.pulse === 'up') firePulse('up', true);
    if (d.pulse === 'both' || d.pulse === 'dn') firePulse('dn', true);
    if (d.stack) { stackN.up = clamp(d.stack.up | 0, 0, 8); stackN.dn = clamp(d.stack.dn | 0, 0, 8); paintStack(); }
    if (d.transfer) fireTransfer(true);
    if (d.surge === 'hi' || d.surge === 'lo') fireSurge(d.surge, true);
  });
  load();
  return { unmount() { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointermove', onMobPtrMove); window.removeEventListener('pointerup', onMobPtrUp); window.removeEventListener('pointercancel', onMobPtrUp); window.removeEventListener('touchmove', onMobTouchMove); offSel(); offTick(); clearInterval(iv); clearInterval(re); clearTimeout(ptTimer); clearTimeout(decayT); clearTimeout(pulseT); clearTimeout(cascT); clearTimeout(ripT); clearTimeout(surgeClear); clearTimeout(rollT); clearTimeout(waveClearT); weldOn = false; cancelAnimationFrame(xfRaf); cancelAnimationFrame(waveRaf); } };
}
// ----- 0.7.18 preview: Bitcoin cycle model (pure, from the chart's own Kraken weekly candles) -----
const CYC_PAIR = 'BTC/USD', WK = 6048e5, MONU = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// Widely cited cycle tops and bottoms (UTC). The week and price used are looked up in the weekly candles within ±10 weeks of each date.
const CYCLE_PIVOTS = [['2013-12-04', 'top'], ['2015-01-14', 'bot'], ['2017-12-17', 'top'], ['2018-12-15', 'bot'], ['2021-11-10', 'top'], ['2022-11-21', 'bot'], ['2025-10-06', 'top']];
const HALVINGS = [['2012-11-28', 1], ['2016-07-09', 2], ['2020-05-11', 3], ['2024-04-20', 4]];   // block 210k, 420k, 630k, 840k
const cmy = t => t == null ? '' : MONU[new Date(t).getUTCMonth()] + " '" + String(new Date(t).getUTCFullYear()).slice(2);
const cmd = t => MONU[new Date(t).getUTCMonth()] + ' ' + new Date(t).getUTCDate() + ' ' + new Date(t).getUTCFullYear();
const usd = v => '$' + (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2));
const sub = n => String(50 / 2 ** n);
const wkTxt = w => w + ' wk · ' + (w / 52.18).toFixed(1) + ' yr';
const pctTxt = p => p.kind === 'bull' ? (p.partial ? '≥ +' : '+') + Math.round(p.pct).toLocaleString('en-US') + '%' : '−' + Math.round(-p.pct) + '%' + (p.ongoing ? ' so far' : '');
const estHalving = hgt => { const now = Date.now(), hh = hgt > 0 ? hgt : 840000 + Math.floor((now - Date.UTC(2024, 3, 20, 0, 9)) / 6e5), idx = Math.ceil((hh + 1) / EPOCH); return { t: etaOf(hh, idx, now), idx, live: hgt > 0 }; };
// Accumulation rule (cycle-clarity preview): the base is the first 12 weekly candles after the cycle-bottom week. Its ceiling is the
// highest weekly CLOSE of those 12 weeks. Accumulation runs from the bottom until the first later weekly close above that ceiling
// (the breakout week); the breakout week starts the bull markup. Same rule for every cycle, computed from the Kraken weekly candles.
const ACC_BASE_WK = 12;
function cycleModel(rows) {
  if (!rows?.length) return null;
  const hiOf = r => r.h > 3 * Math.max(r.o, r.c) ? Math.max(r.o, r.c) : r.h, loOf = r => r.l < Math.min(r.o, r.c) / 3 ? Math.min(r.o, r.c) : r.l;   // skip single bad prints (Kraken has a $4,000 wick in the Nov 7 2013 week)
  const piv = [];
  for (const [d, k] of CYCLE_PIVOTS) {
    const t = Date.parse(d + 'T00:00:00Z'); let b = null;
    rows.forEach((r, i) => { if (Math.abs(r.t - t) > 10 * WK) return; const v = k === 'top' ? hiOf(r) : loOf(r); if (!b || (k === 'top' ? v > b.v : v < b.v)) b = { i, t: r.t, v, k }; });
    if (b) piv.push(b);
  }
  if (!piv.length) return null;
  const last = piv.at(-1);
  if (last.k === 'top' && last.i < rows.length - 1) { let b = null; for (let i = last.i + 1; i < rows.length; i++) { const v = loOf(rows[i]); if (!b || v < b.v) b = { i, t: rows[i].t, v, k: 'bot', ongoing: true }; } piv.push(b); }
  const seq = piv[0].k === 'top' ? [{ i: 0, t: rows[0].t, v: loOf(rows[0]), k: 'bot', start: true }, ...piv] : piv;
  const phases = []; let nb = 0, nr = 0;
  for (let j = 1; j < seq.length; j++) {
    const a = seq[j - 1], b = seq[j], kind = b.k === 'top' ? 'bull' : 'bear', endT = b.ongoing ? rows.at(-1).t : b.t;
    const p = { kind, n: kind === 'bull' ? ++nb : ++nr, a, b, endT, pct: (b.v / a.v - 1) * 100, weeks: Math.round((endT - a.t) / WK), partial: !!a.start, ongoing: !!b.ongoing };
    if (kind === 'bear') { for (let i = b.i + 1; i < rows.length; i++) if (hiOf(rows[i]) > a.v) { p.retake = { t: rows[i].t, weeks: Math.round((rows[i].t - b.t) / WK) }; break; } if (!p.retake) p.need = (a.v / rows.at(-1).c - 1) * 100; }
    phases.push(p);
  }
  // cycle-clarity preview: accumulation after each confirmed cycle bottom (see ACC_BASE_WK rule below)
  for (const p of phases) {
    if (p.kind !== 'bull' || p.a.k !== 'bot' || p.a.i + ACC_BASE_WK >= rows.length) continue;
    let mx = -Infinity, mi = -1;
    for (let i = p.a.i + 1; i <= p.a.i + ACC_BASE_WK; i++) if (rows[i].c > mx) { mx = rows[i].c; mi = i; }
    for (let i = p.a.i + ACC_BASE_WK + 1; i <= p.b.i; i++) if (rows[i].c > mx) { p.acc = { t: rows[i].t, i, c: rows[i].c, ceil: mx, ceilT: rows[mi].t, weeks: Math.round((rows[i].t - p.a.t) / WK) }; break; }
  }
  return { phases, pivots: seq.filter(q => !q.start), bulls: nb, bears: nr };
}
// 0.7.16: calendar timeline for the full-screen chart. Picks the finest unit that keeps labels ~90px apart: minutes, hours, days, weeks, months, years; boundaries (midnight, month, year) are the bold labels.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], p2 = n => String(n).padStart(2, '0');
const T_UNITS = [[60000, 'm'], [120000, 'm'], [300000, 'm'], [600000, 'm'], [900000, 'm'], [1800000, 'm'], [3600000, 'm'], [7200000, 'm'], [10800000, 'm'], [21600000, 'm'], [43200000, 'm'], [86400000, 'd', 1], [172800000, 'd', 2], [604800000, 'w'], [2629800000, 'M', 1], [5259600000, 'M', 2], [7889400000, 'M', 3], [15778800000, 'M', 6], [31557600000, 'Y', 1], [63115200000, 'Y', 2], [157788000000, 'Y', 5], [315576000000, 'Y', 10]];
function timeTicks(t0, t1, maxN) {
  const span = t1 - t0, u = T_UNITS.find(x => span / x[0] <= maxN) || T_UNITS.at(-1), ms = u[0], kind = u[1], k = u[2] || 1, out = [], d0 = new Date(t0);
  if (kind === 'm') {
    const m0 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()).getTime();
    for (let t = m0 + Math.ceil((t0 - m0) / ms) * ms, n = 0; t <= t1 && n < 60; t += ms, n++) { const d = new Date(t), mid = d.getHours() === 0 && d.getMinutes() === 0; out.push({ t, major: mid, text: mid ? MON[d.getMonth()] + ' ' + d.getDate() : p2(d.getHours()) + ':' + p2(d.getMinutes()) }); }
  } else if (kind === 'd' || kind === 'w') {
    for (let d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()), n = 0; d.getTime() <= t1 && n < 400; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), n++) {
      if (d.getTime() < t0) continue;
      if (kind === 'w') { if (d.getDay() !== 1) continue; const first = d.getDate() <= 7; out.push({ t: d.getTime(), major: first, text: first && d.getMonth() === 0 ? String(d.getFullYear()) : MON[d.getMonth()] + ' ' + d.getDate() }); continue; }
      if (k === 2 && Math.round((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000) % 2) continue;
      const first = d.getDate() === 1; out.push({ t: d.getTime(), major: first, text: first ? (d.getMonth() === 0 ? String(d.getFullYear()) : MON[d.getMonth()]) : String(d.getDate()) });
    }
  } else if (kind === 'M') {
    for (let y = d0.getFullYear(), m = d0.getMonth(), n = 0; n < 400; m++, n++) { if (m > 11) { m = 0; y++; } const t = new Date(y, m, 1).getTime(); if (t > t1) break; if (t < t0 || m % k) continue; out.push({ t, major: m === 0, text: m === 0 ? String(y) : MON[m] }); }
  } else {
    for (let y = Math.ceil(d0.getFullYear() / k) * k, n = 0; n < 100; y += k, n++) { const t = new Date(y, 0, 1).getTime(); if (t > t1) break; if (t >= t0) out.push({ t, major: true, text: String(y) }); }
  }
  return out;
}
// age label: minutes and hours for short ranges, days and weeks for longer ones, months and years for 1Y and up
function ageText(t, live) {
  if (live) return 'NOW';
  const m = Math.max(0, (Date.now() - t) / 60000), n = v => Math.max(1, Math.round(v));
  if (m < 60) return n(m) + 'M AGO';
  const hr = m / 60; if (hr < 48) return n(hr) + 'H AGO';
  const d = hr / 24; if (d < 14) return n(d) + 'D AGO';
  if (d < 84) return n(d / 7) + 'W AGO';
  if (d < 730) return n(d / 30.44) + 'MO AGO';
  const y = d / 365.25; return (y < 10 ? y.toFixed(1).replace('.0', '') : Math.round(y)) + 'Y AGO';
}
function nice(x) { const p = 10 ** Math.floor(Math.log10(x || 1)); const f = x / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
function fmtAxis(v) { return v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 10 ? v.toFixed(1) : v.toFixed(3); }
function fmtSats(v, fine) {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v), trim = s => s.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  if (a >= 1e6) return trim((v / 1e6).toFixed(2)) + 'M';
  if (a >= 1e4) { const k = v / 1e3, d = fine ? (Math.abs(k) >= 100 ? 1 : 2) : (Math.abs(k) >= 100 ? 0 : 1); return trim(k.toFixed(d)) + 'K'; }
  if (fine && a < 100) return trim(a >= 10 ? v.toFixed(1) : v.toFixed(2));
  return Math.round(v).toLocaleString('en-US');
}
function fmtSatsLive(v) {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'M';
  if (a >= 1e5) return (v / 1e3).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + 'K';
  const d = a >= 100 ? 1 : 2;
  return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function fmtT(t, mode) {
  const d = new Date(t); const p = n => String(n).padStart(2, '0');
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`, md = `${p(d.getMonth() + 1)}/${p(d.getDate())}`;
  if (mode === 'my') return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + "'" + String(d.getFullYear()).slice(2);
  if (mode === 'full') return d.getFullYear() + '-' + md.replace('/', '-');
  return mode === 'tip' ? `${md} ${hm}` : mode === 'day' ? md : hm;
}
