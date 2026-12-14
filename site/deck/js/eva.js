// OmaKarDeck · EVA-style building blocks. Visual style inspired by EVA-UI (ff.bio), MIT; written natively (no code copied).
// Two tiny helpers: the clock's SESSION strip (lit from real time) and the markets' MOVE meter (square segments + reference line).
import { h, clamp } from './util.js';
import { zoned } from './sun.js';

// ---- session strip --------------------------------------------------------------------------------------------
// Default: the US stock-market session, read in New York time. Alternative (not built): time-of-day phase of the clock's city.
// Minutes after midnight ET. Closed overnight, at weekends and on holidays are NOT modelled (holidays show as a normal weekday).
export const SESSIONS = [['PRE', 240, 570], ['OPEN', 570, 660], ['LUNCH', 660, 840], ['CLOSE', 840, 960], ['AFTER', 960, 1200]];
export function sessionAt(ms) {
  const z = zoned('America/New_York', ms);
  const m = z.hh * 60 + z.mm + z.ss / 60;
  const weekend = z.wd === 'Sat' || z.wd === 'Sun';
  const i = weekend ? -1 : SESSIONS.findIndex(([, a, b]) => m >= a && m < b);
  const frac = i < 0 ? 0 : (m - SESSIONS[i][1]) / (SESSIONS[i][2] - SESSIONS[i][1]);
  return { i, frac, et: String(z.hh).padStart(2, '0') + ':' + String(z.mm).padStart(2, '0') };
}
export function sessionStrip() {
  const cells = SESSIONS.map(([n]) => h('i', { class: 'ss-c' }, h('span', null, n), h('b')));
  const head = h('span', { class: 'ss-h' }), state = h('span', { class: 'ss-s' });
  const el = h('div', { class: 'sess', role: 'img', 'aria-label': 'US market session' }, h('div', { class: 'ss-top' }, head, state), h('div', { class: 'ss-row', 'aria-hidden': 'true' }, cells));
  let last = '';
  function update(ms = Date.now()) {
    const s = sessionAt(ms), pct = Math.round(s.frac * 100), key = s.i + '|' + pct + '|' + s.et;
    if (key === last) return; last = key;
    head.textContent = 'US MARKET · ' + s.et + ' ET';
    state.textContent = s.i < 0 ? 'CLOSED' : SESSIONS[s.i][0] + ' · ' + pct + '%';
    el.dataset.st = s.i < 0 ? 'closed' : 'open';
    cells.forEach((c, k) => { c.classList.toggle('on', k === s.i); c.classList.toggle('done', s.i >= 0 && k < s.i); c.lastChild.style.setProperty('--f', k === s.i ? pct + '%' : k < s.i ? '100%' : '0%'); });
    el.title = head.textContent + ' · ' + state.textContent;
    el.setAttribute('aria-label', 'US market session: ' + (s.i < 0 ? 'closed' : SESSIONS[s.i][0].toLowerCase() + ', ' + pct + ' percent elapsed') + ', ' + s.et + ' New York time');
  }
  update();
  return { el, update };
}

// ---- move meter -------------------------------------------------------------------------------------------------
// 21 square segments: centre = 0 %, each step 0.5 %, scale ±5 %. Lit from the centre outwards; segments past the ±2 % reference line turn amber.
const STEP = 0.5, N = 10, REF = 4;
export function moveMeter() {
  const cells = [];
  for (let i = -N; i <= N; i++) cells.push(h('i', { class: 'mv-c' + (i === 0 ? ' z' : '') + (Math.abs(i) === REF + 1 && i !== 0 ? ' ref ' + (i < 0 ? 'l' : 'r') : '') }));
  const el = h('span', { class: 'mvm', role: 'img', 'aria-label': 'Move meter', title: 'Move vs the ±2 % reference line (each segment 0.5 %)' }, cells);
  let last = null;
  function set(pct) {
    const ok = Number.isFinite(pct), lit = ok ? clamp(Math.ceil(Math.abs(pct) / STEP - 1e-9), 0, N) : 0, sgn = ok ? Math.sign(pct) : 0, key = lit + ':' + sgn;
    if (key === last) return; last = key;
    el.dataset.dir = sgn > 0 ? 'up' : sgn < 0 ? 'dn' : 'flat';
    cells.forEach((c, k) => { const i = k - N; c.className = c.className.replace(/ ?(on|hot)\b/g, ''); if (i !== 0 && Math.sign(i) === sgn && Math.abs(i) <= lit) c.classList.add('on', ...(Math.abs(i) > REF ? ['hot'] : [])); });
    el.setAttribute('aria-label', ok ? '24 hour move ' + (pct >= 0 ? '+' : '−') + Math.abs(pct).toFixed(2) + ' percent, reference line at plus or minus 2 percent' : 'No move data');
  }
  return { el, set };
}
