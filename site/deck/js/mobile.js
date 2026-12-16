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
  const items = tkItems(), sig = JSON.stringify(items);
  if (sig === tkSig) return;
  tkSig = sig;
  const quote = i => h('span', { class: 'm-tk-q', 'data-dir': i.d },
    h('b', null, i.l),
    h('span', { class: 'm-tk-p dseg' }, i.p),
    i.c ? h('span', { class: 'm-tk-c dseg' }, (i.d === 'up' || i.d === 'dn') ? h('i', { class: 'm-tk-tri', 'aria-hidden': 'true' }) : null, i.c) : null,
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

