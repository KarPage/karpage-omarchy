// Web mobile (<= 760px): glance extras for the chart panel. Selected symbol's price + 24h change on top, Bitcoin halving countdown under the stats.
// Inert above 760px: elements are only created while the mobile query matches and removed when it stops matching.
import { h } from './util.js';
import { halving } from './halving.js';

const mq = matchMedia('(max-width: 760px)');
let timer = 0, htimer = 0;

function chartBody() { return document.querySelector('.w-chart .body'); }

function paintHero() {
  const body = chartBody(); if (!body) return;
  const stats = body.querySelector('.stats'); if (!stats) return;
  let hero = body.querySelector('.m-hero');
  if (!hero) { hero = h('div', { class: 'm-hero' }); body.prepend(hero); }
  const px = stats.querySelector('.stat b')?.textContent || '—';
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

// Web mobile (<= 760px): one thin finance ticker line right under the header. It mirrors the quotes the deck already has
// (the market tape's S&P 500 / NASDAQ / GOLD / DXY / CRUDE / BITCOIN and the 04 MARKETS tiles), so it costs no extra requests.
// Scrolls on its own, a finger swipes it (auto-scroll waits 3 s after a touch), reduced motion keeps it still. No news line.
let tk = null, tkTimer = 0, tkRaf = 0, tkHold = 0, tkSig = '';
function tkItems() {
  const out = [], seen = new Set();
  for (const q of document.querySelectorAll('.tape .tp-run .tp-q[data-k]:not(.tp-fut)')) {
    const l = q.querySelector('.tp-l')?.textContent.trim(), p = q.querySelector('.tp-p')?.textContent.trim(), c = q.querySelector('.tp-c')?.textContent.trim();
    if (!l || !p || p === '—' || seen.has(l)) continue;
    seen.add(l); out.push({ l, p, c: c || '', d: q.dataset.dir || 'flat' });
  }
  for (const t of document.querySelectorAll('.w-markets .tile:not(.addtile)')) {
    const l = t.querySelector('.sym')?.textContent.trim(), p = t.querySelector('.price')?.textContent.trim(), ch = t.querySelector('.chg');
    if (!l || !p || p === '—') continue;
    const name = l === 'BTC' ? 'BITCOIN' : l;
    if (seen.has(name) || seen.has(l)) continue;
    seen.add(l); out.push({ l, p, c: (ch?.textContent || '').trim().replace(/\s*(24H|1D)$/, ''), d: ch?.classList.contains('up') ? 'up' : ch?.classList.contains('dn') ? 'dn' : 'flat' });
  }
  return out;
}
function tkPaint() {
  if (!tk) return;
  const items = tkItems(), sig = JSON.stringify(items);
  if (sig === tkSig) return;
  tkSig = sig;
  const row = () => h('span', { class: 'm-tk-row' }, ...items.map(i => h('span', { class: 'm-tk-q', 'data-dir': i.d }, h('b', null, i.l), h('span', { class: 'm-tk-p' }, i.p), i.c ? h('span', { class: 'm-tk-c' }, i.c) : null)));
  const x = tk.scrollLeft;
  tk.firstChild.replaceChildren(row(), row());
  tk.scrollLeft = x;
}
function tkStep() {
  tkRaf = requestAnimationFrame(tkStep);
  if (!tk || tkHold > performance.now() || document.hidden) return;
  const half = tk.firstChild.scrollWidth / 2;
  if (half <= tk.clientWidth) return;
  let x = tk.scrollLeft + 0.5;
  if (x >= half) x -= half;
  tk.scrollLeft = x;
}
function tkStart() {
  if (tk || !mq.matches) return;
  const hd = document.querySelector('.hd'); if (!hd) return;
  tk = h('div', { class: 'm-tk', role: 'marquee', 'aria-label': 'Markets ticker' }, h('div', { class: 'm-tk-in' }));
  hd.after(tk);
  const hold = () => { tkHold = performance.now() + 3000; };
  tk.addEventListener('touchstart', hold, { passive: true }); tk.addEventListener('touchmove', hold, { passive: true }); tk.addEventListener('wheel', hold, { passive: true });
  tk.addEventListener('pointerdown', hold);
  tk.addEventListener('scroll', () => { const half = tk.firstChild.scrollWidth / 2; if (half > tk.clientWidth && tk.scrollLeft >= half) tk.scrollLeft -= half; }, { passive: true });
  tkPaint(); tkTimer = setInterval(tkPaint, 3000);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) tkRaf = requestAnimationFrame(tkStep);
}
function tkStop() { clearInterval(tkTimer); cancelAnimationFrame(tkRaf); tkTimer = tkRaf = 0; tk?.remove(); tk = null; tkSig = ''; }
mq.addEventListener('change', () => mq.matches ? tkStart() : tkStop());
if (mq.matches) { tkStart(); if (!tk) new MutationObserver((_, o) => { if (document.querySelector('.hd')) { o.disconnect(); tkStart(); } }).observe(document.body, { childList: true, subtree: true }); }

