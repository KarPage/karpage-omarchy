// Web mobile (<= 760px): glance extras for the chart panel. Selected symbol's price + 24h change on top, Bitcoin halving countdown under the stats.
// Inert above 760px: elements are only created while the mobile query matches and removed when it stops matching.
import { h, bus } from './util.js';
import { THEMES } from './config.js';
import { halving } from './halving.js';

const mq = matchMedia('(max-width: 760px)');
let timer = 0, htimer = 0;

function chartBody() { return document.querySelector('.w-chart .body'); }

function paintHero() {
  const body = chartBody(); if (!body) return;
  const stats = body.querySelector('.stats'); if (!stats) return;
  let hero = body.querySelector('.m-hero');
  if (!hero) { hero = h('div', { class: 'm-hero' }); body.prepend(hero); }
  const px = stats.querySelector('.stat.st-last b')?.textContent || stats.querySelector('.stat b')?.textContent || '—';
  const sym = (document.querySelector('.w-chart .ph .ttl')?.textContent || '').replace(/^Chart\s*·\s*/, '');
  const tiles = [...document.querySelectorAll('.w-markets .tile')];
  const tile = tiles.find(t => t.getAttribute('aria-pressed') === 'true') || tiles.find(t => t.querySelector('.sym')?.textContent.trim() === 'BTC');
  const chg = tile?.querySelector('.chg');
  const chgTxt = chg ? chg.textContent.trim() : '';
  const dir = chg?.classList.contains('up') ? 'up' : chg?.classList.contains('dn') ? 'dn' : 'flat';
  const sig = sym + '|' + px + '|' + chgTxt + '|' + dir;
  if (hero.dataset.sig === sig) return;
  hero.dataset.sig = sig;
  hero.replaceChildren(
    h('span', { class: 'm-sym' }, sym),
    h('b', { class: 'm-px' }, px),
    chgTxt ? h('span', { class: 'm-chg', 'data-dir': dir }, chgTxt.replace(/(%)(24H|1D)$/, '$1 $2')) : null,
  );
}

async function paintHalving() {
  const body = chartBody(); if (!body) return;
  const isBtc = /BTC/.test(document.querySelector('.w-chart .ph .ttl')?.textContent || '');
  if (!isBtc) { body.querySelector('.m-halv')?.remove(); return; }
  try {
    const r = await fetch('https://mempool.space/api/blocks/tip/height', { signal: AbortSignal.timeout(8000) });
    const v = halving(+(await r.text())); if (!v || !mq.matches) return;
    const b2 = chartBody(); if (!b2) return;
    let box = b2.querySelector('.m-halv');
    if (!box) { box = h('div', { class: 'm-halv' }); b2.append(box); }
    box.replaceChildren(
      h('b', null, '−' + v.days + 'D'),
      h('span', null, 'Next Bitcoin halving · ~' + v.date),
      h('small', null, v.left.toLocaleString('en-US') + ' blocks left · block ' + v.next.toLocaleString('en-US') + ' · ' + v.from + ' → ' + v.to + ' BTC'),
    );
  } catch {}
}

function clear() {
  document.querySelectorAll('.m-hero,.m-halv').forEach(e => e.remove());
  clearInterval(timer); clearInterval(htimer); timer = htimer = 0;
}
function start() {
  if (!mq.matches) { clear(); return; }
  paintHero(); paintHalving();
  if (!timer) timer = setInterval(paintHero, 2000);
  if (!htimer) htimer = setInterval(paintHalving, 10 * 60000);
}
mq.addEventListener('change', start);
new MutationObserver(() => { if (mq.matches && chartBody() && !document.querySelector('.w-chart .m-hero')) { paintHero(); paintHalving(); } }).observe(document.body, { childList: true, subtree: true });
start();

// Taps on the radio must not move the page: the radio's picker code focuses the search field when a sheet opens and puts focus back on the key / glass when it closes,
// and a plain focus() scrolls the page to the focused element. On a phone focus never scrolls (the sheets are fixed, the keys are already in view).
const nativeFocus = HTMLElement.prototype.focus;
HTMLElement.prototype.focus = function (opts) { return nativeFocus.call(this, mq.matches ? { ...opts, preventScroll: true } : opts); };

// Web mobile (<= 760px): one LED finance ticker line right under the header. It mirrors the quotes the deck already has
// (the market tape's S&P 500 / NASDAQ / GOLD / DXY / CRUDE / BITCOIN and the 04 MARKETS tiles), so it costs no extra requests.
// Styled after the XPS LED market tape (DSEG digits, amber stencil names, glowing squares between quotes, dot-matrix glass).
// Scrolls slowly right to left on its own with requestAnimationFrame + transform (like the XPS tape; transform moves smoothly on
// every browser, while scrollLeft is rounded to whole pixels and truncates on iPhone Safari, which left the old +0.5 px/frame loop still).
// A finger swipes it (auto-scroll waits 3 s after a touch). Reduced motion keeps it still and manually scrollable. No news line.
let tk = null, tkTimer = 0, tkRaf = 0, tkHold = 0, tkSig = '', tkX = 0, tkLast = 0, tkTouch = false;
let tkMute = false;
const TK_SPEED = 26;   // px/s, a little slower than the XPS tape (30 px/s)
const tkReduce = matchMedia('(prefers-reduced-motion: reduce)');
function tkItems() {
  const out = [], seen = new Set();
  for (const q of document.querySelectorAll('.tape .tp-run .tp-q[data-k]:not(.tp-fut)')) {
    const l = q.querySelector('.tp-l')?.textContent.trim(), p = q.querySelector('.tp-p')?.textContent.trim(), c = q.querySelector('.tp-c')?.textContent.trim();
    if (!l || !p || p === '—' || seen.has(l)) continue;
    seen.add(l); out.push({ l, k: q.dataset.k, p, c: c || '', d: q.dataset.dir || 'flat' });
  }
  for (const t of document.querySelectorAll('.w-markets .tile:not(.addtile)')) {
    const l = t.querySelector('.sym')?.textContent.trim(), p = t.querySelector('.price')?.textContent.trim(), ch = t.querySelector('.chg');
    if (!l || !p || p === '—') continue;
    const name = l === 'BTC' ? 'BITCOIN' : l;
    if (seen.has(name) || seen.has(l)) continue;
    seen.add(l); out.push({ l, t: l, p, c: (ch?.textContent || '').trim().replace(/\s*(24H|1D)$/, ''), d: ch?.classList.contains('up') ? 'up' : ch?.classList.contains('dn') ? 'dn' : 'flat' });
  }
  return out;
}

// PREVIEW (Nik, Dec 15, 2026): one small sparkline beside each quote on the phone LED ticker, green when the quote is up and red when it is down
// (the quote's own change colour), with a dashed baseline at the first point and a soft fade under the line, like an iPhone stocks widget.
// Only real price history the deck already loads is drawn; a quote without a series gets no chart:
//  - 04 MARKETS tiles (BTC, ETH, SOL, XRP, AAPL, NVDA, TSLA, SPY ...): the tile's own sparkline, 24 hourly Kraken closes. Used only once the real
//    history has arrived (the tile marks its open/live-tick estimate with class "est"); the tile scales it to its 24 h high / low, kept as is.
//  - GOLD (GC=F) and CRUDE (CL=F): the deck's own /api/markets?y= proxy, which returns q.sp = the last 24 hourly Yahoo closes for =F futures
//    (the same series the futures tiles draw). One call every 4 min, phone only.
//  - S&P 500, NASDAQ, DXY: the deck gets only price, change and stats for these, no series, so they show no chart.
const tkSpark = new Map();   // label -> points string in a 0 0 100 30 box
let tkFutAt = 0, tkFutBusy = false, tkGrad = 0;
const TK_FUT = { GOLD: 'GC=F', CRUDE: 'CL=F' };
function tkTileSparks() {
  for (const t of document.querySelectorAll('.w-markets .tile:not(.addtile)')) {
    const sym = t.querySelector('.sym')?.textContent.trim(), sp = t.querySelector('.spark');
    const pts = sp?.querySelector('polyline')?.getAttribute('points') || '';
    if (!sym || !sp) continue;
    if (sp.classList.contains('est') || pts.split(' ').length < 3) tkSpark.delete(sym); else tkSpark.set(sym, pts);
  }
}
async function tkFutSparks() {
  if (tkFutBusy || Date.now() - tkFutAt < 4 * 60000) return;
  tkFutBusy = true; tkFutAt = Date.now();
  try {
    let proxy = '/api/markets'; try { proxy = (JSON.parse(localStorage.getItem('omakardeck.config.v1') || '{}').newsProxy || '/api/rss').replace(/[^/]*$/, 'markets'); } catch {}
    const r = await fetch(proxy + '?y=' + Object.values(TK_FUT).join(','), { signal: AbortSignal.timeout(14000) });
    const j = r.ok ? await r.json() : null; if (!j?.x) return;
    for (const [lab, y] of Object.entries(TK_FUT)) {
      const v = (j.x[y]?.q?.sp || []).filter(n => isFinite(n));
      if (v.length < 4) { tkSpark.delete(lab); continue; }
      let top = Math.max(...v), bot = Math.min(...v); if (!(top > bot)) { top = bot * 1.001 + 1e-9; bot *= .999; }
      tkSpark.set(lab, v.map((n, i) => (i / (v.length - 1) * 100).toFixed(1) + ',' + (27 - (n - bot) / (top - bot) * 24).toFixed(1)).join(' '));
    }
    tkPaint();
  } catch {} finally { tkFutBusy = false; }
}
function tkSparkOf(i) { return tkSpark.get(i.t || (i.k === 'BTC' ? 'BTC' : i.l)) || null; }
function tkSparkEl(pts, d) {
  const ys = pts.split(' ').map(s => s.split(','));
  const y0 = ys[0][1], id = 'm-tk-g' + (++tkGrad);
  const col = d === 'up' ? '#2dff7a' : d === 'dn' ? '#ff3b30' : '#9fb3ad';
  const line = ys.map(a => a.join(',')).join(' L');
  return h('svg:svg', { class: 'm-tk-sp', viewBox: '0 0 100 30', preserveAspectRatio: 'none', 'aria-hidden': 'true', style: { color: col } },
    h('svg:defs', null, h('svg:linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 },
      h('svg:stop', { offset: '0', 'stop-color': col, 'stop-opacity': '.38' }),
      h('svg:stop', { offset: '1', 'stop-color': col, 'stop-opacity': '0' }))),
    h('svg:path', { class: 'm-tk-spf', d: 'M' + line + ' L100,30 L0,30Z', fill: 'url(#' + id + ')' }),
    h('svg:line', { class: 'm-tk-spb', x1: 0, x2: 100, y1: y0, y2: y0 }),
    h('svg:polyline', { class: 'm-tk-spl', points: pts }));
}
const tkAuto = () => !!tk && !tkReduce.matches;
function tkHalf() { return tk.firstChild.firstChild?.offsetWidth || 0; }
function tkPlace() {
  const inn = tk.firstChild, half = tkHalf();
  if (half > 0) tkX = ((tkX % half) + half) % half;
  if (tkAuto()) { if (tk.scrollLeft) { tkMute = true; tk.scrollLeft = 0; } inn.style.transform = 'translate3d(' + (-tkX).toFixed(2) + 'px,0,0)'; }
  else { inn.style.transform = ''; }
}
function tkPaint() {
  if (!tk) return;
  const items = tkItems(); tkTileSparks(); tkFutSparks();
  for (const i of items) i.s = tkSparkOf(i);
  const sig = JSON.stringify(items);
  if (sig === tkSig) return;
  tkSig = sig;
  const quote = i => h('span', { class: 'm-tk-q', 'data-dir': i.d },
    h('b', null, i.l),
    h('span', { class: 'm-tk-p dseg' }, i.p),
    i.c ? h('span', { class: 'm-tk-c dseg' }, (i.d === 'up' || i.d === 'dn') ? h('i', { class: 'm-tk-tri', 'aria-hidden': 'true' }) : null, i.c) : null,
    i.s ? tkSparkEl(i.s, i.d) : null,
    h('i', { class: 'm-tk-sep', 'aria-hidden': 'true' }));
  const row = dup => h('span', dup ? { class: 'm-tk-row', 'aria-hidden': 'true' } : { class: 'm-tk-row' }, ...items.map(quote));
  const manual = !tkAuto();
  if (manual) tkX = tk.scrollLeft;
  tk.firstChild.replaceChildren(row(false), row(true));
  if (manual) tk.scrollLeft = tkX;
  tkPlace();
}
function tkStep(now) {
  tkRaf = requestAnimationFrame(tkStep);
  const dt = Math.min(0.25, Math.max(0, (now - tkLast) / 1000)); tkLast = now;
  if (!tkAuto() || tkTouch || tkHold > now || document.hidden) return;
  if (!tk.firstChild.style.transform && tk.scrollLeft) { tkX = tk.scrollLeft; }   // back from a manual swipe: carry on from where the finger left it
  const half = tkHalf();
  if (half <= tk.clientWidth) return;
  tkX += TK_SPEED * dt;
  tkPlace();
}
// Touch / swipe: hand the current transform offset over to scrollLeft so the finger picks up where the ticker is, then go back to the transform after the hold.
function tkGrab() {
  if (!tkAuto()) return;
  tkTouch = true;
  tk.firstChild.style.transform = '';
  tk.scrollLeft = tkX;
}
function tkRelease() {
  if (!tkAuto()) return;
  tkTouch = false; tkHold = performance.now() + 3000;
}
function tkIdle() {   // after a manual swipe under auto mode, fold scrollLeft back into the transform
  if (!tkAuto() || tkTouch || tk.firstChild.style.transform) return;
  tkX = tk.scrollLeft; tk.scrollLeft = 0; tkPlace();
}
function tkMode() {
  if (!tk) return;
  cancelAnimationFrame(tkRaf); tkRaf = 0;
  tk.classList.toggle('m-tk-man', !tkAuto());
  if (tkAuto()) { tkX = tk.scrollLeft || tkX; tk.scrollLeft = 0; tkLast = performance.now(); tkRaf = requestAnimationFrame(tkStep); }
  else { tkX = tkX || tk.scrollLeft; tk.firstChild.style.transform = ''; tk.scrollLeft = tkX; }
  tkPlace();
}
function tkStart() {
  if (tk || !mq.matches) return;
  const hd = document.querySelector('.hd'); if (!hd) return;
  tk = h('div', { class: 'm-tk', role: 'marquee', 'aria-label': 'Markets ticker' }, h('div', { class: 'm-tk-in' }));
  hd.after(tk);
  const hold = () => { tkHold = performance.now() + 3000; };
  tk.addEventListener('touchstart', () => { tkGrab(); }, { passive: true });
  tk.addEventListener('touchend', tkRelease, { passive: true }); tk.addEventListener('touchcancel', tkRelease, { passive: true });
  tk.addEventListener('wheel', hold, { passive: true });
  tk.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') { hold(); tkGrab(); } }, { passive: true });
  tk.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') tkRelease(); }, { passive: true });
  tk.addEventListener('scroll', () => {
    if (tkMute) { tkMute = false; return; }   // our own reset to 0 when the transform takes over
    if (tkAuto() && tk.firstChild.style.transform) return;   // auto-scrolling on the transform (incl. our own scrollLeft resets and the 3 s repaint)
    const half = tkHalf();
    if (half > tk.clientWidth && tk.scrollLeft >= half) tk.scrollLeft -= half;
    tkX = tk.scrollLeft;
  }, { passive: true });
  tkPaint(); tkTimer = setInterval(() => { tkIdle(); tkPaint(); }, 3000);
  tkReduce.addEventListener('change', tkMode);
  tkMode();
}
function tkStop() { clearInterval(tkTimer); cancelAnimationFrame(tkRaf); tkTimer = tkRaf = 0; tkReduce.removeEventListener('change', tkMode); tk?.remove(); tk = null; tkSig = ''; tkX = 0; tkTouch = false; }
mq.addEventListener('change', () => mq.matches ? tkStart() : tkStop());
if (mq.matches) { tkStart(); if (!tk) new MutationObserver((_, o) => { if (document.querySelector('.hd')) { o.disconnect(); tkStart(); } }).observe(document.body, { childList: true, subtree: true }); }

// 0.7.48: phone theme switcher. Same five deck themes as desktop (jade, clear, amber/orange, red, purple).
// Radio hardware skins (RACK / UNIT-07 / UNIT-08 / UNIT-09) stay on the KP Radio panel. Inert above 760px.
const THEME_LAB = { jade: 'JDE', clear: 'CLR', amber: 'AMB', red: 'RED', purple: 'PUR' };
const THEME_NAME = { jade: 'Jade', clear: 'Clear', amber: 'Orange', red: 'Red', purple: 'Purple' };
let themeBar = null;
function paintThemeBar() {
  if (!themeBar) return;
  const cur = document.documentElement.dataset.theme || 'jade';
  for (const b of themeBar.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.theme === cur));
}
function themeStart() {
  if (themeBar || !mq.matches) return;
  const hd = document.querySelector('.hd'); if (!hd) return;
  themeBar = h('div', { class: 'm-theme', role: 'group', 'aria-label': 'Theme' },
    ...THEMES.map(t => h('button', { type: 'button', 'data-theme': t, 'aria-pressed': String(t === (document.documentElement.dataset.theme || 'jade')), 'aria-label': 'Theme ' + THEME_NAME[t] }, THEME_LAB[t])));
  themeBar.addEventListener('click', e => {
    const b = e.target.closest('button[data-theme]');
    if (b) bus.emit('theme:set', b.dataset.theme);
  });
  const live = [...hd.querySelectorAll('.hbtn')].find(el => /LIVE/i.test(el.textContent));
  if (live) hd.insertBefore(themeBar, live); else hd.append(themeBar);
  paintThemeBar();
}
function themeStop() { themeBar?.remove(); themeBar = null; }
mq.addEventListener('change', () => mq.matches ? themeStart() : themeStop());
bus.on('theme', paintThemeBar);
if (mq.matches) { themeStart(); if (!themeBar) new MutationObserver((_, o) => { if (document.querySelector('.hd')) { o.disconnect(); themeStart(); } }).observe(document.body, { childList: true, subtree: true }); }

