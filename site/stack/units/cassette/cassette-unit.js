import { clickEngage } from '../../click-engage.js';
import { mech } from '../../sound.js';
import { holdImage, setPlate } from '../../plates.js';
// KarPage Labs TC-M5 Stereo Cassette Deck: favorites on cassette.
// mountCassetteUnit(containerEl, { onThemeSync, onTrackChange, theme, base, storageKey })
// One studio photograph per light (plate/day.webp, plate/night.webp). Pressed keys, lit jewels and switch positions are
// pixel-registered frames of the same photograph; only the reels, the glass read-outs, optical covers and counter wheels are live.
// Geometry is plate pixels (3672 x 1320).

export const TCM5_GEOMETRY = {
  plate: [3672, 1320],
  faceHeight: 1247,
  tape: [598,301,1674,981],
  door: [544,256,1720,1032],
  window: [735,508,1537,781],
  label: [655,344,1594,469],
  hubs: [[919,636],[1358,636]],
  pack: [118,226],
  glass: [1950,219,2942,460],
  strip: [1918,618,3474,690],
  drums: [[3095,263,3158,339],[3179,263,3241,339],[3263,263,3326,339]],
  counterGlass: [3079,242,3343,358],
  reset: [3386,245,112,111],
  favs: [[1894,730,267,130],[2167,730,258,130],[2435,730,258,130],[2701,730,255,130],[2968,730,258,130],[3237,730,259,130]],
  keys: {"rew":[1894,934,210,186],"play":[2110,934,207,186],"stop":[2323,934,206,186],"ff":[2536,934,204,186],"eject":[2746,934,206,186]},
  knob: [3300, 1046, 100],
  levers: { power: [284, 452], repeat: [284, 890] },
  leds: {"power":[284,292],"repeat":[284,730]},
};
const LEVER_BOX = [-68, -123, 96, 153], LEVER_FRAMES = 7;
const HOLD_MS = 900, TAP_MS = 160;          // a press shorter than TAP_MS shows no save progress
const TAPE_SPEED = 509;                     // 47.6 mm/s at this cassette's size, in plate px per second
const WIND_SPEED = 9;                       // rewind / fast forward, times playing speed
const AQUA = '#7df3e1', AMBER = '#ffb347', RED = '#ff5a3c';

// Compact 5x7 VFD dot-matrix font (each entry is 7 rows of 5-bit masks, MSB on left)
const FONT5X7 = {
  ' ': [0,0,0,0,0,0,0],
  'A': [14,17,17,31,17,17,17], 'B': [30,17,17,30,17,17,30], 'C': [14,17,16,16,16,17,14],
  'D': [28,18,17,17,17,18,28], 'E': [31,16,16,30,16,16,31], 'F': [31,16,16,30,16,16,16],
  'G': [14,17,16,23,17,17,15], 'H': [17,17,17,31,17,17,17], 'I': [14,4,4,4,4,4,14],
  'J': [7,2,2,2,2,18,12],      'K': [17,18,20,24,20,18,17], 'L': [16,16,16,16,16,16,31],
  'M': [17,27,21,21,17,17,17], 'N': [17,25,21,19,17,17,17], 'O': [14,17,17,17,17,17,14],
  'P': [30,17,17,30,16,16,16], 'Q': [14,17,17,17,21,18,13], 'R': [30,17,17,30,20,18,17],
  'S': [15,16,16,14,1,1,30],   'T': [31,4,4,4,4,4,4],       'U': [17,17,17,17,17,17,14],
  'V': [17,17,17,17,17,10,4],  'W': [17,17,17,21,21,27,17], 'X': [17,17,10,4,10,17,17],
  'Y': [17,17,10,4,4,4,4],     'Z': [31,1,2,4,8,16,31],
  '0': [14,17,19,21,25,17,14], '1': [4,12,4,4,4,4,14],      '2': [14,17,1,6,8,16,31],
  '3': [30,1,1,14,1,1,30],     '4': [2,6,10,18,31,2,2],     '5': [31,16,30,1,1,17,14],
  '6': [14,16,30,17,17,17,14], '7': [31,1,2,4,8,8,8],       '8': [14,17,17,14,17,17,14],
  '9': [14,17,17,15,1,1,14],
  '-': [0,0,0,31,0,0,0],       '.': [0,0,0,0,0,12,12],      ':': [0,12,12,0,12,12,0],
  '/': [1,2,2,4,8,8,16],       '&': [12,18,20,8,21,18,13],  '+': [0,4,4,31,4,4,0],
  "'": [4,4,8,0,0,0,0],        '·': [0,0,0,4,0,0,0],        '…': [0,0,0,0,0,0,21],
  '(': [2,4,8,8,8,4,2],        ')': [8,4,2,2,2,4,8],        '!': [4,4,4,4,4,0,4],
};

const STARTER = [
  { id: 't1', videoId: 'rFZHOHl-L8A', title: 'lofi hip hop radio - beats to relax/study to', by: 'Lofi Girl', name: 'LOFI HIP HOP RADIO' },
  { id: 't2', videoId: 'Dx5qFachd3A', title: 'Relaxing Jazz Piano Radio - Slow Jazz Music', by: 'Cafe Music BGM channel', name: 'JAZZ PIANO RADIO' },
  { id: 't3', videoId: '4xDzrJKXOOY', title: 'synthwave radio - beats to chill/game to', by: 'Lofi Girl', name: 'SYNTHWAVE RADIO' },
  { id: 't4', videoId: '7NOSDKb0HlU', title: 'lofi hip hop radio - beats to study/relax to', by: 'Chillhop Music', name: 'CHILLHOP RADIO' },
  { id: 't5', videoId: 'n61ULEU7CO0', title: 'Best of lofi hip hop 2021', by: 'Lofi Girl', name: 'BEST OF LOFI 2021' },
  { id: 't6', videoId: 'M5QY2_8704o', title: 'Chillstep Music for Programming / Cyber / Coding', by: 'Chill Music Lab', name: 'CODING CHILLSTEP' },
];

const px = v => 'calc(' + v + ' * var(--u))';
function box(elm, [x0, y0, x1, y1]) {
  elm.style.left = px(x0); elm.style.top = px(y0); elm.style.width = px(x1 - x0); elm.style.height = px(y1 - y0);
}
const thumbOf = t => { const id = t && (t.videoId || /\/vi\/([\w-]{11})\//.exec(t.thumb || '')?.[1]); return id ? '/api/stack/thumb?v=' + id : ''; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Subtle mechanical cassette slack-takeup whirr + brake settle on power-on
let slackNoise = null;
function slackSound(ac) {
  const t = ac.currentTime + 0.04;
  if (!slackNoise) {
    slackNoise = new AudioBuffer({ length: 24000, sampleRate: 48000 });
    const d = slackNoise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  // Soft DC reel-motor hum rising then settling
  const osc = new OscillatorNode(ac, { type: 'triangle', frequency: 132 });
  osc.frequency.setValueAtTime(125, t);
  osc.frequency.exponentialRampToValueAtTime(215, t + 0.14);
  osc.frequency.exponentialRampToValueAtTime(148, t + 0.34);
  osc.frequency.exponentialRampToValueAtTime(92, t + 0.56);
  const og = new GainNode(ac, { gain: 0.0001 });
  og.gain.setValueAtTime(0.0001, t);
  og.gain.linearRampToValueAtTime(0.028, t + 0.06);
  og.gain.linearRampToValueAtTime(0.018, t + 0.32);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
  const lp = new BiquadFilterNode(ac, { type: 'lowpass', frequency: 480 });
  osc.connect(lp).connect(og).connect(ac.destination);
  osc.start(t); osc.stop(t + 0.6);

  // Subtle tape-guide friction hiss during take-up
  const n = new AudioBufferSourceNode(ac, { buffer: slackNoise });
  const bp = new BiquadFilterNode(ac, { type: 'bandpass', frequency: 1450, Q: 1.8 });
  const ng = new GainNode(ac, { gain: 0.0001 });
  ng.gain.setValueAtTime(0.0001, t + 0.02);
  ng.gain.linearRampToValueAtTime(0.022, t + 0.1);
  ng.gain.exponentialRampToValueAtTime(0.0002, t + 0.38);
  n.connect(bp).connect(ng).connect(ac.destination);
  n.start(t + 0.02, 0.05, 0.4);

  // Delicate mechanical brake-settle tick when reels ease back
  const tick = new AudioBufferSourceNode(ac, { buffer: slackNoise });
  const tbp = new BiquadFilterNode(ac, { type: 'bandpass', frequency: 2400, Q: 2.2 });
  const tg = new GainNode(ac, { gain: 0.0001 });
  tg.gain.setValueAtTime(0.055, t + 0.42);
  tg.gain.exponentialRampToValueAtTime(0.0002, t + 0.46);
  tick.connect(tbp).connect(tg).connect(ac.destination);
  tick.start(t + 0.42, 0.15, 0.05);
}

export function parseYouTube(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  if (/^[\w-]{11}$/.test(s)) return { videoId: s };
  let u;
  try { u = new URL(s.startsWith('http') ? s : 'https://' + s); } catch { return null; }
  if (!/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(u.hostname)) return null;
  const list = u.searchParams.get('list');
  let videoId = null;
  if (u.hostname.endsWith('youtu.be')) videoId = u.pathname.slice(1).split('/')[0];
  else if (u.searchParams.get('v')) videoId = u.searchParams.get('v');
  else { const m = u.pathname.match(/\/(embed|shorts|live|v)\/([\w-]{11})/); if (m) videoId = m[2]; }
  if (videoId && !/^[\w-]{11}$/.test(videoId)) videoId = null;
  if (list && /^[\w-]+$/.test(list) && (!videoId || u.pathname.startsWith('/playlist'))) return { listId: list, videoId: videoId || null };
  if (videoId) return { videoId, listId: list && /^[\w-]+$/.test(list) ? list : null };
  if (list && /^[\w-]+$/.test(list)) return { listId: list };
  return null;
}

let ytApiPromise = null;
function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise(resolve => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (typeof prev === 'function') prev(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    document.head.append(s);
  });
  return ytApiPromise;
}

export function mountCassetteUnit(containerEl, opts = {}) {
  const base = opts.base ?? new URL('.', import.meta.url).href;
  const storeKey = opts.storageKey || 'karpage-tc-m5';
  const G = TCM5_GEOMETRY;

  // ---------- state (same storage record as the earlier two-well deck, so saved favorites carry over) ----------
  let lib, presets, deck, pos = 0, prog = 0;   // tape id in the well, seconds, 0..1
  const fresh = () => ({ tapes: STARTER.map(t => ({ ...t })), presets: STARTER.map(t => t.id), deckA: 't1' });
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(storeKey) || 'null'); } catch { saved = null; }
  const st = saved && Array.isArray(saved.tapes) && saved.tapes.length ? saved : fresh();
  lib = st.tapes; presets = Array.isArray(st.presets) ? st.presets.slice(0, 6) : [];
  while (presets.length < 6) presets.push(null);
  const has = id => lib.some(t => t.id === id);
  deck = has(st.deckA) ? st.deckA : lib[0].id;
  let output = typeof st.output === 'number' && st.output >= 0 && st.output <= 10 ? st.output : 8;
  let repeat = st.repeat === true;
  const tape = id => lib.find(t => t.id === id) || null;
  const step = (id, n) => lib[(lib.findIndex(t => t.id === id) + n + lib.length) % lib.length].id;
  const persist = () => { try { localStorage.setItem(storeKey, JSON.stringify({ ...st, v: 1, tapes: lib, presets, deckA: deck, deckB: step(deck, 1), output, repeat })); } catch { /* storage unavailable */ } };
  const nameOf = t => t.name || t.title;

  let theme = opts.theme === 'night' || opts.theme === 'library' ? 'night' : 'day';
  let power = true, playing = false, muted = false;
  const LIVE_SIDE = 45 * 60;
  let player = null, playerReady = false, playerPromise = null, loaded = '', pollTimer = 0, live = false;

  // ---------- DOM ----------
  const root = document.createElement('div');
  root.className = 'tcm5';
  root.dataset.theme = theme;
  root.dataset.power = 'on';
  const mk = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; (parent || root).append(e); return e; };
  const src = f => new URL(base + 'plate/' + f + '.webp', document.baseURI).href;
  for (const l of ['day', 'night']) {
    const im = mk('img', 'plate ' + l); setPlate(im, src(l), l); im.alt = l === 'day' ? 'KarPage Labs TC-M5 Stereo Cassette Deck' : ''; im.draggable = false;
  }
  // a frame of the same photograph in both exposures
  const frame = (name, cls, parent) => {
    const e = mk('i', 'frame ' + (cls || ''), parent);
    for (const l of ['day', 'night']) setPlate(mk('i', l, e), src(name + '-' + l), l);
    return e;
  };
  const rect = ([x, y, w, h]) => [x, y, x + w, y + h];
  const pressKey = (b, name, label) => {
    const e = mk('button', 'key ' + name); e.type = 'button'; box(e, rect(b)); e.setAttribute('aria-label', label); e.title = label;
    frame('key-' + name, 'down', e);
    return e;
  };
  const click = kind => { const ac = window.KPStack?.context; if (ac && ac.state === 'running' && opts.tickSound !== false) mech(ac, kind); };

  // ---------- cassette, printed label artwork, and tempered-glass door ----------
  const win = G.window, reels = mk('canvas', 'reels'); box(reels, win);
  const rctx = reels.getContext('2d');
  const label = mk('div', 'label'); box(label, G.label);
  const side = mk('div', 'side', label), txt = mk('div', 'txt', label), title = mk('div', 'title', txt), by = mk('div', 'by', txt);
  const artWrap = mk('div', 'art-wrap', label);
  const artImg = mk('img', 'art', artWrap); artImg.alt = ''; artImg.draggable = false; artImg.referrerPolicy = 'no-referrer';
  let artSeq = 0;
  artImg.addEventListener('load', () => { if (artImg.naturalWidth > 0) label.classList.add('has-art'); });
  artImg.addEventListener('error', () => { label.classList.remove('has-art'); });
  side.textContent = 'A';
  const doorGlass = mk('canvas', 'door-glass'); box(doorGlass, G.door);
  const dctx = doorGlass.getContext('2d');
  const well = mk('div', 'well'); box(well, G.tape); well.tabIndex = 0; well.setAttribute('role', 'button');
  const art = {};
  for (const l of ['day', 'night']) for (const k of ['pack', 'sheen', 'hub', 'hublight']) { const im = new Image(); holdImage(im, src(k + '-' + l), l, containerEl, () => { dirty = true; kick(); }); art[k + l] = im; }
  const shade = new Image(); holdImage(shade, src('glass'), '', containerEl, () => { dirty = true; kick(); });

  // ---------- glass read-outs ----------
  const glass = mk('canvas', 'glass'); box(glass, G.glass);
  const strip = mk('canvas', 'glass'); box(strip, G.strip);
  const gctx = glass.getContext('2d'), sctx = strip.getContext('2d');
  const say = mk('div', 'sr'); say.setAttribute('role', 'status');
  let note = '', noteTimer = 0;
  const showToast = (msg, ms = 2400) => { note = msg; say.textContent = msg; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note = ''; dirty = true; kick(); }, ms); dirty = true; kick(); };

  // ---------- tape counter: printed numerals on three number wheels + optical glass lens ----------
  const strips = G.drums.map(b => {
    const drum = mk('div', 'drum'); box(drum, b);
    const s = mk('div', 'wheel', drum);
    for (let n = 0; n < 11; n++) mk('span', '', s).textContent = String(n % 10);
    return s;
  });
  const counterGlass = mk('canvas', 'counter-glass'); box(counterGlass, G.counterGlass);
  const cctx = counterGlass.getContext('2d');
  let counterVal = -1, counterZero = 0;
  function renderCounter() {
    const v = (((Math.floor(prog * 999) - counterZero) % 1000) + 1000) % 1000;
    if (v === counterVal) return;
    counterVal = v;
    [Math.floor(v / 100), Math.floor(v / 10) % 10, v % 10].forEach((n, i) => { strips[i].style.transform = 'translateY(' + (-n * 100 / 11) + '%)'; });
  }

  // ---------- controls ----------
  const keys = {};
  const LABELS = { rew: 'Rewind. Tap for 10 seconds, hold to keep winding', play: 'Play', stop: 'Stop', ff: 'Fast forward. Tap for 10 seconds, hold to keep winding', eject: 'Eject: choose or add tapes' };
  for (const [k, b] of Object.entries(G.keys)) keys[k] = pressKey(b, k, LABELS[k]);
  frame('key-playing', 'on', keys.play);
  const resetBtn = pressKey(G.reset, 'reset', 'Reset tape counter');
  const favBtns = G.favs.map((b, i) => pressKey(b, 'fav' + (i + 1), 'Favorite ' + (i + 1)));
  const leds = {};
  for (const [k, [x, y]] of Object.entries(G.leds)) { leds[k] = frame('led-' + k, 'led'); box(leds[k], [x - 30, y - 30, x + 30, y + 30]); }

  // the stack's own switches: seven photographed positions, top to bottom
  const levers = {};
  for (const [k, [cx, cy]] of Object.entries(G.levers)) {
    const e = frame('sw-' + k, 'lever'); box(e, [cx + LEVER_BOX[0], cy + LEVER_BOX[1], cx + LEVER_BOX[2], cy + LEVER_BOX[3]]);
    const hit = mk('div', 'throw'); box(hit, [cx - 56, cy - 112, cx + 56, cy + 112]);
    hit.tabIndex = 0; hit.setAttribute('role', 'switch'); hit.setAttribute('aria-label', k === 'power' ? 'Power' : 'Repeat this tape'); hit.title = k === 'power' ? 'Power' : 'Repeat this tape when it ends';
    let at = 0, goal = 0, timer = 0;
    const draw = () => { for (const i of e.children) i.style.backgroundPosition = (at / (LEVER_FRAMES - 1) * 100) + '% 0'; };
    const set = (isOn, now) => {
      goal = isOn ? 0 : LEVER_FRAMES - 1; hit.setAttribute('aria-checked', String(isOn)); clearInterval(timer);
      if (now) { at = goal; draw(); return; }
      timer = setInterval(() => { if (at === goal) { clearInterval(timer); return; } at += Math.sign(goal - at); draw(); }, 11);
    };
    const flip = want => { const cur = k === 'power' ? power : repeat; if (want === cur) return; click(k === 'power' ? 'power' : 'snap'); if (k === 'power') setPower(want); else { repeat = want; persist(); renderSwitches(); showToast(repeat ? 'REPEAT ON' : 'REPEAT OFF · NEXT TAPE FOLLOWS'); } };
    let y0 = null;
    hit.addEventListener('pointerdown', ev => { if (ev.button) return; y0 = ev.clientY; hit.setPointerCapture(ev.pointerId); });
    hit.addEventListener('pointerup', ev => { if (y0 === null) return; const dy = ev.clientY - y0; y0 = null; flip(Math.abs(dy) < 6 ? !(k === 'power' ? power : repeat) : dy < 0); });
    hit.addEventListener('pointercancel', () => { y0 = null; });
    hit.addEventListener('click', ev => { if (!ev.detail) flip(!(k === 'power' ? power : repeat)); }); // assistive and scripted presses
    hit.addEventListener('keydown', ev => { const w = { ArrowUp: true, ArrowDown: false, Enter: null, ' ': null }[ev.key]; if (w === undefined) return; ev.preventDefault(); flip(w ?? !(k === 'power' ? power : repeat)); });
    levers[k] = { set, stop: () => clearInterval(timer) };
  }

  // output level
  const knob = mk('div', 'knob');
  {
    const [x, y, r] = G.knob; box(knob, [x - r, y - r, x + r, y + r]);
    knob.tabIndex = 0; knob.setAttribute('role', 'slider'); knob.setAttribute('aria-valuemin', '0'); knob.setAttribute('aria-valuemax', '10'); knob.setAttribute('aria-label', 'Output level');
    knob.title = 'Output level. Click, move, click again';
    mk('i', '', mk('div', 'index', knob));
    let fine = output;
    const set = v => { fine = clamp(v, 0, 10); output = Math.round(fine * 10) / 10; renderKnob(); applyVolume(); persist(); showToast('OUTPUT LEVEL ' + output.toFixed(1), 1200); };
    let y0 = 0, x0 = 0, v0 = 0;
    knob.addEventListener('pointerdown', e => { if (e.button) return; knob.setPointerCapture(e.pointerId); x0 = e.clientX; y0 = e.clientY; v0 = output; });
    knob.addEventListener('pointermove', e => { if (knob.hasPointerCapture(e.pointerId) && Math.hypot(e.clientX - x0, e.clientY - y0) > 4) set(v0 + ((e.clientX - x0) * .5 - (e.clientY - y0)) / 20); });
    // the wheel always scrolls the page unless this knob is engaged
    clickEngage(knob, { engage: () => { fine = output; }, hover: (dx, dy) => set(fine + (dx * .5 - dy) / 20), wheel: s => set(fine + s * .5) });
    knob.addEventListener('keydown', e => { const s = { ArrowUp: .5, ArrowRight: .5, ArrowDown: -.5, ArrowLeft: -.5 }[e.key]; if (s) { e.preventDefault(); set(output + s); } });
  }
  function renderKnob() { knob.firstChild.style.transform = 'rotate(' + (output * 27 - 135) + 'deg)'; knob.setAttribute('aria-valuenow', String(output)); }

  // drawer
  const drawer = mk('section', 'drawer'); drawer.setAttribute('aria-label', 'Favorites tapes');
  drawer.innerHTML = '<header><b>TAPES</b><span>PASTE ANY YOUTUBE VIDEO OR PLAYLIST. HOLD A FAVORITE KEY TO KEEP THE TAPE IN THE DECK</span></header>' +
    '<div class="addrow"><input class="url" type="url" placeholder="https://www.youtube.com/watch?v=…  or  playlist?list=…" aria-label="YouTube link">' +
    '<input class="nm" type="text" maxlength="40" placeholder="Tape name (optional)" aria-label="Tape name">' +
    '<button class="add" type="button">ADD TAPE</button><button class="close" type="button">CLOSE</button></div>' +
    '<div class="msg" aria-live="polite"></div><div class="tapes"></div>';
  const urlIn = drawer.querySelector('.url'), nameIn = drawer.querySelector('.nm'), addBtn = drawer.querySelector('.add'), msg = drawer.querySelector('.msg');
  const tapesEl = drawer.querySelector('.tapes');

  const ytHost = mk('div', 'yt-host'); const ytMount = mk('div', '', ytHost);

  // ---------- rendering ----------
  const favUi = presets.map(() => ({ hold: 0, saved: 0 }));   // hold: 0..1 while a key is held; saved: end time of the confirmation
  function renderTape() {
    const t = tape(deck);
    title.textContent = nameOf(t);
    by.textContent = (t.by ? t.by + ' · ' : '') + (t.listId && !t.videoId ? 'PLAYLIST' : 'YOUTUBE');
    well.setAttribute('aria-label', nameOf(t) + '. ' + (playing ? 'Pause' : 'Play')); well.title = playing ? 'Pause' : 'Play';
    const artUrl = thumbOf(t);
    artSeq++;
    if (artUrl) {
      if (artImg.getAttribute('src') !== artUrl) {
        label.classList.remove('has-art');
        artImg.src = artUrl;
      } else if (artImg.complete && artImg.naturalWidth > 0) {
        label.classList.add('has-art');
      }
    } else {
      label.classList.remove('has-art');
      artImg.removeAttribute('src');
    }
  }
  function renderPacks() { renderCounter(); dirty = true; kick(); }
  function renderPresets() {
    favBtns.forEach((b, i) => {
      const t = tape(presets[i]);
      b.title = t ? nameOf(t) + '. Tap to play. Hold to replace it with the tape in the deck' : 'Empty. Hold to save the tape in the deck';
      b.setAttribute('aria-label', 'Favorite ' + (i + 1) + ': ' + b.title);
    });
    dirty = true; kick();
  }
  function renderSwitches(now) {
    levers.power.set(power, now); levers.repeat.set(repeat, now);
    leds.power.classList.toggle('on', power); leds.repeat.classList.toggle('on', power && repeat);
  }
  function renderAll() {
    renderTape(); renderPacks(); renderPresets(); renderSwitches();
    keys.play.classList.toggle('playing', playing); keys.play.title = playing ? 'Pause' : 'Play'; keys.play.setAttribute('aria-label', keys.play.title);
    if (drawer.classList.contains('open')) renderDrawer();
  }
  function emit() { if (typeof opts.onTrackChange === 'function') { const t = tape(deck); opts.onTrackChange(t ? { ...t } : null, { playing, deck: 'A', progress: prog }); } }

  // ---------- one loop for reels and glass; it sleeps when everything is at rest ----------
  // YouTube's player does not expose its audio samples, so the bars follow playback and output level.
  const bars = [{ v: 0, pk: 0, hold: 0 }, { v: 0, pk: 0, hold: 0 }], ang = [.35, 1.1];
  let raf = 0, lastTs = 0, speed = 0, wind = 0, windUntil = 0, slackAt = 0, buffering = false, dirty = true, staticDirty = true, glassAt = 0;
  const fit = (cv, q, [x0, y0, x1, y1]) => {
    const w = Math.round(cv.clientWidth * devicePixelRatio), h = Math.round(cv.clientHeight * devicePixelRatio);
    if (!w || !h) return 0;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const u = w / (x1 - x0); q.setTransform(u, 0, 0, u, -x0 * u, -y0 * u); q.clearRect(x0, y0, x1 - x0, y1 - y0); return u;
  };
  // wound area is conserved, so each radius follows the square root of the tape on it
  const radius = i => { const [lo, hi] = G.pack; return Math.sqrt(lo * lo + (hi * hi - lo * lo) * (i ? prog : 1 - prog)); };
  function drawReels() {
    const u = fit(reels, rctx, win); if (!u) return;
    const q = rctx, [x0, y0, x1, y1] = win, n = theme === 'night' ? 'night' : 'day';
    q.imageSmoothingQuality = 'high'; q.fillStyle = n === 'day' ? '#131110' : '#090604'; q.fillRect(x0, y0, x1 - x0, y1 - y0);
    G.hubs.forEach(([cx, cy], i) => {
      const r = radius(i), P = art['pack' + n], H = art['hub' + n]; if (!P.naturalWidth || !H.naturalWidth) return;
      q.save(); q.shadowColor = 'rgba(0,0,0,.85)'; q.shadowBlur = 16 * u; q.shadowOffsetX = 5 * u; q.shadowOffsetY = 7 * u; q.fillStyle = '#0c0908'; q.beginPath(); q.arc(cx, cy, r - 1, 0, 7); q.fill(); q.restore();
      q.save(); q.beginPath(); q.arc(cx, cy, r, 0, 7); q.clip(); q.translate(cx, cy);
      // fast winding smears the turns, like a real exposure
      const blur = Math.min(4, 1 + Math.floor(Math.abs(speed) / 2.4)), d = speed * TAPE_SPEED / r / 60;
      for (let k = 0; k < blur; k++) { q.save(); q.globalAlpha = 1 / (k + 1); q.rotate(-(ang[i] - d * k / blur)); q.drawImage(P, -P.naturalWidth / 2, -P.naturalHeight / 2); q.restore(); }
      q.globalAlpha = 1; const S = art['sheen' + n]; q.drawImage(S, -S.naturalWidth / 2, -S.naturalHeight / 2);
      q.lineWidth = 2; q.strokeStyle = 'rgba(0,0,0,.5)'; q.beginPath(); q.arc(0, 0, r - .5, 0, 7); q.stroke(); q.lineWidth = 1.2; q.strokeStyle = n === 'day' ? 'rgba(190,150,125,.34)' : 'rgba(170,110,70,.2)'; q.beginPath(); q.arc(0, 0, r - 2.4, 2.6, 5.6); q.stroke();
      q.shadowColor = 'rgba(0,0,0,.8)'; q.shadowBlur = 9 * u; q.shadowOffsetX = 3 * u; q.shadowOffsetY = 4 * u; q.fillStyle = '#080605'; q.beginPath(); q.arc(0, 0, H.naturalWidth / 2 - 6, 0, 7); q.fill(); q.shadowColor = 'transparent';
      for (let k = 0; k < blur; k++) { q.save(); q.globalAlpha = 1 / (k + 1); q.rotate(-(ang[i] - d * k / blur)); q.drawImage(H, -H.naturalWidth / 2, -H.naturalHeight / 2); q.restore(); }
      q.globalAlpha = 1; const L = art['hublight' + n]; q.drawImage(L, -L.naturalWidth / 2, -L.naturalHeight / 2);
      q.restore();
    });
    if (shade.naturalWidth) q.drawImage(shade, x0, y0);
  }

  // ---------- Tempered-glass cassette door (with reflections & subtle silkscreened markings) ----------
  function drawDoorGlass() {
    const b = G.door, u = fit(doorGlass, dctx, b); if (!u) return;
    const q = dctx, [x0, y0, x1, y1] = b, W = x1 - x0, H = y1 - y0, isN = theme === 'night';

    // 1. Deep inner cavity shadows cast by the machined aluminum door bezel
    const topSh = q.createLinearGradient(0, y0, 0, y0 + 28);
    topSh.addColorStop(0, 'rgba(0,0,0,.72)'); topSh.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = topSh; q.fillRect(x0, y0, W, 28);

    const leftSh = q.createLinearGradient(x0, 0, x0 + 22, 0);
    leftSh.addColorStop(0, 'rgba(0,0,0,.58)'); leftSh.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = leftSh; q.fillRect(x0, y0, 22, H);

    const rightSh = q.createLinearGradient(x1 - 16, 0, x1, 0);
    rightSh.addColorStop(0, 'rgba(0,0,0,0)'); rightSh.addColorStop(1, 'rgba(0,0,0,.42)');
    q.fillStyle = rightSh; q.fillRect(x1 - 16, y0, 16, H);

    const botSh = q.createLinearGradient(0, y1 - 16, 0, y1);
    botSh.addColorStop(0, 'rgba(0,0,0,0)'); botSh.addColorStop(1, 'rgba(0,0,0,.44)');
    q.fillStyle = botSh; q.fillRect(x0, y1 - 16, W, 16);

    // 2. Subtle clear tempered-glass body tint & ambient top ceiling bounce
    const amb = q.createLinearGradient(0, y0, 0, y1);
    if (isN) {
      amb.addColorStop(0, 'rgba(255,214,165,.045)');
      amb.addColorStop(0.28, 'rgba(255,210,160,.012)');
      amb.addColorStop(0.75, 'rgba(0,0,0,0)');
      amb.addColorStop(1, 'rgba(255,195,135,.025)');
    } else {
      amb.addColorStop(0, 'rgba(240,248,252,.07)');
      amb.addColorStop(0.32, 'rgba(235,245,248,.018)');
      amb.addColorStop(0.78, 'rgba(10,18,20,.015)');
      amb.addColorStop(1, 'rgba(215,235,238,.038)');
    }
    q.fillStyle = amb; q.fillRect(x0, y0, W, H);

    // 3. Diagonal studio softbox optical reflections (two realistic angled specular bands)
    q.save();
    q.beginPath(); q.rect(x0, y0, W, H); q.clip();
    const specCol = isN ? '255,218,175' : '248,252,255';
    const refA = isN ? 0.075 : 0.155;
    const refB = isN ? 0.045 : 0.095;

    // Broad primary softbox reflection sweep
    const g1 = q.createLinearGradient(x0 + W * 0.04, y0, x0 + W * 0.56, y1);
    g1.addColorStop(0.0, 'rgba(' + specCol + ',0)');
    g1.addColorStop(0.22, 'rgba(' + specCol + ',' + (refA * 0.55) + ')');
    g1.addColorStop(0.34, 'rgba(' + specCol + ',' + refA + ')');
    g1.addColorStop(0.47, 'rgba(' + specCol + ',' + (refA * 0.25) + ')');
    g1.addColorStop(0.60, 'rgba(' + specCol + ',0)');
    g1.addColorStop(0.72, 'rgba(' + specCol + ',' + refB + ')');
    g1.addColorStop(0.77, 'rgba(' + specCol + ',0)');
    g1.addColorStop(1.0, 'rgba(' + specCol + ',0)');
    q.fillStyle = g1; q.fillRect(x0, y0, W, H);

    // Crisp angled tempered-glass reflection pane (sharp-edged studio reflection)
    q.beginPath();
    q.moveTo(x0 + W * 0.14, y0);
    q.lineTo(x0 + W * 0.34, y0);
    q.lineTo(x0 + W * 0.12, y1);
    q.lineTo(x0 - W * 0.04, y1);
    q.closePath();
    const gp = q.createLinearGradient(0, y0, 0, y1);
    gp.addColorStop(0, 'rgba(' + specCol + ',' + (isN ? 0.065 : 0.13) + ')');
    gp.addColorStop(0.55, 'rgba(' + specCol + ',' + (isN ? 0.03 : 0.06) + ')');
    gp.addColorStop(1, 'rgba(' + specCol + ',' + (isN ? 0.01 : 0.025) + ')');
    q.fillStyle = gp; q.fill();

    // Fine upper-right catchlight wedge
    const g2 = q.createLinearGradient(x1 - 260, y0, x1, y0 + 280);
    g2.addColorStop(0, 'rgba(' + specCol + ',0)');
    g2.addColorStop(0.45, 'rgba(' + specCol + ',' + (isN ? 0.045 : 0.09) + ')');
    g2.addColorStop(0.65, 'rgba(' + specCol + ',0)');
    q.fillStyle = g2; q.fillRect(x1 - 380, y0, 380, 380);
    q.restore();

    // 4. Subtle silkscreened graphic printed on the inside of the tempered glass
    //    (with a tiny offset shadow behind it for physical glass-thickness parallax!)
    const drawSilk = (dx, dy, stroke, fill) => {
      q.save();
      q.translate(dx, dy);
      q.strokeStyle = stroke; q.fillStyle = fill;
      q.lineWidth = 1.6;

      // Delicate corner framing brackets & center alignment ticks around reel window
      const rx0 = 712, ry0 = 492, rx1 = 1560, ry1 = 796, leg = 20;
      q.beginPath();
      // Top-left, top-right, bottom-left, bottom-right brackets
      q.moveTo(rx0, ry0 + leg); q.lineTo(rx0, ry0); q.lineTo(rx0 + leg, ry0);
      q.moveTo(rx1 - leg, ry0); q.lineTo(rx1, ry0); q.lineTo(rx1, ry0 + leg);
      q.moveTo(rx0, ry1 - leg); q.lineTo(rx0, ry1); q.lineTo(rx0 + leg, ry1);
      q.moveTo(rx1 - leg, ry1); q.lineTo(rx1, ry1); q.lineTo(rx1, ry1 - leg);
      // Left & right reel-axis horizontal ticks
      q.moveTo(rx0 - 14, 636); q.lineTo(rx0 - 4, 636);
      q.moveTo(rx1 + 4, 636); q.lineTo(rx1 + 14, 636);
      q.stroke();

      // Subtle tape-index hairline rule + fine ticks along lower reel-window edge
      const iy = 772, ix0 = 919, ix1 = 1358;
      q.lineWidth = 1.2;
      q.beginPath();
      q.moveTo(ix0, iy); q.lineTo(ix1, iy);
      for (let k = 0; k <= 8; k++) {
        const tx = ix0 + (ix1 - ix0) * (k / 8);
        const h = k % 2 === 0 ? 7 : 4;
        q.moveTo(tx, iy - h); q.lineTo(tx, iy);
      }
      q.stroke();

      // Micro-silkscreen markings at lower corners of the tempered glass pane
      q.font = '600 13px "TCM5 Mono", ui-monospace, monospace';
      q.textBaseline = 'middle';
      q.textAlign = 'left';
      q.fillText('DIRECT DRIVE · AUTO SLACK', x0 + 34, y1 - 24);
      q.textAlign = 'right';
      q.fillText('TEMPERED GLASS · TC-M5', x1 - 34, y1 - 24);
      q.restore();
    };
    drawSilk(2, 3, 'rgba(0,0,0,.42)', 'rgba(0,0,0,.42)');
    drawSilk(0, 0, isN ? 'rgba(255,216,172,.20)' : 'rgba(236,244,246,.34)', isN ? 'rgba(255,216,172,.22)' : 'rgba(236,244,246,.36)');

    // 5. Crisp tempered-glass perimeter bevel & subtle green-neutral edge thickness
    q.lineWidth = 2.2;
    q.strokeStyle = isN ? 'rgba(255,210,160,.14)' : 'rgba(255,255,255,.32)';
    q.beginPath(); q.moveTo(x0 + 16, y0 + 1.5); q.lineTo(x1 - 16, y0 + 1.5); q.stroke();
    q.beginPath(); q.moveTo(x0 + 1.5, y0 + 16); q.lineTo(x0 + 1.5, y1 - 16); q.stroke();
    q.lineWidth = 2;
    q.strokeStyle = isN ? 'rgba(255,190,130,.08)' : 'rgba(195,228,224,.18)';
    q.beginPath(); q.moveTo(x0 + 16, y1 - 1.5); q.lineTo(x1 - 16, y1 - 1.5); q.stroke();
  }

  // ---------- Hyper-realistic optical glass over the mechanical tape counter ----------
  function drawCounterGlass() {
    const b = G.counterGlass, u = fit(counterGlass, cctx, b); if (!u) return;
    const q = cctx, [x0, y0, x1, y1] = b, W = x1 - x0, H = y1 - y0, isN = theme === 'night';
    const spec = isN ? '255,218,175' : '248,254,255';

    // 1. Deep per-aperture cavity recess shadow + subtle convex magnifier sheen inside each digit well
    G.drums.forEach(([dx0, dy0, dx1, dy1]) => {
      const dw = dx1 - dx0, dh = dy1 - dy0;
      const ts = q.createLinearGradient(0, dy0, 0, dy0 + 18);
      ts.addColorStop(0, 'rgba(0,0,0,.84)'); ts.addColorStop(1, 'rgba(0,0,0,0)');
      q.fillStyle = ts; q.fillRect(dx0, dy0, dw, 18);
      const ls = q.createLinearGradient(dx0, 0, dx0 + 10, 0);
      ls.addColorStop(0, 'rgba(0,0,0,.62)'); ls.addColorStop(1, 'rgba(0,0,0,0)');
      q.fillStyle = ls; q.fillRect(dx0, dy0, 10, dh);

      // Curved convex lens catch-light across upper third of each black wheel cavity
      const lens = q.createLinearGradient(0, dy0 + 3, 0, dy0 + 32);
      lens.addColorStop(0.00, 'rgba(' + spec + ',' + (isN ? 0.16 : 0.34) + ')');
      lens.addColorStop(0.28, 'rgba(' + spec + ',' + (isN ? 0.12 : 0.24) + ')');
      lens.addColorStop(0.55, 'rgba(' + spec + ',' + (isN ? 0.03 : 0.06) + ')');
      lens.addColorStop(1.00, 'rgba(' + spec + ',0)');
      q.fillStyle = lens; q.fillRect(dx0 + 2, dy0 + 3, dw - 4, 29);

      // Hairline bottom internal light-trap refraction inside each window
      q.fillStyle = 'rgba(' + spec + ',' + (isN ? 0.10 : 0.22) + ')';
      q.fillRect(dx0 + 4, dy1 - 3, dw - 8, 2);
    });

    // 2. Continuous thick convex acrylic/crystal lens cover across the whole counter bezel
    q.save();
    q.beginPath(); q.rect(x0, y0, W, H); q.clip();

    // Subtle cylindrical lens reflection band (upper glossy horizon + bottom internal refraction)
    const cyl = q.createLinearGradient(0, y0, 0, y1);
    cyl.addColorStop(0.00, 'rgba(' + spec + ',' + (isN ? 0.16 : 0.32) + ')');
    cyl.addColorStop(0.18, 'rgba(' + spec + ',' + (isN ? 0.10 : 0.20) + ')');
    cyl.addColorStop(0.38, 'rgba(' + spec + ',' + (isN ? 0.025 : 0.055) + ')');
    cyl.addColorStop(0.47, 'rgba(' + spec + ',0)');
    cyl.addColorStop(0.76, 'rgba(0,0,0,' + (isN ? 0.14 : 0.10) + ')');
    cyl.addColorStop(0.93, 'rgba(' + spec + ',' + (isN ? 0.10 : 0.22) + ')');
    cyl.addColorStop(1.00, 'rgba(' + spec + ',' + (isN ? 0.04 : 0.10) + ')');
    q.fillStyle = cyl; q.fillRect(x0, y0, W, H);

    // Sharp-edged diagonal studio softbox reflection sweeping across all 3 digits
    q.beginPath();
    q.moveTo(x0 + 36, y0);
    q.lineTo(x0 + 114, y0);
    q.lineTo(x0 + 54, y1);
    q.lineTo(x0 - 12, y1);
    q.closePath();
    const gSharp = q.createLinearGradient(0, y0, 0, y1);
    gSharp.addColorStop(0, 'rgba(' + spec + ',' + (isN ? 0.16 : 0.34) + ')');
    gSharp.addColorStop(0.55, 'rgba(' + spec + ',' + (isN ? 0.09 : 0.19) + ')');
    gSharp.addColorStop(1, 'rgba(' + spec + ',' + (isN ? 0.04 : 0.09) + ')');
    q.fillStyle = gSharp; q.fill();

    // Secondary crisp narrow specular reflection across the 2nd & 3rd digit
    q.beginPath();
    q.moveTo(x0 + 156, y0);
    q.lineTo(x0 + 178, y0);
    q.lineTo(x0 + 124, y1);
    q.lineTo(x0 + 104, y1);
    q.closePath();
    const gNarrow = q.createLinearGradient(0, y0, 0, y1);
    gNarrow.addColorStop(0, 'rgba(' + spec + ',' + (isN ? 0.11 : 0.24) + ')');
    gNarrow.addColorStop(1, 'rgba(' + spec + ',' + (isN ? 0.03 : 0.07) + ')');
    q.fillStyle = gNarrow; q.fill();

    // Curved top specular arc (convex lens highlight)
    q.strokeStyle = 'rgba(' + spec + ',' + (isN ? 0.22 : 0.45) + ')';
    q.lineWidth = 2.4;
    q.beginPath();
    q.moveTo(x0 + 12, y0 + 10);
    q.quadraticCurveTo(x0 + W * 0.5, y0 + 4, x1 - 12, y0 + 10);
    q.stroke();
    q.restore();

    // 3. Crisp optical glass thickness edge refraction & dark perimeter seat
    q.lineWidth = 2.2;
    q.strokeStyle = isN ? 'rgba(255,220,175,.30)' : 'rgba(255,255,255,.58)';
    q.beginPath(); q.moveTo(x0 + 7, y0 + 1.5); q.lineTo(x1 - 7, y0 + 1.5); q.stroke();
    q.lineWidth = 2;
    q.strokeStyle = isN ? 'rgba(255,205,150,.18)' : 'rgba(205,240,238,.36)';
    q.beginPath(); q.moveTo(x0 + 7, y1 - 1.5); q.lineTo(x1 - 7, y1 - 1.5); q.stroke();
    q.strokeStyle = 'rgba(0,0,0,.48)';
    q.lineWidth = 2.2;
    q.strokeRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1);
  }

  // ---------- Recessed VFD cavity + smoked glass optical helpers ----------
  const MONO = '"TCM5 Mono", ui-monospace, monospace', SEG7 = '"TCM5 Seg7", monospace', SEG14 = '"TCM5 Seg14", monospace';
  const put = (q, s, x, y, font, colour, align = 'left', glow = 7) => { q.font = font; q.textAlign = align; q.fillStyle = colour; q.shadowColor = colour; q.shadowBlur = glow; q.fillText(s, x, y); q.shadowBlur = 0; return q.measureText(s).width; };
  const clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s % 60).padStart(2, '0'); };
  const DB = [-40, -30, -20, -10, -5, 0, 3, 6], DBX = [0, .13, .29, .5, .625, .765, .875, 1];

  function drawVfdBacking(q, x0, y0, x1, y1, isNight, filamentCount = 3) {
    const W = x1 - x0, H = y1 - y0;
    // Deep smoked VFD glass cavity (authentic Futaba dark teal-charcoal tube substrate)
    const bg = q.createLinearGradient(0, y0, 0, y1);
    if (isNight) {
      bg.addColorStop(0, '#040807'); bg.addColorStop(0.5, '#060c0b'); bg.addColorStop(1, '#030606');
    } else {
      bg.addColorStop(0, '#060c0b'); bg.addColorStop(0.5, '#091110'); bg.addColorStop(1, '#050909');
    }
    q.fillStyle = bg; q.fillRect(x0, y0, W, H);

    // Subtle VFD anode micro-grid (fine horizontal phosphor scan mesh)
    q.fillStyle = 'rgba(125,243,225,.022)';
    for (let y = y0 + 4; y < y1 - 3; y += 5) q.fillRect(x0 + 4, y, W - 8, 1);

    // Ultra-fine tungsten cathode filament wires spanning the VFD tube
    q.fillStyle = power ? 'rgba(255,215,175,.05)' : 'rgba(180,200,195,.022)';
    for (let k = 1; k <= filamentCount; k++) {
      const fy = y0 + H * (k / (filamentCount + 1));
      q.fillRect(x0 + 6, fy, W - 12, 1.1);
    }

    // Deep inner shadow cast by the recessed machined aluminum bezel
    const ts = q.createLinearGradient(0, y0, 0, y0 + 20);
    ts.addColorStop(0, 'rgba(0,0,0,.92)'); ts.addColorStop(0.5, 'rgba(0,0,0,.42)'); ts.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = ts; q.fillRect(x0, y0, W, 20);

    const ls = q.createLinearGradient(x0, 0, x0 + 18, 0);
    ls.addColorStop(0, 'rgba(0,0,0,.78)'); ls.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = ls; q.fillRect(x0, y0, 18, H);

    const rs = q.createLinearGradient(x1 - 12, 0, x1, 0);
    rs.addColorStop(0, 'rgba(0,0,0,0)'); rs.addColorStop(1, 'rgba(0,0,0,.55)');
    q.fillStyle = rs; q.fillRect(x1 - 12, y0, 12, H);

    const bs = q.createLinearGradient(0, y1 - 12, 0, y1);
    bs.addColorStop(0, 'rgba(0,0,0,0)'); bs.addColorStop(1, 'rgba(0,0,0,.55)');
    q.fillStyle = bs; q.fillRect(x0, y1 - 12, W, 12);
  }

  function drawVfdGlass(q, x0, y0, x1, y1, isNight) {
    const W = x1 - x0, H = y1 - y0;
    const spec = isNight ? '255,216,172' : '244,252,255';
    q.save();
    q.beginPath(); q.rect(x0, y0, W, H); q.clip();

    // Gentle top-down glass ambient sheen
    const topSheen = q.createLinearGradient(0, y0, 0, y0 + H * 0.44);
    topSheen.addColorStop(0, 'rgba(' + spec + ',' + (isNight ? 0.055 : 0.11) + ')');
    topSheen.addColorStop(0.55, 'rgba(' + spec + ',' + (isNight ? 0.015 : 0.032) + ')');
    topSheen.addColorStop(1, 'rgba(' + spec + ',0)');
    q.fillStyle = topSheen; q.fillRect(x0, y0, W, H * 0.45);

    // Angled studio glass reflection sweep (authentic smoked VFD instrument cover)
    const diag = q.createLinearGradient(x0 + W * 0.06, y0, x0 + W * 0.52, y1);
    diag.addColorStop(0.00, 'rgba(' + spec + ',0)');
    diag.addColorStop(0.24, 'rgba(' + spec + ',' + (isNight ? 0.025 : 0.055) + ')');
    diag.addColorStop(0.36, 'rgba(' + spec + ',' + (isNight ? 0.055 : 0.115) + ')');
    diag.addColorStop(0.46, 'rgba(' + spec + ',' + (isNight ? 0.015 : 0.032) + ')');
    diag.addColorStop(0.56, 'rgba(' + spec + ',0)');
    diag.addColorStop(0.71, 'rgba(' + spec + ',' + (isNight ? 0.028 : 0.062) + ')');
    diag.addColorStop(0.76, 'rgba(' + spec + ',0)');
    diag.addColorStop(1.00, 'rgba(' + spec + ',0)');
    q.fillStyle = diag; q.fillRect(x0, y0, W, H);
    q.restore();

    // Crisp recessed glass bevel highlights & perimeter glass thickness
    q.lineWidth = 1.6;
    q.strokeStyle = isNight ? 'rgba(255,212,165,.14)' : 'rgba(255,255,255,.26)';
    q.beginPath(); q.moveTo(x0 + 3, y0 + 1.2); q.lineTo(x1 - 3, y0 + 1.2); q.stroke();
    q.strokeStyle = isNight ? 'rgba(255,196,140,.08)' : 'rgba(180,228,224,.15)';
    q.beginPath(); q.moveTo(x0 + 3, y1 - 1.2); q.lineTo(x1 - 3, y1 - 1.2); q.stroke();
    q.lineWidth = 2.4;
    q.strokeStyle = 'rgba(0,0,0,.62)';
    q.strokeRect(x0 + 0.8, y0 + 0.8, W - 1.6, H - 1.6);
  }

  // Per-cell 14-segment VFD renderer: each character sits inside its own unlit '~' ghost cell
  const cleanSeg14 = s => String(s || '').toUpperCase().replace(/[^A-Z0-9 .:\-\/+]/g, ' ').replace(/\s+/g, ' ').trim();
  function drawSeg14Cells(q, text, x0, y, size, cellW, count, colour, glow, isOn) {
    const s = cleanSeg14(text).slice(0, count);
    q.font = size + 'px ' + SEG14;
    q.textAlign = 'center';
    q.textBaseline = 'middle';
    const ghostCol = isOn ? 'rgba(125,243,225,.085)' : 'rgba(125,243,225,.042)';
    for (let i = 0; i < count; i++) {
      const cx = x0 + (i + 0.5) * cellW;
      // Unlit 14-segment ghost cell
      q.shadowBlur = 0;
      q.fillStyle = ghostCol;
      q.fillText('~', cx, y);
      // Lit 14-segment phosphor character (dual-pass bloom + crisp core)
      if (isOn && i < s.length && s[i] !== ' ') {
        q.fillStyle = colour;
        q.shadowColor = colour;
        q.shadowBlur = glow;
        q.fillText(s[i], cx, y);
        q.shadowBlur = glow * 0.25;
        q.fillStyle = '#ebfffb';
        q.globalAlpha = 0.35;
        q.fillText(s[i], cx, y);
        q.globalAlpha = 1;
        q.shadowBlur = 0;
      }
    }
  }

  // 7-segment VFD clock with pixel-aligned unlit 88:88 ghost segments
  function drawSeg7Clock(q, str, rightX, y, size, colour, glow, isOn) {
    const ghost = str.replace(/[0-9]/g, '8');
    q.font = size + 'px ' + SEG7;
    q.textAlign = 'right';
    q.textBaseline = 'middle';
    q.shadowBlur = 0;
    q.fillStyle = isOn ? 'rgba(125,243,225,.10)' : 'rgba(125,243,225,.048)';
    q.fillText(ghost, rightX, y);
    if (isOn) {
      q.fillStyle = colour;
      q.shadowColor = colour;
      q.shadowBlur = glow;
      q.fillText(str, rightX, y);
      q.shadowBlur = glow * 0.25;
      q.fillStyle = '#ebfffb';
      q.globalAlpha = 0.35;
      q.fillText(str, rightX, y);
      q.globalAlpha = 1;
      q.shadowBlur = 0;
    }
  }

  // 5x7 dot-matrix VFD text renderer (with faint unlit 5x7 phosphor dot cells!)
  function drawDotMatrix(q, text, cx, cy, pitch, dotR, colour, glow, maxChars, isOn, drawGrid = true) {
    const s = String(text || '').toUpperCase().slice(0, maxChars);
    const cols = Math.max(s.length, drawGrid ? maxChars : s.length);
    const charW = 5 * pitch, gap = pitch * 1.15, step = charW + gap;
    const totalW = cols * step - gap;
    const xStart = cx - totalW / 2;
    const yStart = cy - 3.5 * pitch + pitch * 0.5;
    const textOffset = Math.floor((cols - s.length) / 2);

    // Pass 1: unlit phosphor dot-matrix cells
    if (drawGrid) {
      q.shadowBlur = 0;
      q.fillStyle = isOn ? 'rgba(125,243,225,.068)' : 'rgba(125,243,225,.036)';
      for (let c = 0; c < cols; c++) {
        const bx = xStart + c * step;
        for (let r = 0; r < 7; r++) {
          const py = yStart + r * pitch;
          for (let col = 0; col < 5; col++) {
            q.fillRect(bx + col * pitch - dotR, py - dotR, dotR * 2, dotR * 2);
          }
        }
      }
    }
    if (!isOn || !s.length) return;

    // Pass 2: lit glowing VFD phosphor dots
    q.fillStyle = colour;
    q.shadowColor = colour;
    q.shadowBlur = glow;
    for (let i = 0; i < s.length; i++) {
      const bm = FONT5X7[s[i]] || FONT5X7[' '];
      const bx = xStart + (textOffset + i) * step;
      for (let r = 0; r < 7; r++) {
        const row = bm[r];
        if (!row) continue;
        const py = yStart + r * pitch;
        for (let col = 0; col < 5; col++) {
          if (row & (16 >> col)) q.fillRect(bx + col * pitch - dotR, py - dotR, dotR * 2, dotR * 2);
        }
      }
    }
    // Hot phosphor core highlight
    q.shadowBlur = 0;
    q.fillStyle = 'rgba(255,255,255,.46)';
    const cr = dotR * 0.55;
    for (let i = 0; i < s.length; i++) {
      const bm = FONT5X7[s[i]] || FONT5X7[' '];
      const bx = xStart + (textOffset + i) * step;
      for (let r = 0; r < 7; r++) {
        const row = bm[r];
        if (!row) continue;
        const py = yStart + r * pitch;
        for (let col = 0; col < 5; col++) {
          if (row & (16 >> col)) q.fillRect(bx + col * pitch - cr, py - cr, cr * 2, cr * 2);
        }
      }
    }
  }

  function drawGlass() {
    const b = G.glass, u = fit(glass, gctx, b); if (!u) return;
    const q = gctx, [x0, y0, x1, y1] = b, L = x0 + 34, R = x1 - 34, isN = theme === 'night';
    q.textBaseline = 'middle';

    // 1. Recessed smoked VFD cavity & filaments (visible even when powered off)
    drawVfdBacking(q, x0, y0, x1, y1, isN, 3);

    // 2. Top readout row: 14-segment VFD mode + 14-segment VFD track title + 7-segment VFD clock / LIVE badge
    const mode = wind || windUntil ? (speed < 0 ? 'REWIND' : 'F.FWD') : playing ? (buffering ? 'LOAD' : 'PLAY') : prog > 0 ? 'PAUSE' : 'STOP';
    drawSeg14Cells(q, mode, L, y0 + 43, 25, 22, 6, playing ? AMBER : AQUA, 7 * u, power);

    const msg = note || nameOf(tape(deck));
    drawSeg14Cells(q, msg, L + 158, y0 + 43, 23, 24.5, 22, note ? AMBER : AQUA, 6.5 * u, power);

    if (live && power) {
      // Iconic glowing red VFD boxed LIVE indicator
      const bx = R - 118, by = y0 + 24, bw = 118, bh = 38;
      q.strokeStyle = RED; q.lineWidth = 2; q.shadowColor = RED; q.shadowBlur = 7 * u;
      q.strokeRect(bx, by, bw, bh);
      q.fillStyle = 'rgba(255,90,60,.14)'; q.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
      q.shadowBlur = 0;
      drawSeg14Cells(q, 'LIVE', bx + 10, y0 + 43, 22, 24.5, 4, RED, 8 * u, true);
    } else {
      drawSeg7Clock(q, clock(pos), R, y0 + 44, 29, AQUA, 7 * u, power);
    }

    // Fine phosphor divider rule
    q.fillStyle = power ? 'rgba(125,243,225,.24)' : 'rgba(125,243,225,.07)';
    q.fillRect(L, y0 + 74, R - L, 1.5);

    // 3. Peak Level VFD Meters (L / R) with beveled phosphor pads & unlit ghost segments
    const X0 = L + 42, X1 = R - 44, n = 48, sw = (X1 - X0) / n, rows = [[y0 + 92, y0 + 126], [y0 + 178, y0 + 212]];
    rows.forEach(([a, z], r) => {
      const chCol = power ? AQUA : 'rgba(125,243,225,.16)';
      put(q, r ? 'R' : 'L', L, (a + z) / 2 + 1, '600 26px ' + MONO, chCol, 'left', power ? 6 * u : 0);
      const m = bars[r], lit = power ? (playing ? Math.max(1, Math.round(m.v * n)) : Math.round(m.v * n)) : 0;
      const pk = power ? Math.round(m.pk * n) - 1 : -1;
      for (let i = 0; i < n; i++) {
        const f = (i + .5) / n, c = f > .765 ? RED : f > .625 ? AMBER : AQUA;
        const isPk = i === pk && pk > 0, on = power && (i < lit || isPk);
        const sx = X0 + i * sw, bw = sw - 4.2, bh = z - a;
        if (on) {
          q.fillStyle = c; q.shadowColor = c; q.shadowBlur = (isPk ? 10 : 7) * u;
          q.fillRect(sx, a, bw, bh);
          q.shadowBlur = 0;
          // Bright phosphor inner core highlight
          q.fillStyle = 'rgba(255,255,255,.32)';
          q.fillRect(sx + 1.5, a + 2, Math.max(1, bw - 3), bh - 4);
        } else {
          // Authentic dark unlit VFD phosphor pad
          q.globalAlpha = power ? 0.14 : 0.075;
          q.fillStyle = c;
          q.fillRect(sx, a, bw, bh);
          q.globalAlpha = 1;
          q.strokeStyle = 'rgba(0,0,0,.35)';
          q.lineWidth = 1;
          q.strokeRect(sx + 0.5, a + 0.5, bw - 1, bh - 1);
        }
      }
      q.shadowBlur = 0;
    });

    // Scale markings + subtle over-0dB red phosphor rule + tick marks
    const sy = y0 + 152;
    const redStart = X0 + DBX[5] * (X1 - X0) + 12;
    q.fillStyle = power ? 'rgba(255,90,60,.45)' : 'rgba(255,90,60,.12)';
    q.fillRect(redStart, sy - 16, X1 - redStart, 1.8);
    q.fillRect(redStart, sy + 14, X1 - redStart, 1.8);
    DB.forEach((d, i) => {
      const tx = X0 + DBX[i] * (X1 - X0) - (i ? 2 : -10);
      const col = d > 0 ? (power ? RED : 'rgba(255,90,60,.16)') : (power ? AQUA : 'rgba(125,243,225,.16)');
      put(q, d > 0 ? '+' + d : String(d).replace('-', '\u2212'), tx, sy, '600 19px ' + MONO, col, 'center', power ? 3 * u : 0);
      // Tiny VFD scale ticks above & below
      q.fillStyle = col;
      q.globalAlpha = power ? 0.45 : 0.18;
      q.fillRect(X0 + DBX[i] * (X1 - X0) - 0.8, y0 + 131, 1.6, 5);
      q.fillRect(X0 + DBX[i] * (X1 - X0) - 0.8, y0 + 168, 1.6, 5);
      q.globalAlpha = 1;
    });
    put(q, 'dB', R, sy, '600 19px ' + MONO, power ? AQUA : 'rgba(125,243,225,.16)', 'right', power ? 3 * u : 0);

    // 4. Smoked glass optical cover with reflections & recessed bevel
    drawVfdGlass(q, x0, y0, x1, y1, isN);
  }

  // Wrap favorite name into 1 or 2 crisp dot-matrix lines
  function wrapMatrix(s, maxCols) {
    const words = String(s || '').toUpperCase().replace(/[^A-Z0-9 .:\-\/+&']/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const out = [''];
    for (const w of words) {
      const cand = (out[out.length - 1] + ' ' + w).trim();
      if (cand.length <= maxCols || !out[out.length - 1]) out[out.length - 1] = cand;
      else out.push(w);
    }
    if (out.length > 2) out.splice(1, out.length, out.slice(1).join(' '));
    return out.map(t => t.length <= maxCols ? t : t.slice(0, maxCols - 1).trimEnd() + '…');
  }

  function drawStrip(ts) {
    const b = G.strip, u = fit(strip, sctx, b); if (!u) return;
    const q = sctx, [x0, y0, x1, y1] = b, cy = (y0 + y1) / 2, isN = theme === 'night';

    // 1. Recessed smoked VFD cavity (visible even when powered off!)
    drawVfdBacking(q, x0, y0, x1, y1, isN, 1);

    // 2. Six 5x7 dot-matrix VFD preset bays
    G.favs.forEach(([x, , w], i) => {
      const a = Math.max(x + 4, x0), z = Math.min(x + w - 4, x1), c = (a + z) / 2, f = favUi[i], t = tape(presets[i]), here = t && t.id === deck;
      if (i) {
        q.fillStyle = 'rgba(0,0,0,.65)'; q.fillRect(x - 8, y0 + 6, 3, y1 - y0 - 12);
        q.fillStyle = power ? 'rgba(125,243,225,.22)' : 'rgba(125,243,225,.07)'; q.fillRect(x - 6.5, y0 + 10, 1.4, y1 - y0 - 20);
      }
      if (!power) {
        // Unlit 5x7 dot-matrix cells visible behind the smoked glass when powered off
        drawDotMatrix(q, '', c, cy - 14, 2.75, 1.0, AQUA, 0, 11, false, true);
        drawDotMatrix(q, '', c, cy + 14, 2.75, 1.0, AQUA, 0, 11, false, true);
        return;
      }
      if (f.saved > ts) {
        q.fillStyle = AMBER; q.shadowColor = AMBER; q.shadowBlur = 12 * u;
        q.fillRect(a + 6, y0 + 9, z - a - 12, y1 - y0 - 18); q.shadowBlur = 0;
        drawDotMatrix(q, 'SAVED', c, cy, 3.4, 1.25, '#1a0f03', 0, 5, true, false);
        return;
      }
      if (f.hold > 0) {
        q.fillStyle = 'rgba(255,179,71,.18)'; q.fillRect(a + 6, y0 + 9, z - a - 12, y1 - y0 - 18);
        q.fillStyle = 'rgba(255,179,71,.62)'; q.fillRect(a + 6, y0 + 9, (z - a - 12) * f.hold, y1 - y0 - 18);
        drawDotMatrix(q, 'SAVING', c, cy, 3.2, 1.15, '#fff3dc', 5 * u, 6, true, false);
        return;
      }
      if (!t) {
        drawDotMatrix(q, 'EMPTY', c, cy, 2.9, 1.05, 'rgba(125,243,225,.42)', 2 * u, 10, true, true);
        return;
      }
      const on = here && playing, col = here ? AMBER : AQUA, pad = here ? 26 : 0;
      const maxCols = here ? 10 : 12;
      const tx = wrapMatrix(nameOf(t), maxCols);
      if (here) {
        // Glowing phosphor Play/Pause icon
        q.fillStyle = col; q.shadowColor = col; q.shadowBlur = 8 * u;
        const px0 = a + 14;
        q.beginPath();
        if (on) { q.moveTo(px0, cy - 11); q.lineTo(px0 + 17, cy); q.lineTo(px0, cy + 11); }
        else { q.rect(px0, cy - 10, 5.5, 20); q.rect(px0 + 10, cy - 10, 5.5, 20); }
        q.fill(); q.shadowBlur = 0;
      }
      if (tx.length === 1) {
        drawDotMatrix(q, tx[0], c + pad / 2, cy, 2.85, 1.05, col, (here ? 6 : 3.5) * u, maxCols, true, true);
      } else {
        drawDotMatrix(q, tx[0], c + pad / 2, cy - 14.5, 2.65, 0.98, col, (here ? 6 : 3.5) * u, maxCols, true, true);
        drawDotMatrix(q, tx[1], c + pad / 2, cy + 14.5, 2.65, 0.98, col, (here ? 6 : 3.5) * u, maxCols, true, true);
      }
    });

    // 3. Smoked glass optical cover with reflections & recessed bevel
    drawVfdGlass(q, x0, y0, x1, y1, isN);
  }

  function targets(ts) {
    if (!playing || buffering || !power) return [0, 0];
    const t = ts / 1000, g = (.42 + output * .042) * (muted || !output ? .0 : 1);
    const beat = Math.pow(1 - (t * 1.45 % 1), 2.4), swell = .5 + .5 * Math.sin(t * .37);
    const m = ph => clamp(g * (.62 + .16 * swell + .24 * beat + .07 * Math.sin(t * 5.1 + ph) + .05 * Math.sin(t * 11.3 + ph * 2)), 0, 1);
    return [m(0), m(1.7)];
  }
  const ease = (dt, tau) => 1 - Math.exp(-dt / tau);
  function loop(ts) {
    raf = requestAnimationFrame(loop);
    const dt = lastTs ? Math.min(100, ts - lastTs) : 16; lastTs = ts;
    if (windUntil && ts > windUntil && !wind) windUntil = 0;
    if (!power || playing || wind || windUntil) slackAt = 0;

    // reels: spin up and coast down like motors with some mass; on power-on, briefly take up tape slack and settle back
    let goal = 0, tau = 90;
    if (wind || windUntil) { goal = windDir * WIND_SPEED; tau = 120; }
    else if (playing && !buffering && power) { goal = 1; tau = 120; }
    else if (slackAt && power) {
      const st = Math.max(0, ts - slackAt);
      if (st < 340) { goal = Math.sin((st / 340) * Math.PI) * 2.25; tau = 38; }
      else if (st < 680) { goal = -Math.sin(((st - 340) / 340) * Math.PI) * 0.78; tau = 44; }
      else { slackAt = 0; goal = 0; tau = 60; }
    }
    speed += (goal - speed) * ease(dt, tau);
    if (!goal && !slackAt && Math.abs(speed) < .01) speed = 0;
    if (speed) for (const i of [0, 1]) ang[i] = (ang[i] + speed * TAPE_SPEED / radius(i) * dt / 1000) % (Math.PI * 2);
    let busy = !!(speed || goal || slackAt);
    if (seen && (busy || dirty)) drawReels();
    if (seen && staticDirty) { drawDoorGlass(); drawCounterGlass(); staticDirty = false; }
    if (ts - glassAt > 31 || dirty) {
      const gd = Math.min(100, ts - glassAt); glassAt = ts;
      targets(ts).forEach((v, i) => {
        const b = bars[i];
        b.v += (v - b.v) * (v > b.v ? .55 : .14); if (b.v < .004) b.v = 0;
        if (b.v >= b.pk) { b.pk = b.v; b.hold = 900; } else if ((b.hold -= gd) < 0) b.pk = Math.max(0, b.pk - gd * .0006);
      });
      if (seen) { drawGlass(); drawStrip(ts); } dirty = false;
    }
    if (bars.some(b => b.v || b.pk) || favUi.some(f => f.hold || f.saved > ts)) busy = true;
    if (favUi.some(f => f.saved && f.saved <= ts)) { favUi.forEach(f => { if (f.saved <= ts) f.saved = 0; }); dirty = true; busy = true; }
    if (!busy && !dirty && !staticDirty) { cancelAnimationFrame(raf); raf = 0; lastTs = 0; }
  }
  let seen = true;   // off screen, the reels keep turning but nothing is painted
  const watcher = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { dirty = true; staticDirty = true; kick(); } }); watcher.observe(root);
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const sizer = new ResizeObserver(() => { dirty = true; staticDirty = true; kick(); }); for (const c of [reels, glass, strip, doorGlass, counterGlass]) sizer.observe(c);
  const fonts = new URL(base + '../../fonts/', document.baseURI).href;
  Promise.all([
    new FontFace('TCM5 Seg7', 'url(' + fonts + 'DSEG7Classic-Regular.woff2)'),
    new FontFace('TCM5 Seg14', 'url(' + fonts + 'DSEG14Classic-Regular.woff2)'),
    new FontFace('TCM5 Mono', 'url(' + fonts + 'IBMPlexMono-SemiBold.woff2)', { weight: '600' }),
  ].map(f => { document.fonts.add(f); return f.load(); })).then(() => { dirty = true; staticDirty = true; kick(); }, () => {});

  // ---------- YouTube ----------
  const keyOf = t => (t.listId ? 'list:' + t.listId + '|' : '') + (t.videoId || '');
  function ensurePlayer() {
    return playerPromise ||= loadYouTubeApi().then(YT => new Promise(resolve => {
      player = new YT.Player(ytMount, {
        width: 200, height: 120,
        host: 'https://www.youtube-nocookie.com',
        playerVars: { enablejsapi: 1, playsinline: 1, controls: 0, rel: 0, origin: location.origin },
        events: {
          onReady: () => { playerReady = true; applyVolume(); resolve(player); },
          onStateChange: e => onPlayerState(e.data),
          onError: () => { showToast('TAPE UNREADABLE · SKIPPING', 2400); if (playing) setTimeout(() => { if (playing) skip(1); }, 1600); },
        },
      });
    }));
  }
  function applyVolume() { if (!playerReady) return; try { player.setVolume(Math.round(output * 10)); muted ? player.mute() : player.unMute(); } catch {} }
  function setMuted(m) { muted = m; applyVolume(); renderSwitches(); }
  function startTape() {
    const t = tape(deck), key = keyOf(t);
    ensurePlayer().then(p => {
      if (!playing || keyOf(tape(deck)) !== key) return;   // superseded while loading
      if (loaded === key) p.playVideo();
      else if (t.listId) { loaded = key; p.loadPlaylist({ list: t.listId, listType: 'playlist', index: 0 }); }
      else { loaded = key; p.loadVideoById(t.videoId, Math.floor(pos)); }
      applyVolume();
    }).catch(() => showToast('YOUTUBE UNAVAILABLE', 2400));
  }
  function onPlayerState(s) {
    buffering = s === 3 || s === -1;
    if (s === 1) { if (!power) { try { player.pauseVideo(); } catch {} return; } if (!playing) { playing = true; renderAll(); emit(); } startPoll(); kick(); }
    else if (s === 2) { if (playing) { playing = false; renderAll(); emit(); } }
    else if (s === 0) {
      let inList = false;   // playlists end per item; only advance when the whole tape is finished
      try { const pl = player.getPlaylist(), i = player.getPlaylistIndex(); inList = Array.isArray(pl) && i < pl.length - 1; } catch {}
      if (!inList && playing) tapeEnded();
    }
  }
  function tapeEnded() {
    loaded = ''; rewind();
    if (!repeat) { deck = step(deck, 1); }
    startTape(); persist(); renderAll(); emit();
  }
  function startPoll() {
    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (!playerReady || !playing) { clearInterval(pollTimer); return; }
      try {
        const len = player.getDuration() || 0, c = player.getCurrentTime() || 0;
        live = len > 24 * 3600;
        try { const vd = player.getVideoData(); live = live || !!(vd && (vd.isLive || vd.isWindowedLive)); } catch {}
        // live radio has no end: roll the tape by listening time (one side = 45 min)
        if (live) { prog = (prog + .5 / LIVE_SIDE) % 1; pos = c; }
        else if (len > 0) { prog = clamp(c / len, 0, 1); pos = c; }
        renderPacks();
      } catch {}
    }, 500);
  }

  // ---------- transport ----------
  const rewind = () => { prog = 0; pos = 0; counterZero = 0; };
  function play() {
    if (!power) setPower(true, true);
    if (prog >= 1) rewind();
    playing = true; slackAt = 0; startTape(); persist(); renderAll(); emit();
  }
  function pause() { if (playerReady) { try { player.pauseVideo(); } catch {} } playing = false; renderAll(); emit(); }
  function stop() {
    if (playerReady) { try { player.pauseVideo(); player.seekTo(0, true); } catch {} }
    playing = false; rewind(); renderAll(); emit();
  }
  const toggle = () => { click('clunk'); playing ? pause() : play(); };
  function load(id, autoplay) {
    deck = id; rewind(); loaded = ''; live = false;
    if (autoplay && power) { playing = true; slackAt = 0; startTape(); } else { if (playing) pause(); playing = false; }
    persist(); renderAll(); emit();
  }
  const skip = n => load(step(deck, n), playing);
  let windDir = 1;
  function seek(s) {
    if (!power) return;
    windDir = Math.sign(s); windUntil = performance.now() + 650; kick();
    if (playerReady && loaded) { try { const len = player.getDuration(), t = clamp(player.getCurrentTime() + s, 0, len && len < 24 * 3600 ? Math.max(0, len - 1) : Infinity); player.seekTo(t, true); pos = t; if (len && !live) prog = clamp(t / len, 0, 1); } catch {} }
    renderPacks();
  }
  function setPower(isOn, fromPlay = false) {
    const wasOn = power;
    power = isOn; root.dataset.power = isOn ? 'on' : 'off';
    if (!isOn) {
      slackAt = 0;
      if (playing) pause();
    } else if (!wasOn && !fromPlay) {
      // Brief slack-takeup spin & settle back when powered on (without starting playback)
      slackAt = performance.now();
      const ac = window.KPStack?.context;
      if (ac && ac.state === 'running' && opts.tickSound !== false) slackSound(ac);
    }
    renderAll();
    dirty = true; kick();
  }
  function saveFav(i) {
    const cur = tape(deck);
    presets[i] = cur.id; persist(); favUi[i].hold = 0; favUi[i].saved = performance.now() + 1500; renderPresets(); click('snap');
    showToast('SAVED TO FAVORITE ' + (i + 1));
  }

  const on = (b, fn) => b.addEventListener('click', fn);
  on(well, toggle); well.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  on(keys.play, toggle);
  on(keys.stop, () => { click('clunk'); stop(); });
  on(keys.eject, () => { click('clunk'); toggleDrawer(); });
  on(resetBtn, () => { click('press'); counterZero = Math.floor(prog * 999); renderCounter(); });
  // rewind and fast forward: a tap winds 10 seconds, holding keeps winding
  for (const [k, s] of [['rew', -10], ['ff', 10]]) {
    const b = keys[k]; let timer = 0;
    const end = () => { clearInterval(timer); timer = 0; if (wind) { wind = 0; windUntil = performance.now() + 60; dirty = true; kick(); } };
    b.addEventListener('pointerdown', e => { if (e.button || !power) return; b.setPointerCapture(e.pointerId); click('press'); seek(s); clearInterval(timer); timer = setInterval(() => { wind = 1; seek(s); }, 500); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seek(s); } });
  }

  // favorites: tap plays, holding saves the tape in the deck
  favBtns.forEach((b, i) => {
    let t0 = 0, tick = 0, down = false;
    const clear = () => { cancelAnimationFrame(tick); down = false; if (favUi[i].hold) { favUi[i].hold = 0; dirty = true; kick(); } };
    const tap = () => {
      const t = tape(presets[i]);
      if (!t) { showToast('FAVORITE ' + (i + 1) + ' IS EMPTY · HOLD TO SAVE'); return; }
      if (!power) setPower(true, true);
      if (t.id === deck && loaded) { if (!playing) play(); return; }
      load(t.id, true);
    };
    const run = () => {
      if (!down) return;
      const f = (performance.now() - t0 - TAP_MS) / (HOLD_MS - TAP_MS);
      if (f >= 1) { clear(); saveFav(i); return; }
      if (f > 0) { favUi[i].hold = Math.max(.01, f); dirty = true; kick(); }
      tick = requestAnimationFrame(run);
    };
    b.addEventListener('pointerdown', e => { if (e.button) return; click('press'); down = true; t0 = performance.now(); if (power) tick = requestAnimationFrame(run); });
    b.addEventListener('pointerup', () => { if (!down) return; const early = performance.now() - t0 < 450; clear(); if (early || !power) tap(); else showToast('KEEP HOLDING TO SAVE'); });
    b.addEventListener('pointerleave', clear);
    b.addEventListener('pointercancel', clear);
    b.addEventListener('keydown', e => { if (e.repeat) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.shiftKey ? saveFav(i) : tap(); } });
    b.addEventListener('contextmenu', e => e.preventDefault());
  });

  // ---------- drawer ----------
  function renderDrawer() {
    tapesEl.innerHTML = '';
    lib.forEach((t, i) => {
      const row = document.createElement('div'); row.className = 'tape' + (t.id === deck ? ' current' : '');
      const img = document.createElement('img'); img.src = thumbOf(t); img.alt = ''; img.referrerPolicy = 'no-referrer';
      const info = document.createElement('div');
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = t.name || t.title;
      const sub = document.createElement('div'); sub.className = 'sub';
      const slot = presets.indexOf(t.id);
      sub.textContent = 'TAPE ' + String(i + 1).padStart(2, '0') + (slot >= 0 ? ' · FAVORITE ' + (slot + 1) : '') + (t.listId ? ' · PLAYLIST' : '') + (t.id === deck ? ' · IN THE DECK' : '');
      info.append(nm, sub);
      const acts = document.createElement('div'); acts.className = 'acts';
      const del = document.createElement('button'); del.type = 'button'; del.className = 'del'; del.textContent = 'DELETE';
      del.addEventListener('click', e => { e.stopPropagation(); removeTape(t.id); });
      acts.append(del);
      row.append(img, info, acts);
      row.addEventListener('click', () => { if (!power) setPower(true, true); load(t.id, true); });
      tapesEl.append(row);
    });
  }
  function toggleDrawer(force) {
    const open = force ?? !drawer.classList.contains('open');
    drawer.classList.toggle('open', open);
    keys.eject.classList.toggle('latched', open);
    if (open) { renderDrawer(); setTimeout(() => urlIn.focus({ preventScroll: true }), 30); }
  }
  function removeTape(id) {
    if (lib.length <= 1) { msg.textContent = 'KEEP AT LEAST ONE TAPE.'; msg.classList.add('err'); return; }
    lib = lib.filter(t => t.id !== id);
    presets = presets.map(p => p === id ? null : p);
    if (deck === id) load(lib[0].id, playing);
    persist(); renderAll();
  }
  async function addTape() {
    const parsed = parseYouTube(urlIn.value);
    msg.classList.remove('err');
    if (!parsed) { msg.textContent = 'PASTE A YOUTUBE VIDEO OR PLAYLIST LINK.'; msg.classList.add('err'); return; }
    addBtn.disabled = true; msg.textContent = 'READING TAPE…';
    let meta = {};
    try {
      const r = await fetch('/api/stack/oembed?' + (parsed.videoId ? 'v=' + parsed.videoId : 'list=' + parsed.listId));
      if (r.ok) meta = await r.json();
    } catch { /* offline: still add with the link */ }
    const t = {
      id: 'u' + Date.now().toString(36),
      videoId: parsed.videoId || null,
      listId: parsed.listId || null,
      title: meta.title || (parsed.listId && !parsed.videoId ? 'YouTube playlist' : 'YouTube video'),
      by: meta.author_name || '',
      thumb: meta.thumbnail_url || (parsed.videoId ? 'https://i.ytimg.com/vi/' + parsed.videoId + '/hqdefault.jpg' : ''),
      name: (nameIn.value.trim() || meta.title || 'FAVORITE').slice(0, 40),
    };
    lib.push(t);
    persist();
    urlIn.value = ''; nameIn.value = '';
    msg.textContent = 'ADDED · ' + t.name.toUpperCase() + ' · TAP IT TO PLAY, OR HOLD A FAVORITE KEY TO SAVE IT';
    addBtn.disabled = false;
    renderDrawer();
  }
  addBtn.addEventListener('click', addTape);
  urlIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addTape(); } });
  nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addTape(); } });
  drawer.querySelector('.close').addEventListener('click', () => toggleDrawer(false));

  function setTheme(t) {
    theme = t === 'night' || t === 'library' ? 'night' : 'day';
    root.dataset.theme = theme; dirty = true; staticDirty = true; kick();
    if (typeof opts.onThemeSync === 'function') opts.onThemeSync(theme);
  }

  containerEl.append(root);
  renderKnob(); renderAll(); renderSwitches(true);

  return {
    el: root,
    setTheme,
    getTheme: () => theme,
    setPower: v => { if (!!v !== power) setPower(!!v); },
    openTapes: () => toggleDrawer(true),
    play: () => play(), pause, stop, next: () => skip(1), prev: () => skip(-1),
    getState: () => ({ tape: tape(deck), deckA: tape(deck), deckB: null, activeDeck: 'A', playing, speed, slackSpinning: !!slackAt, presets: presets.map(tape), tapes: lib.map(t => ({ ...t })), counter: counterVal, progress: prog, theme, power, muted, repeat, outputLevel: output }),
    destroy: () => { cancelAnimationFrame(raf); raf = 1; sizer.disconnect(); watcher.disconnect(); clearInterval(pollTimer); clearTimeout(noteTimer); for (const l of Object.values(levers)) l.stop(); try { player && player.destroy(); } catch {} root.remove(); },
  };
}

export default mountCassetteUnit;
