// Vacuum fluorescent display: every dot and bar is a separate phosphor with its own brightness, drawn over the
// unlit ones, which stay faintly visible. The recess, the frame and the cover glass are separate pictures round it.
import data from './controls-data.js';

// 5 x 7 characters, space to Z, one byte a column, lowest bit at the top
const GLYPHS = '0000000000' + '00005F0000' + '0007000700' + '147F147F14' + '242A7F2A12' + '2313086462' + '3649562050' + '0008070300' + '001C224100' + '0041221C00'
  + '2A1C7F1C2A' + '08083E0808' + '0080703000' + '0808080808' + '0000606000' + '2010080402' + '3E5149453E' + '00427F4000' + '4261514946' + '2141454B31'
  + '1814127F10' + '2745454539' + '3C4A494930' + '0171090503' + '3649494936' + '064949291E' + '0000140000' + '0040340000' + '0008142241' + '1414141414'
  + '0041221408' + '0201590906' + '3E415D594E' + '7E1111117E' + '7F49494936' + '3E41414122' + '7F4141413E' + '7F49494941' + '7F09090901' + '3E4149497A'
  + '7F0808087F' + '00417F4100' + '2040413F01' + '7F08142241' + '7F40404040' + '7F020C027F' + '7F0408107F' + '3E4141413E' + '7F09090906' + '3E4151215E'
  + '7F09192946' + '4649494931' + '01017F0101' + '3F4040403F' + '1F2040201F' + '3F4038403F' + '6314081463' + '0708700807' + '6151494543';
const column = (ch, c) => {
  if (ch === '·') return c === 2 ? 8 : 0;
  const i = ch.charCodeAt(0) - 32;
  return i >= 0 && i < 59 ? parseInt(GLYPHS.substr(i * 10 + c * 2, 2), 16) : 0;
};
const plain = s => String(s || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`]/g, "'").replace(/[–—]/g, '-');
const SEGMENTS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]; // a..g from the lowest bit

const LAYOUT = { // in the tube's own pixels, two to a stage pixel
  front: {
    size: [1025, 211],
    legends: { ready: ['READY', 46, 21, 13], playing: ['PLAYING', 156, 21, 13], drive: ['DIRECT DRIVE', 288, 21, 13], side: ['SIDE A', 476, 21, 13], aux: ['AUX OUT', 580, 21, 13], rpm: ['RPM', 938, 92, 15], pitch: ['PITCH', 741, 155, 13], pct: ['%', 962, 151, 20] },
    stop: [26, 21, 13], run: [136, 21, 13],
    title: { x: 26, y: 59, p: 6.1, n: 18 }, artist: { x: 26, y: 122, p: 3.9, n: 28 },
    rpm: { x: 741, y: 25, w: 48, h: 82, t: 9.5, gap: 17 }, pitchv: { x: 852, y: 133, w: 27, h: 44, t: 5.6, gap: 12, sign: 24 },
    bar: { x: 26, y: 177, w: 7.6, h: 10, gap: 2.4, n: 66 },
  },
  top: {
    size: [604, 71], legends: { pct: ['%', 573, 38, 13] },
    stop: [16, 28, 15], run: [16, 28, 15],
    title: { x: 42, y: 24, p: 3.3, n: 17 },
    rpm: { x: 400, y: 13, w: 26, h: 45, t: 5.4, gap: 9.5 }, pitchv: { x: 526, y: 27, w: 15, h: 25, t: 3.3, gap: 7, sign: 18 },
  },
};

function digitPaths(x, y, w, h, t) {
  const g = t * .13, q = t / 2, lean = .10;
  const poly = pts => { const p = new Path2D(); pts.forEach(([a, b], i) => p[i ? 'lineTo' : 'moveTo'](a + (y + h - b) * lean, b)); p.closePath(); return p; };
  const H = cy => poly([[x + q + g, cy], [x + t + g, cy - q], [x + w - t - g, cy - q], [x + w - q - g, cy], [x + w - t - g, cy + q], [x + t + g, cy + q]]);
  const V = (cx, a, b) => poly([[cx, a + g], [cx + q, a + q + g], [cx + q, b - q - g], [cx, b - g], [cx - q, b - q - g], [cx - q, a + q + g]]);
  const top = y + q, mid = y + h / 2, bot = y + h - q, l = x + q, r = x + w - q;
  return [H(top), V(r, top, mid), V(r, mid, bot), H(bot), V(l, mid, bot), V(l, top, mid), H(mid)];
}

/** wake() must get step(dt) called on the coming frames until it returns false. */
export function createVfd(canvas, view, { wake, still }) {
  const L = LAYOUT[view], [W, H] = L.size;
  canvas.width = W; canvas.height = H;
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const paths = [], add = p => paths.push(p) - 1;
  const box = (x, y, w, h) => { const p = new Path2D(); p.rect(x, y, w, h); return p; };

  const matrix = ({ x, y, p, n }) => Array.from({ length: n }, (_, c) => Array.from({ length: 5 }, (_, i) => Array.from({ length: 7 }, (_, j) => add(box(x + (c * 6 + i) * p, y + j * p, p * .84, p * .84)))));
  const number = ({ x, y, w, h, t, gap }, n) => Array.from({ length: n }, (_, i) => digitPaths(x + i * (w + gap), y, w, h, t).map(add));
  const point = ({ x, y, w, h, t, gap }, i) => add(box(x + i * (w + gap) - gap / 2 - t * .5, y + h - t, t, t));
  const legend = ([text, x, y, cap]) => { const p = new Path2D(); p.addPath(new Path2D(data.legends[text][1]), new DOMMatrix([cap, 0, 0, cap, x, y])); return add(p); };

  const cells = { title: matrix(L.title), artist: L.artist ? matrix(L.artist) : [] };
  const names = Object.fromEntries(Object.entries(L.legends).map(([k, v]) => [k, legend(v)]));
  const [sx, sy, sz] = L.stop, [rx, ry, rz] = L.run;
  const stop = add(box(sx, sy + sz * .06, sz * .88, sz * .88));
  const run = add((() => { const p = new Path2D(); p.moveTo(rx, ry); p.lineTo(rx + rz * .95, ry + rz / 2); p.lineTo(rx, ry + rz); p.closePath(); return p; })());
  const rpm = number(L.rpm, 3), rpmDot = point(L.rpm, 2), pitch = number(L.pitchv, 2), pitchDot = point(L.pitchv, 1);
  const { x: px, y: py, h: ph, t: pt, sign } = L.pitchv, sw = sign * .72, cx = px - sign, cy = py + ph / 2;
  const minus = add(box(cx, cy - pt / 2, sw, pt)), arm = sw / 2 - pt / 2 - pt * .13, plus = [cy - sw / 2, cy + pt / 2 + pt * .13].map(y0 => add(box(cx + sw / 2 - pt / 2, y0, pt, arm)));
  const bar = L.bar ? Array.from({ length: L.bar.n }, (_, i) => add(box(L.bar.x + i * (L.bar.w + L.bar.gap), L.bar.y, L.bar.w, L.bar.h))) : [];

  const want = new Uint8Array(paths.length), lum = new Float32Array(paths.length);
  const g = canvas.getContext('2d'), lit = make(W, H), lg = lit.getContext('2d'), near = make(W >> 2, H >> 2), far = make(W >> 4, (H >> 4) + 1);

  /* Unlit phosphor, the control grid's hatching over it and the three filament wires in front. */
  const ghost = make(W, H);
  {
    const c = ghost.getContext('2d');
    c.fillStyle = 'rgba(120,226,208,.075)'; // unlit phosphor: the TC-M5 ghost colour
    for (const p of paths) c.fill(p);
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,.16)';
    for (let x = 0; x < W; x += 4) c.fillRect(x, 0, 1, H);
    c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(120,226,208,.055)';
    for (const k of view === 'front' ? [.23, .5, .77] : [.5]) c.fillRect(0, Math.round(H * k), W, 1);
  }

  function halo(to, from, colour) {
    const c = to.getContext('2d');
    c.globalCompositeOperation = 'copy'; c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, to.width, to.height);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = colour; c.fillRect(0, 0, to.width, to.height);
  }
  function draw() {
    lg.clearRect(0, 0, W, H);
    const levels = new Map();
    lum.forEach((v, i) => { const k = Math.round(v * 12); if (k) (levels.get(k) || levels.set(k, []).get(k)).push(i); });
    for (const [k, ids] of levels) {
      // lit phosphor in the TC-M5 aqua (#66efd8 body, paler #f2fffb core as it brightens)
      const t = k / 12;
      lg.fillStyle = `rgba(${Math.round(102 + 34 * t)},${Math.round(239 + 4 * t)},${Math.round(216 + 8 * t)},${t.toFixed(3)})`;
      for (const i of ids) lg.fill(paths[i]);
    }
    halo(near, lit, 'rgb(70,226,204)'); halo(far, near, 'rgb(50,206,186)');
    g.globalCompositeOperation = 'copy'; g.globalAlpha = 1; g.drawImage(ghost, 0, 0);
    g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high';
    g.globalAlpha = .62; g.drawImage(far, 0, 0, W, H);
    g.globalAlpha = .50; g.drawImage(near, 0, 0, W, H);
    g.globalAlpha = 1; g.drawImage(lit, 0, 0);
  }

  const lightText = (cs, s) => cs.forEach((cell, c) => cell.forEach((col, i) => { const b = column(s[c] || ' ', i); col.forEach((id, j) => { want[id] = b >> j & 1; }); }));
  const lightDigits = (ds, s) => ds.forEach((segs, d) => segs.forEach((id, k) => { want[id] = SEGMENTS[+s[d]] >> k & 1; }));

  let key = '';
  function step(dt) {
    let busy = false, moved = false;
    for (let i = 0; i < lum.length; i++) { // phosphor: lights in about 40 ms, fades in about 120
      const d = want[i] - lum[i];
      if (!d) continue;
      lum[i] = still.matches || Math.abs(d) < .03 ? want[i] : lum[i] + d * Math.min(1, dt * (d > 0 ? 34 : 15));
      moved = true; busy ||= lum[i] !== want[i];
    }
    if (moved) draw();
    return busy;
  }
  draw();

  return {
    step,
    /** power, playing, title, artist, rpm, pitch, progress 0..1 */
    set(s) {
      const segs = bar.length ? Math.round(s.progress * bar.length) : 0, k = [s.power, s.playing, s.title, s.artist, s.rpm.toFixed(1), s.pitch.toFixed(1), segs].join('|');
      if (k === key) return;
      key = k; want.fill(0);
      if (s.power) {
        lightText(cells.title, plain(s.title)); lightText(cells.artist, plain(s.artist));
        lightDigits(rpm, s.rpm.toFixed(1).replace('.', '').padStart(3, '0')); lightDigits(pitch, Math.abs(s.pitch).toFixed(1).replace('.', ''));
        for (const i of [rpmDot, pitchDot, minus, ...(s.pitch < 0 ? [] : plus)]) want[i] = 1;
        for (const [n, i] of Object.entries(names)) want[i] = n === 'ready' ? !s.playing : n === 'playing' ? s.playing : 1;
        want[s.playing ? run : stop] = 1;
        bar.forEach((i, n) => { want[i] = n < segs; });
      }
      wake();
    },
  };
}
