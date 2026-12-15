import { h, bus, setChip, fmtPrice, fmtCompact, pathPoints, clamp } from '../util.js';
import { tickers, ohlc } from '../kraken.js';
import { getFinnhubKey } from '../config.js';

const RANGES = { '1H': [1, 60], '24H': [15, 96], '7D': [60, 168], '30D': [240, 180], '1Y': [1440, 365], '5Y': [10080, 260], 'ALL': [10080, 0] };   // 5Y and ALL are weekly candles (Kraken serves ~690 weeks, back to Oct 2013); ALL = every candle Kraken has
export const meta = { title: 'Chart', serial: 'CHT-0001', chip: true };
// 0.3.7 preview: quick sketches (horizontal line · rectangle · freehand pen) live only in memory for this page load: never saved, never exported.
// Shapes are anchored to time + price, so they follow the chart when it is panned or the range changes. Cleared on reload, on symbol change, or with the clear key.
const sketches = [];
const W = 500, H = 200, TOP = 14, BOT = 44;

export function mount(body, { cfg, panel, save, toast }) {
  const ttl = panel.querySelector('.ttl'), st = panel.querySelector('.chip-st');
  const btns = Object.keys(RANGES).map(r => h('button', { class: 'kc sm', 'aria-pressed': String(cfg.chartRange === r), onclick: () => { cfg.chartRange = r; save(); btns.forEach(b => b.setAttribute('aria-pressed', String(b.textContent === r))); load(); } }, r));
  const styles = [['line', 'Line'], ['candles', 'Candles']].map(([k, lab]) => h('button', { class: 'kc sm cstyle', type: 'button', 'aria-pressed': String((cfg.chartStyle || 'line') === k), onclick: () => { cfg.chartStyle = k; save(); styles.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k))); draw(); }, 'data-k': k }, lab));
  panel.querySelector('.ph .sp').after(h('span', { class: 'range styles', role: 'group', 'aria-label': 'Chart style' }, styles), h('span', { class: 'range' }, btns));
  const grid = h('svg:g', { class: 'cg' }), area = h('svg:polygon', { class: 'carea' }), vol = h('svg:g', { class: 'cvol' }), line = h('svg:polyline', { class: 'cline' });
  const cx1 = h('svg:line', { class: 'cross' }), cx2 = h('svg:line', { class: 'cross' }), hv = h('svg:line', { class: 'hcross' }), hx = h('svg:line', { class: 'hcross' });
  const cand = h('svg:g', { class: 'ccand' }), sk = h('svg:g', { class: 'sketch', 'clip-path': 'url(#skclip)' });
  const svg = h('svg:svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' }, grid, area, vol, line, cand, sk, cx1, cx2, hv, hx, h('svg:clipPath', { id: 'skclip' }, h('svg:rect', { x: 0, y: 0, width: W, height: H })));
  const ylab = h('div', { class: 'ylab' }), xlab = h('div', { class: 'xlab' });
  const mhi = h('div', { class: 'mark hi' }), mlo = h('div', { class: 'mark lo' }), dot = h('div', { class: 'cdot ptr' }), plink = h('div', { class: 'plink' }), tip = h('div', { class: 'ctip' }), ptag = h('div', { class: 'ptag', 'aria-label': 'Live price' });
  const msg = h('div', { class: 'cmsg' }, 'Loading…');
  // sketch tool bar (square keys, top-left of the plot) + full screen
const ic = (...d) => h('svg:svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt' }, d.map(x => h('svg:path', { d: x })));
  const tools = { h: ['Horizontal line', ic('M1 7H13', 'M1 4.5V9.5', 'M13 4.5V9.5')], r: ['Rectangle', ic('M2.5 3.5H11.5V10.5H2.5Z')], p: ['Freehand pen', ic('M1.5 11L4.5 5L7.5 9L10 3.5L12.5 8')] };
  let tool = null;
  const toolBtns = Object.entries(tools).map(([k, [lab, icon]]) => h('button', { class: 'sk-b', type: 'button', 'data-tool': k, 'aria-pressed': 'false', 'aria-label': lab, title: lab + ' (H / R / P in full screen)', onclick: () => pickTool(k) }, icon));
  const clearBtn = h('button', { class: 'sk-b', type: 'button', 'aria-label': 'Clear sketches', title: 'Clear sketches (C in full screen)', onclick: () => clearSketch() }, ic('M3 3L11 11', 'M11 3L3 11'));
  const fsBtn = h('button', { class: 'sk-b sk-fs', type: 'button', 'aria-label': 'Full screen chart', title: 'Full screen chart', 'aria-pressed': 'false', onclick: () => setFs(!fs) }, ic('M1 5V1H5', 'M9 1H13V5', 'M13 9V13H9', 'M5 13H1V9'));
  const bar = h('div', { class: 'sk-bar', role: 'group', 'aria-label': 'Sketch tools' }, h('span', { class: 'sk-lab' }, 'Sketch'), toolBtns, clearBtn, h('span', { class: 'sk-sep' }), fsBtn,
    h('span', { class: 'sk-hint' }, 'Drag or arrows: pan · H R P: draw · C: clear · Home: reset · Esc: exit'));
  const wrap = h('div', { class: 'chart-wrap' }, svg, ylab, xlab, mhi, mlo, plink, dot, ptag, tip, msg, bar);
  const stat = (lab, i) => { const b = h('b', null, '—'); return [h('div', { class: 'stat' }, h('span', { class: 'tidx' }, '.0' + i), h('label', null, lab), b), b]; };
  const S = ['Last', 'Open', 'High', 'Low', 'Volume'].map((l, i) => stat(l, i + 1));
  body.append(wrap, h('div', { class: 'stats' }, S.map(s => s[0])));   // 0.6.6 (Nik): the BTC stats row under the chart is gone; its cells moved to the tape, the freed height goes to the chart
  let rows = [], all = [], sym, lo, hi, vmax, seq = 0, hp = null, panX = 0, panY = 0, fs = false, cur = null, drag = null;
  // window of `all` that is on screen: the selected range, shifted back in time by panX candles (full screen only)
  const rangeN = () => RANGES[cfg.chartRange][1] || all.length || 1;
  function win() { const n = rangeN(); panX = clamp(panX, 0, Math.max(0, all.length - n)); const end = all.length - Math.round(panX); rows = all.slice(Math.max(0, end - n), end); }
  const sx = i => cfg.chartStyle === 'candles' ? (i + 0.5) * W / rows.length : i * W / Math.max(1, rows.length - 1);
  const sy = v => TOP + (hi - v) / (hi - lo || 1) * (H - TOP - BOT);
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
    const closes = rows.map(r => r.c);
    lo = Math.min(...rows.map(r => r.l)); hi = Math.max(...rows.map(r => r.h)); vmax = Math.max(...rows.map(r => r.v)) || 1;
    const pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    { const sp = hi - lo; lo += panY * sp; hi += panY * sp; }   // vertical pan (full screen)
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
      const s = h('span', null, fmtT(rows[i].t, ['1H', '24H'].includes(cfg.chartRange) ? 'hm' : ['5Y', 'ALL'].includes(cfg.chartRange) ? 'my' : 'day')); s.style.left = clamp(x / W * 100, 3, 97) + '%'; xl.push(s);
    }
    grid.replaceChildren(...lines); ylab.replaceChildren(...labs); xlab.replaceChildren(...xl);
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
    mk(mhi, ih, rows[ih].h, 'HIGH', fmtPrice(rows[ih].h));
    mk(mlo, il, rows[il].l, 'LOW', fmtPrice(rows[il].l));
    age(mhi, ih, 'r'); age(mlo, il, 'l');
    live(); hov();
    drawSketch();
    const k = tickers.get(pairOf());
    S[0][1].textContent = fmtPrice(k?.last ?? closes.at(-1));   // always the live price, even while hovering an older candle
    S[1][1].textContent = fmtPrice(rows[0].o);
    S[2][1].textContent = fmtPrice(Math.max(...rows.map(r => r.h)));
    S[3][1].textContent = fmtPrice(Math.min(...rows.map(r => r.l)));
    S[4][1].textContent = fmtCompact(rows.reduce((a, r) => a + r.v, 0)) + ' ' + (sym || '');
  }
  // 0.7.5 (Nik): the live price lives on the right price axis (a solid tag that rides up and down with the live price, clamped to the edge with an arrow when it is off screen);
  // the mouse gets its own label that follows the pointer and reads the price under it. The live tag never moves with the mouse.
  let ptP = null, ptPair = null, ptTimer = 0;
  function live() {
    const k = tickers.get(pairOf()), p = k?.last ?? all.at(-1)?.c; if (p == null || !rows.length) return;
    const y = sy(p), off = y < 0 ? 'up' : y > H ? 'dn' : '', cur = rows.at(-1) === all.at(-1), x = sx(rows.length - 1);
    const t = fmtPrice(p);
    if (ptag.dataset.v !== t) {
      // 0.7.9 (Nik): a real move (same pair, price changed) blinks the corner arrow + half the frame and tints only the digits that changed
      const prev = ptag.dataset.v || '', pair = pairOf(), dir = ptP != null && ptPair === pair && prev && p !== ptP ? (p > ptP ? 'up' : 'dn') : '';
      ptag.dataset.v = t;
      const sc = h('span', { class: 'pt-sc', 'aria-hidden': 'true' }, ylab.querySelector('span')?.textContent || t), gh = h('span', { class: 'pt-g dseg' }, t);
      const lv = h('span', { class: 'pt-l dseg' }, ...[...t].map((c, i) => { const j = i - (t.length - prev.length); return h('span', { class: dir && /\d/.test(c) && prev[j] !== c ? 'pt-c ' + dir : 'pt-c' }, c); }));
      ptag.replaceChildren(sc, h('span', { class: 'pt-d dseg' }, gh, lv));
      if (dir) { ptag.removeAttribute('data-tick'); void ptag.offsetWidth; ptag.dataset.tick = dir; clearTimeout(ptTimer); ptTimer = setTimeout(() => ptag.removeAttribute('data-tick'), 1100); }
    }
    ptP = p; ptPair = pairOf();
    ptag.dataset.dir = off;
    ptag.style.top = (clamp(y, 0, H) / H * 100) + '%'; ptag.dataset.off = off;
    for (const [l, a] of [[cx1, ['x1', x, 'x2', x, 'y1', 0, 'y2', H]], [cx2, ['x1', 0, 'x2', W, 'y1', y, 'y2', y]]]) for (let j = 0; j < a.length; j += 2) l.setAttribute(a[j], a[j + 1]);
    cx1.style.display = cur ? '' : 'none'; cx2.style.display = off ? 'none' : '';
    const show = cur && !off;
    dot.style.display = 'none'; plink.style.display = show ? '' : 'none';
    const slot = W / rows.length, half = (cfg.chartStyle === 'candles' ? slot * 0.31 : 0) + 3;
    pct(dot, Math.min(W, x + half), y);
    const cw = wrap.clientWidth || 1, gapPx = ptag.offsetLeft - cw;
    plink.style.left = '100%'; plink.style.top = (y / H * 100) + '%';
    plink.style.width = gapPx + 'px';
  }
  function hov() {
    if (!hp || !rows.length) { hv.style.display = hx.style.display = tip.style.display = 'none'; return; }
    const n = rows.length, i = clamp(cfg.chartStyle === 'candles' ? Math.floor(hp.x / W * n) : Math.round(hp.x / W * (n - 1)), 0, n - 1), x = sx(i);
    for (const [l, a] of [[hv, ['x1', x, 'x2', x, 'y1', 0, 'y2', H]], [hx, ['x1', 0, 'x2', W, 'y1', hp.y, 'y2', hp.y]]]) for (let j = 0; j < a.length; j += 2) l.setAttribute(a[j], a[j + 1]);
    hv.style.display = hx.style.display = tip.style.display = '';
    pct(tip, hp.x, hp.y); tip.classList.toggle('flip', hp.x > W * 0.7); tip.classList.toggle('low', hp.y < H * 0.18);
    tip.replaceChildren(h('b', null, fmtPrice(yP(hp.y))), h('em', null, ['5Y', 'ALL'].includes(cfg.chartRange) ? 'wk ' + fmtT(rows[i].t, 'full') : fmtT(rows[i].t, 'tip')));
  }
  wrap.addEventListener('pointermove', e => { if (!rows.length) return; const r = wrap.getBoundingClientRect(); hp = { x: clamp((e.clientX - r.left) / r.width * W, 0, W), y: clamp((e.clientY - r.top) / r.height * H, 0, H) }; hov(); });
  wrap.addEventListener('pointerleave', () => { hp = null; hov(); });
  // ----- sketches (memory only) -----
  const tX = t => { const t0 = rows[0].t, t1 = rows.at(-1).t; return sx(t1 > t0 ? (t - t0) / (t1 - t0) * (rows.length - 1) : 0); };
  const xT = x => { const n = rows.length, t0 = rows[0].t, t1 = rows.at(-1).t, f = cfg.chartStyle === 'candles' ? x * n / W - 0.5 : x * (n - 1) / Math.max(1, W) ; return n > 1 ? t0 + f / (n - 1) * (t1 - t0) : t0; };
  const pY = p => sy(p), yP = y => hi - (y - TOP) / (H - TOP - BOT) * (hi - lo);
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
    fs = on; panel.classList.toggle('fs', on); fsBtn.setAttribute('aria-pressed', String(on));
    fsBtn.setAttribute('aria-label', on ? 'Exit full screen chart' : 'Full screen chart'); fsBtn.title = on ? 'Exit full screen (Esc)' : 'Full screen chart';
    if (on) window.addEventListener('keydown', onKey, true); else { window.removeEventListener('keydown', onKey, true); panX = 0; panY = 0; drag = null; wrap.classList.remove('panning'); }
    win(); draw(); requestAnimationFrame(() => { draw(); requestAnimationFrame(draw); });
    fsBtn.focus();
  }
  function onKey(e) {
    if (!fs || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input,textarea,select')) return;
    const k = e.key, n = rangeN(), stepX = Math.max(1, Math.round(n * 0.1)); let hit = true;
    if (k === 'Escape') { setFs(false); e.preventDefault(); e.stopPropagation(); return; }
    else if (k === 'ArrowLeft') panX += stepX; else if (k === 'ArrowRight') panX -= stepX;
    else if (k === 'ArrowUp') panY += 0.1; else if (k === 'ArrowDown') panY -= 0.1;
    else if (k === 'Home') { panX = 0; panY = 0; }
    else if (k.toLowerCase() === 'h') pickTool('h'); else if (k.toLowerCase() === 'r') pickTool('r'); else if (k.toLowerCase() === 'p') pickTool('p');
    else if (k.toLowerCase() === 'c') clearSketch();
    else hit = false;
    if (hit) { e.preventDefault(); e.stopPropagation(); win(); draw(); }
  }
  wrap.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('.sk-bar') || !rows.length) return;
    const b = wrap.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * W, y = (e.clientY - b.top) / b.height * H;
    if (tool) {
      e.preventDefault(); wrap.setPointerCapture(e.pointerId);
      cur = tool === 'h' ? { k: 'h', p: yP(y) } : tool === 'r' ? { k: 'r', t1: xT(x), p1: yP(y), t2: xT(x), p2: yP(y) } : { k: 'p', pts: [[xT(x), yP(y)]] };
      drag = { b }; drawSketch();
    } else if (fs) {
      e.preventDefault(); wrap.setPointerCapture(e.pointerId); wrap.classList.add('panning');
      drag = { pan: true, x: e.clientX, y: e.clientY, px: panX, py: panY, b };
    }
  });
  wrap.addEventListener('pointermove', e => {
    if (!drag) return;
    const b = drag.b;
    if (drag.pan) { panX = drag.px + (e.clientX - drag.x) / (b.width / Math.max(1, rows.length)); panY = drag.py + (e.clientY - drag.y) / (b.height * (H - TOP - BOT) / H); win(); draw(); return; }
    const x = clamp((e.clientX - b.left) / b.width * W, 0, W), y = clamp((e.clientY - b.top) / b.height * H, 0, H);
    if (cur.k === 'h') cur.p = yP(y); else if (cur.k === 'r') { cur.t2 = xT(x); cur.p2 = yP(y); } else cur.pts.push([xT(x), yP(y)]);
    drawSketch();
  });
  const endDrag = () => {
    if (!drag) return;
    if (cur && (cur.k !== 'p' || cur.pts.length > 1) && (cur.k !== 'r' || cur.t1 !== cur.t2 || cur.p1 !== cur.p2)) sketches.push(cur);
    cur = null; drag = null; wrap.classList.remove('panning'); drawSketch();
  };
  wrap.addEventListener('pointerup', endDrag); wrap.addEventListener('pointercancel', endDrag);
  function pairOf() { return (cfg.symbols.find(s => s.sym === cfg.selected) || cfg.symbols[0])?.pair; }
  async function load() {
    const pair = pairOf(); const my = ++seq;
    if (!pair) { msg.textContent = 'No symbols · press E'; return; }
    const sel = cfg.symbols.find(s => s.pair === pair);
    if (sel?.src === 'finnhub') {
      rows = []; all = []; line.setAttribute('points', ''); area.setAttribute('points', ''); cand.replaceChildren(); vol.replaceChildren();
      ttl.textContent = 'Chart · ' + sel.sym;
      msg.textContent = getFinnhubKey() ? `${sel.sym} · Finnhub free plan has no chart candles (price shows in Markets)` : `${sel.sym} · needs data key · add your free Finnhub key in build mode (E)`;
      setChip(st, 'off', 'No candles'); return;
    }
    sym = pair.split('/')[0].replace(/x$/, ''); ttl.textContent = 'Chart · ' + pair.replace('x/', ' x / ').replace('/', ' / ');
    const [iv] = RANGES[cfg.chartRange];
    setChip(st, 'connecting', 'OHLC');
    try {
      const r = await ohlc(pair, iv); if (my !== seq) return;
      all = r; panX = 0; panY = 0; win(); msg.textContent = rows.length ? '' : 'No data for this range';
      setChip(st, 'live', 'Kraken OHLC · ' + cfg.chartRange); draw();
    } catch (e) {
      if (my !== seq) return;
      setChip(st, navigator.onLine ? 'error' : 'offline', 'OHLC · ' + (navigator.onLine ? 'unavailable' : 'offline'));
      if (!rows.length) msg.textContent = 'Chart data unavailable · retrying';
      setTimeout(() => my === seq && load(), 30000);
    }
  }
  const offSel = bus.on('select', () => { lastPx = null; sketches.length = 0; cur = null; load(); });
  let tickDirty = false;
  // LAST follows the live ticker immediately on every tick (Nik, Dec 8); the chart line redraws at most once a second.
  let lastPx = null;
  const offTick = bus.on('tick', ({ pair, t }) => {
    if (pair !== pairOf()) return;
    const b = S[0][1]; if (lastPx != null && t.last !== lastPx) { b.dataset.dir = t.last > lastPx ? 'up' : 'dn'; b.classList.remove('blip'); void b.offsetWidth; b.classList.add('blip'); }
    lastPx = t.last; b.textContent = fmtPrice(t.last);
    if (all.length) { const r = all.at(-1); r.c = t.last; r.h = Math.max(r.h, t.last); r.l = Math.min(r.l, t.last); tickDirty = true; live(); }
  });
  const iv = setInterval(() => { if (tickDirty) { tickDirty = false; draw(); } }, 1000);
  const re = setInterval(() => !document.hidden && load(), 5 * 60000);
  load();
  return { unmount() { window.removeEventListener('keydown', onKey, true); offSel(); offTick(); clearInterval(iv); clearInterval(re); } };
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
function fmtT(t, mode) {
  const d = new Date(t); const p = n => String(n).padStart(2, '0');
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`, md = `${p(d.getMonth() + 1)}/${p(d.getDate())}`;
  if (mode === 'my') return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + "'" + String(d.getFullYear()).slice(2);
  if (mode === 'full') return d.getFullYear() + '-' + md.replace('/', '-');
  return mode === 'tip' ? `${md} ${hm}` : mode === 'day' ? md : hm;
}
