import { h, bus, chip, setChip, fmtPrice, pathPoints } from '../util.js';
import { tickers, feed, watch, ohlc } from '../kraken.js';

export const meta = { title: 'Markets', serial: 'MKT-0001', chip: true };
export function mount(body, { cfg, panel, save }) {
  const st = panel.querySelector('.chip-st');
  setChip(st, feed.state === 'live' ? 'live' : feed.state, 'Kraken · ' + (feed.state === 'live' ? 'WS live' : feed.state));
  const tiles = new Map();
  cfg.symbols.forEach((s, i) => {
    const price = h('div', { class: 'price' }, '—'), chg = h('div', { class: 'chg' }), poly = h('svg:polyline');
    const spark = h('svg:svg', { class: 'spark', viewBox: '0 0 100 30', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, poly);
    const stale = h('span', { class: 'stale' });
    const el = h('button', { class: 'tile', 'aria-pressed': String(cfg.selected === s.sym), 'aria-label': `${s.sym} ${s.name}`, onclick: () => select(s.sym) },
      h('div', { class: 't-top' }, h('span', { class: 'sym', text: s.sym }), s.stock ? h('span', { class: 'xtag', title: 'Kraken tokenized stock (xStock): tracks the share price, not an official exchange quote' }, 'x') : null, h('span', { class: 'tidx' }, '.' + String(i + 1).padStart(2, '0'))),
      h('div', { class: 'tname', text: s.name || s.pair }), price, chg, spark, stale);
    body.append(el);
    tiles.set(s.pair, { s, el, price, chg, poly, spark, stale, hist: [], dirty: true, lastPx: null });
  });
  function select(sym) {
    cfg.selected = sym; save();
    for (const t of tiles.values()) t.el.setAttribute('aria-pressed', String(t.s.sym === sym));
    bus.emit('select', sym);
  }
  function paint(t) {
    const k = tickers.get(t.s.pair);
    if (!k) return;
    const up = (k.pct ?? 0) >= 0;
    if (t.lastPx != null && k.last !== t.lastPx) {
      const cls = k.last > t.lastPx ? 'f-up' : 'f-dn';
      t.price.classList.add(cls); setTimeout(() => t.price.classList.remove(cls), 450);
    }
    t.lastPx = k.last;
    t.price.textContent = fmtPrice(k.last);
    t.chg.className = 'chg ' + (up ? 'up' : 'dn');
    t.chg.replaceChildren(h('i', { class: 'tri' }), (up ? '+' : '−') + Math.abs(k.pct ?? 0).toFixed(2) + '%', h('span', { class: 'g' }, '24H'));
    t.stale.textContent = k.stale ? 'LAST KNOWN' : '';
    if (t.hist.length) {
      const vals = [...t.hist, k.last];
      t.poly.setAttribute('points', pathPoints(vals, 100, 30, 2));
      t.spark.setAttribute('class', 'spark ' + (vals.at(-1) >= vals[0] ? 'up' : 'dn'));
    }
  }
  for (const t of tiles.values()) paint(t);
  const offTick = bus.on('tick', ({ pair }) => { const t = tiles.get(pair); if (t) t.dirty = true; });
  const offState = bus.on('kraken:state', s => setChip(st, s, 'Kraken · ' + (s === 'live' ? 'WS live' : s)));
  const iv = setInterval(() => { for (const t of tiles.values()) if (t.dirty) { t.dirty = false; paint(t); } }, 500);
  watch(cfg.symbols.map(s => s.pair));
  // Sparklines: 24 h of hourly closes, fetched one by one through the shared REST queue.
  let alive = true;
  (async () => {
    for (const t of tiles.values()) {
      if (!alive) return;
      try { const rows = await ohlc(t.s.pair, 60); t.hist = rows.slice(-24).map(r => r.c); paint(t); } catch {}
    }
  })();
  return { unmount() { alive = false; offTick(); offState(); clearInterval(iv); } };
}
