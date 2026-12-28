// The KarPage Labs general-arrangement drawing, as SVG strings in sheet units (1 sheet unit = 1 stage px).
// One source for two uses: the build script bakes sheetSvg() into the framed print, and the live layer re-draws
// unitArt() over the same coordinates for the hover highlight, so the two always register.
// No DOM and no style attributes: it runs in Node too, and the page's content policy blocks inline styles.

export const SHEET = { x: 489, y: 204, w: 942, h: 488 }; // where the print sits on the 1920 x 1080 stage
export const DIAL = { cx: 164, cy: 166, r: 104 };
export const WX = { x: 628, y: 48, w: 286, h: 146 };     // live atmosphere panel
export const PLACE = { lat: 34.0522, lon: -118.2437, tz: 'America/Los_Angeles' }; // the point the server's /api/weather reads

const K = 0.1168, STACK_X = 471 - 918 * K, STACK_BOTTOM = 457; // 1836 px wide units, drawn 1 : 8.56
const two = n => +n.toFixed(2);

/* ---------- pen strokes, in unit px ---------- */
const rect = (x, y, w, h, r = 0, c = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"${c && ` class="${c}"`}/>`;
const circ = (cx, cy, r, c = '') => `<circle cx="${cx}" cy="${cy}" r="${r}"${c && ` class="${c}"`}/>`;
const line = (x1, y1, x2, y2, c = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${c && ` class="${c}"`}/>`;
const path = (d, c = '') => `<path d="${d}"${c && ` class="${c}"`}/>`;
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const knob = (x, y, r, a = -40) => {
  const t = a * Math.PI / 180, s = Math.sin(t), c = -Math.cos(t);
  return circ(x, y, r) + circ(x, y, r * .78, 'f') + line(two(x + s * r * .38), two(y + c * r * .38), two(x + s * r * .74), two(y + c * r * .74)) + (r > 60 ? line(x - r * 1.35, y, x + r * 1.35, y, 'c') + line(x, y - r * 1.35, x, y + r * 1.35, 'c') : '');
};
const lever = (x, y, h = 112, up = true) => rect(x - 17, y, 34, h, 4) + circ(x, y + h * (up ? .3 : .7), 21);
const meter = (x, y, w, h) => {
  const cx = x + w / 2, r = h * .72, by = y + h * .92, p = a => [two(cx + Math.sin(a) * r), two(by - Math.cos(a) * r)];
  const [a, b] = [p(-.82), p(.82)], [tx, ty] = [cx + Math.sin(-.62) * r * 1.08, by - Math.cos(-.62) * r * 1.08];
  return rect(x, y, w, h, 6) + rect(x + 18, y + 16, w - 36, h - 32, 3, 'f') + path(`M${a}A${two(r)} ${two(r)} 0 0 1 ${b}`) + line(cx, by - 14, two(tx), two(ty));
};
const chassis = h => rect(0, 0, 1836, h - 26, 3, 'h') + line(58, 0, 58, h - 26) + line(1778, 0, 1778, h - 26) + times(4, i => line(14 + i * 11, 6, 14 + i * 11, h - 32, 'f') + line(1792 + i * 11, 6, 1792 + i * 11, h - 32, 'f')) + rect(128, h - 26, 150, 26) + rect(1558, h - 26, 150, 26);

/* ---------- the six units, front elevation ---------- */
const ART = {
  'vt-m5': [699, () => rect(277, 84, 570, 450, 26) + rect(318, 118, 488, 382, 44) + line(318, 309, 806, 309, 'c') + line(562, 118, 562, 500, 'c')
    + path('M330 309' + times(38, i => `L${342 + i * 12} ${two(309 - Math.sin(i * .72) * 92 * Math.sin(i * .085))}`))
    + meter(922, 134, 276, 136) + knob(1357, 202, 84, 0) + knob(1605, 202, 84, 0) + circ(938, 340, 25) + circ(938, 432, 25) + circ(938, 527, 25)
    + knob(1068, 480, 42, 20) + knob(1205, 480, 42, 20) + times(4, i => lever(1332 + i * 82, 422, 122, i !== 3)) + rect(1642, 462, 66, 50, 4) + circ(433, 594, 31) + circ(684, 594, 31) + lever(177, 172, 120) + circ(177, 487, 24) + circ(177, 487, 11)],
  'st-m5': [445, () => knob(205, 186, 90, 40) + rect(366, 62, 798, 222, 6) + rect(384, 78, 762, 190, 2, 'f') + line(410, 112, 1120, 112) + times(24, i => line(410 + i * 30.87, 98, 410 + i * 30.87, i % 4 ? 107 : 112, 'f'))
    + line(520, 180, 900, 180, 'd') + line(520, 214, 760, 214, 'd') + meter(1186, 118, 286, 166) + knob(1630, 186, 90, 40)
    + times(6, i => rect(368 + i * 76, 315, 66, 38, 4)) + rect(866, 315, 80, 38, 4) + rect(955, 315, 104, 38, 4) + rect(1068, 315, 80, 38, 4) + times(3, i => rect(1197 + i * 97, 315, 86, 38, 4)) + rect(95, 312, 70, 38, 4) + times(3, i => circ(1197 + i * 112, 78, 9, 'f'))],
  'ge-m5': [540, () => rect(124, 94, 464, 184, 6) + times(14, i => rect(150 + i * 30, 252 - (34 + 96 * Math.abs(Math.sin(i * 1.13 + .5))), 18, 34 + 96 * Math.abs(Math.sin(i * 1.13 + .5)), 0, 'f'))
    + rect(640, 88, 702, 356, 6) + line(664, 266, 1318, 266, 'c') + times(10, i => { const x = 706 + i * 63, y = 252 - Math.round(70 * Math.sin(i * .78 + .4)); return line(x, 122, x, 410) + rect(x - 21, y, 42, 26, 3, 'h'); })
    + knob(1458, 165, 50) + knob(1632, 165, 50) + times(4, i => lever(1404 + i * 88, 330, 104, i !== 3)) + times(4, i => rect(230 + i * 98, 366, 86, 50, 4)) + lever(166, 332, 104)],
  'ta-m5': [871, () => meter(190, 130, 530, 345) + meter(776, 130, 530, 345) + knob(1540, 312, 112, 80) + times(11, i => { const a = (-130 + i * 26) * Math.PI / 180, s = Math.sin(a), c = -Math.cos(a); return line(two(1540 + s * 130), two(312 + c * 130), two(1540 + s * 146), two(312 + c * 146)); })
    + circ(205, 640, 33) + times(4, i => rect(325 + i * 105, 600, 84, 84, 6)) + times(4, i => circ(367 + i * 105, 566, 8, 'f')) + knob(865, 635, 50, 0) + knob(1042, 635, 50, 0) + knob(1217, 635, 50, 0) + circ(1360, 635, 25) + circ(1452, 635, 25) + knob(1600, 635, 47, -40)
    + line(120, 744, 1716, 744, 'c')],
  'tc-m5': [660, () => rect(255, 85, 642, 448, 8) + rect(294, 116, 564, 386, 4) + rect(326, 148, 500, 322, 12, 'h') + rect(350, 170, 452, 62, 3) + line(372, 212, 640, 212, 'd') + rect(384, 252, 384, 116, 10)
    + circ(478, 310, 44) + circ(684, 310, 44) + times(6, i => { const a = i * Math.PI / 3; return line(two(478 + Math.cos(a) * 18), two(310 + Math.sin(a) * 18), two(478 + Math.cos(a) * 32), two(310 + Math.sin(a) * 32)) + line(two(684 + Math.cos(a) * 18), two(310 + Math.sin(a) * 18), two(684 + Math.cos(a) * 32), two(310 + Math.sin(a) * 32)); })
    + path('M404 470L430 404H722L748 470') + rect(945, 100, 502, 140, 5) + line(975, 178, 1410, 178, 'd') + line(975, 202, 1410, 202, 'd') + rect(1510, 112, 126, 58, 3) + line(1552, 112, 1552, 170) + line(1594, 112, 1594, 170) + rect(1658, 112, 52, 56, 4)
    + rect(945, 292, 772, 44, 3) + times(6, i => rect(947 + i * 128.5, 352, 120, 56, 4)) + times(5, i => rect(947 + i * 102, 450, 92, 84, 5)) + path('M1006 478L980 492L1006 506ZM1082 478L1110 492L1082 506Z') + knob(1618, 498, 50, 60) + lever(170, 165, 104) + lever(170, 382, 104, false)],
  'sl-m5': [424, () => rect(392, 52, 940, 12, 2) + rect(372, 64, 980, 56, 4, 'h') + times(48, i => line(384 + i * 20.4, 96, 384 + i * 20.4, 112, 'f')) + line(862, 0, 862, 420, 'c') + rect(853, 34, 18, 18)
    + rect(196, 44, 116, 80, 5) + times(5, i => line(212 + i * 21, 52, 212 + i * 21, 114, 'f')) + rect(1404, 82, 176, 42, 4) + rect(1440, 26, 90, 56, 6) + circ(1485, 52, 17) + rect(1586, 34, 78, 40, 8) + line(1530, 54, 1586, 54) + path('M1440 46C1380 38 1330 32 1282 38') + rect(1218, 30, 66, 24, 3) + line(1236, 54, 1236, 62)
    + rect(1060, 164, 544, 134, 5) + rect(1078, 180, 508, 102, 2, 'f') + times(4, i => rect(1062 + i * 138, 318, 126, 48, 4)) + rect(312, 226, 148, 104, 5) + rect(512, 252, 108, 58, 4) + rect(638, 252, 108, 58, 4) + lever(176, 196, 118)],
};
const BODY = { 'sl-m5': h => `<g transform="translate(0 126)">${chassis(h - 126)}</g>` }; // the deck of the SL-M5 starts under its platter

export const NAMES = { 'sl-m5': 'Record Player', 'tc-m5': 'Cassette', 'ta-m5': 'Amp', 'ge-m5': 'Equalizer', 'st-m5': 'Radio', 'vt-m5': 'TV' };
const NOTES = { 'sl-m5': 'DIRECT DRIVE TURNTABLE', 'tc-m5': 'STEREO CASSETTE DECK', 'ta-m5': 'INTEGRATED AMPLIFIER', 'ge-m5': 'GRAPHIC EQUALIZER', 'st-m5': 'WORLD RADIO RECEIVER', 'vt-m5': 'AUDIOSCOPE TV TUNER' };
export const IDS = Object.keys(NAMES); // top to bottom, as stacked
export const BOX = {};                 // each unit's rectangle on the sheet
{
  let y = STACK_BOTTOM;
  for (const id of [...IDS].reverse()) { const h = ART[id][0] * K; y -= h; BOX[id] = { x: two(STACK_X), y: two(y), w: two(1836 * K), h: two(h) }; }
}
export const unitArt = id => { const [h, draw] = ART[id], b = BOX[id]; return `<g class="art" transform="translate(${b.x} ${b.y}) scale(${K})">${(BODY[id] || chassis)(h)}${draw()}</g>`; };
export const BOM = { x: 30, y: 338, w: 272, row: 20 };

/* ---------- lettering ---------- */
const esc = s => s.replace(/&/g, '&amp;');
export const text = (x, y, s, size, o = {}) => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${o.a || 'start'}" letter-spacing="${o.ls ?? .6}"${o.w ? ` font-weight="${o.w}"` : ''}${o.c ? ` class="${o.c}"` : ''}${o.id ? ` data-t="${o.id}"` : ''}>${esc(s)}</text>`;
export const gear = (teeth, r, tooth = 3.4, hub = 4) => { // drafted spur gear, centred on 0,0
  let d = '';
  for (let i = 0; i < teeth; i++) for (const [f, R] of [[-.5, r], [-.2, r], [-.12, r + tooth], [.12, r + tooth], [.2, r]]) { const a = (i + f) * 2 * Math.PI / teeth; d += (d ? 'L' : 'M') + two(Math.sin(a) * R) + ' ' + two(-Math.cos(a) * R); }
  return path(d + 'Z') + circ(0, 0, two(r * .74), 'f') + circ(0, 0, hub) + times(5, i => { const a = i * 2 * Math.PI / 5; return circ(two(Math.sin(a) * r * .48), two(-Math.cos(a) * r * .48), two(r * .15), 'f'); });
};

/* ---------- everything on the print that never moves ---------- */
const arrow = (x, y, a) => `<path class="a" transform="translate(${x} ${y}) rotate(${a})" d="M0 0L-7 -2.1V2.1Z"/>`;
function border() {
  const { w, h } = SHEET, cols = 8, rows = 4;
  return rect(7, 7, w - 14, h - 14, 0, 'f') + rect(18, 18, w - 36, h - 36, 0, 'h')
    + times(cols, i => { const x = 18 + (i + .5) * (w - 36) / cols; return (i ? line(two(18 + i * (w - 36) / cols), 7, two(18 + i * (w - 36) / cols), 18, 'f') + line(two(18 + i * (w - 36) / cols), h - 18, two(18 + i * (w - 36) / cols), h - 7, 'f') : '') + text(two(x), 15.4, String(i + 1), 7, { a: 'middle', c: 'dim' }) + text(two(x), h - 9.6, String(i + 1), 7, { a: 'middle', c: 'dim' }); })
    + times(rows, i => { const y = 18 + (i + .5) * (h - 36) / rows, s = 'ABCD'[i]; return (i ? line(7, two(18 + i * (h - 36) / rows), 18, two(18 + i * (h - 36) / rows), 'f') + line(w - 18, two(18 + i * (h - 36) / rows), w - 7, two(18 + i * (h - 36) / rows), 'f') : '') + text(12.5, two(y + 2.5), s, 7, { a: 'middle', c: 'dim' }) + text(w - 12.5, two(y + 2.5), s, 7, { a: 'middle', c: 'dim' }); });
}
function dial() {
  const { cx, cy, r } = DIAL;
  return circ(cx, cy, r + 13) + circ(cx, cy, r + 8, 'f') + circ(cx, cy, r, 'h')
    + times(60, i => { const a = i * Math.PI / 30, s = Math.sin(a), c = -Math.cos(a), L = i % 5 ? 5 : 11; return line(two(cx + s * r), two(cy + c * r), two(cx + s * (r - L)), two(cy + c * (r - L)), i % 5 ? 'f' : 'h'); })
    + times(12, i => { const a = i * Math.PI / 6, R = r - 23; return text(two(cx + Math.sin(a) * R), two(cy - Math.cos(a) * R + 4.6), String(i || 12), 13, { a: 'middle', ls: 0, w: 600 }); })
    + times(4, i => { const a = Math.PI / 4 + i * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); return circ(two(cx + s * (r + 10.5)), two(cy + c * (r + 10.5)), 1.6, 'f'); })
    + line(cx - r - 24, cy, cx + r + 24, cy, 'c') + line(cx, cy - r - 24, cx, cy + r + 24, 'c')
    + text(30, 38, 'FIG. 1', 11, { w: 600 }) + text(30, 50, 'CHRONOMETER', 8, { c: 'dim' }) + text(302, 38, 'LOS ANGELES', 8, { a: 'end', c: 'dim' }) + text(302, 49, 'PACIFIC TIME', 8, { a: 'end', c: 'dim' });
}
function elevation() {
  const top = BOX['sl-m5'], x0 = top.x, x1 = x0 + top.w, y0 = top.y, y1 = STACK_BOTTOM, dx = x1 + 20;
  return IDS.map(unitArt).join('')
    + text(338, 38, 'FIG. 2', 11, { w: 600 })
    + line(x0 - 16, y1, x1 + 24, y1, 'h') + times(22, i => line(two(x0 - 12 + i * 11.4), y1 + 1, two(x0 - 17 + i * 11.4), y1 + 7, 'f'))
    + line(x1 + 4, y0, dx + 6, y0, 'f') + line(dx, y0 + 1, dx, y1 - 1) + arrow(dx, y0, -90) + arrow(dx, y1, 90)
    + `<g transform="translate(${two(dx + 11)} ${two((y0 + y1) / 2)}) rotate(-90)">${text(0, 0, '851 mm', 9, { a: 'middle' })}</g>`
    + IDS.map((id, i) => { const b = BOX[id], y = two(b.y + b.h / 2 + (id === 'sl-m5' ? 6 : 0)), bx = 345; return circ(bx, y, 7.6) + text(bx, two(y + 3.2), String(i + 1), 9, { a: 'middle', ls: 0, w: 600 }) + line(bx + 7.6, y, two(b.x + 3), y, 'f') + circ(two(b.x + 3), y, 1.5, 'a'); }).join('');
}
function schedule() {
  const { x, y, w, row } = BOM;
  return text(x, y - 21, 'SCHEDULE OF UNITS', 10, { w: 600 }) + rect(x, y - 14, w, 14 + row * 6, 0, 'h') + line(x, y, x + w, y) + line(x + 24, y - 14, x + 24, y + row * 6, 'f') + line(x + 76, y - 14, x + 76, y + row * 6, 'f')
    + text(x + 12, y - 4, 'NO', 7, { a: 'middle', c: 'dim' }) + text(x + 31, y - 4, 'MODEL', 7, { c: 'dim' }) + text(x + 83, y - 4, 'DESCRIPTION', 7, { c: 'dim' })
    + IDS.map((id, i) => (i ? line(x, y + i * row, x + w, y + i * row, 'f') : '') + text(x + 12, y + i * row + 13.5, String(i + 1), 9, { a: 'middle', ls: 0 }) + text(x + 31, y + i * row + 13.5, id.toUpperCase(), 9.5, { w: 600 }) + text(x + 83, y + i * row + 13.5, NOTES[id], 9)).join('');
}
function atmosphere() {
  const { x, y, w, h } = WX;
  return text(x, 38, 'FIG. 3', 11, { w: 600 }) + text(x + 46, 38, 'ATMOSPHERE', 8, { c: 'dim' }) + text(x + w, 38, "34°03'N 118°15'W", 8, { a: 'end', c: 'dim' })
    + rect(x, y, w, h, 0, 'h') + rect(x, y + h, w, 62, 0, 'h') + line(x + 112, y + h, x + 112, y + h + 62, 'f') + line(x + 112, y + h + 34, x + w, y + h + 34, 'f')
    + times(29, i => line(x + 120 + i * 5.6, y + h + 50, x + 120 + i * 5.6, y + h + (i % 4 ? 54 : 58), i % 4 ? 'f' : '')) + line(x + 120, y + h + 50, x + 276.8, y + h + 50);
}
function titleBlock() {
  const x = 628, y = 372, w = 286, h = 86;
  return text(x, 278, 'NOTES', 10, { w: 600 }) + ['1. SELECT ANY UNIT IN FIG. 2 TO PLACE IT ON THE SHELF.', '2. UNITS ARRIVE POWERED OFF.', '3. RECORD PLAYER ALWAYS SITS ON TOP.', '4. IF IN DOUBT, CHECK THE HARDWARE BELOW THE FRAME.'].map((s, i) => text(x, 295 + i * 14, s, 8.2, { ls: .25 })).join('')
    + rect(x, y, w, h, 0, 'h') + line(x, y + 50, x + w, y + 50) + line(x + 172, y, x + 172, y + 50, 'f') + times(3, i => line(x + [0, 78, 150][i] + (i ? 0 : 226), y + 50, x + [0, 78, 150][i] + (i ? 0 : 226), y + h, 'f'))
    + `<text x="${x + 12}" y="${y + 24}" class="brand" font-size="18" font-weight="860" letter-spacing="1.2">KARPAGE<tspan dx="6" font-size="12.5" font-weight="350" letter-spacing="1.8">LABS</tspan></text>` + text(x + 12, y + 40, 'HI-FI STACK, GENERAL ARRANGEMENT', 7.4, { ls: .1 })
    + text(x + 182, y + 14, 'DRAWING NO.', 7, { c: 'dim' }) + text(x + 182, y + 32, 'KP-STK-M5', 13, { w: 600, ls: .4 })
    + [['SCALE', 'NTS', 8], ['SHEET', '1 OF 1', 86], ['CHECKED', 'K. PAGE', 158], ['REV', 'E', 236]].map(([k, v, o]) => text(x + o, y + 62, k, 6.6, { c: 'dim' }) + text(x + o, y + 77, v, 10.5, { w: 600, ls: .2 })).join('');
}
export const sheetSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" class="kp-draft" viewBox="0 0 ${SHEET.w} ${SHEET.h}">${border()}${dial()}${elevation()}${schedule()}${atmosphere()}${titleBlock()}</svg>`;

/* pen weights are shared by the baked print and the live layer; unit art is drawn at 1 / K */
export const PENS = `.kp-draft{fill:none;stroke:currentColor;stroke-width:.95;stroke-linejoin:round;font-family:Plex,monospace}
.kp-draft .f{stroke-width:.55;opacity:.72}.kp-draft .h{stroke-width:1.35}.kp-draft .c{stroke-width:.5;stroke-dasharray:9 2.5 2 2.5;opacity:.6}.kp-draft .d{stroke-dasharray:3 2}
.kp-draft .art *{vector-effect:non-scaling-stroke}.kp-draft .art .c{stroke-dasharray:6 2 1.5 2}
.kp-draft text{fill:currentColor;stroke:none}.kp-draft .a{fill:currentColor;stroke:none}.kp-draft .dim{opacity:.72}
.kp-draft .brand{font-family:Archivo,sans-serif;font-stretch:114%}`;
