import { clickEngage } from '../../click-engage.js';
import { mech } from '../../sound.js';
import { fitPlateCanvas, setPlate } from '../../plates.js';
/* KarPage Labs GE-M5 · 10-Band Stereo Graphic Equalizer
   One studio photograph (day and night exposure). Lever positions, pressed keys and lit jewels are frames of the
   same photograph, laid back on it in plate pixels; only the fader caps, the slots' LED strips, the knob index lines and the FL glass move.

     const eq = mountGraphicEqUnit(containerEl, { audioContext, inputNode, outputNode, analyserNode, assetBase: './plate/' });
     eq.setBand(i, position)  eq.getBands()   fader positions on the printed +/-12 scale
     eq.setBypass(bool)  eq.setPower(bool)  eq.setRange(12 | 6)  eq.setSubsonic(bool)  eq.setDisplay('spec' | 'curve' | 'peak')
     eq.setInputLevel(dB)  eq.setDisplayGain(0-10)  eq.applyPreset('flat' | 'warm' | 'loudness' | 'latenight')
     eq.input / eq.output (AudioNodes)  eq.destroy()
   Events on containerEl: 'geq:change' and 'geq:power'.
   Signal path: input -> [ input level -> subsonic high-pass -> 10 peaking filters | straight wire ] -> output.
*/
export const GE_BANDS = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const GE_PRESETS = {
  flat:      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  warm:      [4, 5, 4, 2, 1, 0, -1, -2, -2, -3],
  loudness:  [6, 5, 3, 1, -1, -1, 0, 2, 4, 5],
  latenight: [-3, -2, 0, 2, 3, 3, 2, 1, -2, -4],
};

/* ---------- plate geometry, 3672 x 1080 ---------- */
const PLATE = { w: 3672, h: 1080 };
const FX = GE_BANDS.map((_, i) => 1391 + i * 134);
const TRAVEL = [294, 792];
const CAP = { w: 96, h: 67, l: 18, t: 10, r: 44, b: 40 }; // body, then the margins that carry its contact shadow
const HIT = { x: 56, y: 40 };
const SLOT_DX = [-1, -1, -1, -1.5, -2.5, -3, -3.5, -3, -3, -1]; // where each slot was photographed, off the nominal line
const STRIP = { w: 46, y0: 270, y1: 814, n: 40, seg: 11 }; // LED strip on the slot floor; its glow dies out before the printed scale
// faceplate light at each slot, so a cap is never brighter than the metal around it
const LIGHT_DAY = [.968, .945, .92, .891, .864, .842, .822, .808, .799, .8], LIGHT_NIGHT = [1.141, 1.099, 1.059, 1.023, 1.001, 1.001, 1.008, 1.035, 1.061, 1.067];
const GLASS = [216, 218, 1135, 557];
const KNOBS = { input: [2966, 330, 118], disp: [3324, 330, 118] };
const FRAMES = {
  'key-flat': [400, 757, 588, 877],
  'key-warm': [598, 757, 786, 877],
  'key-loudness': [796, 757, 984, 877],
  'key-latenight': [994, 757, 1182, 877],
  'led-power': [232, 610, 292, 670],
  'led-eq': [2832, 610, 2892, 670],
  'led-range': [3006, 610, 3066, 670],
  'led-display': [3180, 610, 3240, 670],
  'led-subsonic': [3390, 610, 3450, 670],
  'led-flat': [464, 686, 524, 746],
  'led-warm': [662, 686, 722, 746],
  'led-loudness': [860, 686, 920, 746],
  'led-latenight': [1058, 686, 1118, 746],
};
const MODES = ['spec', 'curve', 'peak'];
const MODE_NAMES = { spec: 'SPECTRUM', curve: 'EQ CURVE', peak: 'PEAK HOLD' };
const PRESET_NAMES = { flat: 'FLAT', warm: 'WARM', loudness: 'LOUDNESS', latenight: 'LATE NIGHT' };
// the VT-M5's own switches: strips of seven photographed positions, top to bottom, seated on this plate
const SWITCH = { power: 262, eq: 2862, range: 3036, display: 3210, subsonic: 3420 }, SWITCH_BOX = [-68, 672, 96, 948], SWITCH_FRAMES = 7, SWAP = 9;
const LEVERS = { power: 'Power', eq: 'Equalizer in or defeat', range: 'Fader range', display: 'Display mode', subsonic: 'Subsonic filter, 30 Hz' };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const signed = v => (v > 0 ? '+' : v < 0 ? '\u2212' : '\u00b1') + Math.abs(v).toFixed(1);
const dbToY = db => TRAVEL[0] + (12 - db) / 24 * (TRAVEL[1] - TRAVEL[0]);
const yToDb = y => 12 - (y - TRAVEL[0]) / (TRAVEL[1] - TRAVEL[0]) * 24;
const hz = f => f >= 1000 ? [(f / 1000).toFixed(1), 'kHz'] : [String(f), 'Hz'];

export function mountGraphicEqUnit(containerEl, opts = {}) {
  const assetBase = String(opts.assetBase ?? './plate/').replace(/\/?$/, '/');
  const storageKey = opts.storageKey ?? null;
  const state = { bands: GE_BANDS.map(() => 0), bypass: false, power: true, preset: 'flat', range: 12, display: 'spec', subsonic: false, inputLevel: 0, displayGain: 5 };
  if (storageKey) { try { const s = JSON.parse(localStorage.getItem(storageKey) || 'null'); if (s && Array.isArray(s.bands)) for (const k of Object.keys(state)) if (k in s) state[k] = s[k]; } catch {} }
  if (opts.bands) state.bands = opts.bands;
  state.bands = GE_BANDS.map((_, i) => clamp(+state.bands[i] || 0, -12, 12));
  state.range = state.range === 6 ? 6 : 12;
  if (!MODES.includes(state.display)) state.display = 'spec';
  state.inputLevel = clamp(+state.inputLevel || 0, -12, 12);
  state.displayGain = Number.isFinite(+state.displayGain) ? clamp(+state.displayGain, 0, 10) : 5;
  const gainOf = i => state.bands[i] * state.range / 12; // what the band really does, in dB

  /* ---------- audio ---------- */
  let ctx = opts.audioContext || null, ownsCtx = false, graphReady = false;
  const audio = { filters: [], dry: null, wet: null, trim: null, subsonic: null, inGain: null, outGain: null, analyser: opts.analyserNode || null };
  function buildGraph() {
    if (graphReady) return;
    graphReady = true;
    if (!ctx) { ctx = new AudioContext(); ownsCtx = true; }
    for (const k of ['inGain', 'outGain', 'dry', 'wet', 'trim']) audio[k] = ctx.createGain();
    audio.subsonic = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 1, Q: Math.SQRT1_2 });
    audio.filters = GE_BANDS.map((f, i) => new BiquadFilterNode(ctx, { type: 'peaking', frequency: f, Q: 1.41, gain: gainOf(i) }));
    [audio.trim, audio.subsonic, ...audio.filters, audio.wet, audio.outGain].reduce((a, b) => a.connect(b), audio.inGain);
    audio.inGain.connect(audio.dry).connect(audio.outGain);
    if (opts.inputNode) opts.inputNode.connect(audio.inGain);
    if (opts.outputNode) audio.outGain.connect(opts.outputNode);
    if (!audio.analyser) {
      audio.analyser = new AnalyserNode(ctx, { fftSize: 8192, smoothingTimeConstant: .55 }); // fine enough to part 31 Hz from 63 Hz
      audio.outGain.connect(audio.analyser);
    }
    applyAudio(true);
  }
  function wake() { buildGraph(); if (ctx.state === 'suspended' && opts.autoResume !== false) ctx.resume().catch(() => {}); }
  function applyAudio(now = false) {
    if (!graphReady) return;
    const t = ctx.currentTime, to = (p, v, k) => p.setTargetAtTime(v, t, now ? .001 : k);
    audio.filters.forEach((f, i) => to(f.gain, gainOf(i), .03));
    to(audio.trim.gain, 10 ** (state.inputLevel / 20), .02);
    to(audio.subsonic.frequency, state.subsonic ? 30 : 1, .03);
    const wet = state.power && !state.bypass ? 1 : 0; // DEFEAT and POWER OFF are a straight wire
    to(audio.wet.gain, wet, .02); to(audio.dry.gain, 1 - wet, .02);
  }

  /* ---------- the photograph and its frames ---------- */
  const root = document.createElement('div');
  root.className = 'geq-unit';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'KarPage Labs GE-M5 stereo graphic equalizer');
  const make = (tag, cls, parent = root) => { const e = document.createElement(tag); e.className = cls; parent.append(e); return e; };
  const seat = (e, x0, y0, x1, y1) => { e.style.cssText += 'left:' + x0 / PLATE.w * 100 + '%;top:' + y0 / PLATE.h * 100 + '%;width:' + (x1 - x0) / PLATE.w * 100 + '%;height:' + (y1 - y0) / PLATE.h * 100 + '%'; return e; };
  const photo = (parent, name) => ['day', 'night'].map(l => { const i = make('img', l, parent); setPlate(i, assetBase + (name ? name + '-' : '') + l + '.webp', l); i.alt = ''; i.draggable = false; return i; });
  photo(make('div', 'geq-plate'), '');
  const frames = {};
  for (const [name, box] of Object.entries(FRAMES)) photo(frames[name] = seat(make('div', 'geq-frame'), ...box), name);
  const show = (name, on) => frames[name].classList.toggle('on', on);

  const strips = FX.map((fx, i) => {
    const x = fx + SLOT_DX[i], c = seat(make('canvas', 'geq-strip'), x - STRIP.w / 2, STRIP.y0, x + STRIP.w / 2, STRIP.y1);
    c.width = STRIP.w; c.height = STRIP.y1 - STRIP.y0;
    return { g: c.getContext('2d'), v: 0, drawn: -1 };
  });
  const caps = FX.map((x, i) => {
    const hit = seat(make('div', 'geq-fader'), x - HIT.x, TRAVEL[0] - HIT.y, x + HIT.x, TRAVEL[1] + HIT.y);
    const f = GE_BANDS[i];
    hit.dataset.band = i; hit.tabIndex = 0;
    for (const [k, v] of Object.entries({ role: 'slider', 'aria-orientation': 'vertical', 'aria-label': (f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz') + ' band', 'aria-valuemin': -12, 'aria-valuemax': 12 })) hit.setAttribute(k, v);
    const cap = seat(make('div', 'geq-cap'), x - CAP.w / 2 - CAP.l, 0, x + CAP.w / 2 + CAP.r, CAP.t + CAP.h + CAP.b);
    const [d, n] = photo(cap, 'cap-off');
    d.style.filter = 'brightness(' + LIGHT_DAY[i] + ')'; n.style.filter = 'brightness(' + LIGHT_NIGHT[i] + ')';
    make('i', 'geq-halo', cap);
    photo(make('div', 'geq-lit amber', cap), 'cap-amber'); photo(make('div', 'geq-lit green', cap), 'cap-green');
    return { hit, cap };
  });

  const button = (name, label, box) => { const b = seat(make('button', 'geq-btn'), ...box); b.type = 'button'; b.dataset.btn = name; b.setAttribute('aria-label', label); return b; };
  const levers = {}, keys = {};
  for (const [k, label] of Object.entries(LEVERS)) {
    const cx = SWITCH[k], l = levers[k] = seat(make('div', 'geq-lever'), cx + SWITCH_BOX[0], SWITCH_BOX[1], cx + SWITCH_BOX[2], SWITCH_BOX[3]);
    for (const lit of ['day', 'night']) setPlate(make('i', lit, l), assetBase + 'sw-' + k + '-' + lit + '.webp', lit);
    const hit = l.hit = seat(make('div', 'geq-throw'), cx - 56, 690, cx + 40, 902);
    hit.dataset.btn = k; hit.tabIndex = 0; hit.setAttribute('role', 'slider'); hit.setAttribute('aria-orientation', 'vertical'); hit.setAttribute('aria-label', label); hit.setAttribute('aria-valuemin', 0);
  }
  for (const [k, label] of Object.entries(PRESET_NAMES)) keys[k] = button(k, label + ' preset', FRAMES['key-' + k]);

  const throws = {
    power: { stops: ['ON', 'OFF'], get: () => state.power ? 'ON' : 'OFF', set: v => setPower(v === 'ON') },
    eq: { stops: ['IN', 'DEFEAT'], get: () => state.bypass ? 'DEFEAT' : 'IN', set: v => setBypass(v === 'DEFEAT') },
    range: { stops: [12, 6], get: () => state.range, set: v => setRange(v) },
    display: { stops: MODES, get: () => state.display, set: v => setDisplay(v) },
    subsonic: { stops: ['30 Hz', 'OFF'], get: () => state.subsonic ? '30 Hz' : 'OFF', set: v => setSubsonic(v === '30 Hz') },
  };
  for (const [k, t] of Object.entries(throws)) {
    const l = levers[k], faces = [...l.children]; let at = -1, timer;
    const pose = n => { at = n; for (const f of faces) f.style.backgroundPositionX = n / (SWITCH_FRAMES - 1) * 100 + '%'; };
    const slide = to => { clearTimeout(timer); if (at < 0) return pose(to); if (at === to) return; pose(at + Math.sign(to - at)); timer = setTimeout(slide, SWAP, to); };
    l.hit.setAttribute('aria-valuemax', t.stops.length - 1);
    t.draw = () => { const i = t.stops.indexOf(t.get()); slide(Math.round(i * (SWITCH_FRAMES - 1) / (t.stops.length - 1))); l.hit.setAttribute('aria-valuenow', i); l.hit.setAttribute('aria-valuetext', k === 'range' ? '\u00b1' + t.get() + ' dB' : k === 'display' ? MODE_NAMES[t.get()] : t.get()); };
  }

  const knobs = Object.fromEntries(Object.entries(KNOBS).map(([k, [cx, cy, r]]) => {
    const e = seat(make('div', 'geq-knob'), cx - r, cy - r, cx + r, cy + r);
    e.dataset.knob = k; e.tabIndex = 0; e.setAttribute('role', 'slider');
    e.setAttribute('aria-label', k === 'input' ? 'Input level' : 'Analyzer gain');
    e.setAttribute('aria-valuemin', k === 'input' ? -12 : 0); e.setAttribute('aria-valuemax', k === 'input' ? 12 : 10);
    const index = make('div', 'geq-index', e);
    for (const t of ['day', 'night']) setPlate(make('i', t, index), assetBase + 'ptr-' + t + '.webp', t);
    return [k, { e, index }];
  }));

  const canvas = seat(make('canvas', 'geq-glass'), ...GLASS);
  canvas.width = GLASS[2] - GLASS[0]; canvas.height = GLASS[3] - GLASS[1];
  containerEl.append(root);

  /* ---------- rendering state ---------- */
  function render() {
    root.classList.toggle('is-off', !state.power); root.classList.toggle('is-defeat', state.bypass);
    caps.forEach(({ hit, cap }, i) => {
      const v = state.bands[i];
      cap.style.top = (dbToY(v) - CAP.h / 2 - CAP.t) / PLATE.h * 100 + '%';
      cap.classList.toggle('cut', v < 0); cap.classList.toggle('flat', v === 0);
      cap.style.setProperty('--lit', v === 0 ? .2 : (.74 + .26 * Math.abs(v) / 12).toFixed(3));
      hit.setAttribute('aria-valuenow', v.toFixed(1)); hit.setAttribute('aria-valuetext', signed(gainOf(i)) + ' dB');
    });
    for (const k in throws) throws[k].draw();
    for (const [k, on] of Object.entries({ power: true, eq: !state.bypass, range: state.range === 12, display: true, subsonic: state.subsonic })) show('led-' + k, state.power && on);
    for (const k of Object.keys(PRESET_NAMES)) { const on = state.preset === k; show('led-' + k, state.power && on); keys[k].setAttribute('aria-pressed', on); }
    const turn = (k, f, text) => { const a = f * 270 - 135, at = ((Math.round(a / 6) % 60) + 60) % 60; knobs[k].index.style.transform = 'rotate(' + a + 'deg)'; knobs[k].index.style.setProperty('--f', (at / 59 * 100).toFixed(4) + '%'); knobs[k].e.setAttribute('aria-valuetext', text); };
    turn('input', (state.inputLevel + 12) / 24, signed(state.inputLevel) + ' dB'); knobs.input.e.setAttribute('aria-valuenow', state.inputLevel);
    turn('disp', state.displayGain / 10, state.displayGain.toFixed(1)); knobs.disp.e.setAttribute('aria-valuenow', state.displayGain);
    dirty = true;
  }
  function commit() {
    applyAudio(); render();
    if (storageKey) { try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {} }
    containerEl.dispatchEvent(new CustomEvent('geq:change', { detail: { ...state, bands: state.bands.slice() } }));
  }
  const detectPreset = () => Object.keys(GE_PRESETS).find(k => GE_PRESETS[k].every((v, i) => Math.abs(v - state.bands[i]) < .05)) || null;

  /* a soft mechanical detent as a fader lands on, or crosses, 0 dB */
  let tickBuf = null;
  function tick() {
    if (!ctx || opts.tickSound === false || !state.power || ctx.state !== 'running') return;
    if (!tickBuf) {
      tickBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .012), ctx.sampleRate);
      const d = tickBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * .18));
    }
    const s = new AudioBufferSourceNode(ctx, { buffer: tickBuf });
    s.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 3200, Q: 1.2 })).connect(new GainNode(ctx, { gain: .05 })).connect(opts.tickNode || ctx.destination);
    s.start();
    window.__kpEqZeroTick = performance.now(); // click-sound.js skips its own detent tick for this same 0 dB crossing
  }

  /* ---------- the setting now under the hand, read out in the glass ---------- */
  let note = null, dirty = true;
  const say = (left, right) => { note = { left, right, until: performance.now() + 1800 }; dirty = true; };
  const sayBand = i => { const [n, u] = hz(GE_BANDS[i]); say([n, u], [signed(gainOf(i)), 'dB']); };
  const hot = i => { const c = caps[i].cap; c.classList.add('moving'); clearTimeout(c.cool); c.cool = setTimeout(() => c.classList.remove('moving'), 420); };

  function setBand(i, db, o = {}) {
    if (!(i >= 0 && i < 10)) return;
    db = clamp(+db || 0, -12, 12);
    if (o.snap !== false && Math.abs(db) < .45) db = 0;
    const was = state.bands[i]; db = Math.round(db * 10) / 10 || 0;
    if (db === was) return;
    state.bands[i] = db; hot(i);
    if (db === 0 || was * db < 0) tick();
    state.preset = detectPreset();
    commit();
  }
  function setKnob(k, v) {
    if (k === 'input') { state.inputLevel = Math.round(clamp(v, -12, 12) * 10) / 10 || 0; say(['INPUT', ''], [signed(state.inputLevel), 'dB']); }
    else { state.displayGain = Math.round(clamp(v, 0, 10) * 10) / 10; say(['ANALYZER GAIN', ''], [state.displayGain.toFixed(1), '']); }
    commit();
  }
  function setPower(on) { state.power = !!on; commit(); containerEl.dispatchEvent(new CustomEvent('geq:power', { detail: { power: state.power } })); }
  function setBypass(b) { state.bypass = !!b; say(['EQ', ''], [state.bypass ? 'DEFEAT' : 'IN', '']); commit(); }
  function setRange(r) { state.range = +r === 6 ? 6 : 12; say(['RANGE', ''], ['\u00b1' + state.range, 'dB']); commit(); }
  function setSubsonic(on) { state.subsonic = !!on; say(['SUBSONIC', ''], state.subsonic ? ['30', 'Hz'] : ['OFF', '']); commit(); }
  function setDisplay(m) { if (MODES.includes(m)) { state.display = m; note = null; commit(); } }
  let glide = 0;
  function applyPreset(name) {
    const vals = GE_PRESETS[name];
    if (!vals) return;
    root.classList.add('glide'); clearTimeout(glide); glide = setTimeout(() => root.classList.remove('glide'), 320); // the faders travel to the curve
    vals.forEach((v, i) => { if (v !== state.bands[i]) hot(i); });
    state.bands = vals.slice(); state.preset = name; note = null;
    commit();
  }

  /* ---------- hands ---------- */
  const perPx = () => PLATE.h / root.getBoundingClientRect().height; // plate px per screen px
  const DB_PER_PX = 24 / (TRAVEL[1] - TRAVEL[0]);
  // a press that moves is a classic drag; a still click engages (click-engage.js); an unengaged wheel always scrolls the page
  function draggable(el, { start, move }) {
    let d = null;
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      wake(); el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true });
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, live: false }; e.preventDefault();
    });
    el.addEventListener('pointermove', e => {
      if (d?.id !== e.pointerId) return;
      if (!d.live) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 4) return; d.live = true; d.from = start(d, e); d.x = e.clientX; d.y = e.clientY; }
      move(d.from, e.clientX - d.x, e.clientY - d.y, e);
    });
    const end = e => { if (d?.id === e.pointerId) d = null; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  caps.forEach(({ hit, cap }, i) => {
    const nudge = d => { hot(i); setBand(i, state.bands[i] + d, { snap: false }); sayBand(i); };
    const reset = () => { setBand(i, 0); sayBand(i); };
    draggable(hit, {
      start: d => { // pressing the slot away from the cap brings the cap to the hand
        const y = (d.y - root.getBoundingClientRect().top) * perPx();
        if (Math.abs(y - dbToY(state.bands[i])) > CAP.h / 2 + 8) setBand(i, yToDb(y));
        return state.bands[i];
      },
      move: (from, dx, dy, e) => { setBand(i, from - dy * perPx() * DB_PER_PX, { snap: !e.altKey }); sayBand(i); },
    });
    let fine = 0;
    clickEngage(hit, {
      engage: () => { fine = state.bands[i]; cap.classList.add('held'); sayBand(i); },
      release: () => cap.classList.remove('held'),
      hover: (dx, dy) => { fine = clamp(fine - dy * perPx() * DB_PER_PX, -12, 12); setBand(i, fine); sayBand(i); },
      wheel: s => { nudge(s * .5); fine = state.bands[i]; },
      reset,
    });
    hit.addEventListener('keydown', e => {
      const s = e.shiftKey ? .2 : 1, d = { ArrowUp: s, ArrowRight: s, ArrowDown: -s, ArrowLeft: -s }[e.key];
      if (d) nudge(d); else if (e.key === 'Home' || e.key === '0') reset(); else return;
      e.preventDefault();
    });
  });
  for (const [k, { e: el }] of Object.entries(knobs)) {
    const span = k === 'input' ? 24 : 10, get = () => k === 'input' ? state.inputLevel : state.displayGain, step = k === 'input' ? .5 : .25;
    const by = (dx, dy) => (dx * .5 - dy) / 200 * span;
    draggable(el, { start: get, move: (from, dx, dy) => setKnob(k, from + by(dx, dy)) });
    let fine = 0;
    clickEngage(el, {
      engage: () => { fine = get(); setKnob(k, fine); },
      hover: (dx, dy) => { fine = clamp(fine + by(dx, dy), k === 'input' ? -12 : 0, k === 'input' ? 12 : 10); setKnob(k, fine); },
      wheel: s => { setKnob(k, get() + s * step); fine = get(); },
      reset: () => setKnob(k, k === 'input' ? 0 : 5),
    });
    el.addEventListener('keydown', e => {
      const d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step }[e.key];
      if (d) setKnob(k, get() + d); else if (e.key === 'Home') setKnob(k, k === 'input' ? 0 : 5); else return;
      e.preventDefault();
    });
  }
  // thrown exactly like the VT-M5's: a click steps to the next stop, a drag follows the hand, the knob slides through all seven positions
  for (const [k, { stops, get, set }] of Object.entries(throws)) {
    const { hit } = levers[k];
    const go = i => {
      i = clamp(i, 0, stops.length - 1); if (stops[i] === get()) return;
      wake(); if (ctx && ctx.state === 'running' && opts.tickSound !== false) mech(ctx, k === 'power' ? 'power' : 'snap');
      set(stops[i]);
    };
    const near = e => { const b = hit.getBoundingClientRect(); return Math.floor((e.clientY - b.top) / b.height * stops.length); };
    let down = false, moved = false, y0 = 0;
    hit.addEventListener('pointerdown', e => { if (e.button) return; down = true; moved = false; y0 = e.clientY; hit.setPointerCapture(e.pointerId); });
    hit.addEventListener('pointermove', e => { if (down && (moved ||= Math.abs(e.clientY - y0) > 6)) go(near(e)); });
    hit.addEventListener('pointerup', () => { if (down && !moved) go((stops.indexOf(get()) + 1) % stops.length); down = false; });
    hit.addEventListener('pointercancel', () => { down = false; });
    hit.addEventListener('keydown', e => {
      const i = stops.indexOf(get());
      if (e.key === 'ArrowUp') go(i - 1); else if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'Enter' || e.key === ' ') go((i + 1) % stops.length); else return;
      e.preventDefault();
    });
  }
  for (const [k, b] of Object.entries(keys)) {
    const up = () => show('key-' + k, false);
    b.addEventListener('pointerdown', () => show('key-' + k, true));
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, up);
    b.addEventListener('click', () => { wake(); show('key-' + k, true); setTimeout(up, 130); applyPreset(state.preset === k ? 'flat' : k); });
  }

  /* ---------- the fluorescent display ---------- */
  const W = canvas.width, H = canvas.height, g = canvas.getContext('2d');
  const AQUA = '#7df3e1', AMBER = '#ffb347', RED = '#ff5a3c';
  const MONO = '"GEM5 Mono",monospace', SEG = '"GEM5 Seg",monospace';
  const X0 = 78, X1 = W - 26, TOP = 84, BOT = 290, ROWS = 24, PITCH = (X1 - X0) / 10, ROW = (BOT - TOP) / ROWS; // 24 segments of 2 dB, -36 to +12
  const colX = i => X0 + PITCH * (i + .5), rowY = r => BOT - (r + 1) * ROW;
  const BARW = Math.round(PITCH * .66), PAD = 9;
  // one lit segment per phosphor, bloom included, drawn once
  const lamp = colour => { const c = document.createElement('canvas'); c.width = BARW + PAD * 2; c.height = ROW + PAD * 2; const q = c.getContext('2d'); q.shadowColor = colour; q.shadowBlur = 7; q.fillStyle = colour; q.fillRect(PAD, PAD + 1, BARW, ROW - 2.6); return c; };
  const LAMPS = { aqua: lamp(AQUA), amber: lamp(AMBER), red: lamp(RED) };
  const lampOf = r => r >= 21 ? LAMPS.red : r >= 18 ? LAMPS.amber : LAMPS.aqua; // 0 dB sits at row 18
  const text = (q, s, x, y, font, colour, align = 'left', glow = 6) => { q.font = font; q.textAlign = align; q.fillStyle = colour; q.shadowColor = colour; q.shadowBlur = glow; q.fillText(s, x, y); q.shadowBlur = 0; return q.measureText(s).width; };
  // a numeral on the glass: unlit eights behind lit seven-segment digits; sign and unit are their own phosphors
  const numeral = (q, s, x, y, size, colour, align, glow) => {
    const [, sign, digits, unit] = /^([+\u2212\u00b1]?)([\d.:]+)(.*)$/.exec(s), seg = size + 'px ' + SEG, mono = '600 ' + Math.round(size * 1.12) + 'px ' + MONO, gap = size * .16;
    q.font = seg; const dw = q.measureText(digits).width; q.font = mono; const sw = sign ? q.measureText(sign).width + gap : 0, uw = unit ? q.measureText(unit).width + gap : 0, w = sw + dw + uw;
    const x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    if (sign) text(q, sign, x0, y, mono, colour, 'left', glow);
    text(q, digits.replace(/\d/g, '8'), x0 + sw, y, seg, 'rgba(125,243,225,.06)', 'left', 0);
    text(q, digits, x0 + sw, y, seg, colour, 'left', glow);
    if (unit) text(q, unit, x0 + sw + dw + gap, y, mono, colour, 'left', glow);
    return w;
  };
  const bed = document.createElement('canvas'); bed.width = W; bed.height = H;
  let bedMode = '';
  function layBed(curve) { // unlit segments, scale and legends
    const q = bed.getContext('2d'); q.clearRect(0, 0, W, H); q.textBaseline = 'alphabetic';
    if ('letterSpacing' in q) q.letterSpacing = '1px';
    GE_BANDS.forEach((f, i) => {
      if (!curve) { q.fillStyle = 'rgba(125,243,225,.075)'; for (let r = 0; r < ROWS; r++) q.fillRect(colX(i) - BARW / 2, rowY(r) + 1, BARW, ROW - 2.6); }
      numeral(q, f >= 1000 ? f / 1000 + 'k' : String(f), colX(i), H - 17, 18, 'rgba(125,243,225,.85)', 'center', 4);
    });
    const marks = curve ? [12, 6, 0, -6, -12] : [12, 0, -12, -24, -36];
    marks.forEach((m, k) => {
      const y = curve ? curveY(m) : BOT - (m + 36) / 48 * (BOT - TOP);
      numeral(q, (m > 0 ? '+' : m < 0 ? '\u2212' : '') + Math.abs(m), X0 - 14, y + (k === 4 && !curve ? 2 : 7), 16, m > 0 && !curve ? 'rgba(255,150,90,.85)' : 'rgba(125,243,225,.72)', 'right', 3);
      if (curve) { q.fillStyle = m ? 'rgba(125,243,225,.13)' : 'rgba(125,243,225,.36)'; q.fillRect(X0, y - .75, X1 - X0, 1.5); }
    });
    if (curve) GE_BANDS.forEach((_, i) => { q.fillStyle = 'rgba(125,243,225,.09)'; q.fillRect(colX(i) - .75, TOP, 1.5, BOT - TOP); });
    q.fillStyle = 'rgba(125,243,225,.28)'; q.fillRect(26, 62, W - 52, 1.5);
    bedMode = curve ? 'curve' : 'bars';
  }
  const curveY = db => (TOP + BOT) / 2 - db / 13.5 * (BOT - TOP) / 2;
  function readout() {
    // DSEG numerals for values, the plain face for words
    const part = (s, x, align, colour, big) => {
      const y = 47, glow = big ? 10 : 6;
      if (/^[+\u2212\u00b1]?[\d.:]+/.test(s)) return numeral(g, s, x, y, 30, colour, align, glow);
      return text(g, s, x, y, '600 25px ' + MONO, colour, align, glow);
    };
    const pair = ([v, u], x, right, colour) => {
      if (right) { const uw = u ? text(g, u, x, 47, '600 23px ' + MONO, colour, 'right') + 12 : 0; part(v, x - uw, 'right', colour, true); }
      else { const w = part(v, x, 'left', colour, true); if (u) text(g, u, x + w + 12, 47, '600 23px ' + MONO, colour); }
    };
    if (note) { const c = /^[+]/.test(note.right[0]) ? AMBER : AQUA; pair(note.left, 28, false, AQUA); pair(note.right, W - 28, true, c); }
    else { pair([MODE_NAMES[state.display], ''], 28, false, AQUA); pair([state.bypass ? 'DEFEAT' : state.preset ? PRESET_NAMES[state.preset] : 'MANUAL', ''], W - 28, true, state.bypass ? AMBER : AQUA); }
  }
  const levels = new Float32Array(10), peaks = new Float32Array(10), holds = new Float64Array(10);
  let spectrum = null, last = 0;
  function listen(now) {
    const dt = Math.min(.1, (now - last) / 1000 || .016); last = now;
    let live = false;
    const a = audio.analyser;
    if (a && ctx?.state === 'running') {
      if (spectrum?.length !== a.frequencyBinCount) spectrum = new Float32Array(a.frequencyBinCount);
      a.getFloatFrequencyData(spectrum);
      const bin = a.context.sampleRate / a.fftSize, trim = 21 + (state.displayGain - 5) * 3;
      GE_BANDS.forEach((f, i) => {
        const lo = Math.max(1, Math.round(f / Math.SQRT2 / bin)), hi = Math.min(spectrum.length - 1, Math.max(lo + 1, Math.round(f * Math.SQRT2 / bin)));
        let p = 0; for (let k = lo; k < hi; k++) p += 10 ** (spectrum[k] / 10);
        const v = clamp((10 * Math.log10(p + 1e-12) + trim + 36) / 48, 0, 1);
        levels[i] += (v - levels[i]) * (1 - Math.exp(-dt / (v > levels[i] ? .03 : .16)));
      });
    } else for (let i = 0; i < 10; i++) levels[i] *= Math.exp(-dt / .16);
    const hold = state.display === 'peak' ? 2600 : 500, fall = state.display === 'peak' ? .16 : .5;
    for (let i = 0; i < 10; i++) {
      if (levels[i] < .002) levels[i] = 0;
      if (levels[i] >= peaks[i]) { peaks[i] = levels[i]; holds[i] = now + hold; } else if (now > holds[i]) peaks[i] = Math.max(levels[i], peaks[i] - fall * dt);
      if (levels[i] || peaks[i]) live = true;
    }
    return live;
  }
  /* ---------- the LED strips in the fader slots: the same ten levels, on a slower needle ---------- */
  const SH = STRIP.y1 - STRIP.y0, SP = SH / STRIP.n, SM = SP * 1.2; // SM: how far one LED's light reaches past its own cell
  const HUES = [[70, 222, 190], [255, 172, 62], [255, 84, 54]], hueOf = r => r >= STRIP.n * .875 ? 2 : r >= STRIP.n * .75 ? 1 : 0; // amber from 0 dB, red from +6, as on the glass
  const led = (rgb, lit) => { // one LED behind its diffuser, with the light it throws on the slot walls
    const c = document.createElement('canvas'), q = c.getContext('2d'), h = SP - 4.4, cx = STRIP.w / 2; c.width = STRIP.w; c.height = Math.ceil(SP + SM * 2);
    const cy = SM + SP / 2, ink = a => 'rgba(' + rgb + ',' + a + ')', x = cx - STRIP.seg / 2, y = cy - h / 2;
    if (lit) {
      const s = q.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, ink(.3)); s.addColorStop(.45, ink(.11)); s.addColorStop(1, ink(0));
      q.save(); q.translate(cx, cy); q.scale(cx - 1, cy - 1); q.fillStyle = s; q.fillRect(-1, -1, 2, 2); q.restore();
    }
    const f = q.createRadialGradient(cx, cy, 0, cx, cy, STRIP.seg * .7);
    if (lit) { f.addColorStop(0, 'rgba(' + rgb.map(v => Math.round(v + (255 - v) * .5)) + ',.98)'); f.addColorStop(.5, ink(.95)); f.addColorStop(1, ink(.6)); } else { f.addColorStop(0, ink(.2)); f.addColorStop(1, ink(.1)); }
    q.fillStyle = f; q.beginPath(); q.roundRect(x, y, STRIP.seg, h, 1.8); q.fill();
    if (!lit) { q.fillStyle = 'rgba(255,255,255,.07)'; q.fillRect(x + 1.5, y + .6, STRIP.seg - 3, 1); }
    return c;
  };
  const LEDS = HUES.map(c => led(c, true)), ledY = r => SH - (r + 1) * SP - SM;
  const stripBed = document.createElement('canvas'); stripBed.width = STRIP.w; stripBed.height = SH;
  { const q = stripBed.getContext('2d'), dark = HUES.map(c => led(c, false)); for (let r = 0; r < STRIP.n; r++) q.drawImage(dark[hueOf(r)], 0, ledY(r)); }
  function drawStrips(dt) {
    strips.forEach((s, i) => {
      const to = levels[i] * STRIP.n;
      s.v += (to - s.v) * (1 - Math.exp(-dt / (to > s.v ? .045 : .3)));
      if (s.v < .03 && !to) s.v = 0;
      const at = Math.round(s.v * 12) / 12; // the top LED fades in and out instead of snapping
      if (at === s.drawn) return;
      s.drawn = at;
      const q = s.g, before = q.canvas.width;
      fitPlateCanvas(q.canvas, STRIP.w, SH);
      if (q.canvas.width !== before) s.drawn = -1;
      q.clearRect(0, 0, STRIP.w, SH); q.drawImage(stripBed, 0, 0);
      for (let r = 0; r < at; r++) { q.globalAlpha = Math.min(1, at - r); q.drawImage(LEDS[hueOf(r)], 0, ledY(r)); }
      q.globalAlpha = 1;
    });
  }
  const CURVE_N = 160, curveHz = Float32Array.from({ length: CURVE_N }, (_, k) => GE_BANDS[0] * 2 ** (k / (CURVE_N - 1) * 10 - .5));
  function drawCurve() {
    const total = new Float32Array(CURVE_N);
    // worked out from the panel, not from the smoothed filters, so the line answers the hand at once
    GE_BANDS.forEach((f, i) => { const A = 10 ** (gainOf(i) / 40), Q = 1.41; for (let k = 0; k < CURVE_N; k++) { const w = curveHz[k] / f, u = (1 - w * w) ** 2; total[k] += 10 * Math.log10((u + (A / Q * w) ** 2) / (u + (w / (A * Q)) ** 2)); } });
    if (state.subsonic) for (let k = 0; k < CURVE_N; k++) { const w = curveHz[k] / 30; total[k] += 10 * Math.log10(w ** 4 / (1 + w ** 4)); }
    const px = k => X0 + k / (CURVE_N - 1) * (X1 - X0), py = k => clamp(curveY(state.bypass ? 0 : total[k]), TOP - 4, BOT + 4);
    g.beginPath(); for (let k = 0; k < CURVE_N; k++) g[k ? 'lineTo' : 'moveTo'](px(k), py(k));
    g.strokeStyle = AQUA; g.lineWidth = 4; g.lineJoin = 'round'; g.shadowColor = AQUA; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
    g.lineTo(X1, curveY(0)); g.lineTo(X0, curveY(0)); g.closePath(); g.fillStyle = 'rgba(125,243,225,.1)'; g.fill();
    if (!state.bypass) GE_BANDS.forEach((_, i) => { const v = gainOf(i), c = v > 0 ? AMBER : AQUA; g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 8; g.fillRect(colX(i) - 6, curveY(v) - 6, 12, 12); }); g.shadowBlur = 0;
  }
  let rafId = 0, visible = true, was = false;
  function frame(now) {
    rafId = visible ? requestAnimationFrame(frame) : 0;
    fitPlateCanvas(canvas, W, H);
    if (!state.power) { if (dirty) { g.clearRect(0, 0, W, H); dirty = false; levels.fill(0); peaks.fill(0); for (const s of strips) s.v = 0; } return; }
    const dt = Math.min(.1, (now - last) / 1000 || .016), live = listen(now);
    drawStrips(dt);
    if (note && now > note.until && !root.querySelector('.is-engaged')) { note = null; dirty = true; }
    if (!live && !was && !dirty) return; // a quiet display costs nothing
    was = live; dirty = false;
    const curve = state.display === 'curve';
    if (bedMode !== (curve ? 'curve' : 'bars')) layBed(curve);
    g.clearRect(0, 0, W, H); g.drawImage(bed, 0, 0);
    for (let i = 0; i < 10; i++) {
      const x = colX(i) - BARW / 2 - PAD, lit = Math.round(levels[i] * ROWS), top = Math.ceil(peaks[i] * ROWS) - 1;
      if (curve) { g.fillStyle = 'rgba(125,243,225,.11)'; g.fillRect(x + PAD, BOT - levels[i] * (BOT - TOP), BARW, levels[i] * (BOT - TOP)); continue; }
      g.globalAlpha = state.display === 'peak' ? .5 : .92;
      for (let r = 0; r < lit; r++) g.drawImage(lampOf(r), x, rowY(r) - PAD);
      g.globalAlpha = 1;
      if (top >= 0) g.drawImage(lampOf(top), x, rowY(top) - PAD);
    }
    if (curve) drawCurve();
    readout();
  }
  const start = () => { if (!rafId) rafId = requestAnimationFrame(frame); };
  const io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; if (visible) { dirty = true; start(); } });
  io.observe(root);
  const fonts = new URL(assetBase + '../../radio/fonts/', document.baseURI).href;
  Promise.all([new FontFace('GEM5 Seg', 'url(' + fonts + 'DSEG7Classic-Regular.woff2)'), new FontFace('GEM5 Mono', 'url(' + fonts + 'IBMPlexMono-SemiBold.woff2)', { weight: '600' })].map(f => { document.fonts.add(f); return f.load(); })).then(() => { bedMode = ''; dirty = true; }, () => {});

  if (opts.audioContext || opts.eagerAudio) buildGraph();
  state.preset = detectPreset();
  render(); start();

  return {
    el: root,
    get input() { buildGraph(); return audio.inGain; },
    get output() { buildGraph(); return audio.outGain; },
    get analyser() { return audio.analyser; },
    get filters() { return audio.filters; },
    get nodes() { return audio; },
    get context() { return ctx; },
    setBand, getBands: () => state.bands.slice(),
    setBypass, get bypass() { return state.bypass; },
    setPower, get power() { return state.power; },
    setRange, setSubsonic, setDisplay, setInputLevel: v => setKnob('input', +v || 0), setDisplayGain: v => setKnob('disp', +v || 0),
    getState: () => ({ ...state, bands: state.bands.slice() }),
    applyPreset, presets: GE_PRESETS,
    connect(node) { buildGraph(); audio.outGain.connect(node); return node; },
    destroy() {
      visible = false; cancelAnimationFrame(rafId); io.disconnect();
      try { if (opts.inputNode && audio.inGain) opts.inputNode.disconnect(audio.inGain); } catch {}
      root.remove();
      if (ownsCtx && ctx) ctx.close().catch(() => {});
    },
  };
}
export default mountGraphicEqUnit;
