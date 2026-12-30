// OmaKarDeck — app shell: layout, widgets, keyboard, build mode, wake lock.
import { h, $, $$, bus, chip } from './util.js';
import { load, save as saveCfg, THEMES, DEFAULTS, DEFAULT_FEEDS } from './config.js';
import { drawBoard } from './art.js';
import { feed } from './kraken.js';
import { openEditor } from './editor.js';
import * as clock from './widgets/clock.js';
import * as world from './widgets/world.js';
import * as markets from './widgets/markets.js';
import * as chart from './widgets/chart.js';
import * as news from './widgets/news.js';
import * as radio from './widgets/radio.js';
import * as frame from './widgets/frame.js';
import * as todo from './widgets/todo.js';
import { openYear, yearKey } from './year.js';
import { createTape } from './tape.js';
import { mountTimer } from './timer.js';
import { mountAlive } from './alive.js';

export const VERSION = '0.7.86';
export const WIDGETS = { clock, world, markets, chart, news, radio, frame, todo };
const CHIPPED = new Set(['clock', 'markets', 'radio']);
// 0.7.16 (Nik): in edit mode the diagonal hazard-stripe mark on the yellow-framed panels (World clocks, Markets) is a DONE control (hidden by CSS outside edit mode)
const EDITABLE = new Set(['world', 'markets']);
function editDone() {
  const b = h('button', { class: 'dgdone', type: 'button', 'aria-label': 'Done editing' }, h('span', {}, 'Done'));
  b.addEventListener('click', () => setEdit(false));
  return b;
}
let cfg = load();
const root = document.documentElement;
const themeLabel = t => t === 'amber' ? 'orange' : t;
function syncThemeColor() {
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && bg) meta.setAttribute('content', bg);
}
function paintTheme() {
  root.dataset.theme = cfg.theme;
  syncThemeColor();
  bus.emit('theme', cfg.theme);
}
export function setTheme(next, announce = true) {
  const t = THEMES.includes(next) ? next : cfg.theme;
  cfg.theme = t;
  paintTheme();
  save();
  if (announce) toast('Theme · ' + themeLabel(t));
}
bus.on('theme:set', t => setTheme(t));
paintTheme();
// 0.7.10 (Nik): the website is a visitor's own board: clocks, markets and radio are theirs (browser storage), but sources are fixed: no Build mode, no news / proxy / link editing.
export const WEB = true;
root.dataset.web = '1'; cfg.feeds = [...DEFAULT_FEEDS]; cfg.newsProxy = DEFAULTS.newsProxy; cfg.frame = { ...DEFAULTS.frame };
const mounted = [];
const tape = createTape(() => cfg);   // 0.6.0 market tape (PRO board only); the element is re-attached after every render

const toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
let toastT;
export function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2400); }

function save(rerender) { saveCfg(cfg); if (rerender) render(); }

// ---------- shell ----------
const board = h('svg:svg', { class: 'bg', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
const grid = h('main', { class: 'grid', 'aria-label': 'Dashboard' });
const live = h('span', { class: 'hbtn' }, h('i', { class: 'lamp' }), 'LIVE');
const hbtn = (n, label, key, fn, cls = '') => h('button', { class: 'hbtn ' + cls, onclick: fn, 'aria-keyshortcuts': key }, h('span', { class: 'n' }, n), label, h('span', { class: 'kc sm' }, key));
const header = h('header', { class: 'hd' },
  h('span', { class: 'brand' }, 'OMAKAR', h('em', null, 'DECK')),
  h('span', { class: 'sub' }, 'KAR PAGE APPS · ', h('b', null, 'KD-0001'), h('br'), 'PERSONAL HOME DASHBOARD · LOCAL ONLY'),
  h('span', { class: 'sp' }),
  hbtn('01', 'Edit', 'E', () => setEdit(!root.dataset.edit)), WEB ? null : hbtn('+', 'Build mode', '', () => build(), 'bld'), hbtn('02', 'Theme', 'T', () => cycleTheme()), hbtn('03', 'Fullscreen', 'F', () => fullscreen(), 'opt-l'), hbtn('04', 'Kar Page ↗', 'K', () => openKarPage(), 'pro-only'), h('button', { class: 'hbtn alive-btn', type: 'button', 'aria-pressed': 'false' }, h('span', { class: 'n' }, '05'), 'CALM'), live);
const aliveBtn = header.querySelector('.alive-btn');
mountAlive(root, aliveBtn);
// 0.5.0 PRO board: Kar Page is a header launcher (K) instead of a dead panel.
const openKarPage = () => window.open(cfg.frame.url, '_blank', 'noopener,noreferrer');
// 0.5.1 header menu (Nik, Dec 12): on the PRO board the header controls (Edit · Build mode · Theme · Fullscreen · Kar Page) move into a
// compact square MENU button at the far right, so the news ticker runs across most of the header. Same elements, moved, never copied.
const menuBtn = h('button', { class: 'hbtn menu-btn', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-controls': 'hd-menu', 'aria-keyshortcuts': 'M', 'aria-label': 'Menu' },
  h('span', { class: 'menu-ic', 'aria-hidden': 'true' }, '≡'), 'Menu', h('span', { class: 'kc sm' }, 'M'));
const menu = h('div', { class: 'hd-menu', id: 'hd-menu', role: 'menu', 'aria-label': 'Deck menu', hidden: true });
const menuItems = () => [...menu.querySelectorAll('button.hbtn')].filter(b => b.getClientRects().length);
function setMenu(on, focusFirst = true) {
  if (on && root.dataset.pro !== '1') return;
  menu.hidden = !on; if (!on && menu.contains(document.activeElement)) menuBtn.focus(); menuBtn.setAttribute('aria-expanded', String(on));
  if (on && focusFirst) menuItems()[0]?.focus();
}
function placeMenu() {
  if (root.dataset.pro === '1') {
    if (menuBtn.parentElement !== header) header.append(menuBtn, menu);
    const btns = [...header.querySelectorAll(':scope > button.hbtn')].filter(b => b !== menuBtn);
    menu.append(...btns);
    for (const b of menu.querySelectorAll('button.hbtn')) b.setAttribute('role', 'menuitem');
    if (live.parentElement !== menu) menu.append(live);   // 0.5.5 (Nik): header shows only MENU; the LIVE status sits inside the menu
  } else if (menuBtn.isConnected) {
    setMenu(false);
    header.append(...menu.querySelectorAll('.hbtn'));
    menuBtn.remove(); menu.remove();
  }
}
// 0.7.16 (Nik): in edit mode the top-right MENU button reads DONE and exits edit mode
const menuLabel = menuBtn.childNodes[1];
function syncMenuBtn() {
  const ed = root.dataset.edit === '1';
  if (ed) setMenu(false);
  menuLabel.textContent = ed ? 'Done' : 'Menu';
  menuBtn.setAttribute('aria-label', ed ? 'Done editing' : 'Menu');
  if (ed) { menuBtn.removeAttribute('aria-haspopup'); menuBtn.removeAttribute('aria-expanded'); menuBtn.removeAttribute('aria-controls'); }
  else { menuBtn.setAttribute('aria-haspopup', 'menu'); menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.setAttribute('aria-controls', 'hd-menu'); }
}
menuBtn.addEventListener('click', () => { if (root.dataset.edit === '1') { setEdit(false); return; } const open = menu.hidden; setMenu(open); });
menu.addEventListener('click', e => { if (e.target.closest('button')) { setMenu(false); menuBtn.focus(); } });
document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !menuBtn.contains(e.target)) setMenu(false); });
menuBtn.addEventListener('keydown', e => { if (e.key === 'ArrowDown' && menu.hidden) { e.preventDefault(); setMenu(true); } });
menu.addEventListener('keydown', e => {
  if (menu.hidden) return;
  const items = menuItems(), i = items.indexOf(document.activeElement);
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setMenu(false); menuBtn.focus(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus(); }
  else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); e.stopPropagation(); items[e.key === 'Home' ? 0 : items.length - 1]?.focus(); }
  else if (e.key === 'Tab') setMenu(false);
});
if (new URLSearchParams(location.search).get('menu') === '1') requestAnimationFrame(() => setMenu(true, false));   // screenshots only
const src = {};
const srcEl = (k, label) => (src[k] = h('span', { class: 'src', 'data-st': 'connecting' }, h('i', { class: 'lamp' }), label));
const footer = h('footer', { class: 'ft' },
  h('span', { class: 'k' }, h('span', { class: 'kc sm' }, '←'), h('span', { class: 'kc sm' }, '→'), h('span', { class: 'kc sm' }, '↑'), h('span', { class: 'kc sm' }, '↓'), 'Move'),
  h('span', { class: 'k' }, h('span', { class: 'kc sm' }, 'Enter'), 'Select'),
  h('span', { class: 'k opt-l' }, h('span', { class: 'kc sm' }, 'Space'), 'Play'),
  h('span', { class: 'k opt-l' }, h('span', { class: 'kc sm' }, 'N'), 'News'),
  h('span', { class: 'k opt-l' }, h('span', { class: 'kc sm' }, 'Y'), 'Oma Year'),
  h('span', { class: 'k opt-l' }, h('span', { class: 'kc sm' }, 'R'), 'Timer'),
  h('span', { class: 'k opt-l' }, h('span', { class: 'kc sm' }, 'L'), 'Tape'),
  h('span', { class: "k tap-hint" }, 'Tap a world clock to put that city on the main clock · tap the clock for Oma Year'),
  h('span', { class: 'sp' }),
  srcEl('kraken', 'Kraken WS'), srcEl('news', 'News'), srcEl('year', 'Oma Year'), srcEl('wake', 'Awake'),
  h('span', { class: 'src', 'data-st': 'live' }, h('i', { class: 'lamp' }), 'Config local'),
  h('span', { class: 'ver' }, 'KD-0001 · V' + VERSION));
// 0.7.10 edit bar: how editing works + Done (shown only while editing)
const edbar = h('div', { class: 'edbar', role: 'status', 'aria-label': 'Edit mode' }, h('b', null, 'EDIT'), 'Drag to move · Click to swap · × removes · + adds', h('span', { class: 'ed-k' }, 'Alt ←→ moves · E / Esc done'),
  h('button', { class: 'ed-done', type: 'button', onclick: () => setEdit(false) }, 'Done'));
document.body.append(h('div', { class: 'dotgrid' }), board, h('div', { class: 'app' }, header, grid, footer), toastEl, edbar);
// 0.6.12: the footer never clips: key hints drop from the right end until everything fits
const fitFt = () => {
  const ks = [...footer.querySelectorAll('.k')]; ks.forEach(k => k.classList.remove('ft-off'));
  if (document.documentElement.dataset.layout === 'mobile') return;
  for (let i = ks.length - 1; i > 0 && footer.scrollWidth > footer.clientWidth + 1; i--) if (getComputedStyle(ks[i]).display !== 'none') ks[i].classList.add('ft-off');
};
new ResizeObserver(fitFt).observe(footer); bus.on('layoutmode', () => requestAnimationFrame(fitFt)); document.fonts?.ready.then(() => requestAnimationFrame(fitFt)); requestAnimationFrame(fitFt);
src.year.dataset.st = 'off';
bus.on('year:open', () => openYear());
const setSrc = (k, s) => { if (src[k]) src[k].dataset.st = s; };
bus.on('src', ({ k, s }) => setSrc(k, s));
bus.on('kraken:state', s => { setSrc('kraken', s); live.lastChild.textContent = s === 'live' ? 'LIVE' : s.toUpperCase(); live.firstChild.style.background = s === 'live' ? '' : s === 'stale' || s === 'connecting' ? 'var(--amber)' : 'var(--rust)'; });
setSrc('kraken', feed.state);

// ---------- render ----------
// News feed lives in the header bar on desktop / centre layouts (a digital ticker next to the brand); on phones it stays in the page flow.
let newsPh = null;
function placeNews() {
  const p = header.querySelector('.w-news') || grid.querySelector(':scope > .w-news'); if (!p) return;
  const inHd = p.parentElement === header, want = root.dataset.layout !== 'mobile';
  if (want && !inHd) { newsPh = document.createComment('news'); p.before(newsPh); header.insertBefore(p, header.querySelector('.sp')); header.classList.add('hd-news'); }
  else if (!want && inHd) { if (newsPh?.isConnected) newsPh.replaceWith(p); else grid.append(p); newsPh = null; header.classList.remove('hd-news'); }
  if (want) requestAnimationFrame(() => drawBoard(board, grid));
}
bus.on('layoutmode', placeNews);
// ---------- wide landscape standard: header controls (01 Layout · 02 Theme · 03 Fullscreen · LIVE) move into a deck panel
// under a shortened Kar Page, so the header news ticker runs to the right edge (Nik, Dec 8). Same elements are moved, never copied.
const ctlBody = h('div', { class: 'body ctl-body' });
const ctl = h('section', { class: 'p w-ctl', 'aria-label': 'Deck controls' },
  h('div', { class: 'ph' }, h('span', { class: 'ix' }, '09'), h('span', { class: 'ttl' }, 'Deck controls'), h('span', { class: 'sp' }), h('span', { class: 'ser' }, 'CTL-0009')), ctlBody);
const ctlBtns = h('div', { class: 'ctl-btns' });
const ctlSrc = h('div', { class: 'ctl-src' }, h('span', { class: 'ctl-lab' }, 'Source status'));
const wideMQ = matchMedia('(orientation:landscape)');
// Side-by-side X | Kar Page (clock group + hero chart): ≥ 2200 CSS px, or a high-density screen (≥ 2800 device px across) at ≥ 1560 CSS px.
// The XDR (5120 px, scale 2) with the XPS GNOME text-scaling-factor 1.3636 gives Chromium ~1877 CSS px, so CSS width alone said "stacked".
// 0.3.9: the XPS laptop fullscreen (2880 px, scale 1.333 x text scale 1.3636 = ~1584 CSS px) now qualifies too; a plain 1920 x 1080 (1920 device px) stays stacked.
const sideOn = () => innerWidth >= 2200 || (innerWidth >= 1560 && innerWidth * (devicePixelRatio || 1) >= 2800);
// mode: 'panel' = controls panel (with source-status lamps) under the shortened Kar Page (side-by-side) · 'slim' = controls-only panel under Kar Page (stacked) · 'header' = original
function placeControls() {
  const wide = root.dataset.layout === 'standard' && wideMQ.matches;
  // Stacked (data-side 0): Nik's stacked X-over-Kar Page stays; the controls still leave the header and go into a slim panel under Kar Page
  // (source-status lamps stay in the footer there, because that panel is too short for them).
  const mode = !wide || root.dataset.pro === '1' ? 'header' : sideOn() ? 'panel' : 'slim';
  root.dataset.ctl = mode;
  const all = [...ctlBtns.children, ...header.querySelectorAll(':scope > .hbtn')];
  const btns = [...new Set(all)];
  const srcs = [...new Set([...ctlSrc.querySelectorAll('.src'), ...footer.querySelectorAll(':scope > .src')])];
  const ver = footer.querySelector('.ver');
  if (mode === 'panel') {
    ctlBtns.append(...btns); ctlSrc.append(...srcs);
    if (!ctlBody.childElementCount) ctlBody.append(ctlBtns, ctlSrc);
    const fr = grid.querySelector(':scope > .w-frame');
    if (ctl.parentElement !== grid) { if (fr) fr.after(ctl); else grid.append(ctl); }
  } else if (mode === 'slim') {
    ctlBtns.append(...btns);
    if (!ctlBody.childElementCount) ctlBody.append(ctlBtns, ctlSrc);
    const fr = grid.querySelector(':scope > .w-frame');
    if (ctl.parentElement !== grid) { if (fr) fr.after(ctl); else grid.append(ctl); }
    ver.before(...srcs);
  } else {
    ctl.remove();
    header.append(...btns);
    ver.before(...srcs);
  }
  placeMenu();
  requestAnimationFrame(() => drawBoard(board, grid));
}
bus.on('layoutmode', placeControls);
wideMQ.addEventListener('change', placeControls);

function render() {
  header.querySelector('.w-news')?.remove(); header.classList.remove('hd-news');
  pickLayout();
  while (mounted.length) { try { mounted.pop().unmount?.(); } catch (e) { console.error(e); } }
  paintTheme();
  const kids = cfg.layout.map((l, i) => [l, i]).filter(([l]) => l.t !== 'x').map(([l, i]) => {   // web: no X panel
    const W = WIDGETS[l.t]; const ix = String(i + 1).padStart(2, '0');
    const body = h('div', { class: 'body' });
    const panel = h('section', { class: `p w-${l.t}` + (CHIPPED.has(l.t) ? ' chip' : ''), 'data-ix': ix, 'aria-label': W.meta.full || W.meta.title },
      h('div', { class: 'ph' }, EDITABLE.has(l.t) ? editDone() : null, h('span', { class: 'ix' }, ix), h('span', { class: 'ttl' }, W.meta.title), h('span', { class: 'sp' }), W.meta.chip ? chip('connecting') : null, h('span', { class: 'ser' }, W.meta.serial)), body);
    for (const [k, v] of [['--w', l.w], ['--h', l.h], ['--pw', l.pw], ['--ph', l.ph]]) panel.style.setProperty(k, v);
    return [panel, body, W, l];
  });
  grid.replaceChildren(...kids.map(k => k[0]), tape.el);
  for (const [panel, body, W] of kids) {
    try { mounted.push(W.mount(body, { cfg, panel, save, toast }) || {}); }
    catch (e) { console.error(e); body.replaceChildren(h('div', { class: 'cmsg' }, 'Widget failed to load')); }
  }
  // 0.6.17: the TIMER is its own deck panel (PRO board only; hidden elsewhere by CSS), no longer inside the clock panel
  const tBody = h('div', { class: 'body' });
  const tPanel = h('section', { class: 'p w-timer', 'data-ix': '05', 'aria-label': 'Timer' },
    h('div', { class: 'ph' }, h('span', { class: 'ix' }, '05'), h('span', { class: 'ttl' }, 'Timer'), h('span', { class: 'sp' }), h('span', { class: 'ser' }, 'TMR-0005')), tBody);
  grid.append(tPanel);
  try { mounted.push(mountTimer(tBody)); } catch (e) { console.error(e); }
  newsPh = null; placeNews(); placeControls(); tape.sync();
  requestAnimationFrame(() => { drawBoard(board, grid); bus.emit('layout'); });
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { drawBoard(board, grid); bus.emit('layout'); }, 120); });

// Centre tile: X / Kar Page collapse to a slim tab strip while they are off (expand on demand). Expanding keeps the widget mounted.
function applyCollapse() {
  const center = ['center', 'mobile'].includes(root.dataset.layout);
  for (const p of $$('.grid > .p')) {
    const t = [...p.classList].find(c => c.startsWith('w-'))?.slice(2);
    if (!['x', 'frame'].includes(t)) continue;
    if (!p.querySelector('.ph .pexp')) {
      const b = h('button', { class: 'kc sm pexp', type: 'button', 'aria-pressed': 'false' }, 'Expand');
      b.addEventListener('click', () => { const on = !p.classList.contains('expanded'); p.classList.toggle('expanded', on); for (const x of p.querySelectorAll('.pexp')) { x.setAttribute('aria-pressed', String(on)); x.textContent = on ? 'Collapse' : 'Expand'; } });
      p.querySelector('.ph .sp').after(b);
    }
    const chip = p.querySelector('.chip-st');
    const idle = chip?.dataset.st === 'off';
    p.classList.toggle('collapsible', center);
    p.dataset.idle = idle ? '1' : '0';
  }
  
}
function togglePanel(sel, force) {
  const p = $('.grid > ' + sel); if (!p || !p.classList.contains('collapsible')) return;
  const on = force ?? !p.classList.contains('expanded');
  p.classList.toggle('expanded', on);
  for (const b of p.querySelectorAll('.pexp')) { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Collapse' : 'Expand'; }
  if (on) { const f = p.querySelector('.body button, .body a, .body iframe'); setTimeout(() => (f || p.querySelector('.pexp'))?.focus(), 30); }
}
bus.on('layout', () => setTimeout(applyCollapse, 0));
setInterval(applyCollapse, 3000);

// ---------- layout mode: near-square "centre tile" vs standard wide/portrait ----------
// Auto: centre tile when the window is roughly square (aspect 0.8–1.25) and at least 900 px wide.
function pickLayout() {
  const w = innerWidth, hgt = innerHeight, ar = w / hgt;
  const mode = cfg.layoutMode || 'auto';
  // Phone: the shorter side is phone-sized (portrait 393×852, landscape 852×393). Tablets / centre tiles stay centre or standard.
  const mobile = mode === 'mobile' || (mode === 'auto' && Math.min(w, hgt) <= 520);
  const xw = true;   // web: always the installed deck's docked layout (no X column)   // 0.5.0: docked beside the X window, the deck is narrower but stays on the PRO board
  const center = !mobile && !xw && (mode === 'center' || (mode === 'auto' && ar > 0.78 && ar <= 1.25 && w >= 900));
  root.dataset.layout = mobile ? 'mobile' : center ? 'center' : 'standard';
  root.dataset.side = sideOn() ? '1' : '0';
  // 0.5.0: PRO board on wide landscape screens (?classic keeps the 0.4 layout). ?xwin=1: the X Home window is docked beside the deck by Hyprland.
  const qs = new URLSearchParams(location.search);
  root.dataset.pro = !mobile && !center && !qs.has('classic') && (xw ? w >= 1000 : w >= 1200 && ar >= 1.3) ? '1' : '0';
  root.dataset.xwin = '1';
  if (root.dataset.pro === '1') root.dataset.side = '0';   // PRO board: one deterministic layout on every screen (no 0.4 side/stacked overrides)
  root.dataset.mk = new URLSearchParams(location.search).get('markets') === 'spark' ? 'spark' : 'compact';   // ?markets=spark (B, wider sparkline) is an opt-in; compact (A) is the default
  // Fluid type from the container: centre tile scales with the smaller side so a square window isn't tiny.
  if (mobile) root.style.fontSize = Math.max(16, Math.min(w / 24.5, 18)) + 'px';
  else if (center) root.style.fontSize = Math.max(13, Math.min(w / 72, hgt / 72, 30)) + 'px';
  else root.style.fontSize = '';
  bus.emit('layoutmode', root.dataset.layout);
}
addEventListener('resize', pickLayout);

// 0.3.7: colon blink in time with the wall-clock seconds (skipped for reduced motion).
// Main clock: lit 0–499 ms, dim 500–999 ms of every second (html.cdim).
// World clocks: the blink travels down the list in visible order once per second: with N clocks, clock k is dim during ms [k·1000/N, (k+1)·1000/N) (html[data-wslot]).
const calm = matchMedia('(prefers-reduced-motion:reduce)');
function colonPhase() {
  const ms = Date.now() % 1000, dim = ms >= 500;
  const n = Math.max(1, document.querySelectorAll('.w-world .body > .wtile').length), slot = 1000 / n, k = Math.min(n - 1, Math.floor(ms / slot));
  root.classList.toggle('cdim', dim && !calm.matches);
  if (calm.matches) delete root.dataset.wslot; else root.dataset.wslot = String(k);
  const toHalf = (dim ? 1000 - ms : 500 - ms), toSlot = (k + 1) * slot - ms;
  setTimeout(colonPhase, Math.max(1, Math.min(toHalf, toSlot)) + 1);
}
colonPhase();

function cycleTheme() { setTheme(THEMES[(THEMES.indexOf(cfg.theme) + 1) % THEMES.length]); }
function fullscreen() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen not allowed here')); }
// 0.3.7: Edit (key E, was Layout) puts the World clocks and Markets panels into an editable state in place:
// remove (×) on each clock / ticker, add clock / add symbol from the panel. Changes save like the rest of the config (localStorage).
// The old Build mode dialog (layout · zones · symbols · news · links · system) is the "Build mode" button that appears next to Edit while editing.
function setEdit(on) {
  if (on) root.dataset.edit = '1'; else delete root.dataset.edit;
  for (const e of [...document.querySelectorAll('.hbtn[aria-keyshortcuts="E"]')]) { e.setAttribute('aria-pressed', String(!!on)); e.firstChild.nextSibling.textContent = on ? 'Done' : 'Edit'; }
  for (const r of document.querySelectorAll('.rm')) r.tabIndex = on ? 0 : -1;
  if (!on) toast('Edit mode off');
  bus.emit('edit', !!on);
  syncMenuBtn();
  bus.emit('layout');
}
function build() { if (WEB) return; setEdit(false); document.body.classList.add('editing'); openEditor(cfg, next => { cfg = next; save(true); }, () => document.body.classList.remove('editing'), toast); }

// ---------- keyboard: spatial arrows, dead-end flash, hotkeys ----------
const FOCUSABLE = 'button:not([disabled]):not([hidden]),a[href],input,select,textarea,[tabindex="0"]';
function visible(e) { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]'); }
function move(dir) {
  const scope = $('dialog[open]') || document.body;
  const all = $$(FOCUSABLE, scope).filter(visible);
  const cur = document.activeElement && all.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { all[0]?.focus(); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = Infinity;
  for (const e of all) {
    if (e === cur) continue;
    const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
    const dx = bx - ax, dy = by - ay;
    const along = { left: -dx, right: dx, up: -dy, down: dy }[dir];
    const edge = { left: a.left - b.right, right: b.left - a.right, up: a.top - b.bottom, down: b.top - a.bottom }[dir];
    if (along <= 1 || edge < -Math.min(a.width, a.height) / 2) continue;
    const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    const score = Math.max(0, edge) + across * 2.2;
    if (score < bs) { bs = score; best = e; }
  }
  if (best) best.focus();
  else { cur.classList.remove('deadend'); void cur.offsetWidth; cur.classList.add('deadend'); setTimeout(() => cur.classList.remove('deadend'), 300); }
}
addEventListener('keydown', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target, typing = t.matches?.('input,textarea,select');
  if (yearKey(e)) return;
  if (!menu.hidden && e.key.startsWith('Arrow')) return;   // 0.5.1: arrows move inside the open header menu
  const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
  if (dir) { if (typing && (dir === 'left' || dir === 'right')) return; e.preventDefault(); move(dir); return; }
  if (typing || $('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (k === ' ' && !t.matches('button,a,[role=slider]')) { e.preventDefault(); bus.emit('key:play'); }
  else if (k === 'e') {   // 0.7.37: E opens the World Radio equalizer while that key is on screen. E still leaves edit mode.
    if (root.dataset.edit) { e.preventDefault(); setEdit(false); }
    else if (document.querySelector('.w-radio .k-eq')) return;
    else setEdit(true);
  } else if (k === 't') cycleTheme(); else if (k === 'f') fullscreen();
  else if (k === 'n') bus.emit('key:news');
  else if (k === 'y') bus.emit('year:open');
  else if (k === 'm' && root.dataset.pro === '1') setMenu(menu.hidden);
  else if (k === 'k' && root.dataset.pro === '1') openKarPage();
  else if (k === 'r' && root.dataset.pro === '1') bus.emit('key:timer');
  else if (k === 'l' && root.dataset.pro === '1') bus.emit('key:tape');
  else if (k === 's' && $('.w-radio .rd-vfd')) bus.emit('key:stations');   // 0.7.2: station picker
  else if (e.key === 'Escape') { if (root.dataset.edit) setEdit(false); else bus.emit('world:local'); return; }
  else return;
  const cap = $$('.kc.sm').find(c => c.textContent.toLowerCase() === (k === ' ' ? 'space' : k));
  if (cap) { cap.classList.add('press'); setTimeout(() => cap.classList.remove('press'), 120); }
});

// ---------- wake lock (keeps the screen on while the deck is visible) ----------
let lock = null;
async function wake() {
  if (!cfg.wakeLock || !('wakeLock' in navigator) || document.hidden) { setSrc('wake', 'off'); return; }
  try { lock = await navigator.wakeLock.request('screen'); setSrc('wake', 'live'); lock.addEventListener('release', () => { lock = null; setSrc('wake', 'stale'); }); }
  catch { setSrc('wake', 'stale'); }  // needs a user gesture in some browsers: retried on next click
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !lock) wake(); });
addEventListener('pointerdown', () => { if (!lock) wake(); }, { passive: true });
wake();

pickLayout();
render();
pickLayout();
if (!WEB && new URLSearchParams(location.search).has('edit')) setTimeout(build, 300);
bus.on('cfg:save', () => save());   // 0.7.10: the tape's DEFAULT button
