import { h, bus, chip, setChip, fmtPrice, pathPoints } from '../util.js';
import { XSTOCKS } from '../xstocks.js';
import { openSearch } from '../search.js';
import { getFinnhubKey } from '../config.js';
import { quote as fhQuote } from '../finnhub.js';
import { tickers, feed, watch, ohlc } from '../kraken.js';
import { moveMeter } from '../eva.js';

export const meta = { title: 'Markets', serial: 'MKT-0001', chip: true };
export function mount(body, { cfg, panel, save, toast }) {
  const st = panel.querySelector('.chip-st');
  setChip(st, feed.state === 'live' ? 'live' : feed.state, 'Kraken · ' + (feed.state === 'live' ? 'WS live' : feed.state));
  const tiles = new Map();
  cfg.symbols.forEach((s, i) => {
    const price = h('div', { class: 'price' }, '—'), chg = h('div', { class: 'chg' }), poly = h('svg:polyline');
    const spark = h('svg:svg', { class: 'spark', viewBox: '0 0 100 30', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, poly);
    const stale = h('span', { class: 'stale' });
    const mm = moveMeter();   // 0.4.0: square-segment 24 h move meter with a ±2 % reference line
    const rm = h('span', { class: 'rm', role: 'button', tabindex: document.documentElement.dataset.edit ? '0' : '-1', 'aria-label': `Remove ${s.sym}`, title: 'Remove' }, '×');
    rm.addEventListener('click', e => { e.stopPropagation(); removeSymbol(i); });
    rm.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); removeSymbol(i); } });
    const el = h('button', { class: 'tile', 'aria-pressed': String(cfg.selected === s.sym), 'aria-label': `${s.sym} ${s.name}`, onclick: () => select(s.sym) },
      h('div', { class: 't-top' }, h('span', { class: 'sym', text: s.sym }), s.stock ? h('span', { class: 'xtag', title: 'Kraken tokenized stock (xStock): tracks the share price, not an official exchange quote' }, 'x') : null, h('span', { class: 'tidx' }, '.' + String(i + 1).padStart(2, '0'))),
      h('div', { class: 'tname', text: s.name || s.pair }), price, chg, spark, stale, rm, mm.el);
    body.append(el);
    tiles.set(s.pair, { s, el, price, chg, poly, spark, stale, mm, hist: [], dirty: true, lastPx: null, ohlcLast: null });
  });
  // Add-symbol tile: same type-to-search flow as the world-clock city swap.
  const add = h('button', { class: 'tile addtile', type: 'button', 'aria-keyshortcuts': '/', 'aria-label': 'Add a symbol' },
    h('div', { class: 'addplus' }, '+'), h('div', { class: 'tname' }, 'Add symbol'), h('span', { class: 'whint', 'aria-hidden': 'true' }, h('span', { class: 'kc sm' }, '/'), ' Search'));
  if (cfg.symbols.length < 16) body.append(add);
  const n = body.children.length;
  // clean grids with no empty slot: a column count that divides the tile count (4×2, 3×3, 4×3, 3×4…);
  // otherwise the last row's tiles stretch to fill it (e.g. 12 tickers + Add symbol → 4 + 4 + 5).
  const baseCols = n <= 4 ? n : [4, 3, 5, 6].find(c => n % c === 0 && Math.ceil(n / c) <= 4) || 4;
  let cols = baseCols;
  // centre tile: a tile narrower than ~440 px cannot hold symbol + price + sparkline, so use fewer columns (never fewer than 3; a very narrow tile drops its sparkline instead)
  // (the last row stretches to fill) until the window is wide enough for 4 or more.
  const setCols = () => {
    let c = baseCols; const w = body.clientWidth;
    if (document.documentElement.dataset.layout === 'center' && n > 4 && w > 0) while (c > 3 && w / c < 440) c--;
    if (c === cols && body.dataset.rows) return false;
    cols = c; body.style.setProperty('--mcols', String(Math.max(1, cols))); body.dataset.rows = String(Math.ceil(n / cols));
    for (const ch of body.children) ch.style.gridColumn = '';
    const rem = n % cols;
    if (rem) { const span = Math.floor(cols / rem), extra = cols % rem;
      [...body.children].slice(n - rem).forEach((ch, i) => { ch.style.gridColumn = `span ${span + (i < extra ? 1 : 0)}`; }); }
    return true;
  };
  setCols();
  const fit = () => { const t = body.querySelector('.tile:not(.addtile)'); if (!t) return;
    const pr = t.querySelector('.price'); pr.style.fontSize = '';
    const cs = getComputedStyle(t);
    const tiled = getComputedStyle(body).gridTemplateColumns.split(' ').length > 1 && document.documentElement.dataset.pro === '1';   // 0.7.0 square tiles: the price has its own row
    const room = () => tiled ? t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4 : t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - t.querySelector('.t-top').offsetWidth - (t.querySelector('.spark')?.offsetWidth || 0) - 2 * 16;
    body.classList.remove('nospark'); let avail = room();
    if (avail <= 40) { body.classList.add('nospark'); avail = room(); }   // very narrow tile: drop the sparkline so the price keeps its room
    const base = parseFloat(getComputedStyle(pr).fontSize); let mx = 0;
    for (const p of body.querySelectorAll('.tile .price')) mx = Math.max(mx, p.scrollWidth);
    if (mx > avail && avail > 40) pr.parentElement && body.style.setProperty('--pfs', (base * avail / mx * 0.96).toFixed(2) + 'px'); else body.style.removeProperty('--pfs');
  };
  // 0.6.12: PRO board keeps a fixed minimum row height; rows that do not fit are hidden (fewer rows, never half rows)
  const prune = () => {
    const root = document.documentElement, tl = [...body.querySelectorAll('.tile:not(.addtile)')];
    tl.forEach(t => t.classList.remove('mk-off'));
    if (root.dataset.pro !== '1' || root.dataset.layout !== 'standard') return;
    const cs = getComputedStyle(body), rem = parseFloat(getComputedStyle(root).fontSize) || 16, gap = parseFloat(cs.rowGap) || 0;
    const room = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const t0 = tl[0], keep = body.style.gridAutoRows;   // natural row height: squeeze the row to 1 px and read what the tile's own content needs (so its text is never squashed)
    if (t0) body.style.gridAutoRows = '1px';
    const row = t0 ? Math.max(t0.scrollHeight + 1, 3.2 * rem) : 3.9 * rem; if (t0) body.style.gridAutoRows = keep;
    const cols = cs.gridTemplateColumns.split(' ').length || 1;   // 0.7.0: tile grid, whole rows only
    if (room > 0) tl.slice(Math.max(1, Math.floor((room + gap) / (row + gap))) * cols).forEach(t => t.classList.add('mk-off'));
  };
  document.fonts?.ready.then(() => requestAnimationFrame(fit));   // refit once the webfont has loaded (it is wider than the fallback)
  requestAnimationFrame(() => { setCols(); prune(); fit(); }); new ResizeObserver(() => { setCols(); prune(); fit(); }).observe(body);
  bus.on('layout', () => requestAnimationFrame(() => { setCols(); prune(); fit(); }));
  const items = XSTOCKS.map(t => ({ label: t, sub: 'Kraken xStock · keyless', keys: [t, t + 'x'], data: { src: 'kraken', sym: t, pair: t + 'x/USD', stock: true } }));
  const CRYPTO = [['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['XRP', 'XRP'], ['DOGE', 'Dogecoin'], ['ADA', 'Cardano'], ['LINK', 'Chainlink'], ['DOT', 'Polkadot'], ['AVAX', 'Avalanche'], ['LTC', 'Litecoin'], ['BNB', 'BNB'], ['TRX', 'TRON'], ['SUI', 'Sui'], ['TON', 'Toncoin'], ['SHIB', 'Shiba Inu'], ['PEPE', 'Pepe'], ['HBAR', 'Hedera'], ['XLM', 'Stellar'], ['BCH', 'Bitcoin Cash'], ['UNI', 'Uniswap'], ['AAVE', 'Aave'], ['NEAR', 'NEAR'], ['APT', 'Aptos'], ['ATOM', 'Cosmos'], ['XMR', 'Monero'], ['ETC', 'Ethereum Classic'], ['FIL', 'Filecoin'], ['ARB', 'Arbitrum'], ['OP', 'Optimism'], ['INJ', 'Injective'], ['RENDER', 'Render'], ['TAO', 'Bittensor'], ['POL', 'Polygon']];
  for (const [t, n] of CRYPTO) items.push({ label: t, sub: n + ' · Kraken · keyless', keys: [t, n], data: { src: 'kraken', sym: t, pair: t + '/USD', stock: false } });
  function addSearch(initial) {
    openSearch(add, {
      items, initial, placeholder: 'Ticker…', label: 'Add symbol',
      onPick: r => addSymbol(r.data),
      onClose: () => add.focus(),
    });
    // Allow any typed ticker (e.g. ASST) that isn't listed: offer it as a Finnhub symbol.
    const inp = add.querySelector('.ts-in');
    inp?.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const q = inp.value.trim().toUpperCase();
      if (!/^[A-Z.]{1,8}$/.test(q)) return;
      if (add.querySelector('.ts-opt')) return;   // a listed match: the search picks it
      e.preventDefault(); e.stopPropagation();
      add.querySelector('.tsrch')?.remove();
      addSymbol({ src: 'finnhub', sym: q, pair: q, stock: true, name: q });
    }, true);
  }
  add.addEventListener('click', () => addSearch(''));
  add.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target !== add) return;
    if (e.key === '/') { e.preventDefault(); addSearch(''); }
    else if (/^[a-z0-9]$/i.test(e.key) && !'ETFPNYGXRL'.includes(e.key.toUpperCase())) { e.preventDefault(); addSearch(e.key); }
  });
  function addSymbol(d) {
    if (cfg.symbols.some(s => s.pair === d.pair)) { toast?.('Already on the board · ' + d.sym); return; }
    if (cfg.symbols.length >= 16) { toast?.('16 symbols max'); return; }
    cfg.symbols.push({ sym: d.sym, name: d.name || (d.stock ? d.sym + ' xStock' : d.sym), pair: d.pair, stock: !!d.stock, src: d.src });
    cfg.selected = d.sym; save(true);
  }
  // 0.3.7 edit mode: × on every ticker. Keeps at least one symbol (the chart follows the selection).
  function removeSymbol(i) {
    if (cfg.symbols.length <= 1) { toast?.('Keep at least one symbol'); return; }
    const [gone] = cfg.symbols.splice(i, 1);
    if (cfg.selected === gone.sym) cfg.selected = cfg.symbols[0].sym;
    save(true);
    toast?.('Removed · ' + gone.sym);
    const rms = document.querySelectorAll('.w-markets .tile .rm'); (rms[Math.min(i, rms.length - 1)])?.focus();
  }
  function select(sym) {
    cfg.selected = sym; save();
    for (const t of tiles.values()) t.el.setAttribute('aria-pressed', String(t.s.sym === sym));
    bus.emit('select', sym);
    const r = cfg.symbols.find(s => s.sym === sym);   // 0.6.5: the market bar refocuses on this row (second click or Esc returns it to the mixed bar)
    if (r) bus.emit('tape:sym', { sym, name: (r.name || r.sym).toUpperCase(), pair: r.pair, stock: !!r.stock, src: r.src });
  }
  function paint(t) {
    if (t.s.src === 'finnhub') return paintFH(t);
    const k = tickers.get(t.s.pair);
    if (!k || !(k.last > 0)) {
      // Thin xStock markets (e.g. SATAx) can report 0 from the ticker: fall back to the last hourly close.
      if (t.ohlcLast > 0) { t.price.textContent = fmtPrice(t.ohlcLast); t.stale.textContent = 'LAST CLOSE'; t.chg.textContent = ''; }
      return;
    }
    const up = (k.pct ?? 0) >= 0;
    t.mm.set(k.pct);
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
  watch(cfg.symbols.filter(s => s.src !== 'finnhub').map(s => s.pair));
  function paintFH(t) {
    if (!getFinnhubKey()) { t.price.textContent = '—'; t.chg.textContent = ''; t.stale.textContent = 'NEEDS DATA KEY · BUILD MODE (E)'; t.el.classList.add('nokey'); return; }
    const q = t.fh; if (!q) return;
    t.el.classList.remove('nokey');
    t.price.textContent = fmtPrice(q.c);
    const up = (q.dp ?? 0) >= 0;
    t.mm.set(q.dp);
    t.chg.className = 'chg ' + (up ? 'up' : 'dn');
    t.chg.replaceChildren(h('i', { class: 'tri' }), (up ? '+' : '−') + Math.abs(q.dp ?? 0).toFixed(2) + '%', h('span', { class: 'g' }, 'DAY'));
    t.stale.textContent = 'FINNHUB';
  }
  async function loadFH(t) {
    if (!getFinnhubKey()) { paintFH(t); return; }
    try { t.fh = await fhQuote(t.s.pair, getFinnhubKey()); paintFH(t); } catch { t.stale.textContent = 'FINNHUB · UNAVAILABLE'; }
  }
  const offFH = bus.on('finnhub', () => { for (const t of tiles.values()) if (t.s.src === 'finnhub') loadFH(t); });
  const fhIv = setInterval(() => { if (!document.hidden) for (const t of tiles.values()) if (t.s.src === 'finnhub') loadFH(t); }, 60000);
  // Sparklines: 24 h of hourly closes, fetched one by one through the shared REST queue.
  let alive = true;
  (async () => {
    for (const t of tiles.values()) {
      if (!alive) return;
      if (t.s.src === 'finnhub') { await loadFH(t); continue; }
      try { const rows = await ohlc(t.s.pair, 60); t.hist = rows.slice(-24).map(r => r.c); t.ohlcLast = rows.length ? rows.at(-1).c : null; paint(t); } catch {}
    }
  })();
  return { unmount() { alive = false; offTick(); offState(); offFH(); clearInterval(iv); clearInterval(fhIv); } };
}
