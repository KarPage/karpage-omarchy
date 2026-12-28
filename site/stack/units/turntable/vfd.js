// Vacuum fluorescent display: every dot and bar is a separate phosphor with its own brightness, drawn over the
// unlit ones, which stay faintly visible. The recess, the frame and the cover glass are separate pictures round it.
// The SL-M5 display is live: status follows the arm, the platter speed spins up and winds down, elapsed and remaining
// time run with the record, the progress bar fills, and a strobe ring, a tonearm track and a level meter move with it.
import data from './controls-data.js';
import { fitPlateCanvas } from '../../plates.js';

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
    legends: { drive: ['DIRECT DRIVE', 288, 21, 13], side: ['SIDE A', 476, 21, 13], aux: ['AUX OUT', 580, 21, 13], rpm: ['RPM', 938, 92, 15], pitch: ['PITCH', 741, 155, 13], pct: ['%', 962, 151, 20] },
    lamps: { stop: [26, 21, 13], run: [136, 21, 13] },
    status: { x: 46, y: 20, p: 2.0, n: 9 }, status2: { x: 156, y: 20, p: 2.0, n: 9 },
    title: { x: 26, y: 59, p: 6.1, n: 18 }, artist: { x: 26, y: 122, p: 3.9, n: 28 },
    rpm: { x: 741, y: 25, w: 48, h: 82, t: 9.5, gap: 17 }, pitchv: { x: 852, y: 133, w: 27, h: 44, t: 5.6, gap: 12, sign: 24 },
    time: { x: 26, y: 172, w: 14, h: 26, t: 3.2, gap: 5 },
    bar: { x: 132, y: 181, w: 6.2, h: 9, gap: 2.2, n: 46 },
    needle: { x: 700, y: 182, w: 4.6, h: 12, gap: 2.2, n: 22 },
    strobe: { cx: 874, cy: 190, r: 14.5, d: 4.6, n: 12 },
    level: { x: 909, y: 177, w: 10, h: 7.4, gap: 2.0, rows: 2, rowGap: 3.8, n: 8 },
  },
  top: {
    size: [604, 71], legends: { pct: ['%', 573, 38, 13] },
    lamps: { stop: [16, 28, 15], run: [16, 28, 15] },
    title: { x: 42, y: 14, p: 3.3, n: 17 },
    rpm: { x: 400, y: 13, w: 26, h: 45, t: 5.4, gap: 9.5 }, pitchv: { x: 526, y: 27, w: 15, h: 25, t: 3.3, gap: 7, sign: 18 },
    time: { x: 42, y: 48, w: 7.5, h: 14, t: 1.8, gap: 2.8 },
    bar: { x: 118, y: 52, w: 4.4, h: 6, gap: 1.6, n: 34 },
    strobe: { cx: 372, cy: 56, r: 6.5, d: 2.2, n: 10 },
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

const WARM = 1.15; // seconds of power-on warm-up
const SCROLL_HOLD = 2.4, SCROLL_STEP = .34; // long titles: pause, then one dot column at a time

/** mm:ss in four digits; past 99 minutes, hh:mm. */
function clockText(sec) {
  if (!(sec >= 0) || !Number.isFinite(sec)) return null;
  sec = Math.floor(sec);
  if (sec >= 6000) { const h = Math.floor(sec / 3600); return String(Math.min(99, h)).padStart(2, '0') + String(Math.floor(sec / 60) % 60).padStart(2, '0'); }
  return String(Math.floor(sec / 60)).padStart(2, '0') + String(sec % 60).padStart(2, '0');
}

/** wake() must get step(dt) called on the coming frames until it returns false. */
export function createVfd(canvas, view, { wake, still }) {
  const L = LAYOUT[view], [W, H] = L.size, front = view === 'front';
  canvas.width = W; canvas.height = H;
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const paths = [], add = p => paths.push(p) - 1;
  const box = (x, y, w, h) => { const p = new Path2D(); p.rect(x, y, w, h); return p; };

  const matrix = ({ x, y, p, n }) => Array.from({ length: n }, (_, c) => Array.from({ length: 5 }, (_, i) => Array.from({ length: 7 }, (_, j) => add(box(x + (c * 6 + i) * p, y + j * p, p * .84, p * .84)))));
  const number = ({ x, y, w, h, t, gap }, n) => Array.from({ length: n }, (_, i) => digitPaths(x + i * (w + gap), y, w, h, t).map(add));
  const point = ({ x, y, w, h, t, gap }, i) => add(box(x + i * (w + gap) - gap / 2 - t * .5, y + h - t, t, t));
  const legend = ([text, x, y, cap]) => { const p = new Path2D(); p.addPath(new Path2D(data.legends[text][1]), new DOMMatrix([cap, 0, 0, cap, x, y])); return add(p); };
  const square = ([x, y, z]) => add(box(x, y + z * .06, z * .88, z * .88));
  const triangle = ([x, y, z]) => add((() => { const p = new Path2D(); p.moveTo(x, y); p.lineTo(x + z * .95, y + z / 2); p.lineTo(x, y + z); p.closePath(); return p; })());

  const cells = { title: matrix(L.title), artist: L.artist ? matrix(L.artist) : [], status: L.status ? matrix(L.status) : [], status2: L.status2 ? matrix(L.status2) : [] };
  const names = Object.fromEntries(Object.entries(L.legends).filter(([k]) => !(front && k === 'side')).map(([k, v]) => [k, legend(v)]));
  // SIDE A is drawn in the dot matrix so the letter can change with each side of a live stream or long mix
  const sideText = front ? matrix({ x: L.legends.side[1] + 1, y: L.legends.side[2] - 1, p: 1.85, n: 6 }) : [];
  const stop = square(L.lamps.stop), run = front ? triangle(L.lamps.run) : triangle(L.lamps.run);
  const rpm = number(L.rpm, 3), rpmDot = point(L.rpm, 2), pitch = number(L.pitchv, 2), pitchDot = point(L.pitchv, 1);
  const { x: px, y: py, h: ph, t: pt, sign } = L.pitchv, sw = sign * .72, cx = px - sign, cy = py + ph / 2;
  const minus = add(box(cx, cy - pt / 2, sw, pt)), arm = sw / 2 - pt / 2 - pt * .13, plus = [cy - sw / 2, cy + pt / 2 + pt * .13].map(y0 => add(box(cx + sw / 2 - pt / 2, y0, pt, arm)));

  // elapsed mm:ss, and on the front the remaining time too (with its minus sign)
  const T = L.time, pitchT = T.w + T.gap, colonW = T.gap + T.t * .9;
  const timeDigits = (x, n) => Array.from({ length: n }, (_, i) => digitPaths(x + i * pitchT + (i >= 2 ? colonW : 0), T.y, T.w, T.h, T.t).map(add));
  const colon = x => [T.y + T.h * .30, T.y + T.h * .66].map(y => add(box(x, y, T.t * .8, T.t * .8)));
  const elapsed = front ? timeDigits(T.x, 4) : [], elapsedColon = front ? colon(T.x + 2 * pitchT + T.gap * .2) : [];
  const topTime = front ? [] : matrix({ x: 42, y: 46, p: 2.2, n: 5 }); // dot-matrix mm:ss, legible on the small top tube
  const elapsedEnd = front ? T.x + 4 * pitchT + colonW : 42 + 5 * 6 * 2.2;
  let remain = [], remainColon = [], remainMinus = -1, remainEnd = elapsedEnd;
  if (front) {
    const mx = elapsedEnd + 8, rx = mx + T.t * 2.2 + 6;
    remainMinus = add(box(mx, T.y + T.h / 2 - T.t / 2, T.t * 2.2, T.t));
    remain = timeDigits(rx, 4); remainColon = colon(rx + 2 * pitchT + T.gap * .2);
    remainEnd = rx + 4 * pitchT + colonW;
  }
  const liveLabel = front ? matrix({ x: remainEnd - 4 * pitchT - colonW + 2, y: T.y + 3, p: 2.7, n: 4 }) : [];
  const B = L.bar, barX = front ? remainEnd + 14 : elapsedEnd + 10;
  const bar = Array.from({ length: B.n }, (_, i) => add(box(barX + i * (B.w + B.gap), B.y, B.w, B.h)));
  const barEnd = barX + B.n * (B.w + B.gap);

  // tonearm track: a row of small ticks, the stylus a brighter pair of ticks; strobe ring; stereo level meter
  let needle = [], strobe = [], level = [];
  if (L.needle) { const N = L.needle; needle = Array.from({ length: N.n }, (_, i) => add(box(N.x + i * (N.w + N.gap), N.y, N.w, N.h))); }
  if (L.strobe) { const S = L.strobe; strobe = Array.from({ length: S.n }, (_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / S.n; return add(box(S.cx + Math.cos(a) * S.r - S.d / 2, S.cy + Math.sin(a) * S.r - S.d / 2, S.d, S.d)); }); }
  if (L.level) { const V = L.level; level = Array.from({ length: V.rows }, (_, r) => Array.from({ length: V.n }, (_, i) => add(box(V.x + i * (V.w + V.gap), V.y + r * (V.h + V.rowGap), V.w, V.h)))); }

  const want = new Float32Array(paths.length), lum = new Float32Array(paths.length);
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
    for (const k of front ? [.23, .5, .77] : [.5]) c.fillRect(0, Math.round(H * k), W, 1);
  }

  function halo(to, from, colour) {
    const c = to.getContext('2d');
    c.globalCompositeOperation = 'copy'; c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, to.width, to.height);
    c.globalCompositeOperation = 'source-in'; c.fillStyle = colour; c.fillRect(0, 0, to.width, to.height);
  }
  function draw() {
    fitPlateCanvas(canvas, W, H);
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
    g.globalCompositeOperation = 'copy'; g.globalAlpha = 1; g.drawImage(ghost, 0, 0, W, H);
    g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high';
    g.globalAlpha = .62; g.drawImage(far, 0, 0, W, H);
    g.globalAlpha = .50; g.drawImage(near, 0, 0, W, H);
    g.globalAlpha = 1; g.drawImage(lit, 0, 0, W, H);
  }

  const lightText = (cs, s, v = 1) => cs.forEach((cell, c) => cell.forEach((col, i) => { const b = column(s[c] || ' ', i); col.forEach((id, j) => { want[id] = b >> j & 1 ? v : 0; }); }));
  /** Text that is too long drifts left one dot column at a time, with a gap, and comes round again. */
  const lightScroll = (cs, text, off) => cs.forEach((cell, c) => cell.forEach((col, i) => {
    let k = c * 6 + i + off, b = 0;
    if (off || text.length > cs.length) k %= text.length * 6; // only a scrolling title wraps round
    const cc = k % 6;
    if (k < text.length * 6 && cc < 5) b = column(text[Math.floor(k / 6)], cc);
    col.forEach((id, j) => { want[id] = b >> j & 1; });
  }));
  const lightDigits = (ds, s, v = 1) => ds.forEach((segs, d) => segs.forEach((id, k) => { want[id] = /\d/.test(s[d] || '') && SEGMENTS[+s[d]] >> k & 1 ? v : 0; }));
  const dashDigits = ds => ds.forEach(segs => segs.forEach((id, k) => { want[id] = k === 6 ? .8 : 0; }));

  let s = { power: false }, clock = 0, warm = -1, wasPower = false, scrollT = 0, scrollKey = '', frames = 0;
  const scrollOffset = (text, n) => {
    if (text.length <= n || still.matches) return 0;
    const cols = (text.length + 3) * 6, cycle = SCROLL_HOLD + cols * SCROLL_STEP;
    const t = scrollT % cycle;
    return t < SCROLL_HOLD ? 0 : Math.min(cols, Math.floor((t - SCROLL_HOLD) / SCROLL_STEP));
  };

  function compose() {
    want.fill(0);
    if (!s.power) return;
    const calm = still.matches;
    // power-on: every phosphor glows for a moment, like a tube warming, then the readouts settle in
    if (warm >= 0 && warm < WARM && !calm) {
      const v = warm < .12 ? warm / .12 : warm < .62 ? 1 : Math.max(0, 1 - (warm - .62) / .3);
      if (warm < .92) { want.fill(.92 * v); return; }
    }
    const mode = s.mode || (s.playing ? 'playing' : 'ready');
    for (const i of Object.values(names)) want[i] = 1;
    if (sideText.length) lightText(sideText, 'SIDE ' + String.fromCharCode(65 + Math.min(25, Math.max(0, s.side || 0))), 1);

    if (front) {
      const word = { ready: 'READY', cueing: 'CUEING', playing: 'PLAYING', paused: 'PAUSED', returning: 'RETURN' }[mode] || 'READY';
      lightText(cells.status, word);
      want[stop] = mode === 'ready' || mode === 'paused' ? 1 : mode === 'returning' ? .55 : 0;
      want[run] = mode === 'playing' ? 1 : mode === 'cueing' ? .55 : 0;
    } else {
      want[stop] = mode === 'ready' || mode === 'paused' || mode === 'returning' ? 1 : 0;
      if (L.lamps.run !== L.lamps.stop) want[run] = 0;
      if (mode === 'playing' || mode === 'cueing') { want[stop] = 0; want[run] = mode === 'playing' ? 1 : .55; }
    }

    const title = plain(s.title), artist = plain(s.artist);
    const tk = title + '|' + artist + '|' + s.recordId;
    if (tk !== scrollKey) { scrollKey = tk; scrollT = 0; }
    lightScroll(cells.title, title.length > cells.title.length ? title + '   ' : title, scrollOffset(title, cells.title.length));
    if (cells.artist.length) lightScroll(cells.artist, artist.length > cells.artist.length ? artist + '   ' : artist, scrollOffset(artist, cells.artist.length));

    // platter speed: spins up from 0.0 and winds down; a faint, slow drift once it is locked
    let shown = Math.max(0, s.rpmShown ?? s.rpm ?? 0);
    if (!calm && s.locked && shown > 0) shown += .045 * Math.sin(clock * 1.3) + .025 * Math.sin(clock * 2.9 + 1);
    lightDigits(rpm, shown.toFixed(1).replace('.', '').padStart(3, '0'));
    want[rpmDot] = 1;
    lightDigits(pitch, Math.abs(s.pitch).toFixed(1).replace('.', ''));
    want[pitchDot] = 1; want[minus] = 1;
    for (const i of plus) want[i] = s.pitch < 0 ? 0 : 1;

    const onRecord = mode === 'playing' || mode === 'paused' || s.elapsed > 0;
    const et = clockText(onRecord || mode !== 'ready' ? s.elapsed || 0 : 0);
    if (front) {
      lightDigits(elapsed, et || '0000', onRecord ? 1 : .55);
      for (const i of elapsedColon) want[i] = onRecord ? 1 : .55;
    } else {
      const txt = et || '0000';
      lightText(topTime, txt.slice(0, 2) + ':' + txt.slice(2), onRecord ? 1 : .55);
    }
    if (front) {
      if (s.live && onRecord && !s.sides) {
        // a live programme has no end: the remaining field reads LIVE
        remain.forEach(segs => segs.forEach(id => { want[id] = 0; }));
        for (const i of remainColon) want[i] = 0;
        want[remainMinus] = 0;
        lightText(liveLabel, 'LIVE', .9);
      } else {
        lightText(liveLabel, '');
        const rt = s.sides ? clockText(s.sideLeft || 0) : s.duration > 0 ? clockText(Math.max(0, s.duration - (s.elapsed || 0))) : null;
        if (rt) lightDigits(remain, rt, onRecord ? 1 : .55); else dashDigits(remain);
        for (const i of remainColon) want[i] = rt ? (onRecord ? 1 : .55) : .5;
        want[remainMinus] = rt ? (onRecord ? .9 : .5) : .4;
      }
    }

    const prog = Math.max(0, Math.min(1, s.progress || 0));
    const filled = prog * bar.length;
    bar.forEach((id, n) => {
      const f = Math.max(0, Math.min(1, filled - n));
      want[id] = f > 0 ? .55 + .45 * f : .13; // the unplayed part stays as a dim track
      if (f > 0 && n === Math.ceil(filled) - 1 && mode === 'playing' && !calm) want[id] = Math.min(1, want[id] + .0);
    });

    if (needle.length) { // outer groove at the left, label at the right; the stylus is the bright tick
      const pos = Math.max(0, Math.min(1, s.needle ?? prog));
      const at = pos * (needle.length - 1);
      needle.forEach((id, n) => {
        const d = Math.abs(n - at);
        want[id] = d < .5 ? 1 : d < 1.5 ? .6 : .3;
        if (!onRecord && mode !== 'cueing') want[id] = n === 0 ? .6 : .24;
      });
    }
    if (strobe.length) { // a ring of dots turning with the platter, one brighter index mark
      const n = strobe.length, speed = Math.max(0, Math.min(1, s.speed || 0));
      const turn = calm ? 0 : ((s.angle || 0) / 360) * n;
      strobe.forEach((id, i) => {
        const d = Math.abs(((i - turn) % n + n + n / 2) % n - n / 2);
        const idx = Math.abs(((i - turn * 1) % n + n) % n);
        const mark = Math.max(0, 1 - Math.min(idx, n - idx) / 1.2);
        want[id] = .26 + speed * (.24 + .5 * mark);
        void d;
      });
    }
    if (level.length) {
      const lv = s.level || [0, 0];
      level.forEach((row, r) => {
        const v = Math.max(0, Math.min(1, lv[r] || 0)) * row.length;
        row.forEach((id, i) => { want[id] = Math.max(.2, Math.min(1, v - i)); }); // unlit segments stay faintly visible
      });
    }
    if (warm >= 0 && warm < WARM && !calm && warm >= .92) { // settle in
      const k = (warm - .92) / (WARM - .92);
      for (let i = 0; i < want.length; i++) want[i] = Math.max(want[i], .92 * (1 - k) * .0) * 1;
      for (let i = 0; i < want.length; i++) want[i] *= Math.min(1, .35 + .65 * k + .0);
    }
  }

  let animating = false;
  function step(dt) {
    clock += dt;
    if (s.power && warm >= 0) { warm += dt; if (warm >= WARM) warm = -1; }
    scrollT += dt;
    frames++;
    // recompose while anything on the glass moves by itself
    if (s.power) compose();
    let busy = false, moved = false;
    for (let i = 0; i < lum.length; i++) { // phosphor: lights in about 40 ms, fades in about 120
      const d = want[i] - lum[i];
      if (Math.abs(d) < .004) { if (d) { lum[i] = want[i]; moved = true; } continue; }
      lum[i] = still.matches || Math.abs(d) < .03 ? want[i] : lum[i] + d * Math.min(1, dt * (d > 0 ? 34 : 15));
      moved = true; busy ||= Math.abs(lum[i] - want[i]) > .004;
    }
    if (moved) draw();
    animating = !!s.power && (warm >= 0 || busy || motionWanted());
    return animating || busy;
  }
  function motionWanted() {
    if (still.matches) return false;
    const title = plain(s.title), artist = plain(s.artist);
    if (title.length > cells.title.length || (cells.artist.length && artist.length > cells.artist.length)) return true;
    if ((s.speed || 0) > .001) return true;
    if (s.mode === 'playing' || s.mode === 'cueing' || s.mode === 'returning') return true;
    if (level.length && (s.level?.[0] > .01 || s.level?.[1] > .01)) return true;
    return false;
  }
  draw();

  return {
    step,
    /** power, mode, playing, title, artist, rpm, rpmShown, locked, speed, angle, pitch, progress, needle, elapsed, duration, live, level */
    set(next) {
      if (next.power && !wasPower) warm = 0;
      if (!next.power) warm = -1;
      wasPower = !!next.power;
      s = next;
      compose();
      wake();
    },
    get animating() { return animating; },
  };
}
