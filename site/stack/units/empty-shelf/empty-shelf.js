// The empty shelf: when every unit is off the credenza, a framed KarPage Labs drawing hangs on the wall behind it.
// The print is a render; the hands, the sky and the hover ink are live. Any unit clicked in FIG. 2 goes on the shelf
// through the same path as the side menu. The brass screw under the frame looks after the mini radio.
// Nothing here exists while a unit is on the shelf: no elements, no timers, no requests.
import { SHEET, DIAL, WX, PLACE, NAMES, IDS, BOX, BOM, unitArt, text, gear } from './drawing.js';
import { draw as drawSky, siteTime } from './sky.js';
import { createMiniRadio } from './mini-radio.js';
import { wxKind, wxGet, wxNeed, WX_TEXT } from '../radio/kp/js/wx.js';
import { plateUrl } from '../../plates.js';

const BASE = new URL('.', import.meta.url).href;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const pic = (cls, src) => { const i = new Image(); i.className = cls; i.alt = ''; i.draggable = false; i.src = plateUrl(BASE + 'plate/' + src); return i; };
const svg = (cls, body, box = `0 0 ${SHEET.w} ${SHEET.h}`) => `<svg class="kp-draft ${cls}" viewBox="${box}" aria-hidden="true">${body}</svg>`;
const put = (e, x, y, w, h) => { Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); return e; };
const two = n => +n.toFixed(2);

/* ---------- FIG. 1: the clock ---------- */
const TRAIN = [{ n: 30, r: 24, x: 0, y: 0 }, { n: 16, r: 12.8, at: 140, on: 0 }, { n: 22, r: 17.6, at: 229, on: 0 }]; // clockwise bearings from twelve
for (const g of TRAIN) {
  g.pitch = 360 / g.n;
  if (g.on === undefined) { g.phase = 0; g.ratio = 1; continue; }
  const p = TRAIN[g.on], d = p.r + g.r + 3.6, frac = v => v - Math.floor(v);
  g.x = p.x + Math.sin(g.at * Math.PI / 180) * d; g.y = p.y - Math.cos(g.at * Math.PI / 180) * d;
  g.phase = g.pitch * (frac((g.at + 180) / g.pitch) + frac(g.at / p.pitch) + .5); // a tooth of one sits in a gap of the other
  g.ratio = -p.n / g.n;
}
const HANDS = {
  h: '<path d="M0 13V-6"/><path class="h" d="M-3.6 0L-4.6 -34L0 -50L4.6 -34L3.6 0A3.6 3.6 0 0 1 -3.6 0Z"/><path class="f" d="M0 -4V-46"/>',
  m: '<path d="M0 16V-6"/><path class="h" d="M-2.8 0L-3.4 -60L0 -79L3.4 -60L2.8 0A2.8 2.8 0 0 1 -2.8 0Z"/><path class="f" d="M0 -4V-75"/>',
  s: '<path d="M0 24V-94"/><circle cy="17" r="4.4"/><circle class="a" r="2.2"/><path class="a" d="M0 -100L-2.2 -92H2.2Z"/>',
};
const clockSvg = () => `<g transform="translate(${DIAL.cx} ${DIAL.cy})">${TRAIN.map((g, i) => `<g transform="translate(${two(g.x)} ${two(g.y)})"><g class="turn gear" data-g="${i}">${gear(g.n, g.r, 3.4, 3.4)}</g></g>`).join('')}
  <path class="f" data-arc/><text data-deg font-size="7.6" text-anchor="middle"></text>
  <g class="turn" data-hand="h">${HANDS.h}</g><g class="turn" data-hand="m">${HANDS.m}</g><g class="turn" data-hand="s">${HANDS.s}</g></g>`
  + text(30, 297, ' ', 12, { w: 600, id: 'time' }) + text(302, 297, ' ', 8, { a: 'end', id: 'date' });

function makeClock(root) {
  const q = s => root.querySelector(s), hand = k => q(`[data-hand=${k}]`), gears = [...root.querySelectorAll('.gear')];
  const parts = { h: hand('h'), m: hand('m'), s: hand('s') }, arc = q('[data-arc]'), deg = q('[data-deg]'), time = q('[data-t=time]'), date = q('[data-t=date]');
  const spin = (e, a) => { e.style.transform = `rotate(${two(a)}deg)`; };
  let turns = null;
  return now => {
    const t = siteTime(now), secs = t.h * 3600 + t.m * 60 + t.s;
    // angles only ever grow, so sixty steps round to twelve like a real movement instead of spinning back
    if (turns === null || Math.abs(secs - (turns % 86400)) > 2) turns = secs; else turns += secs - (turns % 86400);
    const h = turns / 120, m = turns / 10;
    spin(parts.h, h); spin(parts.m, m); spin(parts.s, turns * 6);
    gears.forEach((g, i) => spin(g, TRAIN[i].phase + TRAIN[i].ratio * (turns % 5400) * 12));
    let a0 = h % 360, sweep = ((m - h) % 360 + 360) % 360; if (sweep > 180) { a0 += sweep; sweep = 360 - sweep; }
    const at = (a, r) => { const k = a * Math.PI / 180; return two(Math.sin(k) * r) + ' ' + two(-Math.cos(k) * r); };
    arc.setAttribute('d', `M${at(a0, 62)}A62 62 0 0 1 ${at(a0 + sweep, 62)}`);
    const [x, y] = at(a0 + sweep / 2, 68).split(' '); deg.setAttribute('x', x); deg.setAttribute('y', +y + 2.6);
    deg.textContent = sweep > 26 ? Math.round(sweep) + '°' : '';
    time.textContent = `${t.h % 12 || 12}:${String(t.m).padStart(2, '0')}:${String(t.s).padStart(2, '0')} ${t.h < 12 ? 'AM' : 'PM'}`;
    date.textContent = `${t.wd.toUpperCase()} ${t.d} ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][t.mo - 1]} ${t.y}`;
  };
}

/* ---------- FIG. 3: the weather, from the reading the console already uses ---------- */
const FRESH = 15 * 60e3, SHARED = 'karpage_vtm5_wx'; // the console's own cached reading
const cached = () => { try { const w = JSON.parse(localStorage.getItem(SHARED)); return typeof w?.f === 'number' ? w : null; } catch { return null; } };
async function readWeather(signal) {
  const have = cached();
  if (have && Date.now() - have.at < FRESH) return have;
  try {
    const { current: c } = await (await fetch('/api/weather', { signal })).json();
    if (typeof c?.temperature_2m === 'number') return { f: c.temperature_2m, code: c.weather_code, at: Date.now() };
  } catch { /* fall through to the radio's reading */ }
  const seen = () => { const w = wxGet(PLACE.lat, PLACE.lon); return w && { f: w.temp * 9 / 5 + 32, code: w.code, at: w.t }; };
  if (!seen()) { wxNeed(PLACE.lat, PLACE.lon); for (let i = 0; i < 12 && !seen() && !signal.aborted; i++) await new Promise(ok => setTimeout(ok, 500)); }
  const other = seen();
  return other || (have && Date.now() - have.at < 6 * 3600e3 ? have : null);
}
const SCALE = { lo: 30, hi: 100 }; // the 28 divisions printed under the condition, 2.5 degrees each
const gaugeSvg = () => {
  const { x, y, h } = WX, b = y + h;
  return text(x + 12, b + 34, '--°', 28, { w: 600, ls: -.6, id: 'f' }) + text(x + 13, b + 52, ' ', 9, { id: 'c' }) + text(x + 122, b + 15, ' ', 11, { w: 600, id: 'cond' }) + text(x + 122, b + 27, ' ', 7, { c: 'dim', id: 'seen' })
    + `<path class="a needle" data-needle d="M${x + 120} ${b + 49}L${x + 117} ${b + 41}H${x + 123}Z"/>`;
};
function makeWeather(root, canvas, tone) {
  const t = Object.fromEntries([...root.querySelectorAll('[data-t]')].map(n => [n.dataset.t, n])), needle = root.querySelector('[data-needle]');
  const g = canvas.getContext('2d'), stop = new AbortController();
  canvas.width = WX.w * 2; canvas.height = WX.h * 2; g.scale(2, 2);
  let wx = null, raf = 0, last = 0, seen = true, timer = 0, dead = false;
  const paint = ms => drawSky(g, { kind: wx ? wxKind(wx.code) : '', code: wx?.code, t: still.matches ? 3 : ms / 1000, now: Date.now(), color: tone() });
  const loop = ms => { raf = requestAnimationFrame(loop); if (ms - last < 40) return; last = ms; paint(ms); };
  const run = () => { cancelAnimationFrame(raf); raf = 0; if (dead) return; if (seen && !still.matches) raf = requestAnimationFrame(loop); else paint(performance.now()); };
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
  eye.observe(canvas); still.addEventListener('change', run);
  function show() {
    root.classList.toggle('no-reading', !wx);
    t.f.textContent = wx ? Math.round(wx.f) + '°F' : '--°F';
    t.c.textContent = wx ? Math.round((wx.f - 32) * 5 / 9) + '°C' : '--°C';
    t.cond.textContent = wx ? (WX_TEXT[wx.code] || 'OBSERVED') : 'NO READING';
    const mins = wx ? Math.round((Date.now() - wx.at) / 60e3) : 0;
    t.seen.textContent = !wx ? 'INSTRUMENT WAITING FOR SIGNAL' : mins < 2 ? 'OBSERVED JUST NOW' : mins < 90 ? `OBSERVED ${mins} MIN AGO` : `LAST READING ${Math.round(mins / 60)} H AGO`;
    needle.style.transform = `translateX(${two(Math.max(0, Math.min(1, ((wx?.f ?? SCALE.lo) - SCALE.lo) / (SCALE.hi - SCALE.lo))) * 156.8)}px)`;
    if (!raf) paint(performance.now());
  }
  async function refresh() {
    clearTimeout(timer);
    const next = await readWeather(stop.signal);
    if (dead) return;
    wx = next; show();
    timer = setTimeout(refresh, wx && Date.now() - wx.at < FRESH ? FRESH : 5 * 60e3);
  }
  show(); run(); refresh();
  return { minute: show, repaint: () => { if (!raf) paint(performance.now()); }, stop() { dead = true; stop.abort(); cancelAnimationFrame(raf); clearTimeout(timer); eye.disconnect(); still.removeEventListener('change', run); } };
}

/* ---------- FIG. 2: the six units ---------- */
const add = id => window.KPStackSources?.addUnitWithOrderRule ? window.KPStackSources.addUnitWithOrderRule(id) : window.KPStack.toggleUnit(id);
function unitButton(id) {
  const b = BOX[id], hit = put(el('button', 'kpes-unit'), SHEET.x + b.x - 3, SHEET.y + b.y, b.w + 6, b.h);
  hit.type = 'button'; hit.dataset.place = id; hit.setAttribute('aria-label', `Add ${NAMES[id]} to the shelf`);
  hit.innerHTML = svg('kpes-hot', unitArt(id), `${b.x - 3} ${b.y} ${b.w + 6} ${b.h}`) + `<span class="kpes-tag" aria-hidden="true"><b>${NAMES[id]}</b><small>PLACE ON SHELF</small></span>`;
  hit.addEventListener('click', () => add(id));
  return hit;
}
const rowMark = (id, i) => `<g class="row" data-row="${id}"><rect class="a" x="${BOM.x}" y="${BOM.y + i * BOM.row}" width="${BOM.w}" height="${BOM.row}"/></g>`;

/* ---------- hang the frame, take it down ---------- */
let live = null, styled = null;
const styles = () => (styled ||= new Promise(ok => { const l = el('link'); l.rel = 'stylesheet'; l.href = BASE + 'empty-shelf.css'; l.onload = l.onerror = () => ok(); document.head.append(l); }));
const isEmpty = () => window.KPStack?.activeOrder?.length === 0;
function hang() {
  const root = el('section', 'kpes'); root.setAttribute('aria-label', 'KarPage Stack drawing: choose a unit for the empty shelf');
  const sheet = put(el('div', 'kpes-sheet', svg('kpes-live', IDS.map(rowMark).join('') + clockSvg() + gaugeSvg())), SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  const sky = put(el('canvas', 'kpes-sky'), WX.x, WX.y, WX.w, WX.h); sheet.append(sky);
  const screw = el('button', 'kpes-screw', '<i class="day"></i><i class="night"></i>'); screw.type = 'button';
  screw.setAttribute('aria-label', 'Brass screw under the frame'); screw.setAttribute('aria-expanded', 'false');
  root.append(pic('kpes-frame day', 'frame-day.webp'), pic('kpes-frame night', 'frame-night.webp'), sheet, ...IDS.map(unitButton), screw);
  [...document.querySelectorAll('#stage > .shelf-empty')].at(-1).after(root);

  const rows = Object.fromEntries([...sheet.querySelectorAll('[data-row]')].map(r => [r.dataset.row, r]));
  const point = e => { const id = e.target.closest?.('.kpes-unit')?.dataset.place; for (const k of IDS) rows[k].classList.toggle('is-lit', k === id); };
  for (const type of ['pointerover', 'focusin']) root.addEventListener(type, point);
  for (const type of ['pointerleave', 'focusout']) root.addEventListener(type, () => point({ target: root }));

  const clock = makeClock(sheet), tone = () => getComputedStyle(sheet).color, wx = makeWeather(sheet, sky, tone), radio = createMiniRadio(root, BASE);
  let tick = 0;
  const beat = () => { const now = new Date(); clock(now); radio.tick(now); if (now.getSeconds() === 0) wx.minute(); tick = setTimeout(beat, 1000 - Date.now() % 1000 + 4); };
  beat();
  const themed = new MutationObserver(() => { wx.repaint(); setTimeout(wx.repaint, 720); });
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-light'] });

  let turning = 0, frame = 0;
  const turn = to => { // the slot takes a quarter turn: five rendered frames, pressed in on the way
    clearInterval(turning); const go = () => { frame += Math.sign(to - frame); screw.style.setProperty('--f', frame); if (frame === to) clearInterval(turning); };
    if (still.matches) { frame = to; screw.style.setProperty('--f', to); } else { go(); turning = setInterval(go, 55); }
  };
  screw.addEventListener('click', () => { const out = radio.toggle(); screw.setAttribute('aria-expanded', String(out)); turn(out ? 4 : 0); });
  screw.addEventListener('pointerenter', radio.warm, { once: true });

  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-up')));
  return { root, stop() { clearTimeout(tick); clearInterval(turning); themed.disconnect(); wx.stop(); radio.stop(); } };
}
async function sync() {
  if (isEmpty() && !live) { await styles(); if (isEmpty() && !live) live = hang(); }
  else if (!isEmpty() && live) {
    const { root, stop } = live; live = null; stop();
    root.inert = true; root.classList.add('is-leaving');
    setTimeout(() => root.remove(), still.matches ? 0 : 420);
  }
}
addEventListener('stack:order', sync);
sync();
