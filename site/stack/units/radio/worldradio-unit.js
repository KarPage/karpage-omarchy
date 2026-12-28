import { clickEngage } from '../../click-engage.js';
import { setPlate } from '../../plates.js';
// KarPage Labs ST-M5 World Radio Receiver. One studio photograph (day and night exposure);
// everything here is laid on it in plate pixels. The knobs' rims, sheen and shadows never turn:
// only the lit pointer slot in the cap moves, and its shading is worked out for each angle.
// mountRadioUnit(el, { assetBase, theme, audioBus, stations, raf, storageKey, onThemeSync, onAudioSource })

export const STATIONS = [
  { id: 'rp-main', name: 'RADIO PARADISE', city: 'PARADISE, CA', cc: 'US', tz: 'America/Los_Angeles', bands: ['pop', 'rock'], codec: 'AAC', kbps: 320, url: 'https://stream.radioparadise.com/aac-320' },
  { id: 'fip', name: 'FIP', city: 'PARIS', cc: 'FR', tz: 'Europe/Paris', bands: ['pop'], codec: 'MP3', kbps: 128, url: 'https://icecast.radiofrance.fr/fip-midfi.mp3' },
  { id: 'kexp', name: 'KEXP', city: 'SEATTLE, WA', cc: 'US', tz: 'America/Los_Angeles', bands: ['rock', 'pop'], codec: 'AAC', kbps: 160, url: 'https://kexp.streamguys1.com/kexp160.aac' },
  { id: 'nts1', name: 'NTS RADIO 1', city: 'LONDON', cc: 'GB', tz: 'Europe/London', bands: ['elec'], codec: 'MP3', kbps: 256, url: 'https://streams.radiomast.io/nts1' },
  { id: 'fip-jazz', name: 'FIP JAZZ', city: 'PARIS', cc: 'FR', tz: 'Europe/Paris', bands: ['jazz'], codec: 'MP3', kbps: 128, url: 'https://icecast.radiofrance.fr/fipjazz-midfi.mp3' },
  { id: 'rp-rock', name: 'RADIO PARADISE ROCK', city: 'PARADISE, CA', cc: 'US', tz: 'America/Los_Angeles', bands: ['rock'], codec: 'AAC', kbps: 320, url: 'https://stream.radioparadise.com/rock-320' },
  { id: 'bbc-ws', name: 'BBC WORLD SERVICE', city: 'LONDON', cc: 'GB', tz: 'Europe/London', bands: [], tag: 'NEWS', codec: 'MP3', kbps: 56, url: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service' },
  { id: 'rp-mellow', name: 'RADIO PARADISE MELLOW', city: 'PARADISE, CA', cc: 'US', tz: 'America/Los_Angeles', bands: ['folk', 'pop'], codec: 'AAC', kbps: 320, url: 'https://stream.radioparadise.com/mellow-320' },
  { id: 'fip-groove', name: 'FIP GROOVE', city: 'PARIS', cc: 'FR', tz: 'Europe/Paris', bands: ['elec', 'pop'], codec: 'MP3', kbps: 128, url: 'https://icecast.radiofrance.fr/fipgroove-midfi.mp3' },
  { id: 'rsj', name: 'RADIO SWISS JAZZ', city: 'BASEL', cc: 'CH', tz: 'Europe/Zurich', bands: ['jazz'], codec: 'MP3', kbps: 128, url: 'https://stream.srg-ssr.ch/srgssr/rsj/mp3/128' },
  { id: 'nts2', name: 'NTS RADIO 2', city: 'LONDON', cc: 'GB', tz: 'Europe/London', bands: ['elec'], codec: 'MP3', kbps: 256, url: 'https://streams.radiomast.io/nts2' },
  { id: 'fip-world', name: 'FIP WORLD', city: 'PARIS', cc: 'FR', tz: 'Europe/Paris', bands: ['folk'], codec: 'MP3', kbps: 128, url: 'https://icecast.radiofrance.fr/fipworld-midfi.mp3' },
  { id: 'rsc', name: 'RADIO SWISS CLASSIC', city: 'BASEL', cc: 'CH', tz: 'Europe/Zurich', bands: [], tag: 'CLASSICAL', codec: 'MP3', kbps: 128, url: 'https://stream.srg-ssr.ch/srgssr/rsc_de/mp3/128' },
];

const GEO = {"W":3672,"H":890,"keys":{"power":{"x":190,"y":624,"w":142,"h":79},"m1":{"x":732,"y":630,"w":138,"h":79},"m2":{"x":885,"y":630,"w":139,"h":79},"m3":{"x":1038,"y":630,"w":140,"h":79},"m4":{"x":1193,"y":630,"w":138,"h":79},"m5":{"x":1346,"y":630,"w":138,"h":79},"m6":{"x":1499,"y":630,"w":141,"h":79},"prev":{"x":1731,"y":630,"w":163,"h":79},"play":{"x":1908,"y":630,"w":210,"h":79},"next":{"x":2133,"y":630,"w":165,"h":79},"station":{"x":2392,"y":630,"w":190,"h":79},"mute":{"x":2595,"y":630,"w":173,"h":79},"skin":{"x":2781,"y":630,"w":170,"h":79}},"tuning":{"cap":{"cx":410.6,"cy":371.6,"r":158},"body":{"cx":410.6,"cy":371.6,"r":181}},"volume":{"cap":{"cx":3261.5,"cy":371.6,"r":157},"body":{"cx":3261.5,"cy":371.6,"r":181}},"vu":{"x":2390,"y":259,"w":530,"h":288},"display":{"x":754,"y":147,"w":1554,"h":408},"lamps":{"onair":{"x":422,"y":668},"stereo":{"x":2395,"y":156},"tuned":{"x":2627,"y":156},"lock":{"x":2843,"y":156}},"dial":{"arcDeg":38,"r":330,"top":98},"tuningArc":144,"volumeArc":140};
const { W, H } = GEO;
const VU_OFF = { x: 2372, y: 246, w: 576, h: 322 }; // the meter frame inside its outer groove: flat, stepped bevel and dial
const COUNTRY = { US: 'UNITED STATES', FR: 'FRANCE', GB: 'UNITED KINGDOM', CH: 'SWITZERLAND' };
const SKINS = [['day', 'DAYLIGHT', 'BRUSHED ALUMINIUM'], ['night', 'LIBRARY NIGHT', 'AMBER LAMPLIGHT']];
const LABEL = { prev: 'Previous station', next: 'Next station', play: 'Play', station: 'Station list', mute: 'Mute', skin: 'Country: choose a country', power: 'Power' };

// 5 x 7 dot matrix, one byte per column, low bit on top
const DOTS = {};
('A7E1111117E B7F49494936 C3E41414122 D7F4141221C E7F49494941 F7F09090901 G3E4149497A H7F0808087F I00417F4100 J2040413F01 K7F08142241 L7F40404040 M7F020C027F N7F0408107F O3E4141413E P7F09090906 Q3E4151215E R7F09192946 S4649494931 T01017F0101 U3F4040403F V1F2040201F W3F4038403F X6314081463 Y0708700807 Z6151494543 '
  + '03E5149453E 100427F4000 24261514946 32141454B31 41814127F10 52745454539 63C4A494930 70171090503 83649494936 9064949291E -0808080808 .0060600000 +08083E0808 /2010080402 &3649552250').split(' ')
  .forEach(g => { DOTS[g[0]] = g.slice(1).match(/../g).map(x => parseInt(x, 16)); });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = d => d * Math.PI / 180;
const two = n => String(n).padStart(2, '0');
const pc = (v, of) => v / of * 100 + '%';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function resolveBus(bus) {
  if (!bus) return null;
  if (typeof bus.connect === 'function' && bus.context) return { ctx: bus.context, dest: bus };
  const ctx = bus.context || bus.ctx || bus.audioContext || (bus.destination && bus.createGain ? bus : null);
  return ctx && { ctx, dest: bus.input || bus.node || ctx.destination };
}

export function mountRadioUnit(host, opts = {}) {
  const base = opts.assetBase || new URL('.', import.meta.url).href;
  const store = opts.storageKey || 'stm5';
  const raf = opts.raf || requestAnimationFrame.bind(window);
  const stations = (opts.stations || STATIONS).slice();   // legacy list, kept for callers; the KP World Radio engine loads each country's Top 40
  const saved = (() => { try { return JSON.parse(localStorage.getItem(store)) || {}; } catch { return {}; } })();
  const S = {
    theme: ['night', 'library'].includes(opts.theme) ? 'night' : 'day', power: opts.power !== false,
    index: Math.max(0, stations.findIndex(s => s.id === saved.station)), vol: saved.vol ?? .7,
    mute: false, playing: false, want: false, status: 'STANDBY', panel: '', filter: '',
    mem: Array.from({ length: 6 }, (_, i) => saved.mem?.[i] ?? null), air: 0, stereo: false,
  };

  /* ---------- the photograph ---------- */
  const root = el('section', 'stm5'); root.setAttribute('aria-label', 'ST-M5 World Radio Receiver');
  for (const t of ['day', 'night']) { const i = el('img', 'plate ' + t); setPlate(i, base + 'plate/' + t + '.webp', t); i.alt = ''; i.draggable = false; root.append(i); }
  // the faceplate around the knobs and along its edges, re-laid in clean metal on the same pixel grid
  for (const t of ['day', 'night']) { const i = el('img', 'plate face ' + t); setPlate(i, base + 'plate/face-' + t + '.webp', t); i.alt = ''; i.draggable = false; root.append(i); }
  const put = (e, b, grow = 0) => { e.style.left = pc(b.x - grow, W); e.style.top = pc(b.y - grow, H); e.style.width = pc(b.w + grow * 2, W); e.style.height = pc(b.h + grow * 2, H); root.append(e); return e; };
  // lamp out: the same frame, bevel and dial under room light only, on the same pixel grid, below the needle
  const dim = {}; for (const m of ['vu']) { dim[m] = put(el('i', 'dim'), VU_OFF); for (const t of ['day', 'night']) { const i = el('img', t); setPlate(i, base + 'plate/vu-off-' + t + '.webp', t); i.alt = ''; i.draggable = false; dim[m].append(i); } }

  // one canvas per live surface, each drawn in plate pixels
  const layers = [];
  const layer = (cls, b) => {
    const c = put(el('canvas', cls), b), g = c.getContext('2d');
    const l = { c, b, g, begin() { g.setTransform(c.width / b.w, 0, 0, c.height / b.h, 0, 0); g.clearRect(0, 0, b.w, b.h); return g; } };
    layers.push(l); return l;
  };
  const glass = layer('glass', GEO.display);
  const meters = { vu: layer('meter', GEO.vu) };
  const box = k => { const c = GEO[k].cap; return { x: c.cx - c.r, y: c.cy - c.r, w: c.r * 2, h: c.r * 2 }; };
  const caps = { tuning: layer('cap', box('tuning')), volume: layer('cap', box('volume')) };
  let dirty = true;
  const fit = () => {
    const w = root.clientWidth; if (!w) return;
    const k = Math.min(1, w * (devicePixelRatio || 1) * (root.getBoundingClientRect().width / w || 1) / W);
    for (const l of layers) { l.c.width = Math.round(l.b.w * k); l.c.height = Math.round(l.b.h * k); }
    root.style.setProperty('--u', w / 1836 + 'px'); dirty = true;
  };

  const lamps = {};
  Object.entries(GEO.lamps).forEach(([n, l], i) => {
    const e = lamps[n] = put(el('i', 'lamp' + (n === 'onair' ? ' red' : n === 'lock' ? ' jade' : '')), { x: l.x - 30, y: l.y - 30, w: 60, h: 60 });
    setPlate(e, base + 'plate/lamps.webp', ''); e.style.backgroundPosition = i * 100 / 3 + '% 0';
  });

  /* ---------- keys: pressing one moves its own piece of the photograph ---------- */
  const keys = {};
  for (const [id, b] of Object.entries(GEO.keys)) {
    const k = keys[id] = put(el('button', 'key'), b); k.type = 'button'; k.dataset.control = id;
    const mem = /^m\d$/.test(id) ? +id[1] - 1 : -1;
    k.setAttribute('aria-label', mem >= 0 ? 'Preset ' + (mem + 1) : LABEL[id]);
    if (id === 'skin') { k.dataset.control = 'country'; k.title = 'Country'; k.setAttribute('aria-haspopup', 'dialog'); k.setAttribute('aria-expanded', 'false'); }
    for (const t of ['day', 'night']) {
      const f = el('i', 'cap ' + t); setPlate(f, base + 'plate/' + t + '.webp', t);
      f.style.backgroundSize = pc(W, b.w) + ' ' + pc(H, b.h); f.style.backgroundPosition = pc(b.x, W - b.w) + ' ' + pc(b.y, H - b.h); k.append(f);
    }
    if (!['prev', 'next', 'station', 'skin'].includes(id)) { const s = el('i', 'slit'); s.style.width = pc(id === 'play' ? 60 : 32, b.w); s.style.top = pc(id === 'mute' ? b.h / 2 - 5 : 16, b.h); s.style.height = pc(10, b.h); k.append(s); }
    if (id === 'play') {
      const g = el('span', 'glyph');
      g.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M5 3L21 12L5 21Z"/><path class="hold" d="M5 3h5v18H5zM14 3h5v18h-5z"/></svg>'; k.append(g);
    }
    k.addEventListener('pointerdown', e => { if (!e.button) k.classList.add('down'); if (id === 'skin') e.stopPropagation(); }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) k.addEventListener(ev, () => k.classList.remove('down'));
    if (mem < 0) k.addEventListener('click', () => press(id));
    else { // tap recalls, holding (or Shift) stores
      let timer, held;
      k.addEventListener('pointerdown', () => { held = false; timer = setTimeout(() => { held = true; store6(mem); }, 600); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) k.addEventListener(ev, () => clearTimeout(timer));
      k.addEventListener('click', e => { if (held) { held = false; return; } if (e.shiftKey) store6(mem); else recall(mem); });
    }
  }

  /* ---------- in-glass menus ---------- */
  const panel = put(el('div', 'panel'), GEO.display); panel.hidden = true;
  const status = el('p', 'sr'); status.setAttribute('role', 'status'); root.append(status);
  function menu(kind) {
    S.panel = S.panel === kind ? '' : kind; panel.hidden = !S.panel; keys.skin.setAttribute('aria-expanded', S.panel === 'skin'); keys.station.setAttribute('aria-expanded', S.panel === 'station');
    dirty = true; if (!S.panel) return;
    panel.className = 'panel ' + kind; panel.setAttribute('role', 'menu'); panel.setAttribute('aria-label', kind === 'skin' ? 'Finish' : 'Stations');
    const head = el('header', '', kind === 'skin' ? 'SKIN' : 'STATIONS'), list = el('div', 'list'), x = el('button', 'x', 'CLOSE'); x.type = 'button'; x.onclick = () => shut();
    const item = (on, no, name, sub, fn) => { const b = el('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', on); b.append(el('i', '', no), el('b', '', name), el('small', '', sub)); b.onclick = () => { fn(); shut(); }; list.append(b); };
    if (kind === 'skin') SKINS.forEach(([t, name, sub]) => item(S.theme === t, '', name, sub, () => { setTheme(t); opts.onThemeSync?.({ action: 'set-theme', unit: 'ST-M5', theme: t }); }));
    else { // countries along the top narrow the list
      const nav = el('nav'), ccs = ['', ...new Set(stations.map(s => s.cc))];
      const fill = cc => { S.filter = cc; [...nav.children].forEach((b, i) => b.setAttribute('aria-pressed', ccs[i] === cc)); list.replaceChildren(); stations.forEach((s, i) => { if (!cc || s.cc === cc) item(i === S.index, two(i + 1), s.name, s.cc, () => tune(i, true)); }); };
      for (const cc of ccs) { const b = el('button', '', cc ? COUNTRY[cc] || cc : 'ALL'); b.type = 'button'; b.onclick = () => fill(cc); nav.append(b); }
      head.append(nav); fill(ccs.includes(S.filter) ? S.filter : '');
    }
    head.append(x);
    panel.replaceChildren(head, list);
    (list.querySelector('[aria-checked=true]') || list.firstChild).focus({ preventScroll: true });
  }
  const shut = () => { if (!S.panel) return; const k = keys[S.panel]; S.panel = ''; panel.hidden = true; k.setAttribute('aria-expanded', false); if (panel.contains(root.getRootNode().activeElement)) k.focus({ preventScroll: true }); dirty = true; };
  panel.addEventListener('keydown', e => {
    const all = [...panel.querySelectorAll('.list button')], i = all.indexOf(root.getRootNode().activeElement), n = all.length;
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (e.key === 'Escape') shut(); else if (step && n) all[(i + step + n) % n].focus({ preventScroll: true }); else return;
    e.preventDefault(); e.stopPropagation();
  });
  const away = e => { if (S.panel && !e.composedPath().includes(panel) && !e.composedPath().includes(keys[S.panel])) shut(); };
  addEventListener('pointerdown', away, true);

  /* ---------- knobs: click-to-engage, drag, or arrow keys. A bare wheel always scrolls the page ---------- */
  function knob(name, spec) {
    const b = GEO[name].body, k = put(el('div', 'knob'), { x: b.cx - b.r, y: b.cy - b.r, w: b.r * 2, h: b.r * 2 });
    k.tabIndex = 0; k.setAttribute('role', 'slider'); k.setAttribute('aria-label', spec.label); k.setAttribute('aria-valuemin', spec.min); k.setAttribute('aria-valuemax', spec.max);
    let d = null, acc = 0;
    if (spec.clickStep) {
      // TUNING: pure click-to-step. No click-to-engage, no drag rotation, no wheel capture; the knob never turns.
      k.classList.add('click-step'); k.setAttribute('role', 'button'); k.removeAttribute('aria-valuemin'); k.removeAttribute('aria-valuemax');
      k.setAttribute('aria-label', spec.label); k.title = spec.label;
      const press = () => { k.classList.add('pressed'); clearTimeout(k._pt); k._pt = setTimeout(() => k.classList.remove('pressed'), 140); spec.nudge(1); };
      k.addEventListener('click', e => { e.preventDefault(); press(); });
      k.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
        e.preventDefault(); e.stopPropagation(); if (!e.repeat) press();
      });
      return k;
    }
    const angle = e => { const r = k.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
    k.addEventListener('pointerdown', e => { if (e.button) return; k.setPointerCapture(e.pointerId); d = { a: angle(e), sum: 0, far: 0, x: e.clientX, y: e.clientY }; spec.grab(); k.classList.add('held'); });
    k.addEventListener('pointermove', e => {
      if (!d) return; const a = angle(e); let t = a - d.a; if (t > 180) t -= 360; if (t < -180) t += 360;
      d.a = a; d.sum += t; d.far = Math.max(d.far, Math.hypot(e.clientX - d.x, e.clientY - d.y)); if (d.far > 3) spec.turn(d.sum);
    });
    const end = click => { if (!d) return; const still = d.far <= 3; d = null; k.classList.remove('held'); spec.drop?.(still); };
    k.addEventListener('pointerup', () => end(true)); k.addEventListener('pointercancel', () => end(false));
    // click-to-engage (shared stack controller): a still click engages; motion with no button and the wheel then turn it
    let hacc = 0;
    clickEngage(k, spec.stepPx ? {
      hover: (dx, dy) => { hacc += -dy; while (Math.abs(hacc) >= spec.stepPx) { const s = Math.sign(hacc); hacc -= s * spec.stepPx; spec.nudge(s); } },
      wheel: s => spec.nudge(s),
    } : {
      hover: (dx, dy) => spec.nudge((-dy + dx * .5) / 2.2),
      wheel: s => spec.nudge(s * 2),
    });
    k.addEventListener('keydown', e => {
      const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (!s) return; e.preventDefault(); e.stopPropagation(); spec.nudge(s);
    });
    return k;
  }
  let from = 0, preview = null;
  const lastI = Math.max(1, stations.length - 1), stepDeg = GEO.tuningArc * 2 / lastI;

  // tuning knob: click-to-engage, drag, or arrow keys; turns the milled pointer and steps stations with mechanical ticks.
  let tuneDetent = 0, tuneDrag0 = 0;
  const stepTune = dir => {
    const s = Math.sign(dir); if (!s) return;
    tuneDetent = (tuneDetent + s + 24) % 24;
    skip(s);
    tuneKnob.setAttribute('aria-valuenow', String(tuneDetent));
    dirty = true;
  };
  const tuneKnob = knob('tuning', {
    label: 'Tuning', min: 0, max: 23, stepPx: 22,
    nudge: s => stepTune(s),
    grab: () => { tuneDrag0 = 0; },
    turn: deg => {
      const steps = Math.trunc((deg - tuneDrag0) / 18);
      if (steps) { tuneDrag0 += steps * 18; stepTune(Math.sign(steps)); }
    },
  });
  const volKnob = knob('volume', { label: 'Volume', min: 0, max: 100, nudge: s => volume(S.vol + s * .02), grab: () => { from = S.vol; }, turn: deg => volume(from + deg / (GEO.volumeArc * 2)) });

  // The slot is milled into the photographed cap with a lamp behind it. Its angle aims at the engraved scale.
  const aim = (name, deg) => { const { cap, body } = GEO[name], a = rad(deg), r = body.r + 20; return Math.atan2(body.cx + Math.sin(a) * r - cap.cx, -(body.cy - Math.cos(a) * r - cap.cy)); };
  function pointer(name, deg) {
    const l = caps[name], g = l.begin(), r = GEO[name].cap.r, a = aim(name, deg), night = S.theme === 'night', on = S.power;
    const at = (d, dx = 0, dy = 0) => [r + Math.sin(a) * d + dx, r - Math.cos(a) * d + dy];
    const line = (r0, r1, w, c, dx, dy) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...at(r0, dx, dy)); g.lineTo(...at(r1, dx, dy)); g.stroke(); };
    g.lineCap = 'butt'; const r0 = r * .58, r1 = r * .91;
    line(r0 - 1, r1 + 1, 15, night ? 'rgba(255,214,164,.55)' : 'rgba(255,255,255,.9)', 1.6, 2);   // lower-right lip catches the lamp
    line(r0 - 1, r1 + 1, 14.5, night ? 'rgba(10,5,2,.9)' : 'rgba(38,33,28,.85)', -.8, -1);        // upper-left wall in shadow
    line(r0, r1, 12, '#120c07');
    if (on) { g.save(); g.shadowColor = 'rgba(255,150,48,.9)'; g.shadowBlur = night ? 16 : 7; line(r0 + 3, r1 - 3, 7, '#f39a2e'); g.restore(); line(r0 + 4, r1 - 4, 3.4, '#fff0c8'); }
    else line(r0 + 3, r1 - 3, 7, '#4a2f18');
  }

  /* ---------- signal path ---------- */
  const bus = resolveBus(opts.audioBus); let ctx, gain, anL, anR, buf, kpIn, kpAudio = [];
  function graph() {
    if (ctx) return;
    ctx = bus?.ctx || new AudioContext();
    kpIn = ctx.createGain();
    const split = ctx.createChannelSplitter(2);
    anL = ctx.createAnalyser(); anR = ctx.createAnalyser(); anL.fftSize = anR.fftSize = 1024; buf = [new Float32Array(1024), new Float32Array(1024)];
    gain = ctx.createGain();
    kpIn.connect(split); split.connect(anL, 0); split.connect(anR, 1); kpIn.connect(gain); gain.connect(bus?.dest || ctx.destination); level();
    opts.onAudioSource?.({ audio, source: kpIn, gain, context: ctx, station: cur() });
  }
  // stack-mount listens on radio.audio for 'playing' / 'error' and reads its src
  let audioHooks = [];
  const audio = {
    addEventListener(t, f, o) { audioHooks.push([t, f, o]); kpAudio.forEach(a => a.addEventListener(t, f, o)); },
    removeEventListener(t, f, o) { audioHooks = audioHooks.filter(h => h[0] !== t || h[1] !== f); kpAudio.forEach(a => a.removeEventListener(t, f, o)); },
    getAttribute(n) { for (const a of kpAudio) { const v = a.getAttribute(n); if (v) return v; } return null; },
    get src() { return this.getAttribute('src') || ''; },
  };
  // Volume staging: KP's <audio>.volume already carries the ST-M5 VOLUME (linear, st.vol / 100), and the VU tap (kpIn) reads it
  // post-element-volume, so this output gain must NOT apply S.vol again. When routed into the stack bus it only makes up the
  // TA-M5 photographed default (-7.6 dB): YouTube gets that back via tvGain = g / NOMINAL, WebAudio sources did not.
  const BUS_MAKEUP = bus ? 10 ** (7.6 / 20) : 1;
  const level = () => gain?.gain.setTargetAtTime(S.power && !S.mute ? BUS_MAKEUP : 0, ctx.currentTime, .025);

  /* ---------- KP World Radio engine: the real apps.karpage.com deck glass, mounted inside this unit ---------- */
  const shadow = root.getRootNode();
  const engine = el('div', 'kp-engine'); engine.setAttribute('aria-hidden', 'true'); root.append(engine);
  const kpPanel = el('section', 'p w-radio chip'); const kpBody = el('div', 'body'); kpPanel.append(kpBody); engine.append(kpPanel);
  const vfd = put(el('div', 'kpvfd'), GEO.display);
  // powered-off display: smoked VFD glass with faint unlit ghost traces (shown only while .stm5.off)
  const offglass = put(el('div', 'stm5-offglass'), GEO.display); offglass.setAttribute('aria-hidden', 'true');
  offglass.innerHTML = '<i class="og-scale"></i><i class="og-dots"></i><span class="og-cc">88</span><span class="og-time">88:88</span><span class="og-name">~~~~~~~~~~~~</span><span class="og-meta">~ ~ ~ ~ ~ ~ ~ ~ ~ ~</span>';
  const kpHost = el('div', 'w-radio'); const kpSlot = el('div', 'body'); kpHost.append(kpSlot); vfd.append(kpHost);
  for (const href of ['kp/deck.css', 'kp/radio.css']) { const l = el('link'); l.rel = 'stylesheet'; l.href = new URL(base + href, document.baseURI).href; shadow.insertBefore ? shadow.insertBefore(l, shadow.firstChild) : root.append(l); }
  root.insertBefore(panel, null);   // the SKIN menu stays above the glass
  const KP = { layer: shadow };
  let kpReady = false;
  graph();
  globalThis.__kpStackWx = true;
  Object.assign(KP, { context: ctx, output: kpIn });
  // loaded on demand: the stack server imports this file in Node for the legacy station list
  const kpMount = import('./kp/js/widgets/radio.js').then(m => { m.mount(kpBody, { panel: kpPanel, stack: KP }); kpAudio = KP.audio || []; for (const [t, f, o] of audioHooks) kpAudio.forEach(a => a.addEventListener(t, f, o)); for (const a of kpAudio) for (const ev of ['playing', 'pause', 'waiting', 'error', 'emptied']) a.addEventListener(ev, () => sync()); if (KP.glass) hf.append(KP.glass); if (Number.isFinite(kpState().vol)) { S.vol = kpState().vol / 100; level(); } sync(); }).catch(e => console.error('KP World Radio engine failed', e));
  const api = () => KP.api;
  const kpState = () => api()?.state?.() || {};
  const live = () => ['live', 'buffering'].includes(kpState().status);
  // the glass moves into the ST-M5 display window, inside a .rd.hf wrapper so the KP Radio styles still apply
  const hf = el('div', 'rd hf'); hf.dataset.st = 'standby'; hf.dataset.src = 'radio';
  kpSlot.append(hf);
  const fitGlass = () => { const h = vfd.clientHeight; if (h) vfd.style.setProperty('--gh', h + 'px'); };
  new ResizeObserver(fitGlass).observe(vfd); fitGlass();
  kpReady = true;

  const cur = () => { const s = kpState(); return { id: s.station || '', name: (s.station || '').toUpperCase(), cc: s.cc || '' }; };
  const statusText = () => ({ standby: 'STANDBY', buffering: 'TUNING', live: 'LIVE', paused: 'PAUSED', error: 'NO SIGNAL' })[kpState().status] || 'STANDBY';
  function start() { if (!S.power || !api()) return; if (ctx.state === 'suspended') ctx.resume(); if (!live()) api().playPause(); sync(); }
  function stop() { if (api() && live()) api().playPause(); S.playing = false; sync(); }
  function tune(i) { api()?.tuneTo(i); sync(); }
  const skip = d => { if (!S.power) return; d > 0 ? api()?.next() : api()?.prev(); sync(); };
  function volume(v) { S.vol = clamp(v, 0, 1); S.mute = false; api()?.setVol(Math.round(S.vol * 100)); level(); note('VOLUME ' + Math.round(S.vol * 100)); }
  function store6(i) { if (!S.power) return; api()?.storePreset(i); note('PRESET ' + (i + 1) + ' STORED'); }
  function recall(i) { if (!S.power) return; api()?.preset(i); sync(); }
  let noteT, noteS = ''; const note = t => { noteS = t; clearTimeout(noteT); noteT = setTimeout(() => { noteS = ''; dirty = true; }, 1800); sync(); };

  function press(id) {
    if (id === 'power') {
      S.power = !S.power;
      if (!S.power) { shut(); if (live()) api()?.playPause(); }
      level(); return sync();
    }
    if (id === 'skin') { if (!S.power) return; KP.openCountry?.(); return; }
    if (!S.power) return;
    if (id === 'play') { if (ctx.state === 'suspended') ctx.resume(); api()?.playPause(); return sync(); }
    if (id === 'prev' || id === 'next') return skip(id === 'next' ? 1 : -1);
    if (id === 'station') { KP.openStations?.(); return; }
    S.mute = !S.mute; if (!!kpState().muted !== S.mute) api()?.toggleMute(); level(); sync(); // mute
  }

  function sync() {
    dirty = true; const c = cur(), on = S.power, st = kpState(), lit = (id, v) => { keys[id].classList.toggle('lit', !!v); };
    S.playing = st.status === 'live'; S.want = live();
    root.classList.toggle('off', !on); vfd.classList.toggle('dark', !on);
    keys.play.classList.toggle('playing', S.want); keys.play.setAttribute('aria-label', S.want ? 'Pause' : 'Play');
    const mem = api()?.presets?.() || [];
    for (let i = 0; i < 6; i++) { const m = mem[i]; lit('m' + (i + 1), on && !!m?.cur); keys['m' + (i + 1)].setAttribute('aria-label', 'Preset ' + (i + 1) + (m?.name ? ': ' + m.name : ': empty') + '. Hold to store'); }
    lit('play', on && S.want); lit('mute', on && !!st.muted); keys.mute.setAttribute('aria-pressed', !!st.muted); lit('power', on);
    lamps.onair.classList.toggle('lit', S.playing && !st.muted);
    const n = Math.max(1, st.n || 1);
    tuneKnob.setAttribute('aria-description', 'Station ' + ((st.idx || 0) + 1) + ' of ' + n + ': ' + c.name); if (!tuneKnob.hasAttribute('aria-valuenow')) tuneKnob.setAttribute('aria-valuenow', String(tuneDetent)); volKnob.setAttribute('aria-valuenow', Math.round(S.vol * 100));
  }
  // KP volume starts from its own saved value; the ST-M5 knob follows it
  level();

  /* ---------- the glass ---------- */
  const JADE = '#6df0b4', JDIM = 'rgba(109,240,180,.62)', AMB = '#ffb13d', RED = '#ff4a2e';
  function matrix(g, text, x, y, w, max) {
    const p = Math.min(max, w / (text.length * 6 - 1)), cols = Math.floor(w / p + .01), r = p * .41;
    const on = new Path2D(), ghost = new Path2D();
    for (let c = 0; c < cols; c++) { const ch = DOTS[text[c / 6 | 0]], bits = c % 6 < 5 && ch ? ch[c % 6] : 0; for (let v = 0; v < 7; v++) (bits >> v & 1 ? on : ghost).rect(x + c * p + p / 2 - r, y + v * p + p / 2 - r, r * 2, r * 2); }
    g.fillStyle = 'rgba(109,240,180,.05)'; g.fill(ghost); g.fillStyle = JADE; g.shadowColor = 'rgba(63,216,164,.8)'; g.shadowBlur = 10; g.fill(on); g.shadowBlur = 0;
    return p * 7;
  }
  const type = (g, s, x, y, size, color, align = 'left', gap = .08) => { g.font = '600 ' + size + 'px "STM5 Mono",monospace'; g.letterSpacing = size * gap + 'px'; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 7; g.fillText(s, x, y); g.shadowBlur = 0; };
  const seg = (g, s, x, y, size, color, align = 'left') => { g.font = size + 'px "STM5 Seg"'; g.letterSpacing = '0px'; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(109,240,180,.055)'; g.fillText(s.replace(/\d/g, '8'), x, y); g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 11; g.fillText(s, x, y); g.shadowBlur = 0; return g.measureText(s).width; };
  const local = tz => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz || undefined, weekday: 'short', month: 'short', day: '2-digit', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true }).formatToParts(new Date()).map(x => [x.type, x.value])); return p; };
  let needleX = null;

  function drawGlass() { glass.begin(); }

  const needle = { vu: 0 }; let lvl = [0, 0];
  function drawMeter(m) {
    const l = meters[m], g = l.begin(), { w, h } = l.b, A = GEO.dial, px = w / 2, py = A.top + A.r, a = rad(-A.arcDeg + 2 * A.arcDeg * needle[m]), len = A.r + 16, night = S.theme === 'night';
    const hand = (dx, dy, c, tip) => { g.save(); g.translate(px + dx, py + dy); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(-3.4, -A.r * .36); g.lineTo(3.4, -A.r * .36); g.lineTo(1.5, -len); g.lineTo(-1.5, -len); g.fill(); if (tip) { g.fillStyle = tip; g.fillRect(-1.9, -len, 3.8, 60); } g.restore(); };
    g.save(); g.filter = 'blur(3px)'; hand(8, 7, night ? 'rgba(50,20,4,.5)' : 'rgba(70,45,25,.38)'); g.restore(); hand(0, 0, '#1a1411', '#c4271c');
  }

  /* ---------- one frame ---------- */
  let shown = '', angT = null, angV = null, alive = true, tickN = -1, lastT = 0;
  function frame(now) {
    if (!alive) return; const dt = Math.min(.1, (now - lastT) / 1000 || .016); lastT = now;
    if (S.playing) S.air += dt; else S.air = 0;
    if (kpReady && Math.floor(now / 250) !== tickN) { tickN = Math.floor(now / 250); sync(); }
    const tuned = S.playing; lamps.stereo.classList.toggle('lit', tuned && S.stereo); lamps.tuned.classList.toggle('lit', tuned); lamps.lock.classList.toggle('lit', tuned && S.air > 1.5); // LOCK: the stream has held steady
    let rms = [0, 0], side = 0;
    if (S.playing && anL) { [anL, anR].forEach((n, i) => { n.getFloatTimeDomainData(buf[i]); let q = 0; for (const v of buf[i]) q += v * v; rms[i] = Math.sqrt(q / 1024); }); for (let i = 0; i < 1024; i += 4) side += Math.abs(buf[0][i] - buf[1][i]); if (!S.stereo && side > .4) { S.stereo = true; sync(); } }
   
    const db = r => 20 * Math.log10(r + 1e-6) + 14; // 0 VU = -14 dBFS RMS
    const bar = r => clamp((db(r) + 26) / 32, 0, 1); lvl = [0, 1].map(i => { const t = bar(rms[i]); return t > lvl[i] ? t : lvl[i] + (t - lvl[i]) * Math.min(1, dt * 7); });
    const V = [[-60, 0], [-20, .0], [-10, .2], [-7, .34], [-5, .45], [-3, .58], [0, .75], [3, 1]], d = clamp(db(Math.max(...rms)), -60, 4);
    let vt = 1.03; for (let i = 1; i < V.length; i++) if (d <= V[i][0]) { const [a, x] = V[i - 1], [b, y] = V[i]; vt = x + (y - x) * (d - a) / (b - a); break; }
    if (!S.playing) vt = -.03;
    needle.vu += (vt - needle.vu) * Math.min(1, dt * 7.5);
    const stNow = kpState();
    const tFrac = (stNow.n && stNow.n > 1) ? ((stNow.idx || 0) / (stNow.n - 1)) : ((tuneDetent % 24) / 23);
    const tT = -GEO.tuningArc + 2 * GEO.tuningArc * tFrac, vT = -GEO.volumeArc + 2 * GEO.volumeArc * S.vol;
    const ease = (a, b, k) => a == null || Math.abs(b - a) < .05 ? b : a + (b - a) * Math.min(1, dt * k);
    const nT = ease(angT, tT, 14), nV = ease(angV, vT, 20), sec = Math.floor(Date.now() / 1000), key = [sec, S.air | 0].join();
    if (dirty || nT !== angT) pointer('tuning', nT); if (dirty || nV !== angV) pointer('volume', nV);
    if (dirty || key !== shown) drawGlass();
    drawMeter('vu'); angT = nT; angV = nV; shown = key; dirty = false; raf(frame);
  }

  function setTheme(t) { S.theme = ['night', 'library'].includes(t) ? 'night' : 'day'; root.dataset.theme = S.theme; dirty = true; }
  setTheme(S.theme); if (!S.power && live()) api()?.playPause(); host.append(root); sync();
  const ro = new ResizeObserver(fit); ro.observe(root); fit(); sync();
  const faces = [new FontFace('STM5 Seg', 'url(' + new URL(base + 'fonts/DSEG7Classic-Regular.woff2', document.baseURI).href + ')'), new FontFace('STM5 Mono', 'url(' + new URL(base + 'fonts/IBMPlexMono-SemiBold.woff2', document.baseURI).href + ')', { weight: '600' })];
  Promise.all(faces.map(f => { document.fonts.add(f); return f.load(); })).then(() => { dirty = true; }, () => {});
  raf(frame);

  return {
    el: root, audio, stations, setTheme, tuneTo: i => tune((i % stations.length + stations.length) % stations.length, true),
    play: start, pause: () => stop(), next: () => skip(1), prev: () => skip(-1), setVolume: volume,
    setPower: on => { if (!!on !== S.power) press('power'); },
    getState: () => ({ ...S, mem: [...S.mem], station: cur() }),
    destroy() { alive = false; stop(); ro.disconnect(); removeEventListener('pointerdown', away, true); clearTimeout(noteT); root.remove(); },
  };
}
export { mountRadioUnit as mountWorldRadioUnit };
export default mountRadioUnit;
