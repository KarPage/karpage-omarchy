// Web preview (Dec 15, Nik): one desktop layout at every window size above the mobile breakpoint.
// The board is laid out once at the design size (1600 x 1178, the shape of Nik's reference screenshot) inside .fit-stage,
// then the stage is scaled uniformly to fit the window and centered. css/fit.css holds the design-size rules scoped to html[data-fit="1"],
// so viewport media queries of the real window no longer switch desktop layouts. Mobile keeps the existing layout untouched.
import { bus } from './util.js';
const DW = 1600, DH = 1178;
const root = document.documentElement;
// Same mobile test as the app (main.js pickLayout: shorter side <= 520) plus the mobile stylesheet breakpoint (max-width 760).
const isMobile = () => Math.min(innerWidth, innerHeight) <= 520 || innerWidth <= 760;

function stage() {
  let st = document.querySelector('.fit-stage');
  if (st) return st;
  const app = document.querySelector('.app'); if (!app) return null;
  st = document.createElement('div'); st.className = 'fit-stage';
  const bg = document.querySelector('svg.bg');
  app.before(st);
  if (bg) st.append(bg);
  st.append(app);
  return st;
}

function fit() {
  const st = stage(); if (!st) return;
  if (isMobile()) {
    if (root.dataset.fit) { delete root.dataset.fit; root.style.removeProperty('--fit-s'); }
    return;
  }
  root.dataset.fit = '1';
  const s = Math.min(innerWidth / DW, innerHeight / DH);
  root.style.setProperty('--fit-s', s.toFixed(5));
  // Pin the desktop PRO board (main.js pickLayout decides from the real window width; below 1000 px it would drop PRO).
  let changed = false;
  for (const [k, v] of [['layout', 'standard'], ['pro', '1'], ['side', '0'], ['xwin', '1']]) if (root.dataset[k] !== v) { root.dataset[k] = v; changed = true; }
  if (root.style.fontSize) root.style.fontSize = '';
  // Tell layout listeners (tape start/stop, news placement, footer fit) about the pinned board, without a resize
  // event, which would make main.js pickLayout re-decide from the real window.
  if (changed) { bus.emit('layoutmode', root.dataset.layout); bus.emit('layout'); }
}
let q = 0;
const schedule = () => { cancelAnimationFrame(q); q = requestAnimationFrame(fit); };
addEventListener('resize', schedule);
addEventListener('orientationchange', schedule);
new MutationObserver(() => { if (root.dataset.fit && (root.dataset.layout !== 'standard' || root.dataset.pro !== '1')) schedule(); }).observe(root, { attributes: true, attributeFilter: ['data-layout', 'data-pro'] });
// .app is created by main.js on load; wait for it.
if (document.querySelector('.app')) fit(); else new MutationObserver((_, o) => { if (document.querySelector('.app')) { o.disconnect(); fit(); } }).observe(document.body, { childList: true });
