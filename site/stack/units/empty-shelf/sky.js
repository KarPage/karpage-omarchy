// FIG. 3, the live atmosphere panel: a pen-and-ink sky on a canvas that moves with the actual conditions.
// draw(ctx, state) paints one frame in panel units (WX.w x WX.h). The sun and moon ride their real arc for the site.
import { WX, PLACE } from './drawing.js';

const { w: W, h: H } = WX, GROUND = 118, TAU = Math.PI * 2, rad = Math.PI / 180;
const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/* ---------- time at the site ---------- */
const zoned = new Intl.DateTimeFormat('en-US', { timeZone: PLACE.tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: 'numeric', minute: 'numeric', second: 'numeric' });
export function siteTime(now = new Date()) {
  const p = Object.fromEntries(zoned.formatToParts(now).map(x => [x.type, x.value]));
  return { y: +p.year, mo: +p.month, d: +p.day, wd: p.weekday, h: +p.hour, m: +p.minute, s: +p.second };
}
export function sunTimes(now = new Date()) { // sunrise and sunset in site hours, to about a minute
  const t = siteTime(now), midnight = Date.UTC(t.y, t.mo - 1, t.d), day = (midnight - Date.UTC(t.y, 0, 0)) / 864e5;
  const b = TAU * (day - 81) / 364, eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const dec = 23.44 * rad * Math.sin(TAU * (day - 81) / 365.25), lat = PLACE.lat * rad;
  const half = Math.acos((Math.sin(-.833 * rad) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec))) / rad / 15;
  const offset = Math.round((Date.UTC(t.y, t.mo - 1, t.d, t.h, t.m, t.s) - now) / 9e5) / 4;
  const noon = 12 - PLACE.lon / 15 + offset - eot / 60;
  return { rise: noon - half, set: noon + half, hour: t.h + t.m / 60 + t.s / 3600 };
}
export const hhmm = h => { const m = Math.round(h * 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

/* ---------- pens ---------- */
let c;
const pen = (w, a) => { c.lineWidth = w; c.globalAlpha = a; };
const poly = pts => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const ring = (x, y, r, a0 = 0, a1 = TAU) => { c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); };
const label = (s, x, y, size, align = 'left', a = .8) => { c.globalAlpha = a; c.font = `${size}px Plex, monospace`; c.textAlign = align; c.fillText(s, x, y); };

const ARC = { x0: 26, x1: W - 26, y: GROUND, r: 92 };
const onArc = f => { const a = Math.PI * (1 - f), cx = (ARC.x0 + ARC.x1) / 2; return [cx + Math.cos(a) * (ARC.x1 - ARC.x0) / 2, ARC.y - Math.sin(a) * ARC.r]; };

function construction(sun, night) {
  pen(.5, .32); c.setLineDash([5, 2.5, 1.2, 2.5]);
  c.beginPath(); c.ellipse((ARC.x0 + ARC.x1) / 2, ARC.y, (ARC.x1 - ARC.x0) / 2, ARC.r, 0, Math.PI, TAU); c.stroke();
  poly([[W / 2, 10], [W / 2, GROUND]]);
  c.setLineDash([]);
  for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12, X = (ARC.x1 - ARC.x0) / 2, k = i % 3 ? 3 : 6; pen(.5, .45); poly([[W / 2 + Math.cos(a) * X, ARC.y - Math.sin(a) * ARC.r], [W / 2 + Math.cos(a) * (X + k), ARC.y - Math.sin(a) * (ARC.r + k)]]); }
  const [l, r] = night ? [sun.set, sun.rise] : [sun.rise, sun.set];
  label(hhmm(l), 5, H - 5, 7); label(hhmm(r), W - 5, H - 5, 7, 'right');
  label(night ? 'SUNSET' : 'SUNRISE', 5, H - 13, 5.6, 'left', .6); label(night ? 'SUNRISE' : 'SUNSET', W - 5, H - 13, 5.6, 'right', .6);
}

function theSun(x, y, t, veil) {
  pen(1.2, .95 * veil); ring(x, y, 10.5);
  pen(.55, .7 * veil); ring(x, y, 7.6);
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24 + t * .09, long = i % 2 ? 4 : 8 + 1.8 * Math.sin(t * 1.7 + i);
    pen(i % 2 ? .55 : .9, (i % 2 ? .6 : .9) * veil);
    poly([[x + Math.cos(a) * 14, y + Math.sin(a) * 14], [x + Math.cos(a) * (14 + long), y + Math.sin(a) * (14 + long)]]);
  }
  pen(.5, .55 * veil); poly([[x - 5, y], [x + 5, y]]); poly([[x, y - 5], [x, y + 5]]);
}
function theMoon(x, y, t, veil, now) {
  const age = ((now / 864e5 - 10962.76) / 29.530588) % 1, lit = Math.cos(age * TAU), r = 11, side = age < .5 ? 1 : -1;
  pen(.55, .5 * veil); ring(x, y, r);
  c.save(); c.beginPath(); // the lit limb, then the terminator
  c.arc(x, y, r, -Math.PI / 2, Math.PI / 2, side < 0);
  c.ellipse(x, y, Math.abs(lit) * r, r, 0, Math.PI / 2, -Math.PI / 2, (lit > 0) === (side > 0));
  c.closePath(); pen(1.1, .95 * veil); c.stroke(); c.globalAlpha = .16 * veil; c.fill(); c.clip();
  pen(.45, .6 * veil); for (let i = -r; i < r; i += 2.6) poly([[x + i - 6, y + r], [x + i + 8, y - r]]);
  c.restore();
  pen(.5, (.25 + .12 * Math.sin(t * .8)) * veil); c.setLineDash([1.5, 3]); ring(x, y, r + 5); ring(x, y, r + 9); c.setLineDash([]);
}
function stars(t, veil) {
  for (let i = 0; i < 26; i++) {
    const x = 10 + hash(i) * (W - 20), y = 8 + hash(i + 50) * 78, tw = .5 + .5 * Math.sin(t * (1 + hash(i + 9)) + i * 2), s = .8 + hash(i + 20) * 1.8 * tw;
    pen(.6, (.25 + .6 * tw) * veil); poly([[x - s, y], [x + s, y]]); poly([[x, y - s], [x, y + s]]);
  }
}
function hills(t, wind) {
  pen(1.1, .9); poly([[0, GROUND], [W, GROUND]]);
  const ridge = (f, w, a) => { pen(w, a); const p = []; for (let x = 0; x <= W; x += 4) p.push([x, f(x)]); poly(p); return p; };
  const far = ridge(x => GROUND - 9 - 7 * Math.sin(x * .021 + .6) - 4 * Math.sin(x * .053 + 2), .7, .6);
  pen(.4, .28); for (let i = 0; i < far.length - 1; i++) { const [x, y] = far[i]; poly([[x, y + 2], [Math.max(0, x - (GROUND - y) * .5), GROUND]]); }
  pen(.45, .4); for (let i = 0; i < 40; i++) poly([[i * 7.4 + 3, GROUND + 1], [i * 7.4 - 1, GROUND + 5]]);
  for (const [x, h, k] of [[58, 40, 1], [70, 29, .8], [212, 34, .9]]) palm(x, h, k, t, wind);
}
function palm(x, h, k, t, wind) {
  const lean = (Math.sin(t * .9 + x) * .5 + .5) * wind * 5 + 2, tx = x + lean, ty = GROUND - h;
  pen(.9, .9); c.beginPath(); c.moveTo(x - .9, GROUND); c.quadraticCurveTo(x - .6, GROUND - h * .5, tx, ty); c.moveTo(x + 1.1, GROUND); c.quadraticCurveTo(x + 1, GROUND - h * .5, tx, ty); c.stroke();
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * .42, sway = Math.sin(t * 1.6 + i * .7 + x) * 1.3 * (.4 + wind), L = 13 * k;
    const ex = tx + Math.cos(a) * L + wind * 3 + sway, ey = ty + Math.sin(a) * L * .55 + 6.5 * k * Math.abs(Math.cos(a)) + sway * .3;
    pen(.75, .85); c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(a) * L * .55, ty + Math.sin(a) * L * .85 - 1, ex, ey); c.stroke();
  }
}
function cloud(x, y, s, dark) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath(); c.moveTo(-19, 8.5); c.arc(-19, 0, 8.5, Math.PI / 2, Math.PI * 1.36);
  c.arc(-8, -7, 10.5, Math.PI * 1.04, Math.PI * 1.62); c.arc(6, -9, 11.5, Math.PI * 1.2, Math.PI * 1.84); c.arc(18, -1, 9.5, Math.PI * 1.55, Math.PI / 2);
  c.closePath();
  c.globalCompositeOperation = 'destination-out'; c.globalAlpha = .86; c.fill(); // clouds hide what is behind them, like paper left blank
  c.globalCompositeOperation = 'source-over'; pen(1.05 / s, .92); c.stroke(); c.clip();
  pen(.45 / s, dark ? .62 : .34); for (let i = -40; i < 40; i += dark ? 2.6 : 4.4) poly([[i - 8, 10], [i + (dark ? 14 : 5), dark ? -20 : -3]]);
  c.restore();
  c.save(); pen(.4, .3); c.setLineDash([4, 2, 1, 2]); poly([[x - 34 * s, y + 8.5 * s], [x + 36 * s, y + 8.5 * s]]); c.restore();
}
function clouds(n, t, speed, dark, y0) {
  for (let i = 0; i < n; i++) {
    const s = .8 + hash(i + 3) * .55, span = W + 110, x = ((hash(i + 7) * .5 + i / n) * span + t * speed * (.7 + s * .4)) % span - 55;
    cloud(x, y0 + hash(i + 31) * 20 + Math.sin(t * .4 + i) * 1.2, s, dark);
  }
}
function rain(t, heavy) {
  const n = heavy ? 80 : 46;
  for (let i = 0; i < n; i++) {
    const v = 95 + hash(i + 40) * 60, top = 34, fall = GROUND + 4 - top, p = (hash(i) * fall + t * v) % (fall + 14), x = hash(i + 80) * (W + 20) - p * .16, L = heavy ? 10 : 7;
    if (p < fall) { pen(.75, .45 + hash(i + 5) * .45); poly([[x, top + p], [x + L * .17, top + p - L]]); }
    else { pen(.55, .7 * (1 - (p - fall) / 14)); c.beginPath(); c.ellipse(x, GROUND + 4, (p - fall) * .5 + .5, ((p - fall) * .5 + .5) * .3, 0, 0, TAU); c.stroke(); }
  }
}
function snow(t) {
  for (let i = 0; i < 44; i++) {
    const v = 11 + hash(i + 40) * 10, fall = GROUND - 26, p = (hash(i) * fall + t * v) % fall, x = hash(i + 80) * W + Math.sin(t * .8 + i * 2) * 7, r = 1.3 + hash(i + 12) * 1.9, a0 = t * .5 + i;
    pen(.6, .85 * Math.min(1, p / 10));
    for (let k = 0; k < 3; k++) { const a = a0 + k * Math.PI / 3; poly([[x - Math.cos(a) * r, 26 + p - Math.sin(a) * r], [x + Math.cos(a) * r, 26 + p + Math.sin(a) * r]]); }
  }
}
function fog(t) {
  for (let i = 0; i < 10; i++) {
    const y = 48 + i * 7.6, off = t * (3 + hash(i) * 4) * (i % 2 ? 1 : -1);
    pen(.95, .3 + .4 * hash(i + 4)); c.setLineDash([26 + hash(i) * 40, 9 + hash(i + 2) * 14]); c.lineDashOffset = off;
    const p = []; for (let x = 0; x <= W; x += 6) p.push([x, y + Math.sin(x * .035 + t * .35 + i * 1.7) * 2.6]); poly(p);
  }
  c.setLineDash([]); c.lineDashOffset = 0;
}
function lightning(t) {
  const cycle = Math.floor(t / 4.2), p = t % 4.2, on = p < .13 || (p > .2 && p < .42);
  if (!on) return;
  let x = 70 + hash(cycle + 3) * 140, y = 40; const pts = [[x, y]];
  for (let i = 0; i < 7; i++) { x += (hash(cycle * 7 + i) - .5) * 20; y += 11; pts.push([x, y]); }
  pen(1.7, 1); poly(pts); pen(.6, .8); poly([pts[3], [pts[3][0] + 12, pts[3][1] + 9], [pts[3][0] + 10, pts[3][1] + 19]]);
}

export function draw(ctx, { kind, code, t, now, color }) {
  c = ctx;
  c.clearRect(0, 0, W, H); c.strokeStyle = c.fillStyle = color; c.lineCap = c.lineJoin = 'round';
  const sun = sunTimes(new Date(now)), day = sun.hour > sun.rise && sun.hour < sun.set;
  const f = day ? (sun.hour - sun.rise) / (sun.set - sun.rise) : ((sun.hour - sun.set + 24) % 24) / (24 - sun.set + sun.rise);
  const [x, y] = onArc(f), veil = { clear: 1, part: 1, cloud: .4, fog: .4, rain: .3, snow: .35, storm: .2 }[kind] ?? .85;
  construction(sun, !day);
  if (!day) stars(t, kind === 'clear' || kind === 'part' || !kind ? 1 : .25);
  c.save(); c.beginPath(); c.rect(0, 0, W, GROUND); c.clip();
  if (day) theSun(x, y, t, veil); else theMoon(x, y, t, veil, now);
  c.restore();
  const wind = { storm: 1, rain: .6, snow: .35, cloud: .4 }[kind] ?? .22;
  if (kind === 'part') clouds(3, t, 4, false, 40);
  if (kind === 'cloud') clouds(6, t, 3.4, false, 32);
  hills(t, wind);
  if (kind === 'fog') fog(t);
  if (kind === 'rain') { rain(t, code === 65 || code === 82); clouds(6, t, 5, true, 26); }
  if (kind === 'snow') { snow(t); clouds(6, t, 3, false, 24); }
  if (kind === 'storm') { lightning(t); rain(t, true); clouds(7, t, 8, true, 24); }
  c.globalAlpha = 1;
}
