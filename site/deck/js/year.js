// Built-in Oma Year planner: the WHOLE PAGE flips to it (no new window, no Hyprland dispatch). Route: #year,
// so the browser Back button returns to the deck. The deck stays mounted underneath (hidden), so its exact state
// and focus come back on return.
// Year board = 12 month rows x 31 day columns, plan bars from the read-only Oma Year bridge when present.
// Keyboard: Up/Down move one whole month row; there are no single-day stops. Dead ends flash rose.
import { h, bus } from './util.js';
import { holidaysForYear } from './holidays.js';
import { loadPlanner } from './year-bridge.js';

const MON = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const WL = 'SMTWTFS';
const pad = n => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const wd = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;

let overlay = null, pushed = false, state = { year: new Date().getFullYear(), plans: null, bridge: 'none' }, opener = null;

export function setPlanner(plans, bridgeState) { state.plans = plans; state.bridge = bridgeState; if (overlay) render(); }

function flash(el) { el.classList.remove('deadend'); void el.offsetWidth; el.classList.add('deadend'); setTimeout(() => el.classList.remove('deadend'), 300); }

function laneLayout(plans, y, m) {
  // Greedy lane assignment for the plans overlapping this month.
  const ms = iso(y, m, 1), me = iso(y, m, dim(y, m));
  const segs = plans.filter(p => p.start <= me && p.end >= ms).map(p => ({ p, a: p.start < ms ? 1 : +p.start.slice(8), b: p.end > me ? dim(y, m) : +p.end.slice(8), before: p.start < ms, after: p.end > me }))
    .sort((x, z) => x.a - z.a || z.b - x.b);
  const lanes = [];
  for (const s of segs) {
    let k = lanes.findIndex(end => end < s.a);
    if (k < 0) { k = lanes.length; lanes.push(0); }
    lanes[k] = s.b; s.lane = k;
  }
  return { segs, lanes: Math.max(1, lanes.length) };
}

function render() {
  const y = state.year;
  const grid = overlay.querySelector('.oy-grid');
  const plans = state.plans || [];
  const hol = holidaysForYear(y);
  const now = new Date(); const today = iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
  overlay.querySelector('.oy-year').textContent = String(y);
  const prevFocus = document.activeElement?.dataset?.row;
  const kids = [];
  // day-number header
  kids.push(h('div', { class: 'oy-corner' }, 'MONTH'));
  for (let d = 1; d <= 31; d++) kids.push(h('div', { class: 'oy-dh' + (d === now.getDate() && y === now.getFullYear() ? ' today' : '') }, String(d)));
  kids.push(h('div', { class: 'oy-dh oy-cnt' }, 'PLANS'));
  for (let m = 1; m <= 12; m++) {
    const { segs, lanes } = laneLayout(plans, y, m);
    const row = h('button', { class: 'oy-row', type: 'button', 'data-row': String(m), 'aria-label': `${MON[m - 1]} ${y}` + (segs.length ? ` · ${segs.length} plan${segs.length > 1 ? 's' : ''}` : '') });
    row.style.setProperty('--lanes', lanes);
    const n = dim(y, m);
    for (let d = 1; d <= 31; d++) {
      const c = h('div', { class: 'oy-cell' });
      c.style.gridColumn = String(d + 1);
      if (d > n) c.classList.add('void');
      else {
        const i = iso(y, m, d), w = wd(y, m, d);
        c.append(h('span', { class: 'oy-wl' }, WL[w]));
        if (w === 0 || w === 6) c.classList.add('wknd');
        if (i < today) c.classList.add('past');
        if (i === today) c.classList.add('today');
        if (hol.has(i)) { c.classList.add('hol'); c.title = hol.get(i).map(x => x.name).join(', '); c.append(h('i', { class: 'oy-hol' })); }
      }
      row.append(c);
    }
    for (const s of segs) {
      const bar = h('div', { class: 'oy-bar' + (s.before ? ' cb' : '') + (s.after ? ' ca' : '') + (s.p.end < today ? ' done' : '') + (s.b - s.a < 2 && !s.before && !s.after ? ' brief' : ''), title: `${s.p.title} · ${s.p.start} → ${s.p.end}` },
        h('span', { class: 'oy-bl', text: s.p.title }));
      bar.style.gridColumn = `${s.a + 1} / ${s.b + 2}`;
      bar.style.setProperty('--lane', s.lane);
      bar.style.setProperty('--cat', s.p.color || '#74a869');
      row.append(bar);
    }
    const cnt = new Set(segs.map(s => s.p.id || s.p.title)).size;
    const tot = h('div', { class: 'oy-cell oy-cnt' + (cnt ? '' : ' zero') }, String(cnt)); tot.style.gridColumn = '33';
    row.append(tot);
    const ml = h('div', { class: 'oy-ml' + (iso(y, m, n) < today ? ' gone' : '') + (today.startsWith(iso(y, m, 1).slice(0, 7)) ? ' now' : '') }, h('span', { class: 'oy-mn' }, pad(m)), h('span', { class: 'oy-mname' }, MON[m - 1]));
    ml.style.gridColumn = '1';
    row.prepend(ml);
    kids.push(row);
  }
  grid.replaceChildren(...kids);
  // source line
  const srcEl = overlay.querySelector('.oy-src');
  if (state.bridge === 'live') srcEl.replaceChildren(h('i', { class: 'lamp' }), `OMA YEAR BRIDGE · ${plans.length} PLAN${plans.length === 1 ? '' : 'S'} · READ-ONLY`);
  else if (state.bridge === 'empty') srcEl.replaceChildren(h('i', { class: 'lamp' }), 'OMA YEAR BRIDGE · NO SAVED PLANS');
  else srcEl.replaceChildren(h('i', { class: 'lamp' }), 'PLAIN YEAR CALENDAR · THE LOCAL OMA YEAR BRIDGE ADDS YOUR PLANNER');
  srcEl.dataset.st = state.bridge === 'live' ? 'live' : 'off';
  if (prevFocus) grid.querySelector(`.oy-row[data-row="${prevFocus}"]`)?.focus();
}

const HASH = '#year';
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function flip(el, dir) {
  if (reduce() || !el.animate) return;
  el.animate(dir === 'in' ? [{ opacity: 0, transform: 'perspective(1800px) rotateY(-7deg)' }, { opacity: 1, transform: 'none' }]
    : [{ opacity: 0, transform: 'perspective(1800px) rotateY(7deg)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
}
function build() {
  const back = h('button', { class: 'kc oy-back', type: 'button', 'aria-keyshortcuts': 'Escape Backspace', 'aria-label': 'Back to the deck' },
    '‹ Back', h('span', { class: 'kc sm' }, 'Esc'), h('span', { class: 'kc sm' }, 'Backspace'));
  const prev = h('button', { class: 'kc sm oy-nav', type: 'button', 'aria-label': 'Previous year' }, '‹');
  const next = h('button', { class: 'kc sm oy-nav', type: 'button', 'aria-label': 'Next year' }, '›');
  const panel = h('section', { class: 'oy-panel', role: 'main', 'aria-label': 'Oma Year planner' },
    h('div', { class: 'oy-hd' },
      back,
      h('span', { class: 'ix' }, 'OY'), h('span', { class: 'ttl' }, 'Oma Year'), h('span', { class: 'oy-tag' }, 'YEAR PLANNER'),
      h('span', { class: 'sp' }),
      prev, h('span', { class: 'oy-year dseg' }), next,
      h('span', { class: 'oy-src src' })),
    h('div', { class: 'oy-grid' }),
    h('div', { class: 'oy-ft' },
      h('span', { class: 'k' }, h('span', { class: 'kc sm' }, '↑'), h('span', { class: 'kc sm' }, '↓'), ' Month row'),
      h('span', { class: 'k' }, h('span', { class: 'kc sm' }, 'Esc'), h('span', { class: 'kc sm' }, 'Backspace'), ' Back to deck')));
  overlay = h('div', { class: 'oy-page' }, panel);
  document.body.append(overlay);
  back.addEventListener('click', requestClose);
  prev.addEventListener('click', () => { state.year--; render(); });
  next.addEventListener('click', () => { state.year++; render(); });
}
function show() {
  if (!overlay) build();
  overlay.hidden = false;
  document.body.classList.add('year-open');
  const app = document.querySelector('.app'); if (app) app.inert = true;
  render();
  flip(overlay, 'in');
  const now = new Date();
  const row = state.year === now.getFullYear() ? overlay.querySelector(`.oy-row[data-row="${now.getMonth() + 1}"]`) : overlay.querySelector('.oy-row');
  row?.focus();
  bus.emit('year:opened');
  ensurePlanner();
}
let plannerP = null;
function ensurePlanner() {
  plannerP ||= loadPlanner();
  plannerP.then(r => { state.plans = r.plans; state.bridge = r.state; bus.emit('src', { k: 'year', s: r.state === 'live' ? 'live' : 'off' }); if (overlay && !overlay.hidden) render(); });
}
function hide() {
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  document.body.classList.remove('year-open');
  const app = document.querySelector('.app'); if (app) { app.inert = false; flip(app, 'out'); }
  // exact prior focus (saved before the flip); fall back to the clock card
  const f = opener && document.contains(opener) ? opener : document.querySelector('.clk-card');
  try { f?.focus?.({ preventScroll: true }); } catch {}
  bus.emit('year:closed');
}
// Called by the deck (clock card / Y). Adds a history entry so browser Back returns to the deck.
export function openYear(from) {
  if (overlay && !overlay.hidden) return;
  opener = from && from !== document.body ? from : document.activeElement;
  if (location.hash !== HASH) { history.pushState({ oy: 1 }, '', HASH); pushed = true; }
  show();
}
// Close via button / Esc / Backspace: go back in history if we pushed, so the hash is removed cleanly.
export function requestClose() {
  if (!overlay || overlay.hidden) return;
  if (pushed && location.hash === HASH) { pushed = false; history.back(); }   // popstate -> hide()
  else { if (location.hash === HASH) history.replaceState(null, '', location.pathname + location.search); hide(); }
}
addEventListener('popstate', () => {
  if (location.hash === HASH) { if (!overlay || overlay.hidden) { opener = document.activeElement; pushed = true; show(); } }
  else { pushed = false; hide(); }
});
// Deep link / reload on #year
if (location.hash === HASH) setTimeout(() => { opener = document.querySelector('.clk-card'); pushed = false; show(); }, 0);

export const yearOpen = () => !!overlay;

// Keys on the planner page: Up/Down = month rows; Left/Right = dead end (no single-day stops); Esc closes.
export function yearKey(e) {
  if (!overlay || overlay.hidden) return false;
  if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); requestClose(); return true; }
  const rows = [...overlay.querySelectorAll('.oy-row')];
  const cur = document.activeElement;
  const i = rows.indexOf(cur);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (i < 0) { rows[0]?.focus(); return true; }
    const n = i + (e.key === 'ArrowDown' ? 1 : -1);
    if (n < 0 || n >= rows.length) flash(cur); else rows[n].focus();
    return true;
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    // header controls (year ‹ ›, close) are reachable with Left/Right from the header only
    if (i >= 0) { e.preventDefault(); flash(cur); return true; }
    return false;
  }
  if (e.key === 'Tab') {   // keep focus inside the overlay
    const f = [...overlay.querySelectorAll('button')];
    const k = f.indexOf(cur);
    e.preventDefault();
    f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
    return true;
  }
  if (/^[a-z]$/i.test(e.key) || e.key === ' ') { e.preventDefault(); return true; }   // deck hotkeys are paused while open
  return false;
}
