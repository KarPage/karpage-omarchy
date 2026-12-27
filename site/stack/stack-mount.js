// KarPage Stack: mounts the decks above the VT-M5, one light, one scroll, one signal path.
// Radio and direct streams -> GE-M5 -> TA-M5 -> limiter -> speakers.
// YouTube players (VT-M5 stations, TC-M5 tapes) never expose samples: the TA-M5 drives their player volume instead.
import { mountAmpUnit } from './units/amp/amp-unit.js';
import { mountGraphicEqUnit } from './units/eq/graphiceq-unit.js';
import { mountWorldRadioUnit, STATIONS } from './units/radio/worldradio-unit.js';
import { mountCassetteUnit } from './units/cassette/cassette-unit.js';
import { mountTurntableUnit } from './units/turntable/turntable-unit.js';
import { releasePlates, setPlate } from './plates.js';
import './units/cassette/yt-player.js';

const html = document.documentElement, $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const night = () => html.dataset.light === 'library';
const still = matchMedia('(prefers-reduced-motion: reduce)');
const stage = $('#stage'), stack = $('#stack');
sessionStorage.removeItem('worldtv-bay'); // the old single preview bay is now the whole tower

/* ---------- seats: each unit's plate top, resting its photographed feet on the unit below ---------- */
const SEATS = [
  // id, folder, css, top, plate height, label, seam plate behind the unit
  // top to bottom: STACK BAY, TC-M5, TA-M5, GE-M5, ST-M5, then the VT-M5 base
  ['stack-bay', 'stack-bay', '', -3350, 118.5, 'STACK BAY, next unit coming soon'],
  ['sl-m5', 'turntable', 'turntable-unit.css', -3232, 893.5, 'SL-M5 direct drive turntable'],
  ['tc-m5', 'cassette', 'cassette-unit.css', -2340, 660, 'TC-M5 stereo cassette deck'],
  ['ta-m5', 'amp', 'amp-unit.css', -1681, 871, 'TA-M5 integrated amplifier'],
  ['ge-m5', 'eq', 'graphiceq-unit.css', -811, 540, 'GE-M5 graphic equalizer'],
  ['st-m5', 'radio', 'worldradio-unit.css', -274, 445, 'ST-M5 world radio'],
];
let TOP = -2457; // top of the STACK BAY cap, recomputed whenever the rack changes
// modest studio-wall air above the topmost unit actually on the rack (screen px), so scrolling to the top never hides the deck
const headroom = () => Math.min(200, Math.max(96, innerHeight * 0.14));
const pair = (host, base) => { for (const l of ['day', 'night']) { const i = el('img', 'seat ' + l); setPlate(i, base + l + '.webp', l); i.alt = ''; i.draggable = false; host.append(i); } };
const UPPER = ['st-m5', 'ge-m5', 'ta-m5', 'tc-m5', 'sl-m5'];
const ORDER_KEY = 'kpstack-order-v2'; // v2: fresh default is VT-M5 only; ignore earlier kpstack-order tests
const DEFAULT_ORDER = [];
function readOrder() {
  try {
    const v = JSON.parse(localStorage.getItem(ORDER_KEY));
    if (Array.isArray(v)) return [...new Set(v.filter(id => UPPER.includes(id)))];
  } catch { /* fall back to the full rack */ }
  return [...DEFAULT_ORDER];
}
let activeUpperOrder = readOrder();
const BAY_KEY = 'kpstack-bay-v2'; // v2: NEXT / STACK BAY starts off; ignore earlier kpstack-bay tests
let bayOn = (() => { try { return localStorage.getItem(BAY_KEY) === '1'; } catch { return false; } })();
{
  for (const l of ['day', 'night']) stage.insertBefore(el('div', 'stack-wall ' + l), stage.querySelector('.photo'));
  const s = el('div', 'stack-shadow'); s.style.top = TOP + 26 + 'px'; s.style.height = 200 - TOP + 'px'; stack.append(s);
}
const slots = {}, hosts = {};
for (const [id, dir, css, top, height, label, seam] of SEATS) {
  const host = hosts[id] = el('section', 'deck-unit');
  host.id = id; host.setAttribute('aria-label', label);
  host.style.top = top + 'px'; host.style.height = height + 'px'; host.style.zIndex = { 'stack-bay': 8, 'sl-m5': 7, 'tc-m5': 6, 'ta-m5': 5, 'ge-m5': 4, 'st-m5': 3 }[id]; // upper units paint over the feet seam of the unit beneath
  const onRack = id === 'stack-bay' ? bayOn : activeUpperOrder.includes(id);
  host.hidden = !onRack; host.style.display = onRack ? '' : 'none';
  if (seam) pair(host, '/stack/units/radio/plate/seam-');
  if (!css) pair(host, '/stack/units/' + dir + '/plate/');
  else {
    const box = el('div'), link = el('link'), sh = el('div');
    sh.style.cssText = 'position:absolute;inset:0'; host.append(sh);
    const shadow = sh.attachShadow({ mode: 'open' });
    link.rel = 'stylesheet'; link.href = '/stack/units/' + dir + '/' + css;
    shadow.append(link, box); slots[id] = box;
    // typing a tape link must not reach the page's T / P shortcuts
    shadow.addEventListener('keydown', e => { if (e.target.matches('input,textarea')) e.stopPropagation(); });
  }
  stack.append(host);
}

/* ---------- frames: a unit off screen draws nothing ---------- */
const shown = new Set(), parked = new Map();
const seen = new IntersectionObserver(es => es.forEach(({ target, isIntersecting }) => {
  if (!isIntersecting) return shown.delete(target.id);
  shown.add(target.id);
  const f = parked.get(target.id); if (f) { parked.delete(target.id); requestAnimationFrame(f); }
}));
Object.values(hosts).forEach(h => seen.observe(h));
const rafFor = id => f => { if (shown.has(id)) return requestAnimationFrame(f); parked.set(id, f); return 0; };

/* ---------- signal path ---------- */
const context = new AudioContext();
const limiter = new DynamicsCompressorNode(context, { threshold: -2, knee: 0, ratio: 20, attack: .002, release: .12 });
limiter.connect(context.destination);
const line = context.createGain(); // every WebAudio source plugs in here
const wake = () => { if (context.state === 'suspended') context.resume(); };
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, wake, true);

const eq = mountGraphicEqUnit(slots['ge-m5'], { audioContext: context, inputNode: line, assetBase: '/stack/units/eq/plate/', storageKey: 'kpstack-eq' });
let source = 'tv', radio, tape, turntable;
const NOMINAL = 10 ** (-7.6 / 20); // the amp's photographed volume position plays YouTube at the player's own level
let gain = NOMINAL;
const tvPlaying = () => !!$('#run.playing') && $('.lever[aria-label=MUTING]')?.getAttribute('aria-valuetext') === 'osc';
const tvRouted = () => !!$('#video video');
function programLevel(now) { // YouTube programme: needle motion follows playback and volume, not samples
  const tv = source === 'tv' && tvPlaying() && !tvRouted(), tc = source === 'tape' && tape?.getState().playing, tt = source === 'aux' && turntable?.getState().playing;
  if (!tv && !tc && !tt) return null;
  const t = now / 1000, beat = (1 - t * 1.45 % 1) ** 2.4, vol = gain * (tc ? tape.getState().outputLevel / 10 : tt ? .85 : .8);
  const m = ph => .34 * vol * (.5 + .22 * Math.sin(t * .9 + ph) * Math.sin(t * .37) + .4 * beat + .1 * Math.sin(t * 7.3 + ph * 2));
  const b = amp.getState().balance;
  return [m(0) * Math.min(1, 1 - b), m(1.3) * Math.min(1, 1 + b)];
}
const amp = mountAmpUnit(slots['ta-m5'], { audioContext: context, inputNode: eq.output, outputNode: limiter, assetBase: '/stack/units/amp/plate/', storageKey: 'kpstack-amp', raf: rafFor('ta-m5'), programLevel });
void amp.input; // build the graph now, so the first station already runs through it
amp.setPower(true); amp.setMute(false); amp.setSource('tv');

/* ---------- light: the page's own switch is the master, every other switch presses it ---------- */
const setLight = library => { if (library !== night()) $('#light').click(); };
radio = mountWorldRadioUnit(slots['st-m5'], {
  assetBase: '/stack/units/radio/', theme: night() ? 'night' : 'day', raf: rafFor('st-m5'),
  audioBus: { context, input: line },
  stations: STATIONS,
  onThemeSync: d => setLight(d.theme === 'night'), // its SKIN key opens its own finish list in the glass
});
tape = mountCassetteUnit(slots['tc-m5'], {
  base: '/stack/units/cassette/', theme: night() ? 'night' : 'day',
  onThemeSync: t => setLight(t === 'night'),
  onTrackChange: (_, s) => { if (s.playing) select('tape'); },
});
turntable = mountTurntableUnit(slots['sl-m5'], {
  audioContext: context, inputNode: line, base: '/stack/units/turntable/', theme: night() ? 'night' : 'day',
  raf: rafFor('sl-m5'),
  onStateChange: s => { if (s.playing) select('aux'); },
  onViewChange: (v, h) => {
    const before = vtScreenTop();
    UNIT['sl-m5'].height = h;
    hosts['sl-m5'].style.height = h + 'px';
    seatStack();
    layout();
    lockVt(before);
    if (v === 'top') setTimeout(() => goTo('sl-m5'), 60);
  },
});
function relight() {
  const t = night() ? 'night' : 'day';
  for (const b of Object.values(slots)) b.dataset.light = html.dataset.light;
  radio.setTheme(t); if (tape.getTheme() !== t) tape.setTheme(t); if (turntable.getTheme() !== t) turntable.setTheme(t);
  document.querySelectorAll('#skins [data-light-set]').forEach(b => b.setAttribute('aria-checked', b.dataset.lightSet === html.dataset.light));
  releasePlates(t);
}

const menu = el('div'); menu.id = 'skins'; menu.hidden = true; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Finish');
menu.style.top = -274 - 124 + 'px'; // just above the ST-M5, wherever it sits
for (const [k, text] of [['daylight', 'DAYLIGHT ALUMINUM'], ['library', 'LIBRARY NIGHT'], ['', '90S TECHNICS · SOON']]) {
  const b = el('button', '', ''); b.append(el('i'), text); b.setAttribute('role', 'menuitemradio');
  if (k) { b.dataset.lightSet = k; b.onclick = () => { setLight(k === 'library'); menu.hidden = true; }; } else b.disabled = true;
  menu.append(b);
}
stack.append(menu);
const skins = () => { menu.hidden = !menu.hidden; };
addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !hosts['st-m5'].contains(e.target)) menu.hidden = true; }, true);
addEventListener('keydown', e => { if (e.key === 'Escape') menu.hidden = true; });

/* ---------- source selector: one programme at a time ---------- */
const muting = () => $('.lever[aria-label=MUTING]');
const tvMute = on => { // throws the VT-M5's real MUTING lever
  const l = muting(); if (!l || (l.getAttribute('aria-valuetext') === 'mute') === on) return;
  l.onkeydown({ key: on ? 'ArrowDown' : 'ArrowUp', preventDefault() {} });
};
let busy = false;
let radioArmed = false; // true only while RADIO is selected or the user directly operated ST-M5
let retryT = 0;
radio.el.addEventListener('pointerdown', () => { radioArmed = true; }, true);
radio.el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) radioArmed = true; }, true);
function select(to, start = false) { // start: the amp key was pressed, so the chosen unit begins to play
  if (busy) return; busy = true;
  source = to;
  if (amp.getState().source !== to) amp.setSource(to);
  if (to === 'radio') {
    radioArmed = true;
  } else {
    radioArmed = false;
    clearTimeout(retryT); retryT = 0;
    const rs = radio.getState();
    if (rs.playing || rs.want) radio.pause();
  }
  if (to !== 'tape' && tape.getState().playing) tape.pause();
  if (to !== 'aux' && turntable?.getState().playing) turntable.pause();
  if (to !== 'tv') tvMute(true);
  if (start && to === 'tv') tvMute(false);
  if (start && to === 'radio' && !radio.getState().playing && !radio.getState().want) { radio.setPower(true); radio.play(); }
  if (start && to === 'tape' && !tape.getState().playing) tape.play();
  if (start && to === 'aux' && !turntable?.getState().playing) turntable.play();
  busy = false;
}
let retries = 0; // a station that drops gets two more tries before the dial reads NO SIGNAL
radio.audio.addEventListener('playing', () => {
  retries = 0;
  if (source !== 'radio' && !radioArmed) { radio.pause(); return; }
  select('radio');
});
radio.audio.addEventListener('error', () => {
  if (source === 'radio' && radio.getState().power && radio.audio.getAttribute('src') && retries < 2) {
    retries++;
    clearTimeout(retryT);
    retryT = setTimeout(() => { if (source === 'radio' && !radio.getState().playing && !radio.getState().want) radio.play(); }, 900);
  }
});
radio.el.querySelector('[data-control=power]').addEventListener('click', () => { if (radio.getState().power) select('radio', true); });
slots['ta-m5'].addEventListener('click', e => { const s = e.target.closest?.('.amp-btn')?.dataset.btn; if (['tv', 'radio', 'tape', 'aux'].includes(s)) select(s, true); });

const api = window.KPStack = { context, amp, eq, radio, tape, select, get source() { return source; }, tvGain: 1, tv(ac) { return ac === context ? line : null; } };
function level() {
  const s = amp.getState(), g = s.power && !s.mute && Number.isFinite(s.volumeDb) ? 10 ** (s.volumeDb / 20) : 0;
  if (g === gain && api.ready) return;
  gain = g; api.ready = true; api.tvGain = g / NOMINAL;
  window.YT.setGain(api.tvGain); dispatchEvent(new Event('stack:gain'));
}
slots['ta-m5'].addEventListener('amp:change', level); level();

/* ---------- scroll: the VT-M5 view is home, the tower rises above it ---------- */
let away = +sessionStorage.kpstackAway || 0; // distance above home, in stage px, so it survives a resize or reload
let scale = 1;
function layout() {
  const m = new DOMMatrix(stage.style.transform); scale = m.a || 1;
  // The wall above follows the topmost visible unit (TOP), never a reserved empty full rack:
  // at scrollY = 0 that unit sits headroom() px below the top of the window, always on screen.
  let lift = Math.max(0, Math.round(headroom() - (m.f + TOP * scale)));
  html.style.setProperty('--lift', lift + 'px'); html.style.setProperty('--page', lift + innerHeight + 'px');
  // VT-M5 only: the default landing (thin grille peek, KP-S1 plaque below the fold) can sit a little
  // below the top of the page. Keep just enough wall above so that landing is reachable, never a blank wall.
  if (TOP >= VT_TOP && !activeUpperOrder.length && !bayOn) {
    const short = -landingTarget();
    if (short > 0.5) {
      lift += Math.ceil(short);
      html.style.setProperty('--lift', lift + 'px'); html.style.setProperty('--page', lift + innerHeight + 'px');
    }
  }
  scrollTo({ top: home() - away * scale, behavior: 'instant' }); // home is the bottom of the page, so the VT-M5 view stays put when the rack above changes height
}
const home = () => html.scrollHeight - innerHeight;
const back = el('button', '', '↓ VT-M5'); back.id = 'totv'; back.hidden = true; document.body.append(back); // stays on screen while the LIGHT / FEEDBACK keys scroll with the page
const placeBack = () => {
  if (back.hidden) { back.classList.remove('totv-blocked'); return; }
  const units = [...document.querySelectorAll('.deck-unit, img.photo')].filter(u => {
    const cs = getComputedStyle(u);
    return !u.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  });
  const r = back.getBoundingClientRect();
  const w = r.width || 80, h = r.height || 30;
  const spots = [
    { cls: '', x: 18, y: 16 },
    { cls: 'totv-bottom', x: 18, y: innerHeight - 16 - h },
    { cls: 'totv-right', x: innerWidth - 18 - w, y: 16 },
    { cls: 'totv-bottom totv-right', x: innerWidth - 18 - w, y: innerHeight - 16 - h },
  ];
  const overlaps = (x, y) => units.some(u => {
    const q = u.getBoundingClientRect();
    return !(x + w < q.left || x > q.right || y + h < q.top || y > q.bottom);
  });
  back.classList.remove('totv-bottom', 'totv-right', 'totv-blocked', 'totv-slim');
  const spot = spots.find(s => !overlaps(s.x, s.y));
  if (spot) {
    if (spot.cls) spot.cls.split(' ').forEach(c => back.classList.add(c));
    return;
  }
  // No free corner: keep the jump-back as a slim vertical chip in the left wall margin, if that margin is wide enough.
  const lefts = units.map(u => u.getBoundingClientRect().left).filter(x => x > 0);
  const margin = lefts.length ? Math.min(...lefts) : 0;
  if (margin >= 20) {
    back.classList.add('totv-slim');
    return;
  }
  back.classList.add('totv-blocked');
};
const syncBack = () => { back.hidden = away < 260; $('#util').classList.toggle('away', away >= 260); placeBack(); };
new ResizeObserver(() => placeBack()).observe(document.querySelector('#sl-m5'));
let lastScroll = -1e9;
addEventListener('scroll', () => {
  lastScroll = performance.now();
  away = Math.max(0, (home() - scrollY) / scale); sessionStorage.kpstackAway = away;
  syncBack();
  if (document.body.classList.contains('fb')) dispatchEvent(new Event('resize')); // pins ride with the units
}, { passive: true });
// a scroll already under way glides over knobs and faders instead of turning them
addEventListener('wheel', e => { if (performance.now() - lastScroll < 260) { lastScroll = performance.now(); e.stopPropagation(); } }, { capture: true, passive: true });
const goTo = id => {
  const h = hosts[id], b = h?.getBoundingClientRect();
  scrollTo({ top: h ? scrollY + b.top + b.height / 2 - innerHeight / 2 : home(), behavior: still.matches ? 'instant' : 'smooth' });
};
back.onclick = () => goTo();
api.goTo = goTo;

/* ---------- stack toggles: VT-M5 stays the base; each upper unit switches on onto the top of the rack ---------- */
// bottom-to-top activation order of the upper units that are switched on
const UNIT = Object.fromEntries(SEATS.map(([id, , , , height]) => [id, { height }]));
// how far each unit's photographed feet reach below the top edge of the unit it stands on (from the locked full-stack seats)
const BITE = { 'st-m5': 3, 'ge-m5': 3, 'ta-m5': 1, 'tc-m5': 1, 'sl-m5': 17, 'stack-bay': 1.5 }; // SL-M5 feet end ~10.5 stage px above its plate bottom
const VT_TOP = 168;
const shadow = stack.querySelector('.stack-shadow');
function seatStack() {
  let below = VT_TOP; // top edge of the unit underneath
  const place = (id, z) => {
    const h = hosts[id], bottom = below + BITE[id];
    const top = bottom - UNIT[id].height;
    h.style.top = top + 'px';
    h.style.zIndex = z;
    below = top;
    return top;
  };
  for (const id of UPPER) {
    const on = activeUpperOrder.includes(id);
    hosts[id].hidden = !on;
    hosts[id].style.display = on ? '' : 'none';
  }
  activeUpperOrder.forEach((id, i) => place(id, 3 + i));
  const bay = hosts['stack-bay'];
  bay.hidden = !bayOn; bay.style.display = bayOn ? '' : 'none';
  if (bayOn) TOP = place('stack-bay', 3 + activeUpperOrder.length);
  else TOP = below; // no cap: the page ends just above the highest unit still on the rack (VT-M5 when none)
  if (shadow) { shadow.style.top = TOP + 26 + 'px'; shadow.style.height = 200 - TOP + 'px'; }
  menu.style.top = parseFloat(hosts['st-m5'].style.top) - 124 + 'px';
  if (!activeUpperOrder.includes('st-m5')) menu.hidden = true;
  paintKeys();
  releasePlates();
}
const KEYS = { radio: 'st-m5', eq: 'ge-m5', amp: 'ta-m5', deck: 'tc-m5', vinyl: 'sl-m5' };
const NAMES = { 'st-m5': 'ST-M5 WORLD RADIO', 'ge-m5': 'GE-M5 EQUALIZER', 'ta-m5': 'TA-M5 AMPLIFIER', 'tc-m5': 'TC-M5 CASSETTE DECK', 'sl-m5': 'SL-M5 DIRECT DRIVE TURNTABLE' };
function paintKeys() {
  for (const [kid, id] of Object.entries(KEYS)) {
    const k = document.getElementById(kid); if (!k) continue;
    const on = activeUpperOrder.includes(id);
    k.classList.toggle('lit', on);
    k.setAttribute('aria-pressed', on);
    k.dataset.unit = id;
    const at = activeUpperOrder.indexOf(id);
    k.title = on ? NAMES[id] + ' · ON · ' + (at + 1) + ' ABOVE VT-M5 · CLICK TO TAKE OFF THE STACK' : NAMES[id] + ' · OFF · CLICK TO STACK ON TOP';
  }
  const n = document.getElementById('next');
  if (n) {
    n.classList.toggle('lit', bayOn);
    n.setAttribute('aria-pressed', bayOn);
    n.dataset.unit = 'stack-bay';
    n.title = bayOn ? 'STACK BAY · ON · CLICK TO HIDE COMING SOON CAP' : 'STACK BAY · OFF · CLICK TO SHOW COMING SOON CAP';
  }
}
function vtScreenTop() {
  const vt = document.getElementById('unit');
  return vt ? vt.getBoundingClientRect().top : 0;
}
function lockVt(before) {
  // Put VT-M5 back on the same screen Y after the rack above it changes.
  const root = document.documentElement;
  const prev = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  const delta = vtScreenTop() - before;
  if (Math.abs(delta) > 0.01) scrollTo({ top: scrollY + delta, behavior: 'instant' });
  root.style.scrollBehavior = prev;
  away = Math.max(0, (home() - scrollY) / scale);
  sessionStorage.kpstackAway = away;
  syncBack();
}
function setBay(on) {
  const before = vtScreenTop();
  bayOn = on;
  try { localStorage.setItem(BAY_KEY, on ? '1' : '0'); } catch { /* private mode */ }
  seatStack();
  layout();
  lockVt(before);
  api.bayOn = bayOn;
}
// Shared unit registry: every stacked unit obeys the rule that adding it back to the stack starts it powered off (or idle & silent if it has no off state).
const UNITS = { 'st-m5': radio, 'ge-m5': eq, 'ta-m5': amp, 'tc-m5': tape, 'sl-m5': turntable };
function powerOffUnit(id) {
  const u = UNITS[id];
  if (!u) return;
  if (typeof u.stop === 'function') u.stop();
  else if (typeof u.pause === 'function') u.pause();
  if (typeof u.setPower === 'function') {
    u.setPower(false);
  } else if (u.getState?.().power) {
    const pwr = u.el?.querySelector?.('[data-control=power],[data-sw=power],[aria-label="Power"],[aria-label="POWER"]');
    if (pwr) pwr.click();
  }
}
api.turntable = turntable;
api.registerUnit = (id, unit) => { UNITS[id] = unit; };
api.powerOffUnit = powerOffUnit;

function setOrder(next) {
  const prev = activeUpperOrder;
  const added = next.filter(id => !prev.includes(id));
  const removed = prev.filter(id => !next.includes(id));
  const before = vtScreenTop(); // lock VT-M5 on screen while the rack grows or shrinks above it
  activeUpperOrder = next;
  try { localStorage.setItem(ORDER_KEY, JSON.stringify(activeUpperOrder)); } catch { /* private mode */ }
  for (const id of removed) {
    const u = UNITS[id];
    if (typeof u?.stop === 'function') u.stop();
    else if (typeof u?.pause === 'function') u.pause();
  }
  for (const id of added) powerOffUnit(id);
  seatStack();
  layout();
  lockVt(before);
  api.activeUpperOrder = [...activeUpperOrder];
}
function toggleUnit(id) {
  if (activeUpperOrder.includes(id)) setOrder(activeUpperOrder.filter(x => x !== id));
  else setOrder([...activeUpperOrder, id]); // newly switched on units land on top of whatever is already on
}
{
  const vt = $('.unitbank .slot');
  vt.dataset.unit = ''; vt.tabIndex = 0; vt.setAttribute('role', 'button'); vt.title = 'VT-M5 · ALWAYS THE BASE · GO TO VT-M5';
  vt.classList.add('lit');
  vt.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goTo(); } };
  vt.addEventListener('click', () => goTo());
}
$('.unitbank').addEventListener('click', e => {
  const k = e.target.closest('button.slot'); if (!k || (!(k.id in KEYS) && k.id !== 'next')) return;
  e.stopPropagation(); e.preventDefault();
  if (k.id === 'next') setBay(!bayOn); else toggleUnit(KEYS[k.id]);
}, true);
seatStack();
api.activeUpperOrder = [...activeUpperOrder];
api.bayOn = bayOn;
api.setBay = on => setBay(!!on);
api.setStackOrder = order => setOrder([...new Set(order.filter(id => UPPER.includes(id)))]);


/* ---------- landing: thin speaker-grille peek, plaque below the fold ---------- */
function landingTarget() { // unclamped scroll position of the default landing (may be negative if the page top is too low)
  const grille = document.getElementById('grille');
  const plaque = document.querySelector('#grille .kp-badge');
  if (!grille) return home();
  const g = grille.getBoundingClientRect();
  const gap = plaque ? plaque.getBoundingClientRect().top - g.top : 40 * scale;
  // ~30–50px of cloth, but never enough to bring the KP-S1 plaque into the viewport
  let peek = 40;
  if (gap > 8) peek = Math.min(peek, gap - 6);
  peek = Math.max(8, peek);
  return scrollY + (g.top - (innerHeight - peek));
}
function landingScroll() {
  if (!document.getElementById('grille')) return home();
  const target = landingTarget();
  const max = Math.max(0, html.scrollHeight - innerHeight);
  return Math.min(max, Math.max(0, target));
}
let landed = false;
let landingY = null;
let holdLanding = false;
function applyLanding(force) {
  if (landed && !force) return;
  landed = true;
  layout(); // re-measure the VT-M5-only wall once the grille, plaque and drop have settled
  const root = document.documentElement;
  const prev = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  scrollTo({ top: landingScroll(), behavior: 'instant' });
  root.style.scrollBehavior = prev;
  away = Math.max(0, (home() - scrollY) / scale);
  sessionStorage.kpstackAway = away;
  landingY = scrollY;
  holdLanding = true;
}
function relandIfHeld() {
  if (!holdLanding) return;
  applyLanding(true);
}
{
  const drawer = document.getElementById('drawer');
  if (drawer) new MutationObserver(() => {
    if (!holdLanding) return;
    setTimeout(relandIfHeld, 380);
  }).observe(drawer, { attributes: true, attributeFilter: ['inert'] });
}
addEventListener('wheel', () => { holdLanding = false; }, { passive: true });
addEventListener('keydown', e => { if (['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key)) holdLanding = false; });

/* ---------- start, once the VT-M5 has drawn its levers ---------- */
new MutationObserver(relight).observe(html, { attributes: true, attributeFilter: ['data-light'] });
addEventListener('DOMContentLoaded', () => {
  relight(); layout();
  // speaker-grille.js scrolls back to the woofer home on load; land after that settles
  setTimeout(applyLanding, 480);
  setTimeout(applyLanding, 900);
  new MutationObserver(layout).observe(stage, { attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', layout);
  const l = muting();
  if (l) new MutationObserver(() => { if (l.getAttribute('aria-valuetext') === 'osc') select('tv'); }).observe(l, { attributes: true, attributeFilter: ['aria-valuetext'] });
});
