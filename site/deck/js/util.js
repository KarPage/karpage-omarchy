// Tiny DOM + helpers. Text always goes through textContent; no innerHTML with data.
const SVGNS = 'http://www.w3.org/2000/svg';
export function h(tag, attrs, ...kids) {
  const svg = tag.startsWith('svg:');
  const el = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const pad = (n, w = 2) => String(n).padStart(w, '0');

export function fmtPrice(v) {
  if (!isFinite(v)) return '—';
  const d = v >= 1000 ? 2 : v >= 10 ? 2 : v >= 1 ? 3 : 4;
  return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export function fmtCompact(v) {
  if (!isFinite(v)) return '—';
  return v.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 });
}

// Small event bus
const subs = new Map();
export const bus = {
  on(ev, fn) { (subs.get(ev) || subs.set(ev, new Set()).get(ev)).add(fn); return () => subs.get(ev).delete(fn); },
  emit(ev, data) { subs.get(ev)?.forEach(fn => { try { fn(data); } catch (e) { console.error(e); } }); },
};

// Status chip: LIVE / CONNECTING / STALE / OFFLINE / ERROR / OFF / SIM
export function chip(state = 'connecting', label) {
  const el = h('span', { class: 'chip-st' });
  setChip(el, state, label);
  return el;
}
export function setChip(el, state, label) {
  el.dataset.st = state;
  el.replaceChildren(h('i', { class: 'lamp' }), (label || state).toUpperCase());
  el.title = { live: 'Live data', connecting: 'Connecting…', stale: 'Showing last known data', offline: 'Source unreachable, retrying', error: 'Source error, retrying', off: 'Off', sim: 'Simulated visual' }[state] || '';
}

// Polygon/polyline points for an SVG viewbox
export function pathPoints(vals, w, h, padY = 2, lo, hi) {
  const mn = lo ?? Math.min(...vals), mx = hi ?? Math.max(...vals), span = mx - mn || 1;
  return vals.map((v, i) => `${(i * w / Math.max(1, vals.length - 1)).toFixed(1)},${(h - padY - (v - mn) / span * (h - 2 * padY)).toFixed(1)}`).join(' ');
}

// Backoff helper: 1s, 2s, 4s … capped
export function backoff(n, cap = 60000) { return Math.min(cap, 1000 * 2 ** n) * (0.8 + Math.random() * 0.4); }

// 0.6.13 (Nik): timer alert lane. The note (or TIMER DONE) repeated, each repeat led by a small yellow hazard triangle, repeats divided by a short
// yellow-and-black 45° hazard-tape block. Two identical halves let the lane's own scroller loop it seamlessly. Text goes through textContent.
export function alertLane(text, groupClass) {
  const tri = () => h('svg:svg', { class: 'ta-tri', viewBox: '0 0 20 18', 'aria-hidden': 'true', focusable: 'false' },
    h('svg:path', { d: 'M10 1.2 19 16.8H1Z', fill: '#f5c518' }),
    h('svg:rect', { x: 9.1, y: 6, width: 1.8, height: 5.4, fill: '#111' }), h('svg:rect', { x: 9.1, y: 12.6, width: 1.8, height: 1.9, fill: '#111' }));
  const item = () => h('span', { class: 'ta-item' }, tri(), h('b', { class: 'ta-txt' }, text), h('i', { class: 'ta-hz', 'aria-hidden': 'true' }));
  const g = h('div', { class: groupClass + ' ta-g' }, item());
  return { g, item, clone: () => { const c = g.cloneNode(true); c.setAttribute('aria-hidden', 'true'); return c; } };
}
