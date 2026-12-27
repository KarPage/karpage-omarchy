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
  // default top to bottom: SL-M5, TC-M5, TA-M5, GE-M5, ST-M5, then the VT-M5 base
  ['sl-m5', 'turntable', 'turntable-unit.css', -3232, 893.5, 'SL-M5 direct drive turntable'],
  ['tc-m5', 'cassette', 'cassette-unit.css', -2340, 660, 'TC-M5 stereo cassette deck'],
  ['ta-m5', 'amp', 'amp-unit.css', -1681, 871, 'TA-M5 integrated amplifier'],
  ['ge-m5', 'eq', 'graphiceq-unit.css', -811, 540, 'GE-M5 graphic equalizer'],
  ['st-m5', 'radio', 'worldradio-unit.css', -274, 445, 'ST-M5 world radio'],
];
let TOP = -2457; // top of the highest unit, recomputed whenever the rack changes
// modest studio-wall air above the topmost unit actually on the rack (screen px), so scrolling to the top never hides the deck
const headroom = () => Math.min(200, Math.max(96, innerHeight * 0.14));
const pair = (host, base) => { for (const l of ['day', 'night']) { const i = el('img', 'seat ' + l); setPlate(i, base + l + '.webp', l); i.alt = ''; i.draggable = false; host.append(i); } };
const ALL_UNITS = ['vt-m5', 'st-m5', 'ge-m5', 'ta-m5', 'tc-m5', 'sl-m5'];
const UPPER = ALL_UNITS.slice(1);
const ORDER_KEY = 'kpstack-order-v3';
const LEGACY_ORDER_KEY = 'kpstack-order-v2';
const DEFAULT_ORDER = ['vt-m5'];

function normalizeOrder(list) {
  const clean = [...new Set((list || []).filter(id => ALL_UNITS.includes(id)))];
  const slIdx = clean.indexOf('sl-m5');
  if (slIdx >= 0 && slIdx < clean.length - 1) {
    return [...clean.filter(id => id !== 'sl-m5'), 'sl-m5'];
  }
  return clean;
}

function readOrder() {
  try {
    const raw = localStorage.getItem(ORDER_KEY);
    if (raw !== null) {
      const v = JSON.parse(raw);
      if (Array.isArray(v)) return normalizeOrder(v);
    }
    const legacy = localStorage.getItem(LEGACY_ORDER_KEY);
    if (legacy !== null) {
      const v = JSON.parse(legacy);
      if (Array.isArray(v)) return normalizeOrder(['vt-m5', ...v.filter(id => UPPER.includes(id))]);
    }
  } catch { /* fall back to default */ }
  return [...DEFAULT_ORDER];
}

let activeOrder = readOrder();
let activeUpperOrder = activeOrder.filter(id => id !== 'vt-m5');
{
  for (const l of ['day', 'night']) stage.insertBefore(el('div', 'stack-wall ' + l), stage.querySelector('.photo'));
  const s = el('div', 'stack-shadow'); s.style.top = TOP + 26 + 'px'; s.style.height = 200 - TOP + 'px'; stack.append(s);
}
const slots = {}, hosts = {};
let seatPanel = null;
let taFoot = null;
for (const [id, dir, css, top, height, label, seam] of SEATS) {
  const host = hosts[id] = el('section', 'deck-unit');
  host.id = id; host.setAttribute('aria-label', label);
  host.style.top = top + 'px'; host.style.height = height + 'px'; host.style.zIndex = { 'sl-m5': 7, 'tc-m5': 6, 'ta-m5': 5, 'ge-m5': 4, 'st-m5': 3 }[id]; // upper units paint over the feet seam of the unit beneath
  const onRack = activeOrder.includes(id); // off the shelf: hidden from the start, so its plates never load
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
  if (id === 'sl-m5') {
    // photoreal top panel of whichever unit the SL-M5 stands on, seen under its raised chassis; never catches the pointer
    seatPanel = el('div'); seatPanel.id = 'sl-seat'; seatPanel.setAttribute('aria-hidden', 'true');
    pair(seatPanel, '/stack/plate/seating/sl-seat-'); // seating plates live outside units/turntable, which gets replaced
  }
  stack.append(host);
}
// TA-M5 feet are cut off at the bottom of its plate; this strip finishes them and carries the dark foot gap
// down to the same height as the GE-M5 / ST-M5 junctions. Behind the TA-M5, above the unit below, never catches the pointer.
taFoot = el('div'); taFoot.id = 'ta-foot'; taFoot.setAttribute('aria-hidden', 'true');
pair(taFoot, '/stack/plate/seating/ta-foot-');
stack.append(seatPanel, taFoot); // last in the stack, so an equal z-index still paints above the unit underneath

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
  onTrackChange: (_, s) => { if (s.playing) { if (source !== 'tape' && !tapeArmed) { tape.pause(); return; } select('tape'); } },
});
turntable = mountTurntableUnit(slots['sl-m5'], {
  audioContext: context, inputNode: line, base: '/stack/units/turntable/', theme: night() ? 'night' : 'day',
  raf: rafFor('sl-m5'),
  onStateChange: s => { if (s.playing) select('aux'); },
  onViewChange: (v, h) => {
    const before = anchorScreenTop();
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
let tapeArmed = false; // true only while TAPE is selected or the user directly operated TC-M5
tape.el.addEventListener('pointerdown', () => { tapeArmed = true; }, true);
tape.el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) tapeArmed = true; }, true);
let retryT = 0;
radio.el.addEventListener('pointerdown', () => { radioArmed = true; }, true);
radio.el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) radioArmed = true; }, true);
function select(to, start = false) { // start: the amp key was pressed, so the chosen unit begins to play
  if (busy) return; busy = true;
  const prev = source;
  const wasRadio = !!(radio.getState().playing || radio.getState().want);
  const wasTape = !!tape.getState().playing;
  const wasTurntable = !!turntable?.getState().playing;
  const wasTvSound = !!$('#face.on') && muting()?.getAttribute('aria-valuetext') === 'osc';
  const ampWasOff = activeUpperOrder.includes('ta-m5') && !amp.getState().power;
  if (ampWasOff) amp.setPower(true);
  source = to;
  tapeArmed = to === 'tape';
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
  dispatchEvent(new CustomEvent('stack:select', { detail: { from: prev, to, start, wasRadio, wasTape, wasTurntable, wasTvSound, ampWasOff } }));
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

const api = window.KPStack = { context, amp, eq, radio, tape, select, tvMute, slots, get source() { return source; }, tvGain: 1, tv(ac) { return ac === context ? line : null; } };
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
  if (TOP >= VT_TOP && activeOrder.length <= 1) {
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
  const h = id ? hosts[id] : null;
  const ok = h && !h.hidden && getComputedStyle(h).display !== 'none';
  const b = ok ? h.getBoundingClientRect() : null;
  scrollTo({ top: b ? scrollY + b.top + b.height / 2 - innerHeight / 2 : home(), behavior: still.matches ? 'instant' : 'smooth' });
};
back.onclick = () => goTo();
api.goTo = goTo;

/* ---------- stack toggles: free ordering across all 6 units; SL-M5 stays topmost ---------- */
const UNIT = {
  ...Object.fromEntries(SEATS.map(([id, , , , height]) => [id, { height }])),
  'vt-m5': { height: 699 },
};
// how far each unit's photographed feet reach below the top edge of the unit it stands on
const BITE = { 'vt-m5': 3, 'st-m5': 3, 'ge-m5': 3, 'ta-m5': 1, 'tc-m5': 1, 'sl-m5': 17 };
const VT_TOP = 168;
const SHELF_Y = 870; // stage y of the walnut shelf top where bottommost unit's feet rest
const shadow = stack.querySelector('.stack-shadow');
const shelfContact = el('div', 'shelf-contact');
shelfContact.setAttribute('aria-hidden', 'true');
shelfContact.hidden = true;
stack.append(shelfContact);

const vtHost = document.getElementById('unit');
hosts['vt-m5'] = vtHost;

// SL-M5 seating: dark recessed foot gap when SL-M5 sits on another unit (not when alone on shelf)
const SEAT_PT = 1608, SEAT_PB = 1768;
function seatTopPanel() {
  if (!seatPanel) return;
  const i = activeOrder.indexOf('sl-m5');
  if (i <= 0) { seatPanel.hidden = true; seatPanel.style.display = 'none'; return; }
  const sl = hosts['sl-m5'], slTop = parseFloat(sl.style.top);
  seatPanel.hidden = false; seatPanel.style.display = '';
  seatPanel.style.top = slTop + SEAT_PT / 2 + 'px';
  seatPanel.style.height = (SEAT_PB - SEAT_PT) / 2 + 'px';
  seatPanel.style.zIndex = String(parseFloat(sl.style.zIndex) - 1);
}
const TA_FOOT_H = 23 / 2;
function seatTaFoot() {
  if (!taFoot) return;
  const on = activeOrder.includes('ta-m5');
  taFoot.hidden = !on; taFoot.style.display = on ? '' : 'none';
  if (!on) return;
  const ta = hosts['ta-m5'];
  const bottom = parseFloat(ta.style.top) + UNIT['ta-m5'].height;
  taFoot.style.top = bottom + 'px';
  taFoot.style.height = TA_FOOT_H + 'px';
  taFoot.style.zIndex = String(parseFloat(ta.style.zIndex) - 1);
}

/* Raised units (second floor and up): the foot gap baked into each unit plate is a flat opaque black
   rectangle. When a unit stands on another unit, the bottom of its plate is clipped and a strip takes over,
   where that black is a soft contact shadow the wall and the unit below show through. Everything above the
   strip is the same photograph, so only the strip ships. The bottom unit keeps its whole plate. */
const FOOT = { // plate selector, plate rows, first strip row (photo px); a strip starts 4 rows higher, tucked under the clip edge
  'st-m5': ['st', '.plate', 890, 816],
  'ge-m5': ['ge', '.geq-plate', 1080, 1006],
  'ta-m5': ['ta', '.amp-plate', 1742, 1690],
  'tc-m5': ['tc', '.plate', 1320, 1246],
};
const footStrips = {};
for (const [id, [, , rows, cut]] of Object.entries(FOOT)) {
  const strip = footStrips[id] = el('div', 'foot-strip');
  strip.hidden = true;
  strip.style.top = (cut - 4) / 2 + 'px'; strip.style.height = (rows - cut + 4) / 2 + 'px';
  hosts[id].prepend(strip); // beneath the unit's own artwork and controls
}
function syncRaisedPlates() {
  for (const [id, [key, sel, rows, cut]] of Object.entries(FOOT)) {
    const raised = activeOrder.indexOf(id) > 0, strip = footStrips[id];
    if (raised && !strip.firstChild) pair(strip, '/stack/plate/seating/' + key + '-strip-raised-');
    strip.hidden = !raised;
    for (const plate of slots[id].getRootNode().querySelectorAll(sel)) plate.style.clipPath = raised ? 'inset(0 0 ' + (rows - cut) / rows * 100 + '% 0)' : '';
  }
  const foot = '/stack/plate/seating/ta-foot-' + (activeOrder.indexOf('ta-m5') > 0 ? 'raised-' : '');
  for (const img of taFoot.querySelectorAll('img')) setPlate(img, foot + img.dataset.plateLight + '.webp', img.dataset.plateLight);
}

function seatStack() {
  const vtIsBase = activeOrder[0] === 'vt-m5';
  html.dataset.vtBase = vtIsBase ? '1' : '0';

  for (const id of ALL_UNITS) {
    const on = activeOrder.includes(id);
    const h = hosts[id];
    if (!h) continue;
    h.hidden = !on;
    h.style.display = on ? '' : 'none';
  }

  let below = SHELF_Y;
  activeOrder.forEach((id, i) => {
    const h = hosts[id];
    let top;
    if (i === 0) {
      // Bottommost unit sits directly on the walnut shelf
      if (id === 'vt-m5') top = VT_TOP;
      else if (id === 'ta-m5') top = SHELF_Y - TA_FOOT_H - UNIT['ta-m5'].height;
      else if (id === 'sl-m5') top = SHELF_Y + 10.5 - UNIT['sl-m5'].height;
      else top = SHELF_Y - UNIT[id].height;
    } else {
      const bottom = (below === SHELF_Y && id === 'ta-m5' ? SHELF_Y - TA_FOOT_H : below) + BITE[id];
      top = bottom - UNIT[id].height;
    }
    h.style.top = top + 'px';
    h.style.zIndex = String(3 + i);
    below = top;
  });

  TOP = activeOrder.length ? below : VT_TOP;
  seatTopPanel();
  seatTaFoot();
  syncRaisedPlates();
  shelfContact.hidden = activeOrder.length === 0 || vtIsBase;
  if (shadow) {
    shadow.hidden = activeOrder.length === 0;
    shadow.style.display = activeOrder.length === 0 ? 'none' : '';
    shadow.style.top = TOP + 26 + 'px';
    shadow.style.height = Math.max(0, SHELF_Y - (TOP + 26)) + 'px';
  }
  if (hosts['st-m5'] && activeOrder.includes('st-m5')) {
    menu.style.top = parseFloat(hosts['st-m5'].style.top) - 124 + 'px';
  } else {
    menu.hidden = true;
  }
  paintKeys();
  releasePlates();
}

const KEYS = { vt: 'vt-m5', radio: 'st-m5', eq: 'ge-m5', amp: 'ta-m5', deck: 'tc-m5', vinyl: 'sl-m5' };
const NAMES = {
  'vt-m5': 'TV (VT-M5)',
  'st-m5': 'Radio (ST-M5)',
  'ge-m5': 'Equalizer (GE-M5)',
  'ta-m5': 'Amp (TA-M5)',
  'tc-m5': 'Cassette (TC-M5)',
  'sl-m5': 'Record Player (SL-M5)',
};

function paintKeys() {
  for (const [kid, id] of Object.entries(KEYS)) {
    const k = document.getElementById(kid); if (!k) continue;
    const on = activeOrder.includes(id);
    k.classList.toggle('lit', on);
    k.setAttribute('aria-pressed', String(on));
    k.dataset.unit = id;
    const at = activeOrder.indexOf(id);
    k.title = on
      ? NAMES[id] + ' · ON STACK (SLOT ' + (at + 1) + ') · CLICK TO REMOVE'
      : NAMES[id] + ' · OFF STACK · CLICK TO ADD TO STACK';
  }
}

function anchorScreenTop() {
  const c = document.getElementById('console') || document.getElementById('credenza');
  return c ? c.getBoundingClientRect().top : 0;
}
function lockVt(before) {
  const root = document.documentElement;
  const prev = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  const delta = anchorScreenTop() - before;
  if (Math.abs(delta) > 0.01) scrollTo({ top: scrollY + delta, behavior: 'instant' });
  root.style.scrollBehavior = prev;
  away = Math.max(0, (home() - scrollY) / scale);
  sessionStorage.kpstackAway = away;
  syncBack();
}

function powerOffVt() {
  const l = $('.lever[aria-label="POWER"]');
  if (l && l.getAttribute('aria-valuetext') === 'ON') {
    l.onkeydown({ key: 'ArrowDown', preventDefault() {} });
  }
}

// Shared unit registry: every stacked unit obeys the rule that adding it back starts it powered off
const UNITS = { 'vt-m5': { setPower: on => { if (!on) powerOffVt(); } }, 'st-m5': radio, 'ge-m5': eq, 'ta-m5': amp, 'tc-m5': tape, 'sl-m5': turntable };
function powerOffUnit(id) {
  if (id === 'vt-m5') { powerOffVt(); return; }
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
  const clean = [...new Set((next || []).filter(id => ALL_UNITS.includes(id)))];
  // Enforce SL-M5 topmost rule: nothing can sit on top of SL-M5
  const slIdx = clean.indexOf('sl-m5');
  if (slIdx >= 0 && slIdx < clean.length - 1) {
    const offending = clean.slice(slIdx + 1);
    const fixed = [...clean.filter(id => id !== 'sl-m5'), 'sl-m5'];
    dispatchEvent(new CustomEvent('stack:sl-rule', { detail: { attempted: clean, offending, fixed } }));
    return false;
  }

  const prev = activeOrder;
  const added = clean.filter(id => !prev.includes(id));
  const removed = prev.filter(id => !clean.includes(id));
  const before = anchorScreenTop();
  activeOrder = clean;
  activeUpperOrder = activeOrder.filter(id => id !== 'vt-m5');
  try { localStorage.setItem(ORDER_KEY, JSON.stringify(activeOrder)); } catch { /* private mode */ }
  for (const id of removed) {
    if (id === 'vt-m5') powerOffVt();
    else {
      const u = UNITS[id];
      if (typeof u?.stop === 'function') u.stop();
      else if (typeof u?.pause === 'function') u.pause();
    }
  }
  for (const id of added) powerOffUnit(id);
  seatStack();
  layout();
  lockVt(before);
  api.activeOrder = [...activeOrder];
  api.activeUpperOrder = [...activeUpperOrder];
  dispatchEvent(new CustomEvent('stack:order', { detail: { order: [...activeOrder], added, removed } }));
  return true;
}

function toggleUnit(id) {
  if (!ALL_UNITS.includes(id)) return;
  if (activeOrder.includes(id)) {
    setOrder(activeOrder.filter(x => x !== id));
    return;
  }
  // Adding a unit: if SL-M5 is already on top, place the new unit directly underneath SL-M5
  if (id !== 'sl-m5' && activeOrder.includes('sl-m5')) {
    const next = [...activeOrder];
    const slIdx = next.indexOf('sl-m5');
    next.splice(slIdx, 0, id);
    if (setOrder(next)) {
      dispatchEvent(new CustomEvent('stack:sl-under', { detail: { id } }));
    }
    return;
  }
  setOrder([...activeOrder, id]);
}

$('.unitbank').addEventListener('click', e => {
  const k = e.target.closest('button.slot'); if (!k || !(k.id in KEYS)) return;
  e.stopPropagation(); e.preventDefault();
  toggleUnit(KEYS[k.id]);
}, true);

seatStack();
api.activeOrder = [...activeOrder];
api.activeUpperOrder = [...activeUpperOrder];
api.toggleUnit = toggleUnit;
api.setStackOrder = order => setOrder(order);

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
