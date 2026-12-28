import { clickEngage } from '../../click-engage.js';
import { fitPlateCanvas, setPlate } from '../../plates.js';
/* KarPage Labs TA-M5 · Integrated Stereo Amplifier
   Self-contained deck module. The chassis, meters, knobs, buttons and jewels are studio-rendered plates;
   this file maps live VU needles, rotary controls, source buttons and jewel LEDs onto the photographed plate.

   Usage:
     import { mountAmpUnit } from './amp-unit.js';
     const amp = mountAmpUnit(containerEl, { audioContext, inputNode, outputNode, analyserNode, assetBase: './plate/' });
     // amp.setVolume(t) amp.setBass(dB) amp.setTreble(dB) amp.setBalance(x)
     // amp.setSource('tv'|'radio'|'tape'|'aux') amp.setMute(bool) amp.setLoudness(bool)
     // amp.setSpeakers('A'|'B') amp.setPower(bool) amp.setTheme('day'|'night'|'library')
     // amp.input / amp.output  amp.destroy()
   Events fired on containerEl: 'amp:change' detail {volume, bass, treble, balance, source, mute, loudness, speakers, power}.
   Signal path: inputNode -> bass (lowshelf) -> treble (highshelf) -> loudness shelves -> balance (StereoPanner)
                -> volume -> mute/power -> outputNode, with stereo L/R analysers tapped at the output.
*/
const PLATE = { w: 3672, h: 1742 };
const pct = (v, total) => (v / total * 100) + '%';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Volume scale: degrees clockwise from 12 o'clock, -140 .. +140. Photographed pointer sits at +87.03 deg.
const VOL_ANG0 = -140, VOL_ANG1 = 140, VOL_PTR = 87.03;
const VOL_LABELS = [[0, -80], [0.18, -40], [0.34, -30], [0.50, -20], [0.66, -14], [0.80, -8], [0.91, -4], [1, 0]];
function volDb(t) {
  if (t <= 0.001) return -Infinity;
  for (let i = 1; i < VOL_LABELS.length; i++) {
    const [t0, d0] = VOL_LABELS[i - 1], [t1, d1] = VOL_LABELS[i];
    if (t <= t1) return d0 + (d1 - d0) * (t - t0) / (t1 - t0);
  }
  return 0;
}
const volAngle = t => VOL_ANG0 + (VOL_ANG1 - VOL_ANG0) * t;

// Knobs are the stack's own parts (VT-M5 tuning dial, GE-M5 collar knobs) photographed into the plate; only the pointer turns.
const KNOBS = {
  volume:  { cx: 3128, cy: 662, r: 227, ptr: 'vol' },
  bass:    { cx: 1724, cy: 1328, r: 102, ptr: 'tone' },
  treble:  { cx: 2099, cy: 1328, r: 102, ptr: 'tone' },
  balance: { cx: 2464, cy: 1328, r: 102, ptr: 'tone' },
  speakers:{ cx: 3259, cy: 1335, r: 98, ptr: 'tone' },
};
const PTR = { vol: { w: 19, h: 58, at: 163 }, tone: { w: 15, h: 43, at: 51.5 } }; // milled slot: size, distance from the axis
const PTR_FRAMES = 60; // the slot is rendered every 6 deg, so its edges always catch the same fixed light
const PAD = 10;
const BUTTONS = {
  tv:       [598 - PAD, 1265 - PAD, 774 + PAD, 1441 + PAD],
  radio:    [819 - PAD, 1264 - PAD, 993 + PAD, 1440 + PAD],
  tape:     [1041 - PAD, 1264 - PAD, 1215 + PAD, 1442 + PAD],
  aux:      [1259 - PAD, 1264 - PAD, 1434 + PAD, 1443 + PAD],
  power:    [346 - 78, 1342 - 78, 346 + 78, 1342 + 78],
  loudness: [2762 - 62, 1335 - 62, 2762 + 62, 1335 + 62],
  mute:     [2954 - 62, 1335 - 62, 2954 + 62, 1335 + 62],
};
// push buttons: photographed latched ('in') and finger-pressed ('down') states, seated over the plate
const KEYS = { power: [346 - 108, 1342 - 104, 346 + 104, 1342 + 190], loudness: [2762 - 88, 1335 - 88, 2762 + 104, 1335 + 134], mute: [2954 - 88, 1335 - 88, 2954 + 104, 1335 + 134] };
const SOURCES = ['tv', 'radio', 'tape', 'aux'];
const LEDS = { tv: [687, 1194], radio: [907.5, 1193.5], tape: [1126, 1193.5], aux: [1343.5, 1193.5], power: [478, 1337.5], loudness: [2762, 1436], mute: [2954, 1436], spkA: [3106, 1233], spkB: [3412, 1233] };
const LED_ART = { loudness: 'amber', mute: 'red', spkA: 'amber', spkB: 'amber' };
const LED_R = 28;

const METERS = {
  L: { pivot: [906.47, 930.90], box: [339, 283, 1428, 971] },
  R: { pivot: [2086.76, 930.90], box: [1570, 283, 2627, 973] },
};
// the glass opening inside each bezel: the unlit dial covers only this, so the aluminium frame is the same photograph on and off
const GLASS = { L: [409, 339, 1384, 923], R: [1636, 340, 2583, 923] };
// the bezel's inner slope, with the two lamp glints per side levelled to the metal around them
const RIM = { L: [341, 281, 1441, 982], R: [1571, 282, 2640, 983] };
const PATCHES = { 'meter-fix-boss': [1996, 862, 2080, 922], 'meter-fix-corner': [2540, 342, 2580, 364], 'meter-fix-lip-l': [800, 920, 1016, 928], 'meter-fix-lip-r': [1974, 920, 2232, 928], 'meter-off-lip-l': [800, 920, 1016, 930], 'meter-off-lip-r': [1974, 920, 2232, 930] };
// the readout: a small fluorescent display in a machined well above the volume scale, cut to the meter bezels' own profile
const READOUT = [2918, 170, 3338, 318];
const ARC = { a0: -47, a1: 49, tip: 424, root: 46 };
// dB marks on the printed scale, used to place the needle
const DB_MARKS = [[-20, 0.10], [-10, 0.36], [-5, 0.50], [-3, 0.62], [0, 0.76], [3, 0.92]];

function dbToT(db) {
  if (db <= -40) return 0;
  if (db <= -20) return 0.10 * (db + 40) / 20;
  for (let i = 1; i < DB_MARKS.length; i++) {
    const [d0, t0] = DB_MARKS[i - 1], [d1, t1] = DB_MARKS[i];
    if (db <= d1) return t0 + (t1 - t0) * (db - d0) / (d1 - d0);
  }
  return clamp(0.92 + (db - 3) * 0.02, 0.92, 1);
}

export function mountAmpUnit(containerEl, opts = {}) {
  const assetBase = String(opts.assetBase ?? './plate/').replace(/\/?$/, '/');
  const storageKey = opts.storageKey ?? null;
  const state = {
    volume: (VOL_PTR - VOL_ANG0) / (VOL_ANG1 - VOL_ANG0),
    bass: 0, treble: 0, balance: 0,
    source: 'radio', mute: false, loudness: false, speakers: 'A', power: true,
    theme: opts.theme === 'night' || opts.theme === 'library' ? 'night' : (opts.theme === 'day' || opts.theme === 'daylight' ? 'day' : null),
  };
  if (storageKey) {
    try { const s = JSON.parse(localStorage.getItem(storageKey) || 'null'); if (s) Object.assign(state, s); } catch {}
  }
  state.volume = clamp(+state.volume || 0, 0, 1);

  let ctx = opts.audioContext || null;
  const audio = { input: null, output: null, bass: null, treble: null, loudLo: null, loudHi: null, pan: null, vol: null, mute: null, split: null, anL: null, anR: null };
  let graphReady = false;
  function ensureContext() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }
  function buildGraph() {
    if (graphReady) return;
    graphReady = true;
    const c = ensureContext();
    audio.input = c.createGain();
    audio.bass = c.createBiquadFilter(); audio.bass.type = 'lowshelf'; audio.bass.frequency.value = 120;
    audio.treble = c.createBiquadFilter(); audio.treble.type = 'highshelf'; audio.treble.frequency.value = 6000;
    audio.loudLo = c.createBiquadFilter(); audio.loudLo.type = 'lowshelf'; audio.loudLo.frequency.value = 100;
    audio.loudHi = c.createBiquadFilter(); audio.loudHi.type = 'highshelf'; audio.loudHi.frequency.value = 8000;
    audio.pan = c.createStereoPanner();
    audio.vol = c.createGain();
    audio.mute = c.createGain();
    audio.output = c.createGain();
    audio.input.connect(audio.bass);
    audio.bass.connect(audio.treble);
    audio.treble.connect(audio.loudLo);
    audio.loudLo.connect(audio.loudHi);
    audio.loudHi.connect(audio.pan);
    audio.pan.connect(audio.vol);
    audio.vol.connect(audio.mute);
    audio.mute.connect(audio.output);
    if (opts.inputNode) opts.inputNode.connect(audio.input);
    if (opts.outputNode) audio.output.connect(opts.outputNode);
    audio.split = c.createChannelSplitter(2);
    audio.anL = c.createAnalyser(); audio.anR = c.createAnalyser();
    audio.anL.fftSize = 2048; audio.anR.fftSize = 2048;
    audio.anL.smoothingTimeConstant = 0; audio.anR.smoothingTimeConstant = 0;
    audio.output.connect(audio.split);
    audio.split.connect(audio.anL, 0);
    audio.split.connect(audio.anR, 1);
    if (opts.analyserNode) audio.output.connect(opts.analyserNode);
    applyAudio(true);
  }
  function gesture() {
    buildGraph();
    if (ctx && ctx.state === 'suspended' && opts.autoResume !== false) ctx.resume().catch(() => {});
  }
  function applyAudio(immediate = false) {
    if (!graphReady) return;
    const t = ctx.currentTime, tc = immediate ? 0.001 : 0.025;
    audio.bass.gain.setTargetAtTime(state.bass, t, tc);
    audio.treble.gain.setTargetAtTime(state.treble, t, tc);
    const loud = state.loudness ? 1 : 0;
    // contour is stronger when the volume is low, like a loudness switch
    const amt = loud * (1 - state.volume * 0.65);
    audio.loudLo.gain.setTargetAtTime(7 * amt, t, tc);
    audio.loudHi.gain.setTargetAtTime(4 * amt, t, tc);
    audio.pan.pan.setTargetAtTime(clamp(state.balance, -1, 1), t, tc);
    const db = volDb(state.volume);
    const g = Number.isFinite(db) ? Math.pow(10, db / 20) : 0;
    audio.vol.gain.setTargetAtTime(g, t, tc);
    const open = state.power && !state.mute ? 1 : 0;
    audio.mute.gain.setTargetAtTime(open, t, immediate ? 0.001 : 0.015);
  }

  // ---------- DOM ----------
  const root = document.createElement('div');
  root.className = 'amp-unit';
  root.setAttribute('role', 'group');
  root.setAttribute('aria-label', 'KarPage Labs TA-M5 integrated stereo amplifier');
  if (state.theme) root.dataset.theme = state.theme;
  const img = (cls, src) => { const i = document.createElement('img'); i.className = cls; setPlate(i, assetBase + src, cls.includes('night') ? 'night' : cls.includes('day') ? 'day' : ''); i.alt = ''; i.draggable = false; return i; };
  root.append(img('amp-plate day', 'day.webp'), img('amp-plate night', 'night.webp'));

  const knobs = {};
  for (const [name, k] of Object.entries(KNOBS)) {
    const el = document.createElement('div');
    el.className = 'amp-knob amp-knob-' + name;
    el.tabIndex = 0;
    el.dataset.knob = name;
    el.setAttribute('role', name === 'speakers' ? 'button' : 'slider');
    el.setAttribute('aria-label', { volume: 'Master volume', bass: 'Bass', treble: 'Treble', balance: 'Balance', speakers: 'Speakers A / B' }[name]);
    el.style.left = pct(k.cx - k.r, PLATE.w);
    el.style.top = pct(k.cy - k.r, PLATE.h);
    el.style.width = pct(k.r * 2, PLATE.w);
    el.style.height = pct(k.r * 2, PLATE.h);
    const p = PTR[k.ptr];
    const rotor = document.createElement('div');
    rotor.className = 'amp-rotor';
    const slot = document.createElement('div');
    slot.className = 'amp-ptr';
    slot.style.width = pct(p.w, k.r * 2); slot.style.height = pct(p.h, k.r * 2);
    slot.style.left = pct(k.r - p.w / 2, k.r * 2); slot.style.top = pct(k.r - p.at - p.h / 2, k.r * 2);
    for (const t of ['day', 'night']) { const f = document.createElement('i'); f.className = t; setPlate(f, assetBase + 'ptr-' + k.ptr + '-' + t + '.webp', t); slot.append(f); }
    rotor.append(slot);
    el.append(rotor);
    root.append(el);
    knobs[name] = { el, rotor, slot };
  }

  const buttons = {};
  for (const [name, [x0, y0, x1, y1]] of Object.entries(BUTTONS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'amp-btn amp-btn-' + name;
    b.dataset.btn = name;
    b.setAttribute('aria-label', name === 'power' ? 'Power' : name === 'loudness' ? 'Loudness' : name === 'mute' ? 'Mute' : 'Source ' + name.toUpperCase());
    b.style.left = pct(x0, PLATE.w); b.style.top = pct(y0, PLATE.h);
    b.style.width = pct(x1 - x0, PLATE.w); b.style.height = pct(y1 - y0, PLATE.h);
    if (KEYS[name]) {
      const [a0, b0, a1, b1] = KEYS[name];
      for (const st of ['in', 'down']) {
        const k = document.createElement('span');
        k.className = 'amp-key ' + st;
        k.style.left = pct(a0 - x0, x1 - x0); k.style.top = pct(b0 - y0, y1 - y0); k.style.width = pct(a1 - a0, x1 - x0); k.style.height = pct(b1 - b0, y1 - y0);
        k.append(img('day', 'day-key-' + name + '-' + st + '.webp'), img('night', 'night-key-' + name + '-' + st + '.webp'));
        b.append(k);
      }
      root.append(b);
      buttons[name] = b;
      continue;
    }
    const press = document.createElement('span');
    press.className = 'amp-press';
    press.append(img('day', 'day-btn-' + name + '-pressed.webp'), img('night', 'night-btn-' + name + '-pressed.webp'));
    b.append(press);
    root.append(b);
    buttons[name] = b;
  }

  const leds = {};
  for (const [name, [x, y]] of Object.entries(LEDS)) {
    const l = document.createElement('span');
    l.className = 'amp-led amp-led-' + name;
    l.style.left = pct(x - LED_R, PLATE.w); l.style.top = pct(y - LED_R, PLATE.h);
    l.style.width = pct(LED_R * 2, PLATE.w); l.style.aspectRatio = '1';
    const art = LED_ART[name] || name;
    l.append(img('day', 'led-' + art + '-lit-day.webp'), img('night', 'led-' + art + '-lit-night.webp'));
    root.append(l);
    leds[name] = l;
  }
  const powerOff = document.createElement('span');
  powerOff.className = 'amp-led amp-led-poweroff';
  powerOff.style.left = pct(LEDS.power[0] - LED_R, PLATE.w);
  powerOff.style.top = pct(LEDS.power[1] - LED_R, PLATE.h);
  powerOff.style.width = pct(LED_R * 2, PLATE.w); powerOff.style.aspectRatio = '1';
  powerOff.append(img('day', 'led-power-off-day.webp'), img('night', 'led-power-off-night.webp'));
  root.append(powerOff);

  const seat = (e, [x0, y0, x1, y1]) => { e.style.left = pct(x0, PLATE.w); e.style.top = pct(y0, PLATE.h); e.style.width = pct(x1 - x0, PLATE.w); e.style.height = pct(y1 - y0, PLATE.h); return e; };
  for (const [name, box] of Object.entries(PATCHES)) {
    const f = seat(document.createElement('i'), box); f.className = 'amp-fix' + (name.includes('lip') ? name.includes('off') ? ' amp-lip amp-lip-off' : ' amp-lip' : '');
    f.append(img('day', name + '-day.webp'), img('night', name + '-night.webp'));
    root.append(f);
  }
  const meters = {};
  for (const ch of ['L', 'R']) {
    const [x0, y0, x1, y1] = METERS[ch].box;
    const c = document.createElement('canvas');
    c.className = 'amp-meter amp-meter-' + ch.toLowerCase();
    c.width = x1 - x0; c.height = y1 - y0;
    c.style.left = pct(x0, PLATE.w); c.style.top = pct(y0, PLATE.h);
    c.style.width = pct(x1 - x0, PLATE.w); c.style.height = pct(y1 - y0, PLATE.h);
    // lamp out: the same dial photographed under room light only, seated in the glass opening below the needle
    const lamp = seat(document.createElement('i'), GLASS[ch]);
    lamp.className = 'amp-meter-lamp amp-meter-lamp-' + ch.toLowerCase();
    lamp.append(img('day', 'meter-off-' + ch.toLowerCase() + '-day.webp'), img('night', 'meter-off-' + ch.toLowerCase() + '-night.webp'));
    const rim = seat(document.createElement('i'), RIM[ch]);
    rim.className = 'amp-meter-lamp amp-meter-rim';
    rim.append(img('day', 'meter-rim-' + ch.toLowerCase() + '-day.webp'), img('night', 'meter-rim-' + ch.toLowerCase() + '-night.webp'));
    root.append(rim, lamp);
    root.append(c);
    meters[ch] = { canvas: c, ctx: c.getContext('2d'), ox: x0, oy: y0, bw: x1 - x0, bh: y1 - y0, pos: 0, vel: 0 };
  }
  const tip = seat(document.createElement('output'), READOUT);
  tip.className = 'amp-tip'; tip.setAttribute('aria-hidden', 'true'); // the knobs announce their own values
  const tipName = document.createElement('b'), tipValue = document.createElement('span'), tipUnit = document.createElement('small');
  // three tubes; the middle one carries its own decimal point at the lower right, as on a real seven-segment part
  const tipCells = [0, 1, 2].map(() => { const c = document.createElement('i'), d = document.createElement('em'); c.append(d); tipValue.append(c); return { c, d }; });
  tip.append(img('day', 'readout-day.webp'), img('night', 'readout-night.webp'), tipName, tipValue, tipUnit);
  root.append(tip);
  containerEl.append(root);
  // registered on the document: a shadow root ignores @font-face
  const fonts = new URL(assetBase + '../../radio/fonts/', document.baseURI).href;
  for (const f of [new FontFace('TAM5 Seg', 'url(' + fonts + 'DSEG7Classic-Regular.woff2)'), new FontFace('TAM5 Mono', 'url(' + fonts + 'IBMPlexMono-SemiBold.woff2)', { weight: '600' })]) { document.fonts.add(f); f.load().catch(() => {}); }

  // ---------- render ----------
  function knobRotation(name) {
    if (name === 'volume') return volAngle(state.volume);
    if (name === 'bass') return state.bass / 10 * 150;
    if (name === 'treble') return state.treble / 10 * 150;
    if (name === 'balance') return state.balance * 150;
    if (name === 'speakers') return state.speakers === 'A' ? -46 : 46;
    return 0;
  }
  function renderKnobs() {
    for (const name of Object.keys(KNOBS)) {
      const a = knobRotation(name), f = ((Math.round(a * PTR_FRAMES / 360) % PTR_FRAMES) + PTR_FRAMES) % PTR_FRAMES;
      knobs[name].rotor.style.transform = 'rotate(' + a.toFixed(2) + 'deg)';
      knobs[name].slot.style.setProperty('--f', (f / (PTR_FRAMES - 1) * 100).toFixed(4) + '%');
    }
    knobs.volume.el.setAttribute('aria-valuemin', '0');
    knobs.volume.el.setAttribute('aria-valuemax', '100');
    knobs.volume.el.setAttribute('aria-valuenow', String(Math.round(state.volume * 100)));
    const db = volDb(state.volume);
    knobs.volume.el.setAttribute('aria-valuetext', Number.isFinite(db) ? db.toFixed(1) + ' dB' : 'minus infinity dB');
    for (const n of ['bass', 'treble']) {
      knobs[n].el.setAttribute('aria-valuemin', '-10');
      knobs[n].el.setAttribute('aria-valuemax', '10');
      knobs[n].el.setAttribute('aria-valuenow', state[n].toFixed(1));
    }
    knobs.balance.el.setAttribute('aria-valuemin', '-100');
    knobs.balance.el.setAttribute('aria-valuemax', '100');
    knobs.balance.el.setAttribute('aria-valuenow', String(Math.round(state.balance * 100)));
    knobs.speakers.el.setAttribute('aria-label', 'Speakers ' + state.speakers + ' selected, press to switch');
  }
  function renderSwitches() {
    root.classList.toggle('is-off', !state.power);
    for (const s of SOURCES) {
      leds[s].classList.toggle('lit', state.power && state.source === s);
      buttons[s].classList.toggle('latched', state.source === s);
      buttons[s].setAttribute('aria-pressed', String(state.source === s));
    }
    leds.power.classList.toggle('lit', state.power);
    leds.loudness.classList.toggle('lit', state.power && state.loudness);
    leds.mute.classList.toggle('lit', state.power && state.mute);
    leds.spkA.classList.toggle('lit', state.power && state.speakers === 'A');
    leds.spkB.classList.toggle('lit', state.power && state.speakers === 'B');
    buttons.power.classList.toggle('latched', state.power);
    powerOff.classList.toggle('off', !state.power);
    buttons.power.setAttribute('aria-pressed', String(state.power));
    buttons.mute.classList.toggle('latched', state.mute);
    buttons.mute.setAttribute('aria-pressed', String(state.mute));
    buttons.loudness.classList.toggle('latched', state.loudness);
    buttons.loudness.setAttribute('aria-pressed', String(state.loudness));
  }
  function save() { if (storageKey) { try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {} } }
  function emit() {
    save();
    containerEl.dispatchEvent(new CustomEvent('amp:change', { detail: snapshot() }));
  }
  function snapshot() {
    return { volume: state.volume, volumeDb: volDb(state.volume), bass: state.bass, treble: state.treble, balance: state.balance, source: state.source, mute: state.mute, loudness: state.loudness, speakers: state.speakers, power: state.power };
  }
  function refresh() { renderKnobs(); renderSwitches(); if (!tipTimer) drawTip(tipText('volume')); applyAudio(); emit(); }

  // the readout shows the knob in hand, then settles back to the volume
  let tipTimer = 0;
  function drawTip([label, sign, value, unit]) {
    tipName.textContent = label;
    tipValue.dataset.sign = sign;
    const digits = value.replace('.', '').padStart(3), point = value.includes('.') ? 1 : -1; // one decimal place
    tipCells.forEach(({ c, d }, i) => { d.textContent = digits[i].trim(); c.classList.toggle('pt', i === point); });
    tipUnit.textContent = unit;
  }
  function showTip(el, reading) {
    drawTip(reading);
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => { tipTimer = 0; drawTip(tipText('volume')); }, 1400);
  }
  function tipText(name) {
    const tone = v => [v > 0 ? '+' : v < 0 ? '\u2212' : '', Math.abs(v).toFixed(1), 'dB'];
    if (name === 'bass') return ['BASS', ...tone(state.bass)];
    if (name === 'treble') return ['TREBLE', ...tone(state.treble)];
    if (name === 'balance') { const b = Math.round(state.balance * 100); return ['BALANCE', '', String(Math.abs(b)), b < 0 ? 'L' : b > 0 ? 'R' : 'C']; }
    if (name === 'speakers') return ['SPEAKERS', '', state.speakers, ''];
    const db = volDb(state.volume);
    return Number.isFinite(db) ? ['VOLUME', ...tone(Math.round(db * 10) / 10)] : ['VOLUME', '', '--.-', 'dB'];
  }

  // ---------- knob interaction ----------
  function setKnob(name, value) {
    if (name === 'volume') state.volume = clamp(value, 0, 1);
    else if (name === 'bass' || name === 'treble') state[name] = clamp(value, -10, 10);
    else if (name === 'balance') state.balance = clamp(value, -1, 1);
    refresh();
  }
  function knobValue(name) {
    if (name === 'volume') return state.volume;
    if (name === 'balance') return state.balance;
    return state[name];
  }
  // SPEAKERS is a two-way selector: every click throws it to the other pair
  const throwSpeakers = to => { gesture(); state.speakers = to || (state.speakers === 'A' ? 'B' : 'A'); refresh(); showTip(knobs.speakers.el, tipText('speakers')); };
  knobs.speakers.el.addEventListener('click', () => throwSpeakers());
  knobs.speakers.el.addEventListener('keydown', ev => {
    const to = { ArrowLeft: 'A', ArrowDown: 'A', ArrowRight: 'B', ArrowUp: 'B' }[ev.key];
    if (!to && ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault(); throwSpeakers(to);
  });
  // volume wheel: fine steps that glide to the new level instead of jumping
  let glideTo = null, glideRaf = 0;
  const stopGlide = () => { glideTo = null; cancelAnimationFrame(glideRaf); glideRaf = 0; };
  function glideStep() {
    glideRaf = 0;
    if (!alive || glideTo === null) return;
    const d = glideTo - state.volume, done = Math.abs(d) < 0.0008;
    setKnob('volume', done ? glideTo : state.volume + d * 0.28);
    showTip(knobs.volume.el, tipText('volume'));
    if (done) glideTo = null; else glideRaf = requestAnimationFrame(glideStep);
  }
  const glide = dv => { glideTo = clamp((glideTo ?? state.volume) + dv, 0, 1); if (!glideRaf) glideRaf = requestAnimationFrame(glideStep); };

  for (const [name, k] of Object.entries(knobs)) {
    if (name === 'speakers') continue;
    const el = k.el;
    let drag = null;
    el.addEventListener('pointerdown', ev => {
      gesture(); stopGlide();
      el.setPointerCapture(ev.pointerId);
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      drag = { x: ev.clientX, y: ev.clientY, v: knobValue(name), ang: Math.atan2(ev.clientX - cx, -(ev.clientY - cy)), cx, cy, moved: false };
      ev.preventDefault();
    });
    el.addEventListener('pointermove', ev => {
      if (!drag) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (Math.hypot(dx, dy) > 3) drag.moved = true;
      // vertical drag plus angular drag
      const ang = Math.atan2(ev.clientX - drag.cx, -(ev.clientY - drag.cy));
      let dAng = ang - drag.ang;
      if (dAng > Math.PI) dAng -= Math.PI * 2;
      if (dAng < -Math.PI) dAng += Math.PI * 2;
      const rect = el.getBoundingClientRect();
      const vertical = -dy / Math.max(80, rect.height * 1.6);
      const useAngle = Math.hypot(ev.clientX - drag.cx, ev.clientY - drag.cy) > rect.width * 0.18;
      let delta;
      if (name === 'volume') delta = useAngle ? dAng / ((VOL_ANG1 - VOL_ANG0) * Math.PI / 180) : vertical;
      else if (name === 'balance') delta = useAngle ? dAng / (270 * Math.PI / 180) * 2 : vertical * 2;
      else delta = useAngle ? dAng / (270 * Math.PI / 180) * 20 : vertical * 20;
      setKnob(name, drag.v + delta);
      showTip(el, tipText(name));
    });
    const end = () => { drag = null; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    // mouse wheel always scrolls the page unless this knob is engaged (click-to-engage); knobs also turn by click-and-drag or arrow keys
    const span = name === 'volume' ? 1 : name === 'balance' ? 2 : 20;
    clickEngage(el, {
      hover: (dx, dy) => { gesture(); stopGlide(); setKnob(name, knobValue(name) + (-dy + dx * .5) / 160 * span); showTip(el, tipText(name)); },
      wheel: name === 'volume' ? dir => { gesture(); glide(dir * 0.003); } : dir => { gesture(); setKnob(name, knobValue(name) + dir * (name === 'balance' ? 0.05 : 0.5)); showTip(el, tipText(name)); },
      wheelNotch: name === 'volume' ? 10 : undefined,
      reset: name === 'volume' ? undefined : () => setKnob(name, 0),
    });
    el.addEventListener('keydown', ev => {
      const dir = (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') ? 1 : (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') ? -1 : 0;
      if (!dir) return;
      ev.preventDefault();
      gesture();
      if (name === 'volume') { stopGlide(); setKnob(name, state.volume + dir * 0.02); }
      else if (name === 'balance') setKnob(name, state.balance + dir * 0.05);
      else setKnob(name, state[name] + dir * 0.5);
      showTip(el, tipText(name));
    });
    el.addEventListener('dblclick', () => {
      if (name === 'bass' || name === 'treble') setKnob(name, 0);
      if (name === 'balance') setKnob(name, 0);
    });
  }

  for (const [name, b] of Object.entries(buttons)) {
    b.addEventListener('pointerdown', () => { gesture(); b.classList.add('pressed'); });
    const clear = () => b.classList.remove('pressed');
    b.addEventListener('pointerup', clear);
    b.addEventListener('pointerleave', clear);
    b.addEventListener('pointercancel', clear);
    b.addEventListener('click', () => {
      gesture();
      if (name === 'power') state.power = !state.power;
      else if (name === 'mute') state.mute = !state.mute;
      else if (name === 'loudness') state.loudness = !state.loudness;
      else if (SOURCES.includes(name)) state.source = name;
      refresh();
    });
  }

  // ---------- VU needles ----------
  const bufL = new Float32Array(2048), bufR = new Float32Array(2048);
  function rms(analyser, buf) {
    if (!analyser) return 0;
    analyser.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }
  function drawNeedle(ch, t) {
    const m = meters[ch];
    const g = m.ctx;
    fitPlateCanvas(m.canvas, m.bw, m.bh);
    const w = m.bw, h = m.bh;
    g.clearRect(0, 0, w, h);
    const px = METERS[ch].pivot[0] - m.ox;
    const py = METERS[ch].pivot[1] - m.oy;
    const ang = (ARC.a0 + (ARC.a1 - ARC.a0) * clamp(t, 0, 1)) * Math.PI / 180;
    const sx = Math.sin(ang), cy = -Math.cos(ang);
    const nx = Math.cos(ang), ny = Math.sin(ang);
    const x0 = px + sx * ARC.root, y0 = py + cy * ARC.root;
    const x1 = px + sx * ARC.tip, y1 = py + cy * ARC.tip;
    const len = ARC.tip - ARC.root;
    const tipLen = len * 0.26;
    const shaftEnd = ARC.tip - tipLen;
    const xe = px + sx * shaftEnd, ye = py + cy * shaftEnd;
    // Match ST-M5 VU LEVEL needle weight: solid black tapered shaft + lacquer-red tip + soft cast shadow
    const w0 = 4.6, w1 = 2.5, wTip = 2.0;
    const night = root.dataset.theme === 'night' || containerEl.dataset.light === 'library' || (containerEl.closest && containerEl.closest('[data-light=library]'));

    const trace = (dx, dy, ax0, ay0, ax1, ay1, r0, r1) => {
      g.beginPath();
      g.moveTo(ax0 + dx + nx * r0, ay0 + dy + ny * r0);
      g.lineTo(ax1 + dx + nx * r1, ay1 + dy + ny * r1);
      g.lineTo(ax1 + dx - nx * r1, ay1 + dy - ny * r1);
      g.lineTo(ax0 + dx - nx * r0, ay0 + dy - ny * r0);
      g.closePath();
    };

    g.save();
    // Soft cast shadow onto the meter dial (matching ST-M5)
    g.save();
    g.filter = 'blur(3px)';
    g.fillStyle = night ? 'rgba(50, 20, 4, 0.50)' : 'rgba(70, 45, 25, 0.36)';
    trace(7, 6, x0, y0, x1, y1, w0, wTip);
    g.fill();
    g.restore();

    // Solid black shaft
    g.fillStyle = '#1a1411';
    trace(0, 0, x0, y0, xe, ye, w0, w1);
    g.fill();

    // Solid lacquer-red tip
    g.fillStyle = night ? '#d63620' : '#c4271c';
    trace(0, 0, xe, ye, x1, y1, w1, wTip);
    g.fill();
    g.restore();
  }

  let raf = 0, last = performance.now(), alive = true;
  function frame(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const live = graphReady && ctx && ctx.state === 'running' && state.power && !state.mute;
    const programme = state.power && !state.mute ? opts.programLevel?.(now) : null; // YouTube sources: no samples to read
    const levels = { L: programme?.[0] || 0, R: programme?.[1] || 0 };
    if (live) {
      levels.L = Math.max(levels.L, rms(audio.anL, bufL));
      levels.R = Math.max(levels.R, rms(audio.anR, bufR));
    }
    for (const ch of ['L', 'R']) {
      const m = meters[ch];
      let target = 0;
      if (levels[ch] > 1e-5) {
        // 0 VU reference near -14 dBFS RMS, lifted so musical levels sit around the 0 dB mark
        const db = 20 * Math.log10(levels[ch]) + 14;
        target = dbToT(db);
      }
      // VU ballistics: ~300 ms to settle, slight overshoot, graceful return to rest
      const omega = 2 * Math.PI * 1.6;
      const zeta = 0.72;
      const acc = omega * omega * (target - m.pos) - 2 * zeta * omega * m.vel;
      m.vel += acc * dt;
      m.pos += m.vel * dt;
      if (m.pos < 0) { m.pos = 0; m.vel = 0; }
      if (m.pos > 1.02) { m.pos = 1.02; m.vel = Math.min(0, m.vel); }
      if (target === 0 && m.pos < 0.002 && Math.abs(m.vel) < 0.01) { m.pos = 0; m.vel = 0; }
      drawNeedle(ch, m.pos);
    }
    raf = (opts.raf || requestAnimationFrame)(frame);
  }
  renderKnobs();
  renderSwitches();
  raf = (opts.raf || requestAnimationFrame)(frame);

  return {
    get input() { buildGraph(); return audio.input; },
    get output() { buildGraph(); return audio.output; },
    getState: snapshot,
    setVolume(t) { stopGlide(); setKnob('volume', t); },
    setBass(db) { setKnob('bass', db); },
    setTreble(db) { setKnob('treble', db); },
    setBalance(x) { setKnob('balance', x); },
    setSource(s) { if (SOURCES.includes(s)) { state.source = s; refresh(); } },
    setMute(v) { state.mute = !!v; refresh(); },
    setLoudness(v) { state.loudness = !!v; refresh(); },
    setSpeakers(s) { if (s === 'A' || s === 'B') { state.speakers = s; refresh(); } },
    setPower(v) { state.power = !!v; refresh(); },
    setTheme(theme) {
      state.theme = theme === 'night' || theme === 'library' ? 'night' : 'day';
      root.dataset.theme = state.theme;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf); stopGlide();
      clearTimeout(tipTimer);
      root.remove();
    },
  };
}
