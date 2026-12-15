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

// Session strip (sticky NYSE / LDN·FRA / HK): shown while the markets section is in view, hidden once it has scrolled away (the strip keeps its place in the flow, so nothing shifts),
// back when you scroll up to the markets again. The look while shown is unchanged.
const root = document.documentElement;
let raf = 0;
function paintStrip() {
  raf = 0;
  const strip = document.querySelector('.grid>.tape'), mk = document.querySelector('.grid>.w-markets');
  let off = false;
  if (mq.matches && strip && mk) off = mk.getBoundingClientRect().bottom <= strip.getBoundingClientRect().bottom;
  if (off) root.setAttribute('data-strip-off', ''); else root.removeAttribute('data-strip-off');
}
const queueStrip = () => { if (!raf) raf = requestAnimationFrame(paintStrip); };
addEventListener('scroll', queueStrip, { passive: true }); addEventListener('resize', queueStrip); mq.addEventListener('change', queueStrip);
new MutationObserver(queueStrip).observe(document.body, { childList: true });
queueStrip();

// Taps on the radio must not move the page: the radio's picker code focuses the search field when a sheet opens and puts focus back on the key / glass when it closes,
// and a plain focus() scrolls the page to the focused element. On a phone focus never scrolls (the sheets are fixed, the keys are already in view).
const nativeFocus = HTMLElement.prototype.focus;
HTMLElement.prototype.focus = function (opts) { return nativeFocus.call(this, mq.matches ? { ...opts, preventScroll: true } : opts); };
