// Web fill (Nik, Dec 15, 2026): the web deck fills the browser side to side and top to bottom at every size.
// Replaces the 0.7.28 fixed stage (fit.js / fit.css), which scaled the 1600x1178 board and left empty bars.
// Above the mobile breakpoint:
//  1. The desktop PRO board is pinned (same panel arrangement as the default layout) and every window-size @media rule in the deck
//     stylesheets is evaluated at the design-shaped (1600x1178) rectangle that fits in the window, not at the window itself. So a tall
//     window no longer gets the portrait rules (those cut the world clock city names) and a small window still gets the narrow-board rules.
//  2. css/fill.css scales the type evenly from the design shape, so nothing outgrows its panel.
//  3. The leftover height is shared out so the chart keeps close to its default shape (width / height about 2.58):
//     wide windows: the type shrinks a little (never below 80%) and the freed height goes to the chart / markets row;
//     tall windows: the chart / markets row grows until the chart is 1.5 : 1, the rest goes to the clock and timer / radio rows.
//  4. Windows wider than 31/25 (fullscreen, beside a terminal) set data-wide. css/wide-layout.css then puts
//     clock left, world clocks across the top, and markets in a tall right column. The financial ticker crosses
//     that column: four crypto cards above it and six stock / futures cards below it. Narrower desktop windows
//     keep the current board. Mobile is unchanged.
// Below the mobile breakpoint nothing here applies; the mobile layout and its media rules are unchanged.
import { bus } from './util.js';
const root = document.documentElement;
const DW = 1600, DH = 1178, AR = 2.578, AR_MIN = 1.5, K_MIN = 0.8, WIDE_AR = 31 / 25;
// Default track heights in rem (measured at 1600x1178): clock rows, chart rows, timer / radio rows; row gap .8rem.
const RT = 5.75, RC = 5.348, RM = 4.5035, GAP = 0.8;
let rackShare = null;
const isMobile = () => Math.min(innerWidth, innerHeight) <= 520 || innerWidth <= 760;

// ---- 1. window-size media rules pinned to the design size ----
const orig = new Map();   // CSSMediaRule -> original mediaText
const ON = '(min-width:0px)', OFF = '(max-width:0.01px)';
const len = v => { const m = /^([\d.]+)(px|em|rem)?$/.exec(v.trim()); return m ? +m[1] * (m[2] && m[2] !== 'px' ? 16 : 1) : NaN; };
const ratio = v => { const [a, b = '1'] = v.split('/'); return +a / +b; };
let VW = DW, VH = DH;     // virtual viewport the media rules are evaluated at
function feature(name, val) {
  const n = name.trim().toLowerCase(), v = val.trim();
  const cmp = (x, lim, min) => min ? x >= lim : x <= lim;
  if (n === 'orientation') return (v === 'portrait') === (VH >= VW);
  let m = /^(min|max)-(width|height|aspect-ratio)$/.exec(n);
  if (!m) return null;   // not a window-size feature (reduced motion, pointer...): left to the browser
  const x = m[2] === 'width' ? VW : m[2] === 'height' ? VH : VW / VH;
  return cmp(x, m[2] === 'aspect-ratio' ? ratio(v) : len(v), m[1] === 'min');
}
const pinText = t => t.replace(/\(\s*([a-z-]+)\s*:\s*([^)]+)\)/gi, (all, n, v) => { const r = feature(n, v); return r === null ? all : r ? ON : OFF; });
function walk(rules, fn) { for (const r of rules) { if (r.media && r.cssRules) fn(r); if (r.cssRules) walk(r.cssRules, fn); } }
function pinMedia(on) {
  if (on) { const s = Math.min(innerWidth / DW, innerHeight / DH), w = Math.round(DW * s), h = Math.round(DH * s); if (w === VW && h === VH && orig.size) return; pinMedia(false); VW = w; VH = h; }
  for (const sh of document.styleSheets) {
    let rules; try { rules = sh.cssRules; } catch { continue; }
    walk(rules, r => {
      if (on) { if (!orig.has(r)) { const t = r.media.mediaText, p = pinText(t); if (p !== t) { orig.set(r, t); r.media.mediaText = p; } } }
      else if (orig.has(r)) { r.media.mediaText = orig.get(r); orig.delete(r); }
    });
  }
}

// ---- 3. share out the leftover height ----
const px = (rule, n) => parseFloat(getComputedStyle(rule)[n]) || 0;
function share() {
  const grid = document.querySelector('.grid'), chart = document.querySelector('.grid > .w-chart');
  if (!grid || !chart || root.dataset.pro !== '1' || root.dataset.layout !== 'standard') return;
  const hw = !!(root.dataset.radioSkin && root.dataset.radioSkin !== 'rack');
  if (hw && rackShare) {
    if (rackShare.fk) root.style.setProperty('--fk', rackShare.fk);
    else root.style.removeProperty('--fk');
    const radio = document.querySelector('.grid > .w-radio');
    const pw = radio?.getBoundingClientRect().width || 0;
    const head = radio?.querySelector('.ph')?.getBoundingClientRect().height || 24;
    const stage = radio?.querySelector('.hw-chassis');
    const ar = stage?.naturalHeight && stage.naturalWidth ? stage.naturalHeight / stage.naturalWidth : 1280 / 720;
    let m = rackShare.m;
    const want = pw > 40 ? Math.min(pw, 280) * ar + head + 10 : m;
    if (want > m) m = want;
    root.style.setProperty('--rw-t', (rackShare.t / 4).toFixed(2) + 'px');
    root.style.setProperty('--rw-c', (rackShare.c / 5).toFixed(2) + 'px');
    root.style.setProperty('--rw-m', (m / 3).toFixed(2) + 'px');
    return;
  }
  for (const k of ['--fk', '--rw-t', '--rw-c', '--rw-m']) root.style.removeProperty(k);
  const W = innerWidth, H = innerHeight, r0 = Math.min(W / 120, H / 88.35);
  const tracks = () => getComputedStyle(grid).gridTemplateRows.split(' ').map(parseFloat);
  const F1 = tracks().reduce((a, b, i) => i === 4 ? a : a + b, 0);   // flexible track height at full type size
  let k = 1;
  if (W / H > DW / DH + 0.01) {
    // chart panel height at type scale k if the chart / markets row takes all the freed height: H - (H - F1)k - (non-chart rows)k
    const wc = chart.getBoundingClientRect().width, other = (4 * RT + 3 * RM - 3 * GAP) * r0;
    k = Math.max(K_MIN, Math.min(1, (H - wc / AR) / ((H - F1) + other)));
    if (k < 0.999) root.style.setProperty('--fk', k.toFixed(4));
  }
  const r = r0 * k, wc = chart.getBoundingClientRect().width;
  const F = tracks().reduce((a, b, i) => i === 4 ? a : a + b, 0);
  const nt = 4 * RT * r, nc = 5 * RC * r, nm = 3 * RM * r, gc = 4 * GAP * r;
  let E = Math.max(0, F - nt - nc - nm), t = nt, c = nc, m = nm;
  const need = Math.max(0, wc / AR - gc - nc);          // chart rows up to the default shape first
  const toC = Math.min(E, need); c += toC; E -= toC;
  if (E > 0) {                                          // then everyone grows evenly, the chart only down to AR_MIN
    const capC = Math.max(c, wc / AR_MIN - gc), sum = t + c + m;
    const addC = Math.min(E * c / sum, capC - c); c += addC; E -= addC;
    const tm = t + m; t += E * t / tm; m += E * m / tm;
  }
  rackShare = { t, c, m, fk: root.style.getPropertyValue('--fk') };
  if (hw) {
    // First hardware paint with no RACK measurement yet: keep these rows and grow the radio rows.
    const radio = document.querySelector('.grid > .w-radio');
    const pw = radio?.getBoundingClientRect().width || 0;
    const head = radio?.querySelector('.ph')?.getBoundingClientRect().height || 24;
    const stage = radio?.querySelector('.hw-chassis');
    const ar = stage?.naturalHeight && stage.naturalWidth ? stage.naturalHeight / stage.naturalWidth : 1280 / 720;
    const want = pw > 40 ? Math.min(pw, 280) * ar + head + 10 : m;
    if (want > m) m = want;
    root.style.setProperty('--rw-t', (t / 4).toFixed(2) + 'px');
    root.style.setProperty('--rw-c', (c / 5).toFixed(2) + 'px');
    root.style.setProperty('--rw-m', (m / 3).toFixed(2) + 'px');
    return;
  }
  root.style.setProperty('--rw-t', (t / 4).toFixed(3) + 'fr');
  root.style.setProperty('--rw-c', (c / 5).toFixed(3) + 'fr');
  root.style.setProperty('--rw-m', (m / 3).toFixed(3) + 'fr');
}

function fill() {
  if (isMobile()) {
    if (root.dataset.webfill) { delete root.dataset.webfill; delete root.dataset.wide; pinMedia(false); for (const k of ['--fk', '--rw-t', '--rw-c', '--rw-m']) root.style.removeProperty(k); }
    return;
  }
  pinMedia(true);
  root.dataset.webfill = '1';
  // Keep the desktop PRO board on narrow desktop windows (main.js drops PRO below 1000 px wide).
  let changed = false;
  for (const [k, v] of [['layout', 'standard'], ['pro', '1'], ['side', '0'], ['xwin', '1']]) if (root.dataset[k] !== v) { root.dataset[k] = v; changed = true; }
  const wide = innerHeight > 0 && innerWidth / innerHeight >= WIDE_AR;
  if (wide) { if (root.dataset.wide !== '1') { root.dataset.wide = '1'; changed = true; } }
  else if (root.dataset.wide) { delete root.dataset.wide; changed = true; }
  if (root.style.fontSize) root.style.fontSize = '';
  if (changed) { bus.emit('layoutmode', root.dataset.layout); bus.emit('layout'); }
  share();
}
let q = 0;
const schedule = () => { cancelAnimationFrame(q); q = requestAnimationFrame(fill); };
addEventListener('resize', schedule);
addEventListener('orientationchange', schedule);
addEventListener('load', schedule);
new MutationObserver(() => { if (root.dataset.webfill && (root.dataset.layout !== 'standard' || root.dataset.pro !== '1')) schedule(); }).observe(root, { attributes: true, attributeFilter: ['data-layout', 'data-pro'] });
new MutationObserver(schedule).observe(root, { attributes: true, attributeFilter: ['data-radio-skin'] });
if (document.querySelector('.app')) fill(); else new MutationObserver((_, o) => { if (document.querySelector('.app')) { o.disconnect(); fill(); } }).observe(document.body, { childList: true });
document.fonts?.ready.then(schedule);

// Preview revision 3 (Dec 15, 2026): keep every timer key (incl. WAVE, SOUND, TRY) inside the timer panel on narrow desktop windows,
// with the group labels kept and the keys widened to use the spare width (no zoom). When a key runs past the panel edge:
//  1. if the panel is tall enough, the key rows wrap onto two rows with their group labels, keys stretched across each group;
//  2. else the same two labelled rows, made compact (tighter gaps, status line moved beside the digits) while the readout stays readable;
//  3. else the timer takes two more of the bottom row's 18 columns from World Radio, so one row fits, with the keys filling the width.
// When every key already fits, nothing is set and the timer is exactly as before.
const K_DIG_MIN = 16;   // px of seven-segment digit height kept above the wrapped rows
function timerKeysClip(tw) {
  const panel = tw.closest('.w-timer'), body = panel.querySelector('.body') || panel;
  const bb = body.getBoundingClientRect();
  const keys = [...tw.querySelectorAll('.kb')].filter(k => k.getBoundingClientRect().width > 2 && getComputedStyle(k).visibility !== 'hidden');
  return keys.some(k => { const r = k.getBoundingClientRect(); return r.right > bb.right - 0.5 || r.left < bb.left + 0.5 || r.bottom > bb.bottom - 0.5 || r.top < bb.top - 0.5; });
}
function wrapReadable(tw) {
  const dig = tw.querySelector('.tw-dig').getBoundingClientRect();
  const note = tw.querySelector('.tw-nbox').getBoundingClientRect();
  const keys = [...tw.querySelectorAll('.kb')].filter(k => k.getBoundingClientRect().width > 2 && getComputedStyle(k).visibility !== 'hidden');
  const top = Math.min(...keys.map(k => k.getBoundingClientRect().top));
  const labs = [...tw.querySelectorAll('.tgl')].filter(l => l.getBoundingClientRect().height > 1);
  const labTop = Math.min(...labs.map(l => l.getBoundingClientRect().top));
  return dig.height >= K_DIG_MIN && note.bottom <= Math.min(top, labTop) + 0.5 && !timerKeysClip(tw);
}
let kfitBusy = false;
function fitTimerKeys() {
  const tw = document.querySelector('.w-timer .tw.twm');
  if (!tw || kfitBusy) return;
  kfitBusy = true;
  try {
    delete tw.dataset.kfit;
    delete root.dataset.kwide;
    if (root.dataset.webfill !== '1' || root.dataset.layout !== 'standard') return;
    if (!timerKeysClip(tw)) return;
    tw.dataset.kfit = 'wrap';
    if (wrapReadable(tw)) return;
    tw.dataset.kfit = 'wrapc';
    if (wrapReadable(tw)) return;
    delete tw.dataset.kfit;
    root.dataset.kwide = '2';
  } finally { kfitBusy = false; }
}
addEventListener('resize', () => requestAnimationFrame(fitTimerKeys));
addEventListener('load', () => requestAnimationFrame(fitTimerKeys));
document.fonts?.ready.then(() => requestAnimationFrame(fitTimerKeys));
new MutationObserver(() => requestAnimationFrame(fitTimerKeys)).observe(root, { attributes: true, attributeFilter: ['data-layout', 'data-webfill', 'data-pro'] });
{
  const t = document.querySelector('.w-timer');
  if (t) new MutationObserver(() => requestAnimationFrame(fitTimerKeys)).observe(t, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'data-mode'] });
}
requestAnimationFrame(fitTimerKeys);
