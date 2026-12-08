// OmaKarDeck — app shell: layout, widgets, keyboard, build mode, wake lock.
import { h, $, $$, bus, chip } from './util.js';
import { load, save as saveCfg, THEMES } from './config.js';
import { drawBoard } from './art.js';
import { feed } from './kraken.js';
import { openEditor } from './editor.js';
import * as clock from './widgets/clock.js';
import * as world from './widgets/world.js';
import * as markets from './widgets/markets.js';
import * as chart from './widgets/chart.js';
import * as news from './widgets/news.js';
import * as golf from './widgets/golf.js';
import * as x from './widgets/x.js';
import * as frame from './widgets/frame.js';

export const VERSION = '0.1.0';
export const WIDGETS = { clock, world, markets, chart, news, golf, x, frame };
const CHIPPED = new Set(['clock', 'markets', 'golf']);
let cfg = load();
const root = document.documentElement;
const mounted = [];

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
  hbtn('01', 'Layout', 'E', () => edit()), hbtn('02', 'Theme', 'T', () => cycleTheme()), hbtn('03', 'Fullscreen', 'F', () => fullscreen(), 'opt-l'), live);
const src = {};
const srcEl = (k, label) => (src[k] = h('span', { class: 'src', 'data-st': 'connecting' }, h('i', { class: 'lamp' }), label));
const footer = h('footer', { class: 'ft' },
  h('span', { class: 'k' }, h('span', { class: 'kc sm' }, '←'), h('span', { class: 'kc sm' }, '→'), h('span', { class: 'kc sm' }, '↑'), h('span', { class: 'kc sm' }, '↓'), 'Move'),
  h('span', { class: 'k' }, h('span', { class: 'kc sm' }, 'Enter'), 'Select'),
  h('span', { class: 'k opt-l' }, h('span', { class: 'kc sm' }, 'Space'), 'Play'),
  h('span', { class: 'k opt-l' }, h('span', { class: 'kc sm' }, 'P'), 'Pop out'),
  h('span', { class: 'k opt-l' }, h('span', { class: 'kc sm' }, 'N'), 'News'),
  h('span', { class: 'sp' }),
  srcEl('kraken', 'Kraken WS'), srcEl('news', 'News'), srcEl('bridge', 'Raptor'), srcEl('wake', 'Awake'),
  h('span', { class: 'src', 'data-st': 'live' }, h('i', { class: 'lamp' }), 'Config local'),
  h('span', { class: 'ver' }, 'KD-0001 · V' + VERSION));
document.body.append(h('div', { class: 'dotgrid' }), board, h('div', { class: 'app' }, header, grid, footer), toastEl);
src.bridge.dataset.st = 'off';
const setSrc = (k, s) => { if (src[k]) src[k].dataset.st = s; };
bus.on('src', ({ k, s }) => setSrc(k, s));
bus.on('kraken:state', s => { setSrc('kraken', s); live.lastChild.textContent = s === 'live' ? 'LIVE' : s.toUpperCase(); live.firstChild.style.background = s === 'live' ? '' : s === 'stale' || s === 'connecting' ? 'var(--amber)' : 'var(--rust)'; });
setSrc('kraken', feed.state);

// ---------- render ----------
function render() {
  while (mounted.length) { try { mounted.pop().unmount?.(); } catch (e) { console.error(e); } }
  root.dataset.theme = cfg.theme;
  const kids = cfg.layout.map((l, i) => {
    const W = WIDGETS[l.t]; const ix = String(i + 1).padStart(2, '0');
    const body = h('div', { class: 'body' });
    const panel = h('section', { class: `p w-${l.t}` + (CHIPPED.has(l.t) ? ' chip' : ''), 'data-ix': ix, 'aria-label': W.meta.title },
      h('div', { class: 'ph' }, h('span', { class: 'ix' }, ix), h('span', { class: 'ttl' }, W.meta.title), h('span', { class: 'sp' }), W.meta.chip ? chip('connecting') : null, h('span', { class: 'ser' }, W.meta.serial)), body);
    for (const [k, v] of [['--w', l.w], ['--h', l.h], ['--pw', l.pw], ['--ph', l.ph]]) panel.style.setProperty(k, v);
    return [panel, body, W, l];
  });
  grid.replaceChildren(...kids.map(k => k[0]));
  for (const [panel, body, W] of kids) {
    try { mounted.push(W.mount(body, { cfg, panel, save, toast }) || {}); }
    catch (e) { console.error(e); body.replaceChildren(h('div', { class: 'cmsg' }, 'Widget failed to load')); }
  }
  requestAnimationFrame(() => { drawBoard(board, grid); bus.emit('layout'); });
}
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { drawBoard(board, grid); bus.emit('layout'); }, 120); });

function cycleTheme() { cfg.theme = THEMES[(THEMES.indexOf(cfg.theme) + 1) % THEMES.length]; root.dataset.theme = cfg.theme; save(); toast('Theme · ' + cfg.theme); }
function fullscreen() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen not allowed here')); }
function edit() { document.body.classList.add('editing'); openEditor(cfg, next => { cfg = next; save(true); }, () => document.body.classList.remove('editing'), toast); }

// ---------- keyboard: spatial arrows, dead-end flash, hotkeys ----------
const FOCUSABLE = 'button:not([disabled]):not([hidden]),a[href],input,select,textarea,[tabindex="0"]';
function visible(e) { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]'); }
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
  const dir = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
  if (dir) { if (typing && (dir === 'left' || dir === 'right')) return; e.preventDefault(); move(dir); return; }
  if (typing || $('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (k === ' ' && !t.matches('button,a,[role=slider]')) { e.preventDefault(); bus.emit('key:play'); }
  else if (k === 'e') edit(); else if (k === 't') cycleTheme(); else if (k === 'f') fullscreen();
  else if (k === 'p') bus.emit('key:pop'); else if (k === 'n') bus.emit('key:news');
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

render();
if (new URLSearchParams(location.search).has('edit')) setTimeout(edit, 300);
