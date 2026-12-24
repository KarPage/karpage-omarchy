import { h, bus, chip, setChip, fmtPrice, pathPoints, clamp } from '../util.js';
import { XSTOCKS } from '../xstocks.js';
import { openSearch } from '../search.js';
import { getFinnhubKey } from '../config.js';
import { quote as fhQuote } from '../finnhub.js';
import { tickers, feed, watch, ohlc } from '../kraken.js';
import { moveMeter } from '../eva.js';
import { sortable, moveItem } from '../reorder.js';
import { FUTURES, isFut, futQuotes } from '../futures.js';

export const meta = { title: 'Markets', serial: 'MKT-0001', chip: true };
const MAX = 20;   // 0.7.41: was 16
// Keyless US stocks. pair is the Yahoo ticker. STRK is the preferred share, never Kraken STRK/USD.
const YSTOCKS = [['ASST', 'Strive, Inc.'], ['XBCI', 'NEOS Boosted Bitcoin High Income ETF'], ['FBTC', 'Fidelity Wise Origin Bitcoin Fund'], ['SATS', 'Strive 15.00% Series A Preferred'], ['STRK', 'Strategy 8.00% Series A Preferred']];
const isY = s => s?.src === 'ystock';
const viaY = s => isFut(s) || isY(s);
const nf = (v, d) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
// footer H / L: whole numbers from 1,000 up, 2-4 decimals below; the compact form (47.9K) is swapped in by a container query on narrow tiles
const fmtTile = v => v >= 10000 ? nf(v, 0) : fmtPrice(v);   // the hero price drops the cents from 10,000 up so it can be bigger
const fmtHL = v => !isFinite(v) ? '—' : v >= 1000 ? nf(v, 0) : v >= 10 ? nf(v, 2) : v >= 1 ? nf(v, 3) : nf(v, 4);
const fmtK = v => !isFinite(v) ? '—' : v >= 1e6 ? nf(v / 1e6, 2) + 'M' : v >= 1e4 ? nf(v / 1e3, 1) + 'K' : v >= 1000 ? nf(v / 1e3, 2) + 'K' : v >= 100 ? nf(v, 0) : v >= 10 ? nf(v, 1) : v >= 1 ? nf(v, 2) : nf(v, 3);
const nyOpen = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])); const m = +p.hour * 60 + +p.minute; return !/Sat|Sun/.test(p.weekday) && m >= 570 && m < 960; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
export function mount(body, { cfg, panel, save, toast }) {
  // Wide windows: the wide layout shows a fixed 04 MARKETS board of 10 cards, 4 above the financial
  // ticker (BTC ETH / SOL XRP) and 6 below it (AAPL NVDA / TSLA SPY / GC CL). GC and CL are gold and crude oil futures.
  // Display only: the saved symbol list is never changed by this. Narrower desktop windows and mobile keep the saved list.
  // Adding, removing, moving or swapping a market card is paused on the wide board.
  const WIDE_BOARD = [
    { sym: 'BTC', name: 'Bitcoin', pair: 'BTC/USD', stock: false, src: 'kraken' },
    { sym: 'ETH', name: 'Ethereum', pair: 'ETH/USD', stock: false, src: 'kraken' },
    { sym: 'SOL', name: 'Solana', pair: 'SOL/USD', stock: false, src: 'kraken' },
    { sym: 'XRP', name: 'XRP', pair: 'XRP/USD', stock: false, src: 'kraken' },
    { sym: 'AAPL', name: 'Apple', pair: 'AAPLx/USD', stock: true, src: 'kraken' },
    { sym: 'NVDA', name: 'Nvidia', pair: 'NVDAx/USD', stock: true, src: 'kraken' },
    { sym: 'TSLA', name: 'Tesla', pair: 'TSLAx/USD', stock: true, src: 'kraken' },
    { sym: 'SPY', name: 'S&P 500 ETF', pair: 'SPYx/USD', stock: true, src: 'kraken' },
    { sym: 'GC', name: 'Gold futures', pair: 'GC=F', stock: false, src: 'yahoo' },
    { sym: 'CL', name: 'Crude oil futures', pair: 'CL=F', stock: false, src: 'yahoo' },
  ];
  const WIDE_AR = 31 / 25;
  const isMobileWin = () => Math.min(innerWidth, innerHeight) <= 520 || innerWidth <= 760;
  const wideShape = () => !isMobileWin() && innerHeight > 0 && innerWidth / innerHeight >= WIDE_AR;
  const wideBoard = wideShape();
  const board = wideBoard ? WIDE_BOARD.map(s => ({ ...s })) : cfg.symbols;
  if (wideBoard) body.dataset.wideBoard = '1';
  {
    const wasWide = wideShape();
    const recheck = () => { if (wideShape() !== wasWide) location.reload(); };
    addEventListener('resize', () => setTimeout(recheck, 50));
  }
  const st = panel.querySelector('.chip-st');
  setChip(st, feed.state === 'live' ? 'live' : feed.state, 'Kraken · ' + (feed.state === 'live' ? 'WS live' : feed.state));
  const tiles = new Map();
  board.forEach((s, i) => {
    const price = h('div', { class: 'price' }, '—'), chg = h('div', { class: 'chg' }), poly = h('svg:polyline');
    // 0.7.1: every tile draws its own sparkline: gradient fill, line, faint H / L rails and a last-price dot (the dot is HTML so it stays round)
    const fill = h('svg:path', { class: 'sfill' }), hiL = h('svg:line', { class: 'srail', x1: 0, x2: 100, y1: 3, y2: 3 }), loL = h('svg:line', { class: 'srail', x1: 0, x2: 100, y1: 27, y2: 27 });
    const spark = h('svg:svg', { class: 'spark', viewBox: '0 0 100 30', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, fill, hiL, loL, poly);
    const sdot = h('i', { class: 'sdot', 'aria-hidden': 'true' }), sw = h('span', { class: 'sw' }, spark, sdot);
    const hlF = h('span', { class: 'hlf' }), hlC = h('span', { class: 'hlc' }), hl = h('span', { class: 'hl', 'aria-hidden': 'true' }, hlF, hlC);
    const stale = h('span', { class: 'stale' });
    const mm = moveMeter();   // 0.4.0: square-segment 24 h move meter with a ±2 % reference line
    const rm = h('span', { class: 'rm', role: 'button', tabindex: document.documentElement.dataset.edit ? '0' : '-1', 'aria-label': `Remove ${s.sym}`, title: 'Remove' }, '×');
    rm.addEventListener('click', e => { e.stopPropagation(); removeSymbol(i); });
    rm.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); removeSymbol(i); } });
    const yS = isY(s), fut = isFut(s);
    const mtag = fut ? 'FUTURES' : s.stock ? (s.src === 'finnhub' || yS ? 'STOCK' : 'xSTOCK') : 'CRYPTO';
    const mtitle = fut ? 'Futures · Yahoo front-month contract, delayed quote' : yS ? 'US stock · Yahoo quote, no data key' : s.src === 'finnhub' ? 'US stock (Finnhub quote)' : s.stock ? 'Kraken tokenized stock (xStock): tracks the share price, not an official exchange quote' : 'Crypto pair on Kraken';
    const el = h('button', { class: 'tile', 'data-i': i, 'aria-pressed': String(cfg.selected === s.sym), 'aria-label': `${s.sym} ${s.name}`, onclick: () => document.documentElement.dataset.edit ? changeSymbol(i, el) : select(s.sym) },
      h('div', { class: 't-top' }, h('span', { class: 'sym', text: s.sym }), fut ? h('span', { class: 'xtag futtag', title: 'Futures contract (Yahoo front month)' }, 'FUT') : s.stock && !yS ? h('span', { class: 'xtag', title: 'Kraken tokenized stock (xStock): tracks the share price, not an official exchange quote' }, 'x') : null, h('span', { class: 'mtag' + (fut ? ' mfut' : ''), title: mtitle }, mtag), h('span', { class: 'tidx' }, '.' + String(i + 1).padStart(2, '0'))),
      h('div', { class: 'tname', text: s.name || s.pair }), price, chg, sw, hl, stale, rm, mm.el);
    // 0.7.10 edit mode: Alt + arrow moves the focused ticker one place (keyboard twin of drag and drop)
    el.addEventListener('keydown', e => { if (!document.documentElement.dataset.edit || !e.altKey) return; const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (d == null) return; e.preventDefault(); e.stopPropagation(); moveSym(i, i + d, true); });
    body.append(el);
    tiles.set(s.pair, { s, el, price, chg, poly, fill, spark, sdot, hlF, hlC, stale, mm, hist: [], hl24: null, yq: null, live: [], liveAt: 0, open: null, dirty: true, lastPx: null, ohlcLast: null });
  });
  // Add-symbol tile: same type-to-search flow as the world-clock city swap.
  const add = h('button', { class: 'tile addtile', type: 'button', 'aria-keyshortcuts': '/', 'aria-label': 'Add a symbol' },
    h('div', { class: 'addplus' }, '+'), h('div', { class: 'tname' }, 'Add symbol'), h('span', { class: 'whint', 'aria-hidden': 'true' }, h('span', { class: 'kc sm' }, '/'), ' Search'));
  if (!wideBoard && cfg.symbols.length < MAX) body.append(add);
  const n = body.children.length;
  // clean grids with no empty slot: a column count that divides the tile count (4×2, 3×3, 4×3, 3×4…);
  // otherwise the last row's tiles stretch to fill it (e.g. 12 tickers + Add symbol → 4 + 4 + 5).
  const baseCols = n <= 4 ? n : [4, 3, 5, 6].find(c => n % c === 0 && Math.ceil(n / c) <= 4) || 4;
  let cols = baseCols;
  // centre tile: a tile narrower than ~440 px cannot hold symbol + price + sparkline, so use fewer columns (never fewer than 3; a very narrow tile drops its sparkline instead)
  // (the last row stretches to fill) until the window is wide enough for 4 or more.
  // PREVIEW (markets list): from an 8th symbol on, the PRO board keeps the first four as big cards on top and turns the bottom row into
  // two compact lists side by side (symbol, price, 24 h change, small sparkline), with the SUMMARY as one short line between them. No scrolling.
  const denseOn = () => { const root = document.documentElement; return (wideBoard || cfg.symbols.length >= 8) && ((root.dataset.pro === '1' && root.dataset.layout === 'standard') || root.dataset.layout === 'mobile'); };   // 0.7.32: phone uses the same big cards + summary squares
  const clearDense = () => { body.classList.remove('mk-dense'); delete body.dataset.mrows; body.style.removeProperty('--mrows'); body.style.removeProperty('grid-template-rows'); for (const ch of body.children) { ch.style.removeProperty('grid-column'); ch.style.gridRow = ''; ch.classList.remove('mk-row', 'mk-big'); } const sm = body.querySelector('.msum'); if (sm) { sm.style.gridColumn = ''; sm.style.gridRow = ''; } };
  const layoutDense = () => {
    body.classList.add('mk-dense'); cols = 4;
    body.style.setProperty('--mcols', '4'); body.dataset.rows = '2';
    const tl = [...body.querySelectorAll('.tile:not(.addtile)')];
    tl.forEach((t, i) => { t.classList.toggle('mk-big', i < 4); t.classList.toggle('mk-row', i >= 4); t.style.gridColumn = ''; t.style.gridRow = ''; });
    const mob = document.documentElement.dataset.layout === 'mobile';   // 0.7.32: phone stacks the four big cards 2 x 2
    const wide = (wideBoard || document.documentElement.dataset.wide === '1') && !mob;   // wide desktop: css/wide-layout.css and wide-ticker-split.js place the ten chart cards
    if (wide) { add.style.gridColumn = ''; add.style.gridRow = ''; const sm = body.querySelector('.msum'); if (sm) { sm.style.gridColumn = ''; sm.style.gridRow = ''; } return; }
    tl.slice(0, 4).forEach((t, i) => { t.style.setProperty('grid-column', mob ? `${1 + 6 * (i % 2)} / span 6` : `${1 + 3 * i} / span 3`, 'important'); t.style.gridRow = mob ? String(1 + Math.floor(i / 2)) : '1'; });
    // 0.7.30: summary tiles. 0.7.42: --mrows is the real row count (1–4). Desktop row heights live in radio.css and follow it.
    const ex = tl.slice(4), nRow = ex.length > 12 ? 4 : 3, tc = ex.length <= 9 ? 3 : Math.ceil(ex.length / nRow), span = 12 / tc;
    const used = ex.length ? Math.ceil(ex.length / tc) : 1;
    body.dataset.mrows = String(used);
    body.style.setProperty('--mrows', String(used));
    if (mob) body.style.gridTemplateRows = 'auto auto auto repeat(' + used + ',auto)';
    else body.style.removeProperty('grid-template-rows');
    ex.forEach((t, i) => { t.style.setProperty('grid-column', `${1 + span * (i % tc)} / span ${span}`, 'important'); t.style.gridRow = String((mob ? 4 : 3) + Math.floor(i / tc)); delete t.dataset.side; });
    const sm = body.querySelector('.msum'); if (sm) { sm.style.gridColumn = '1 / -1'; sm.style.gridRow = mob ? '3' : '2'; }
    add.style.gridColumn = ''; add.style.gridRow = '';
  };
  const setCols = () => {
    let c = baseCols; const w = body.clientWidth;
    if (document.documentElement.dataset.layout === 'center' && n > 4 && w > 0) while (c > 3 && w / c < 440) c--;
    if (denseOn()) { layoutDense(); return true; }
    if (body.classList.contains('mk-dense')) clearDense();
    if (c === cols && body.dataset.rows) return false;
    cols = c; body.style.setProperty('--mcols', String(Math.max(1, cols))); body.dataset.rows = String(Math.ceil(n / cols));
    for (const ch of body.children) ch.style.gridColumn = '';
    const rem = n % cols;
    if (rem) { const span = Math.floor(cols / rem), extra = cols % rem;
      [...body.children].slice(n - rem).forEach((ch, i) => { ch.style.gridColumn = `span ${span + (i < extra ? 1 : 0)}`; }); }
    return true;
  };
  setCols();
  // 0.7.1 MARKET SUMMARY: fills the free cell of the 4 x 2 board (never a new ticker): up / down count, feed status, last update
  const suUp = h('b', null, '0'), suDn = h('b', null, '0'), suFeed = h('span', { class: 'su-f' }), suStk = h('span', { class: 'su-f' }), suUpd = h('span', { class: 'su-u' });
  const sum = h('div', { class: 'msum', role: 'group', 'aria-label': 'Market summary', hidden: true },
    h('div', { class: 't-top' }, h('span', { class: 'sym' }, 'SUMMARY'), h('span', { class: 'mtag' }, 'MARKETS')),
    h('div', { class: 'su-blk' }, h('span', { class: 'su up' }, '▲ ', suUp), h('span', { class: 'su dn' }, '▼ ', suDn)), h('div', { class: 'su-feed' }, suFeed, suStk), h('div', { class: 'su-upd' }, suUpd));
  const grad = (id, c) => h('svg:linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, h('svg:stop', { offset: '0', 'stop-color': c, 'stop-opacity': '.42' }), h('svg:stop', { offset: '1', 'stop-color': c, 'stop-opacity': '0' }));
  body.append(sum, h('svg:svg', { width: 0, height: 0, style: { position: 'absolute' }, 'aria-hidden': 'true', focusable: 'false' }, h('svg:defs', null, grad('mk-gu', '#3fd8a4'), grad('mk-gd', '#ff6a4a'))));
  const paintSum = () => {
    let up = 0, dn = 0, at = 0, stocks = 0, fh = 0;
    for (const t of tiles.values()) {
      const y = viaY(t.s), k = t.s.src === 'finnhub' || y ? null : tickers.get(t.s.pair), pct = k ? k.pct : y ? t.yq?.pct : t.fh?.dp;
      if (Number.isFinite(pct)) (pct >= 0 ? up++ : dn++);
      if (k?.at > at && !k.stale) at = k.at;
      if (t.s.stock) { stocks++; if (t.s.src === 'finnhub') fh++; }
    }
    suUp.textContent = String(up); suDn.textContent = String(dn);
    suFeed.textContent = 'KRAKEN ' + ({ live: 'WS LIVE', stale: 'STALE', offline: 'OFFLINE', connecting: 'CONNECTING' }[feed.state] || feed.state.toUpperCase()); suFeed.dataset.st = feed.state;
    suStk.textContent = stocks ? 'STOCKS · ' + (nyOpen() ? 'OPEN' : 'CLOSED') + (fh ? ' · DELAYED' : '') : ''; suStk.hidden = !stocks;
    suUpd.textContent = at ? 'UPD ' + new Date(at).toLocaleTimeString('en-US') : 'WAITING FOR DATA';
  };
  const fit = () => { const t = body.querySelector('.tile:not(.addtile)'); if (!t) return;
    // Phone summary squares are ~84 px. A long quote (ES 7,073.75) plus its arrow is shrunk per tile; short quotes stay at 1.3rem.
    if (document.documentElement.dataset.layout === 'mobile' && body.classList.contains('mk-dense')) {
      for (const tl of body.querySelectorAll('.tile.mk-row')) {
        const p = tl.querySelector('.price'); if (!p) continue;
        const cs = getComputedStyle(tl), room = tl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2;
        p.style.setProperty('font-size', '20.8px', 'important');
        const w = p.getBoundingClientRect().width;
        p.style.removeProperty('font-size');
        if (w > room && room > 20) tl.style.setProperty('--pfs', (20.8 * room / w * 0.97).toFixed(2) + 'px');
        else tl.style.removeProperty('--pfs');
      }
    }
    const pr = t.querySelector('.price'); pr.style.fontSize = '';
    const cs = getComputedStyle(t);
    const tiled = (getComputedStyle(body).gridTemplateColumns.split(' ').length > 1 || (body.classList.contains('mk-dense') && (wideBoard || document.documentElement.dataset.wide === '1'))) && document.documentElement.dataset.pro === '1';   // 0.7.0 square tiles: the price has its own row. Wide layout uses a flex card grid.
    const room = () => tiled ? t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4 : t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - t.querySelector('.t-top').offsetWidth - (t.querySelector('.spark')?.offsetWidth || 0) - 2 * 16;
    body.classList.remove('nospark'); let avail = room();
    if (avail <= 40) { body.classList.add('nospark'); avail = room(); }   // very narrow tile: drop the sparkline so the price keeps its room
    if (tiled) {   // 0.7.1: the price is the hero: grow or shrink the widest price to the tile width (nowrap, tabular numerals)
      body.style.removeProperty('--pfs'); const mx = 2.1 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
      for (const tl of body.querySelectorAll('.tile:not(.addtile)')) { const p = tl.querySelector('.price'); p.style.setProperty('font-size', '20px', 'important'); const w = p.offsetWidth; p.style.removeProperty('font-size');
        if (w > 0 && avail > 40) tl.style.setProperty('--pfs', clamp(20 * avail / w * .97, 11, mx).toFixed(2) + 'px'); }
      return;
    }
    const base = parseFloat(getComputedStyle(pr).fontSize); let mx = 0;
    for (const p of body.querySelectorAll('.tile .price')) mx = Math.max(mx, p.scrollWidth);
    if (mx > avail && avail > 40) pr.parentElement && body.style.setProperty('--pfs', (base * avail / mx * 0.96).toFixed(2) + 'px'); else body.style.removeProperty('--pfs');
  };
  // 0.6.12: PRO board keeps a fixed minimum row height; rows that do not fit are hidden (fewer rows, never half rows)
  const prune = () => {
    const root = document.documentElement, tl = [...body.querySelectorAll('.tile:not(.addtile)')];
    tl.forEach(t => t.classList.remove('mk-off')); sum.hidden = true;
    if (root.dataset.layout === 'mobile' && denseOn()) { sum.hidden = false; paintSum(); add.classList.remove('ed-show'); return; }   // 0.7.32
    if (root.dataset.pro !== '1' || root.dataset.layout !== 'standard') return;
    if (denseOn()) { sum.hidden = wideBoard; if (!wideBoard) paintSum(); add.classList.remove('ed-show'); return; }   // preview: dense list keeps every row and the summary line. Wide board hides the summary: the ticker runs through that spot.
    const cs = getComputedStyle(body), rem = parseFloat(getComputedStyle(root).fontSize) || 16, gap = parseFloat(cs.rowGap) || 0;
    const room = body.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const t0 = tl[0], keep = body.style.gridAutoRows;   // natural row height: squeeze the row to 1 px and read what the tile's own content needs (so its text is never squashed)
    if (t0) body.style.gridAutoRows = '1px';
    const row = t0 ? Math.max(t0.scrollHeight + 1, 3.2 * rem) : 3.9 * rem; if (t0) body.style.gridAutoRows = keep;
    const cols = cs.gridTemplateColumns.split(' ').length || 1;   // 0.7.0: tile grid, whole rows only
    const cap = room > 0 ? Math.max(1, Math.floor((room + gap) / (row + gap))) * cols : tl.length;
    tl.slice(cap).forEach(t => t.classList.add('mk-off')); sum.hidden = tl.length >= Math.min(cap, cols * 2);   // fills only an empty cell of the first two rows, never a third row
    const ed = !!root.dataset.edit; add.classList.toggle('ed-show', ed && !sum.hidden && cfg.symbols.length < MAX); if (ed) sum.hidden = true;   // 0.7.10: while editing, the free cell is an Add tile
    if (!sum.hidden) paintSum();
  };
  document.fonts?.ready.then(() => requestAnimationFrame(fit));   // refit once the webfont has loaded (it is wider than the fallback)
  requestAnimationFrame(() => { setCols(); prune(); fit(); }); new ResizeObserver(() => { setCols(); prune(); fit(); }).observe(body);
  bus.on('layout', () => requestAnimationFrame(() => { setCols(); prune(); fit(); }));
  const items = XSTOCKS.map(t => ({ label: t, sub: 'Kraken xStock · keyless', keys: [t, t + 'x'], data: { src: 'kraken', sym: t, pair: t + 'x/USD', stock: true } }));
  const CRYPTO = [['BTC', 'Bitcoin'], ['ETH', 'Ethereum'], ['SOL', 'Solana'], ['XRP', 'XRP'], ['DOGE', 'Dogecoin'], ['ADA', 'Cardano'], ['LINK', 'Chainlink'], ['DOT', 'Polkadot'], ['AVAX', 'Avalanche'], ['LTC', 'Litecoin'], ['BNB', 'BNB'], ['TRX', 'TRON'], ['SUI', 'Sui'], ['TON', 'Toncoin'], ['SHIB', 'Shiba Inu'], ['PEPE', 'Pepe'], ['HBAR', 'Hedera'], ['XLM', 'Stellar'], ['BCH', 'Bitcoin Cash'], ['UNI', 'Uniswap'], ['AAVE', 'Aave'], ['NEAR', 'NEAR'], ['APT', 'Aptos'], ['ATOM', 'Cosmos'], ['XMR', 'Monero'], ['ETC', 'Ethereum Classic'], ['FIL', 'Filecoin'], ['ARB', 'Arbitrum'], ['OP', 'Optimism'], ['INJ', 'Injective'], ['RENDER', 'Render'], ['TAO', 'Bittensor'], ['POL', 'Polygon']];
  for (const [t, n] of CRYPTO) items.push({ label: t, sub: n + ' · Kraken · keyless', keys: [t, n], data: { src: 'kraken', sym: t, pair: t + '/USD', stock: false } });
  // 0.7.12: futures (Yahoo =F front month). Typing the symbol, the index or 'fut' lists them in this order.
  FUTURES.forEach(([t, n, p, d], i) => items.push({ label: t, sub: 'Futures · ' + d, rank: i * 0.01, keys: [t, n, 'futures', 'fut', p, ...({ ES: ['sp500', 'spx'], NQ: ['nasdaq', 'ndx'], YM: ['dow', 'djia'], RTY: ['russell', 'rut'], CL: ['crude', 'oil', 'wti'], GC: ['gold'], SI: ['silver'], NG: ['natgas', 'gas'], ZN: ['10y', 'treasury', 'bond'] }[t] || [])], data: { src: 'yahoo', sym: t, name: n, pair: p, stock: false } }));
  // 0.7.41: keyless US stocks. rank just under 0 so an exact ticker beats a same-label crypto (STRK is the share, not STRK/USD).
  YSTOCKS.forEach(([t, n]) => items.push({ label: t, sub: n + ' · US stock · keyless', rank: -0.05, keys: [t, n, 'stock'], data: { src: 'ystock', sym: t, name: n, pair: t, stock: true } }));
  function addSearch(initial, host = add) {
    openSearch(host, {
      items, initial, placeholder: 'Ticker…', label: 'Add symbol',
      onPick: r => addSymbol(r.data),
      onClose: () => host.focus(),
    });
    if (host !== add) host.querySelector('.tsrch')?.classList.remove('ts-drop');
    // A ticker that is not in the list still goes to Finnhub on Enter. Listed names, including the keyless US stocks, are picked by the search.
    const inp = host.querySelector('.ts-in');
    inp?.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const q = inp.value.trim().toUpperCase();
      if (!/^[A-Z.]{1,8}$/.test(q)) return;
      if (host.querySelector('.ts-opt')) return;   // a listed match: the search picks it
      e.preventDefault(); e.stopPropagation();
      host.querySelector('.tsrch')?.remove();
      addSymbol({ src: 'finnhub', sym: q, pair: q, stock: true, name: q });
    }, true);
  }
  add.addEventListener('click', () => { if (wideBoard) { toast?.('Wide layout shows a fixed markets board · edit symbols on a narrower window or on mobile'); return; } addSearch('', document.documentElement.dataset.edit && document.documentElement.dataset.pro === '1' ? panel : add); });   // 0.7.10: on the PRO board the search opens over the panel (the tile is too small)
  add.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target !== add) return;
    if (e.key === '/') { e.preventDefault(); addSearch(''); }
    else if (/^[a-z0-9]$/i.test(e.key) && !'ETFPNYGXRL'.includes(e.key.toUpperCase())) { e.preventDefault(); addSearch(e.key); }
  });
  function addSymbol(d) {
    if (wideBoard) { toast?.('Wide layout shows a fixed markets board · edit symbols on a narrower window or on mobile'); return; }
    if (cfg.symbols.some(s => s.pair === d.pair)) { toast?.('Already on the board · ' + d.sym); return; }
    if (cfg.symbols.length >= MAX) { toast?.('20 symbols max'); return; }
    cfg.symbols.push({ sym: d.sym, name: d.name || (d.stock ? d.sym + ' xStock' : d.sym), pair: d.pair, stock: !!d.stock, src: d.src });
    if (!isFut(d)) cfg.selected = d.sym; mine();
    document.querySelector(`.w-markets .tile[data-i="${cfg.symbols.length - 1}"]`)?.focus();
  }
  // 0.7.10 (Nik): any Markets edit makes the market tape follow these picks (the preloaded tape is the default until then)
  function mine() { cfg.tapeMine = true; save(true); bus.emit('tape:mine'); }
  function moveSym(from, to, focus) {
    if (wideBoard) { toast?.('Wide layout shows a fixed markets board · edit symbols on a narrower window or on mobile'); return; }
    if (to < 0 || to >= cfg.symbols.length || from === to) return;
    const sym = cfg.symbols[from].sym; moveItem(cfg.symbols, from, to); mine(); toast?.('Moved · ' + sym + ' → .' + String(to + 1).padStart(2, '0'));
    if (focus) document.querySelector(`.w-markets .tile[data-i="${to}"]`)?.focus();
  }
  // 0.7.10 edit mode: click a ticker to swap it for another one in the same place
  function changeSymbol(i, el) {
    if (wideBoard) { toast?.('Wide layout shows a fixed markets board · edit symbols on a narrower window or on mobile'); return; }
    const host = document.documentElement.dataset.pro === '1' ? panel : el;   // PRO board: the search opens over the panel, like + Add
    openSearch(host, {
      items, placeholder: 'Swap ' + cfg.symbols[i].sym + ' for…', label: 'Change symbol',
      onPick: r => {
        const d = r.data, old = cfg.symbols[i];
        if (cfg.symbols.some((s, j) => j !== i && s.pair === d.pair)) { toast?.('Already on the board · ' + d.sym); return; }
        cfg.symbols[i] = { sym: d.sym, name: d.name || (d.stock ? d.sym + ' xStock' : d.sym), pair: d.pair, stock: !!d.stock, src: d.src };
        if (cfg.selected === old.sym) cfg.selected = isFut(d) ? (cfg.symbols.find(x => !isFut(x))?.sym ?? cfg.selected) : d.sym;
        mine(); toast?.(old.sym + ' → ' + d.sym);
        document.querySelector(`.w-markets .tile[data-i="${i}"]`)?.focus();
      },
      onClose: () => el.focus(),
    });
    if (host !== el) host.querySelector('.tsrch')?.classList.remove('ts-drop');
  }
  const madd = h('button', { class: 'kc sm wadd madd', type: 'button', 'aria-label': 'Add a symbol' }, '+ Add');
  panel.querySelector('.ph .sp')?.after(madd);
  madd.addEventListener('click', () => { if (wideBoard) { toast?.('Wide layout shows a fixed markets board · edit symbols on a narrower window or on mobile'); return; } if (cfg.symbols.length >= MAX) { toast?.('20 symbols max'); return; } addSearch('', panel); });
  const offSort = sortable(body, '.tile:not(.addtile)', (f, t) => moveSym(f, t));
  // 0.3.7 edit mode: × on every ticker. Keeps at least one symbol (the chart follows the selection).
  function removeSymbol(i) {
    if (wideBoard) { toast?.('Wide layout shows a fixed markets board · edit symbols on a narrower window or on mobile'); return; }
    if (cfg.symbols.length <= 1) { toast?.('Keep at least one symbol'); return; }
    const [gone] = cfg.symbols.splice(i, 1);
    if (cfg.selected === gone.sym) cfg.selected = (cfg.symbols.find(x => !isFut(x)) || cfg.symbols[0]).sym;
    mine();
    toast?.('Removed · ' + gone.sym);
    const rms = document.querySelectorAll('.w-markets .tile .rm'); (rms[Math.min(i, rms.length - 1)])?.focus();
  }
  function select(sym) {
    const fr = board.find(x => x.sym === sym);   // a futures tile focuses the market bar only; the chart keeps its Kraken symbol
    if (isFut(fr)) { bus.emit('tape:sym', { sym, name: (fr.name || fr.sym).toUpperCase(), pair: fr.pair, stock: false, src: 'yahoo' }); return; }
    cfg.selected = sym; if (!wideBoard || cfg.symbols.some(x => x.sym === sym)) save();
    for (const t of tiles.values()) t.el.setAttribute('aria-pressed', String(t.s.sym === sym));
    bus.emit('select', sym);
    const r = board.find(s => s.sym === sym);   // 0.6.5: the market bar refocuses on this row (second click or Esc returns it to the mixed bar)
    if (r) bus.emit('tape:sym', { sym, name: r.stock ? (r.name || r.sym).toUpperCase() : r.sym, pair: r.pair, stock: !!r.stock, src: r.src });
  }
  // Sparkline for EVERY tile: 24 hourly closes when the REST history has arrived (retried with backoff), otherwise an estimate from the 24 h open and
  // the live ticks seen since (dashed), so a tile never sits without a line.
  function drawSpark(t, last, open, hi, lo) {
    const now = Date.now();
    if (now - t.liveAt > 20000 && last > 0) { t.live.push(last); t.liveAt = now; if (t.live.length > 90) t.live.shift(); }
    t.open = open ?? t.open;
    let vals = t.hist.length > 1 ? [...t.hist, last] : [...(t.open > 0 ? [t.open] : []), ...t.live, last];
    const est = !(t.hist.length > 1);
    if (vals.length < 2) return;
    const h24 = t.hl24 || {}; let top = Math.max(...vals, hi ?? -Infinity, h24.h ?? -Infinity), bot = Math.min(...vals, lo ?? Infinity, h24.l ?? Infinity);
    if (!(top > bot)) { top = bot * 1.001 + 1e-9; bot = bot * .999; }
    const pts = pathPoints(vals, 100, 30, 3, bot, top);
    t.poly.setAttribute('points', pts); t.fill.setAttribute('d', 'M' + pts.split(' ').join(' L') + ' L100,30 L0,30Z');
    const dir = vals.at(-1) >= vals[0] ? 'up' : 'dn';
    t.spark.setAttribute('class', 'spark ' + dir + (est ? ' est' : '')); t.el.dataset.dir = dir;
    t.sdot.style.top = ((27 - (last - bot) / (top - bot) * 24) / 30 * 100).toFixed(1) + '%';
    t.hiV = Math.max(top, hi ?? top); t.loV = Math.min(bot, lo ?? bot);
  }
  function paintHL(t, hi, lo) {
    const H = hi ?? t.hl24?.h, L = lo ?? t.hl24?.l;
    t.hlF.textContent = H > 0 && L > 0 ? 'H ' + fmtHL(H) + '  L ' + fmtHL(L) : ''; t.hlC.textContent = H > 0 && L > 0 ? 'H' + fmtK(H) + ' L' + fmtK(L) : '';
  }
  // 0.7.31 (tile arrows): the whole summary square flashes green / red on its own price tick, then settles back to its resting colour
  const tileFlash = (t, prev, next) => {
    if (prev == null || !(next > 0) || next === prev || !t.el.classList.contains('mk-row')) return;
    const c = next > prev ? 'tk-up' : 'tk-dn';
    t.el.classList.remove('tk-up', 'tk-dn'); void t.el.offsetWidth; t.el.classList.add(c);
    clearTimeout(t.tkT); t.tkT = setTimeout(() => t.el.classList.remove('tk-up', 'tk-dn'), 700);
  };
  const chgBlock = (t, up, pct, g) => { t.el.dataset.sq = up ? 'up' : 'dn';   // resting tile colour follows the % badge (data-dir is overwritten by the sparkline trend)
    t.chg.className = 'chg ' + (up ? 'up' : 'dn'); t.chg.replaceChildren(h('i', { class: 'tri' }), h('span', { class: 'ar', 'aria-hidden': 'true' }, up ? '▲' : '▼'), (up ? '+' : '−') + Math.abs(pct ?? 0).toFixed(2) + '%', h('span', { class: 'g' }, g)); };
  function paintY(t) {   // futures and keyless US stocks: Yahoo quote, day change, intraday line. A missing change or range is a dash, never NaN.
    const q = t.yq, stock = isY(t.s);
    if (!q || !Number.isFinite(q.p)) { t.price.textContent = '—'; t.chg.textContent = ''; t.stale.textContent = stock ? 'STOCK · LOADING' : 'FUTURES · LOADING'; return; }
    const pct = Number.isFinite(q.pct) ? q.pct : null, up = (pct ?? 0) >= 0;
    t.mm.set(pct);
    tileFlash(t, t.lastPx, q.p);
    if (t.lastPx != null && q.p !== t.lastPx) { const cls = q.p > t.lastPx ? 'f-up' : 'f-dn'; t.price.classList.add(cls); setTimeout(() => t.price.classList.remove(cls), 450); }
    t.lastPx = q.p; t.price.textContent = fmtTile(q.p);
    if (pct == null) { t.chg.className = 'chg'; t.chg.textContent = '—'; delete t.el.dataset.sq; }
    else chgBlock(t, up, pct, 'DAY');
    t.el.dataset.dir = pct == null ? 'flat' : up ? 'up' : 'dn'; t.stale.textContent = stock ? 'YAHOO' : 'DELAYED · YAHOO';
    const sp = Array.isArray(q.sp) ? q.sp.filter(n => Number.isFinite(n)) : [];
    if (sp.length > 3) { t.hist = sp; t.hl24 = { h: Math.max(...sp), l: Math.min(...sp) }; }
    const hi = Number.isFinite(q.h) ? q.h : null, lo = Number.isFinite(q.l) ? q.l : null;
    drawSpark(t, q.p, Number.isFinite(q.pc) && q.pc > 0 ? q.pc : null, hi, lo); paintHL(t, hi, lo);
  }
  function paint(t) {
    if (viaY(t.s)) return paintY(t);
    if (t.s.src === 'finnhub') return paintFH(t);
    const k = tickers.get(t.s.pair);
    if (!k || !(k.last > 0)) {
      // Thin xStock markets (e.g. SATAx) can report 0 from the ticker: fall back to the last hourly close.
      if (t.ohlcLast > 0) { t.price.textContent = fmtPrice(t.ohlcLast); t.stale.textContent = 'LAST CLOSE'; t.chg.textContent = ''; }
      return;
    }
    const up = (k.pct ?? 0) >= 0;
    t.mm.set(k.pct);
    tileFlash(t, t.lastPx, k.last);
    if (t.lastPx != null && k.last !== t.lastPx) {
      const cls = k.last > t.lastPx ? 'f-up' : 'f-dn';
      t.price.classList.add(cls); setTimeout(() => t.price.classList.remove(cls), 450);
    }
    t.lastPx = k.last;
    t.price.textContent = fmtTile(k.last);
    chgBlock(t, up, k.pct, '24H'); t.el.dataset.dir = up ? 'up' : 'dn';
    t.stale.textContent = k.stale ? 'LAST KNOWN' : '';
    drawSpark(t, k.last, Number.isFinite(k.chg) ? k.last - k.chg : null, k.high, k.low); paintHL(t, k.high, k.low);
  }
  for (const t of tiles.values()) paint(t);
  const offTick = bus.on('tick', ({ pair }) => { const t = tiles.get(pair); if (t) t.dirty = true; });
  const offState = bus.on('kraken:state', s => setChip(st, s, 'Kraken · ' + (s === 'live' ? 'WS live' : s)));
  let sn = 0;
  const iv = setInterval(() => { let any = false; for (const t of tiles.values()) if (t.dirty) { t.dirty = false; paint(t); any = true; } if (any && ++fq % 6 === 1) requestAnimationFrame(fit); if (!sum.hidden && ++sn % 4 === 0) paintSum(); }, 500);
  let fq = 0;
  watch([...cfg.symbols, ...board].filter(s => s.src !== 'finnhub' && !viaY(s)).map(s => s.pair));
  function paintFH(t) {
    if (!getFinnhubKey()) { t.price.textContent = '—'; t.chg.textContent = ''; t.stale.textContent = 'NEEDS DATA KEY · BUILD MODE (E)'; t.el.classList.add('nokey'); return; }
    const q = t.fh; if (!q) return;
    t.el.classList.remove('nokey');
    t.price.textContent = fmtTile(q.c);
    const up = (q.dp ?? 0) >= 0;
    t.mm.set(q.dp);
    chgBlock(t, up, q.dp, 'DAY'); t.el.dataset.dir = up ? 'up' : 'dn';
    t.stale.textContent = 'FINNHUB';
    if (q.c > 0) { tileFlash(t, t.lastPx, q.c); t.lastPx = q.c; drawSpark(t, q.c, q.pc > 0 ? q.pc : null, q.h, q.l); paintHL(t, q.h, q.l); }
  }
  async function loadFH(t) {
    if (!getFinnhubKey()) { paintFH(t); return; }
    try { t.fh = await fhQuote(t.s.pair, getFinnhubKey()); paintFH(t); } catch { t.stale.textContent = 'FINNHUB · UNAVAILABLE'; }
  }
  const offFH = bus.on('finnhub', () => { for (const t of tiles.values()) if (t.s.src === 'finnhub') loadFH(t); });
  const fhIv = setInterval(() => { if (!document.hidden) for (const t of tiles.values()) if (t.s.src === 'finnhub') loadFH(t); }, 60000);
  // Sparklines: 24 h of hourly closes, fetched one by one through the shared REST queue.
  let alive = true;
  const loadHist = async t => {   // 0.7.1: retried (the first requests can lose the race with the chart's own history call at boot)
    for (let a = 0; a < 4 && alive; a++) {
      try { const rows = await ohlc(t.s.pair, 60), r24 = rows.slice(-24); if (!r24.length) throw 0; t.hist = r24.map(r => r.c); t.hl24 = { h: Math.max(...r24.map(r => r.h)), l: Math.min(...r24.map(r => r.l)) }; t.ohlcLast = r24.at(-1).c; paint(t); return; }
      catch { await sleep(3000 * (a + 1) ** 2); }
    }
  };
  async function loadY() {   // futures and keyless US stocks: one proxy call per 3 symbols, then every minute (the proxy caches 4 min)
    const ps = [...tiles.values()].filter(t => viaY(t.s)).map(t => t.s.pair); if (!ps.length) return;
    const x = await futQuotes(cfg, ps); if (!alive) return;
    for (const t of tiles.values()) if (viaY(t.s) && Number.isFinite(x[t.s.pair]?.q?.p)) { t.yq = x[t.s.pair].q; paintY(t); }
    requestAnimationFrame(fit);
  }
  const yIv = setInterval(() => { if (!document.hidden) loadY(); }, 60000); loadY();
  for (const t of tiles.values()) { if (viaY(t.s)) continue; if (t.s.src === 'finnhub') loadFH(t); else loadHist(t); }
  return { unmount() { offSort(); alive = false; offTick(); offState(); offFH(); clearInterval(iv); clearInterval(fhIv); clearInterval(yIv); } };
}
