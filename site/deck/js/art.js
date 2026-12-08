// Procedural art: topo contour fields and motherboard bus background. Pure SVG, generated once.
import { h } from './util.js';
export function contours(cx, cy, r0, n, step, phase, sq = 1) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = r0 + i * step; const pts = [];
    for (let a = 0; a <= 360; a += 6) {
      const t = a * Math.PI / 180;
      const k = 1 + 0.16 * Math.sin(3 * t + phase + i * 0.18) + 0.08 * Math.sin(5 * t + phase * 1.7 - i * 0.1) + 0.05 * Math.sin(9 * t + i * 0.3);
      pts.push(`${(cx + r * k * Math.cos(t)).toFixed(2)},${(cy + r * k * Math.sin(t) * sq).toFixed(2)}`);
    }
    out.push(h('svg:polyline', { class: 'topo', points: pts.join(' ') }));
  }
  return out;
}
export function topo(cx, cy, r0, n, step, phase, cls = '') {
  const s = h('svg:svg', { class: 'topo-svg', viewBox: '0 0 100 40', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' }, contours(cx, cy, r0, n, step, phase));
  if (cls) s.querySelectorAll('polyline').forEach(p => p.classList.add(cls));
  return s;
}
// Board traces in the gutters between panels, recomputed on resize.
export function drawBoard(svg, grid) {
  const W = innerWidth, H = innerHeight;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const kids = [];
  const rects = [...grid.children].map(e => e.getBoundingClientRect());
  const ys = new Set(), xs = [];
  for (const r of rects) { ys.add(Math.round(r.bottom + 8)); ys.add(Math.round(r.top - 8)); }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const y of ys) {
    if (y < 10 || y > H - 10) continue;
    const j = 40 + rnd() * (W - 160);
    for (const o of [-3, 0, 3]) kids.push(h('svg:polyline', { class: 'bus', points: `0,${y + o} ${j},${y + o} ${j + 6},${y + o - 6} ${j + 46},${y + o - 6} ${j + 52},${y + o} ${W},${y + o}` }));
    for (let k = 0; k < 4; k++) kids.push(h('svg:circle', { class: 'via', cx: (rnd() * W).toFixed(0), cy: y, r: 3 }));
  }
  for (const r of rects) xs.push([Math.round(r.right + 8), r.top, r.bottom]);
  for (const [x, y0, y1] of xs) if (x < W - 20) for (const o of [-3, 3]) kids.push(h('svg:polyline', { class: 'bus', points: `${x + o},${y0} ${x + o},${y1}` }));
  svg.replaceChildren(...kids);
}
