// TC-M5 hardware layer: the parts rendered in Blender and the live content that sits inside them.
// Meter and FAVORITES windows, tape counter, cassette label, door glass and the door's eject motion.
// Everything is registered to the studio plate (3672 x 1320 plate pixels), like the rest of the unit.
// Self-contained: cassette-unit.js mounts it, passes state in, and calls draw() from its own loop.
import { DOOR_H } from './door-motion.js';
import { holdImage, phoneDeviceRatio, plateUrl, setPlate } from '../../plates.js';

export const HARDWARE = {
  meter: { patch: [1880, 150, 3010, 525], glass: [1950, 220, 2940, 455] },
  strip: { patch: [1876, 578, 3513, 727], glass: [1920, 618, 3469, 687] },
  counter: { patch: [3044, 208, 3378, 384], window: [3094, 257, 3328, 343], cuts: [3094, 3174.5, 3247.5, 3328], steps: 8, cols: 8 },
  label: [655, 322, 1616, 486],
  door: { region: [366, 150, 1896, 1182], glass: [546, 257, 1720, 1031], frames: 24, cols: 4, openMs: 760, closeMs: 520 },
};
const AQUA = '#66efd8', AMBER = '#ffab3d', RED = '#ff5136';
const SEG7 = '"TCM5 Seg7", monospace', SEG14 = '"TCM5 Seg14", monospace';
const LEVEL_DB = [-40, -30, -20, -10, -5, 0, 3, 6], LEVEL_X = [0, .13, .29, .5, .625, .765, .875, 1];

// 5x7 character cells of the FAVORITES tube (7 rows of 5-bit masks, most significant bit on the left)
const FONT5X7 = {
  A: [14,17,17,31,17,17,17], B: [30,17,17,30,17,17,30], C: [14,17,16,16,16,17,14], D: [28,18,17,17,17,18,28], E: [31,16,16,30,16,16,31],
  F: [31,16,16,30,16,16,16], G: [14,17,16,23,17,17,15], H: [17,17,17,31,17,17,17], I: [14,4,4,4,4,4,14], J: [7,2,2,2,2,18,12],
  K: [17,18,20,24,20,18,17], L: [16,16,16,16,16,16,31], M: [17,27,21,21,17,17,17], N: [17,25,21,19,17,17,17], O: [14,17,17,17,17,17,14],
  P: [30,17,17,30,16,16,16], Q: [14,17,17,17,21,18,13], R: [30,17,17,30,20,18,17], S: [15,16,16,14,1,1,30], T: [31,4,4,4,4,4,4],
  U: [17,17,17,17,17,17,14], V: [17,17,17,17,17,10,4], W: [17,17,17,21,21,27,17], X: [17,17,10,4,10,17,17], Y: [17,17,10,4,4,4,4], Z: [31,1,2,4,8,16,31],
  // numerals keep the seven-segment shape of the main tube
  0: [31,17,17,17,17,17,31], 1: [1,1,1,1,1,1,1], 2: [31,1,1,31,16,16,31], 3: [31,1,1,31,1,1,31], 4: [17,17,17,31,1,1,1],
  5: [31,16,16,31,1,1,31], 6: [31,16,16,31,17,17,31], 7: [31,1,1,1,1,1,1], 8: [31,17,17,31,17,17,31], 9: [31,17,17,31,1,1,31],
  '-': [0,0,0,31,0,0,0], '.': [0,0,0,0,0,12,12], ':': [0,12,12,0,12,12,0], '/': [1,2,2,4,8,8,16], '&': [12,18,20,8,21,18,13], '+': [0,4,4,31,4,4,0],
  "'": [4,4,8,0,0,0,0], '…': [0,0,0,0,0,0,21],
};

const clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s % 60).padStart(2, '0'); };
const px = v => 'calc(' + v + ' * var(--u))';
export const place = (e, [x0, y0, x1, y1]) => { e.style.left = px(x0); e.style.top = px(y0); e.style.width = px(x1 - x0); e.style.height = px(y1 - y0); return e; };
export const make = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent?.append(e); return e; };
// the same part photographed in both lights
export function photo(parent, cls, box, name, src) {
  const e = make('div', 'photo ' + cls, parent); if (box) place(e, box);
  for (const l of ['day', 'night']) { const im = make('img', l, e); setPlate(im, src(name + '-' + l), l); im.alt = ''; im.draggable = false; }
  return e;
}

/* ---------- the printed cassette label, shared by the tape in the deck and the tapes in the rack ---------- */
export function mountLabel(parent, src) {
  const el = make('div', 'label', parent); photo(el, 'paper', null, 'hw-label', src);
  const print = make('div', 'print', el), art = make('img', 'art', print), side = make('div', 'side', el), txt = make('div', 'txt', el);
  const title = make('div', 'title', txt), by = make('div', 'by', txt);
  side.textContent = 'A'; art.alt = ''; art.draggable = false; art.referrerPolicy = 'no-referrer';
  art.addEventListener('load', () => el.classList.toggle('has-art', art.naturalWidth > 0));
  art.addEventListener('error', () => el.classList.remove('has-art'));
  return { el, set({ name, credit, url }) {
    title.textContent = name; by.textContent = credit || '';
    if (!url) { el.classList.remove('has-art'); art.removeAttribute('src'); delete art.dataset.plate; delete art.dataset.plateOn; }
    else if (art.dataset.plate !== url) { el.classList.remove('has-art'); setPlate(art, url, ''); }
  } };
}

/* ---------- vacuum fluorescent tube: unlit segments, lit segments, and the light they throw in the glass ---------- */
function mountTube(host, box, onResize) {
  const cv = place(make('canvas', 'tube', host), box), q = cv.getContext('2d');
  const lit = document.createElement('canvas'), l = lit.getContext('2d'), rest = document.createElement('canvas'), r = rest.getContext('2d');
  const halo = [3, 9].map(k => { const c = document.createElement('canvas'); return { k, c, x: c.getContext('2d') }; });
  let u = 0, restKey = '';
  const [x0, y0, x1, y1] = box;
  new ResizeObserver(() => { restKey = ''; onResize(); }).observe(cv);
  return {
    reset() { restKey = ''; },
    // rest(ctx): segments that are not lit; paint(ctx): lit segments. rest is only redrawn when key changes.
    draw(key, paintRest, paint) {
      const dpr = phoneDeviceRatio(cv); if (!dpr) return;
      const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (!w || !h) return;
      if (cv.width !== w || cv.height !== h) { for (const c of [cv, lit, rest]) { c.width = w; c.height = h; } for (const g of halo) { g.c.width = Math.ceil(w / g.k); g.c.height = Math.ceil(h / g.k); } restKey = ''; }
      u = w / (x1 - x0);
      const plate = c => c.setTransform(u, 0, 0, u, -x0 * u, -y0 * u), flat = c => c.setTransform(1, 0, 0, 1, 0, 0);
      if (key !== restKey) { restKey = key; flat(r); r.clearRect(0, 0, w, h); plate(r); paintRest(r); }
      flat(q); q.clearRect(0, 0, w, h); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.drawImage(rest, 0, 0);
      if (!paint) return;
      flat(l); l.clearRect(0, 0, w, h); plate(l); paint(l);
      let from = lit;
      for (const g of halo) { g.x.imageSmoothingQuality = 'high'; g.x.clearRect(0, 0, g.c.width, g.c.height); g.x.drawImage(from, 0, 0, g.c.width, g.c.height); from = g.c; }
      q.globalCompositeOperation = 'lighter'; q.imageSmoothingQuality = 'high';
      q.globalAlpha = .42; q.drawImage(halo[1].c, 0, 0, w, h);
      q.globalAlpha = .38; q.drawImage(halo[0].c, 0, 0, w, h);
      q.globalAlpha = .07; q.drawImage(lit, 2.6 * u, 3.4 * u);   // second, weaker image from the back of the glass
      q.globalAlpha = 1; q.drawImage(lit, 0, 0);
      q.globalCompositeOperation = 'source-over';
    },
  };
}
const GHOST = 'rgba(120,226,208,', ghostOf = on => GHOST + (on ? .075 : .042) + ')';
function hot(q, colour, draw) { // phosphor: saturated body, paler core
  q.fillStyle = q.strokeStyle = colour; draw(); q.save(); q.globalAlpha = .24; q.fillStyle = q.strokeStyle = '#f2fffb'; draw(); q.restore();
}
const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9 .:\-/+]/g, ' ').replace(/\s+/g, ' ').trim();
function cells(q, text, x, y, size, step, count, colour) { // colour null: the unlit cells
  q.textAlign = 'center'; q.textBaseline = 'middle';
  if (!colour) { q.font = size + 'px ' + SEG14; for (let i = 0; i < count; i++) q.fillText('~', x + (i + .5) * step, y); return; }
  const s = clean(text).slice(0, count);
  hot(q, colour, () => { for (let i = 0; i < s.length; i++) if (s[i] !== ' ') { q.font = size + 'px ' + (/\d/.test(s[i]) ? SEG7 : SEG14); q.fillText(s[i], x + (i + .5) * step, y); } });
}
function digits(q, s, right, y, size, colour) {
  q.font = size + 'px ' + SEG7; q.textAlign = 'right'; q.textBaseline = 'middle';
  if (!colour) q.fillText(s.replace(/\d/g, '8'), right, y); else hot(q, colour, () => q.fillText(s, right, y));
}
function dots(q, text, cx, cy, pitch, r, columns, colour) { // colour null: the unlit grid
  const s = text ? text.slice(0, columns) : '', step = 6.15 * pitch, x0 = cx - (columns * step - 1.15 * pitch) / 2, y0 = cy - 3 * pitch;
  if (!colour) { for (let c = 0; c < columns; c++) for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) q.fillRect(x0 + c * step + i * pitch - r, y0 + j * pitch - r, r * 2, r * 2); return; }
  const at = Math.floor((columns - s.length) / 2);
  hot(q, colour, () => { for (let c = 0; c < s.length; c++) { const g = FONT5X7[s[c]]; if (g) g.forEach((row, j) => { for (let i = 0; i < 5; i++) if (row & (16 >> i)) q.fillRect(x0 + (at + c) * step + i * pitch - r, y0 + j * pitch - r, r * 2, r * 2); }); } });
}
function wrap(s, columns) {
  const words = String(s || '').toUpperCase().replace(/[^A-Z0-9 .:\-/+&']/g, ' ').trim().split(/\s+/).filter(Boolean), out = [''];
  for (const w of words) { const t = (out.at(-1) + ' ' + w).trim(); if (t.length <= columns || !out.at(-1)) out[out.length - 1] = t; else out.push(w); }
  if (out.length > 2) out.splice(1, out.length, out.slice(1).join(' '));
  return out.map(t => t.length <= columns ? t : t.slice(0, columns - 1).trimEnd() + '…');
}

/* ---------- main meter ---------- */
const M = (() => {
  const [x0, y0, x1] = HARDWARE.meter.glass, L = x0 + 34, R = x1 - 34, X0 = L + 42, X1 = R - 44, n = 48;
  return { y0, L, R, X0, X1, n, sw: (X1 - X0) / n, rows: [[y0 + 88, y0 + 120], [y0 + 172, y0 + 204]], top: y0 + 40, scale: y0 + 146 };
})();
const zone = f => f > .765 ? RED : f > .625 ? AMBER : AQUA;
// Fixed legends are phosphor of their own: seven-segment numerals, printed signs, an outlined dB
function legends(q, on) {
  const tone = c => on ? c : c === RED ? 'rgba(255,90,60,.10)' : 'rgba(120,226,208,.085)', put = (c, d) => on ? hot(q, c, d) : (q.fillStyle = q.strokeStyle = tone(c), d());
  M.rows.forEach(([a, z], i) => { q.font = '27px ' + SEG14; q.textAlign = 'left'; q.textBaseline = 'middle'; put(AQUA, () => q.fillText(i ? 'R' : 'L', M.L - 2, (a + z) / 2)); });
  LEVEL_DB.forEach((d, i) => {
    const c = d > 0 ? RED : AQUA, x = M.X0 + LEVEL_X[i] * (M.X1 - M.X0), size = 17, w = size * .816, text = String(Math.abs(d)), wide = text.length * w, sign = d ? 12 : 0;
    const left = Math.min(M.X1 - wide + 4, Math.max(M.X0 + sign - 2, x - wide / 2 + (d ? 3 : 0))), y = M.scale;
    put(c, () => {
      q.font = size + 'px ' + SEG7; q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillText(text, left, y);
      if (d) q.fillRect(left - 11, y - 1.2, 8.4, 2.4);
      if (d > 0) q.fillRect(left - 8, y - 4.2, 2.4, 8.4);
    });
    q.save(); q.globalAlpha *= on ? .55 : .8; q.fillStyle = tone(c); q.fillRect(x - .9, M.rows[0][1] + 5, 1.8, 5); q.fillRect(x - .9, M.rows[1][0] - 10, 1.8, 5); q.restore();
  });
  put(AQUA, () => {
    q.lineWidth = 2.3; q.lineCap = 'round'; q.lineJoin = 'round'; const x = M.R - 25, y = M.scale;
    q.beginPath(); q.moveTo(x + 9.5, y - 8); q.lineTo(x + 9.5, y + 7.6); q.moveTo(x + 9.5, y + .2); q.ellipse(x + 4.9, y + 2.9, 4.6, 4.7, 0, -.55, -.55 - Math.PI * 1.82, true);
    q.moveTo(x + 15, y - 8); q.lineTo(x + 15, y + 7.6); q.lineTo(x + 20.4, y + 7.6); q.quadraticCurveTo(x + 25, y + 7.6, x + 25, y + 3.4); q.quadraticCurveTo(x + 25, y - .6, x + 20.4, y - .6); q.lineTo(x + 15, y - .6);
    q.moveTo(x + 20, y - .6); q.quadraticCurveTo(x + 24, y - .6, x + 24, y - 4.3); q.quadraticCurveTo(x + 24, y - 8, x + 20, y - 8); q.lineTo(x + 15, y - 8); q.stroke();
  });
}
function bar(q, i, [a, z]) { const x = M.X0 + i * M.sw, w = M.sw - 4.4; q.beginPath(); q.roundRect(x, a, w, z - a, 1.4); q.fill(); }
function meterRest(q, s) {
  q.fillStyle = ghostOf(s.power); cells(q, '', M.L, M.top, 25, 22, 6); cells(q, '', M.L + 158, M.top, 23, 24.5, 22);
  if (!(s.live && s.power)) digits(q, clock(s.pos), M.R, M.top + 1, 29);
  for (const row of M.rows) for (let i = 0; i < M.n; i++) { q.globalAlpha = s.power ? .09 : .045; q.fillStyle = zone((i + .5) / M.n); bar(q, i, row); }
  q.globalAlpha = 1; q.fillStyle = GHOST + (s.power ? .2 : .06) + ')'; q.fillRect(M.L, M.y0 + 69, M.R - M.L, 1.5);
  if (!s.power) legends(q, false);
}
function meterLit(q, s) {
  cells(q, s.mode, M.L, M.top, 25, 22, 6, s.playing ? AMBER : AQUA); cells(q, s.text, M.L + 158, M.top, 23, 24.5, 22, s.note ? AMBER : AQUA);
  if (s.live) { q.lineWidth = 2; hot(q, RED, () => { q.beginPath(); q.roundRect(M.R - 116, M.top - 18, 115, 36, 3); q.stroke(); }); cells(q, 'LIVE', M.R - 107, M.top, 22, 24.5, 4, RED); }
  else digits(q, clock(s.pos), M.R, M.top + 1, 29, AQUA);
  legends(q, true);
  M.rows.forEach((row, r) => {
    const b = s.bars[r], lit = s.playing ? Math.max(1, Math.round(b.v * M.n)) : Math.round(b.v * M.n), peak = Math.round(b.pk * M.n) - 1;
    for (let i = 0; i < M.n; i++) if (i < lit || (i === peak && peak > 0)) { q.fillStyle = zone((i + .5) / M.n); bar(q, i, row); q.save(); q.globalAlpha = .34; q.fillStyle = '#f2fffb'; q.fillRect(M.X0 + i * M.sw + 1.6, row[0] + 3, M.sw - 7.6, row[1] - row[0] - 6); q.restore(); }
  });
}

/* ---------- FAVORITES strip: one bay of character cells above each key ---------- */
const bays = favs => favs.map(([x, , w]) => { const [x0, , x1] = HARDWARE.strip.glass, a = Math.max(x + 4, x0 + 4), z = Math.min(x + w - 4, x1 - 4); return { x, a, z, c: (a + z) / 2 }; });
const COLS = 12, PITCH = 2.98, DOT = 1.2, ROW = 15.6;
function stripRest(q, B, s) {
  const [, y0, , y1] = HARDWARE.strip.glass, cy = (y0 + y1) / 2;
  B.forEach((b, i) => {
    q.fillStyle = ghostOf(s.power);
    const f = s.favs[i], pad = f.here ? 13 : 0, cols = f.here ? 11 : COLS; if (!(f.saved || f.hold)) for (const d of [-ROW, ROW]) dots(q, '', b.c + pad, cy + d, PITCH, DOT, cols);
    if (i) { q.fillStyle = GHOST + (s.power ? .2 : .07) + ')'; q.fillRect(b.x - 5.5, y0 + 10, 1.4, y1 - y0 - 20); }
  });
}
function stripLit(q, B, s) {
  const [, y0, , y1] = HARDWARE.strip.glass, cy = (y0 + y1) / 2;
  B.forEach((b, i) => {
    const f = s.favs[i], w = b.z - b.a - 12;
    if (f.saved) { q.fillStyle = AMBER; q.fillRect(b.a + 6, y0 + 10, w, y1 - y0 - 20); q.save(); q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000'; knock(q, 'SAVED', b.c, cy); q.restore(); return; }
    if (f.hold) { q.fillStyle = 'rgba(255,171,61,.16)'; q.fillRect(b.a + 6, y0 + 10, w, y1 - y0 - 20); q.fillStyle = 'rgba(255,171,61,.55)'; q.fillRect(b.a + 6, y0 + 10, w * f.hold, y1 - y0 - 20); dots(q, 'SAVING', b.c, cy, 3.2, 1.2, 6, '#ffe9c4'); return; }
    if (!f.name) { q.save(); q.globalAlpha = .45; dots(q, 'EMPTY', b.c, cy - ROW, PITCH, DOT, COLS - 1, AQUA); q.restore(); return; }
    const c = f.here ? AMBER : AQUA, pad = f.here ? 13 : 0, cols = f.here ? 11 : COLS, t = wrap(f.name, cols);
    if (f.here) hot(q, c, () => { const x = b.a + 6; q.beginPath(); if (f.on) { q.moveTo(x, cy - 10); q.lineTo(x + 14, cy); q.lineTo(x, cy + 10); } else { q.rect(x, cy - 9, 4.6, 18); q.rect(x + 8.6, cy - 9, 4.6, 18); } q.fill(); });
    t.forEach((line, k) => dots(q, line, b.c + pad, t.length > 1 ? cy + (k ? ROW : -ROW) : cy - ROW, PITCH, DOT, cols, c));
  });
}
function knock(q, text, cx, cy) { const p = 3.4, step = 6.15 * p, x0 = cx - (text.length * step - 1.15 * p) / 2; [...text].forEach((ch, c) => FONT5X7[ch].forEach((row, j) => { for (let i = 0; i < 5; i++) if (row & (16 >> i)) q.fillRect(x0 + c * step + i * p - 1.4, cy + (j - 3) * p - 1.4, 2.8, 2.8); })); }

/* ---------- mount ---------- */
export function mountHardware(root, { src, favs, theme, anchor, onDirty, onLatch }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const load = (name, l) => holdImage(new Image(), src(name + '-' + l), l, anchor, onDirty);

  for (const k of ['meter', 'strip', 'counter']) photo(root, 'hw', HARDWARE[k].patch, 'hw-' + k, src);
  const spill = ['meter', 'strip'].map(k => { const im = place(make('img', 'hw spill', root), HARDWARE[k].patch); setPlate(im, src('hw-' + k + '-spill'), ''); im.alt = ''; return im; });
  const meter = mountTube(root, HARDWARE.meter.glass, onDirty), strip = mountTube(root, HARDWARE.strip.glass, onDirty), B = bays(favs);
  for (const k of ['meter', 'strip']) photo(root, 'hw', HARDWARE[k].glass, 'hw-' + k + '-cover', src);

  /* tape counter: 80 photographed positions of the wheels, seen through the window glass */
  const wheels = { day: load('hw-drums', 'day'), night: load('hw-drums', 'night') };
  const C = HARDWARE.counter, cv = place(make('canvas', 'drums', root), C.window), cq = cv.getContext('2d');
  // backlight behind the counter drums: aqua light through the slits between the drums and at the window's inner sides, lit with the power
  const counterLight = place(make('img', 'hw spill counter-light', root), C.window); setPlate(counterLight, src('hw-counter-spill'), ''); counterLight.alt = '';
  spill.push(counterLight);
  new ResizeObserver(() => { counterDirty = true; onDirty(); }).observe(cv);
  const reel = [0, 1, 2].map(() => ({ from: 0, to: 0, at: 0, t0: 0 }));
  let counterDirty = true;
  function setCounter(v) {
    [Math.floor(v / 100), Math.floor(v / 10) % 10, v % 10].forEach((n, i) => {
      const w = reel[i], d = ((n - w.to) % 10 + 15) % 10 - 5; if (!d) return;   // the short way round
      w.from = w.at; w.to += d; w.t0 = still.matches ? -1e9 : performance.now();
    });
    counterDirty = true; onDirty();
  }
  function drawCounter(ts) {
    let moving = false;
    for (const w of reel) { const t = Math.min(1, (ts - w.t0) / 380), k = t < 0 ? 0 : 1 - (1 - t) ** 3; const at = w.from + (w.to - w.from) * k; if (at !== w.at) { w.at = at; counterDirty = true; } if (t < 1) moving = true; }
    const im = wheels[theme()]; if (!counterDirty || !im.naturalWidth) return moving;
    const dpr = phoneDeviceRatio(cv); if (!dpr) return moving;
    const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr); if (!w) return moving;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    counterDirty = false; cq.imageSmoothingQuality = 'high';
    const n = 10 * C.steps, fw = im.naturalWidth / C.cols, fh = im.naturalHeight / (n / C.cols), W = C.window[2] - C.window[0];
    reel.forEach((r, i) => {
      const f = ((Math.round(r.at * C.steps) % n) + n) % n, a = (C.cuts[i] - C.window[0]) / W, b = (C.cuts[i + 1] - C.window[0]) / W;
      cq.drawImage(im, (f % C.cols + a) * fw, Math.floor(f / C.cols) * fh, (b - a) * fw, fh, a * w, 0, (b - a) * w, h);
    });
    return moving;
  }

  /* cassette: everything printed or turning on it rides in one carriage, which follows the door's projection */
  const carriage = make('div', 'carriage', root), label = mountLabel(carriage, src); place(label.el, HARDWARE.label);
  const cover = photo(root, 'hw door-cover', HARDWARE.door.glass, 'hw-door-cover', src);

  /* door: 24 photographed positions between closed and open */
  const D = HARDWARE.door, dv = place(make('canvas', 'door', root), D.region), dq = dv.getContext('2d'), sheets = {};
  let at = 0, from = 0, goal = 0, began = 0, shown = -1;
  const decode = url => fetch(plateUrl(url)).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(createImageBitmap);
  function loadDoor() {
    const l = theme();
    return sheets[l] ||= Promise.all([decode(src('door-' + l)), decode(src('door-' + l + '-open'))]).then(([swing, open]) => sheets[l] = { swing, open }, () => { sheets[l] = null; });
  }
  const profile = (t, opening) => opening ? 1 - (1 - t) ** 2.7 - .045 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - .62) / .38))) : t < .82 ? .97 * (t / .82) ** 1.75 : .97 + .03 * ((t - .82) / .18);
  function drawDoor(ts) {
    const span = Math.max(.15, Math.abs(goal - from) / D.frames) * (goal ? D.openMs : D.closeMs), t = still.matches ? 1 : Math.min(1, Math.max(0, (ts - began) / span));
    const was = at; at = goal === from ? goal : from + (goal - from) * profile(t, !!goal); if (t >= 1) at = goal;
    if (was > 0 && at === 0) { from = 0; onLatch?.(); }
    const f = at > 0 ? Math.max(1, Math.min(D.frames, Math.round(at))) : 0, sheet = sheets[theme()], ready = sheet && !(sheet instanceof Promise);
    const use = f && ready ? f : 0, dpr = phoneDeviceRatio(dv); if (!dpr) return t < 1 && goal !== from;
    const w = Math.round(dv.clientWidth * dpr), key = use + theme() + w;
    if (key !== shown) {
      shown = key; root.classList.toggle('door-out', !!use);
      if (!use) carriage.style.transform = '';
      else {
        const u = root.clientWidth / 3672, [a, b, c, d, e, g, h, i] = DOOR_H[use];
        carriage.style.transform = `matrix3d(${a},${d},0,${h / u},${b},${e},0,${i / u},0,0,1,0,${c * u},${g * u},0,1)`;
        const hgt = Math.round(dv.clientHeight * dpr); if (dv.width !== w || dv.height !== hgt) { dv.width = w; dv.height = hgt; }
        dq.imageSmoothingQuality = 'high'; dq.clearRect(0, 0, w, hgt);
        if (use === D.frames) dq.drawImage(sheet.open, 0, 0, w, hgt);
        else { const n = use - 1, fw = sheet.swing.width / D.cols, fh = sheet.swing.height / Math.ceil((D.frames - 1) / D.cols); dq.drawImage(sheet.swing, (n % D.cols) * fw, Math.floor(n / D.cols) * fh, fw, fh, 0, 0, w, hgt); }
      }
    }
    return t < 1 && goal !== from;
  }
  new ResizeObserver(() => { shown = -1; onDirty(); }).observe(dv);
  function setDoor(open) {
    const g = open ? D.frames : 0; if (g === goal) return;
    goal = g; from = at; began = Infinity;   // holds its position until the frames are in
    const go = () => { if (goal === g) { began = performance.now(); onDirty(); } }, s = loadDoor();
    s instanceof Promise ? s.then(go) : go();
  }

  let stripKey = '';
  return {
    carriage, label, setCounter, loadDoor,
    door: { set: setDoor, get open() { return goal > 0; }, get position() { return at / D.frames; } },
    // one frame of everything live; returns true while something is still moving
    draw(s, ts, dirty) {
      for (const im of spill) im.classList.toggle('on', s.power);
      meter.draw([s.power, s.live, clock(s.pos).length].join(), q => meterRest(q, s), s.power ? q => meterLit(q, s) : null);
      const k = JSON.stringify([s.power, s.favs]);
      if (dirty || k !== stripKey) { stripKey = k; strip.draw([s.power, s.favs.map(f => (f.here ? 1 : 0) + (f.saved || f.hold ? 2 : 0))].join(), q => stripRest(q, B, s), s.power ? q => stripLit(q, B, s) : null); }
    },
    move(ts) { const a = drawCounter(ts), b = drawDoor(ts); return a || b; },
    relight() { meter.reset(); strip.reset(); counterDirty = true; shown = -1; if (at || goal) { const s = loadDoor(); if (s instanceof Promise) s.then(() => { shown = -1; onDirty(); }); } },
  };
}
