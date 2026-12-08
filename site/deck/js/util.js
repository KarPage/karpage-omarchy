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
