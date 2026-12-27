import { clickEngage } from '../../click-engage.js';
import { mech } from '../../sound.js';
import { holdImage, setPlate } from '../../plates.js';
// KarPage Labs TC-M5 Stereo Cassette Deck: favorites on cassette.
// mountCassetteUnit(containerEl, { onThemeSync, onTrackChange, theme, base, storageKey })
// One studio photograph per light (plate/day.webp, plate/night.webp). Pressed keys, lit jewels and switch positions are
// pixel-registered frames of the same photograph; only the reels, the glass read-outs and the counter wheels are live.
// Geometry is plate pixels (3672 x 1320).

export const TCM5_GEOMETRY = {
  plate: [3672, 1320],
  faceHeight: 1247,
  tape: [598,301,1674,981],
  window: [735,508,1537,781],
  label: [655,344,1594,469],
  hubs: [[919,636],[1358,636]],
  pack: [118,226],
  glass: [1950,219,2942,460],
  strip: [1918,618,3474,690],
  drums: [[3095,263,3158,339],[3179,263,3241,339],[3263,263,3326,339]],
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
const thumbOf = t => { const id = t.videoId || /\/vi\/([\w-]{11})\//.exec(t.thumb || '')?.[1]; return id ? '/api/stack/thumb?v=' + id : ''; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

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

  // ---------- cassette ----------
  const win = G.window, reels = mk('canvas', 'reels'); box(reels, win);
  const rctx = reels.getContext('2d');
  const label = mk('div', 'label'); box(label, G.label);
  const side = mk('div', 'side', label), txt = mk('div', 'txt', label), title = mk('div', 'title', txt), by = mk('div', 'by', txt);
  side.textContent = 'A';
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

  // ---------- tape counter: printed numerals on three number wheels ----------
  const strips = G.drums.map(b => {
    const drum = mk('div', 'drum'); box(drum, b);
    const s = mk('div', 'wheel', drum);
    for (let n = 0; n < 11; n++) mk('span', '', s).textContent = String(n % 10);
    return s;
  });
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
  let raf = 0, lastTs = 0, speed = 0, wind = 0, windUntil = 0, buffering = false, dirty = true, glassAt = 0;
  const fit = (cv, q, [x0, y0, x1, y1]) => {
    const w = Math.round(cv.clientWidth * devicePixelRatio), h = Math.round(cv.clientHeight * devicePixelRatio);
    if (!w) return 0;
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
  const MONO = '"TCM5 Mono", ui-monospace, monospace', SEG = '"TCM5 Seg", monospace';
  const put = (q, s, x, y, font, colour, align = 'left', glow = 7) => { q.font = font; q.textAlign = align; q.fillStyle = colour; q.shadowColor = colour; q.shadowBlur = glow; q.fillText(s, x, y); q.shadowBlur = 0; return q.measureText(s).width; };
  const cutTo = (q, s, w) => { if (q.measureText(s).width <= w) return s; while (s.length > 1 && q.measureText(s + '…').width > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
  const clock = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s % 60).padStart(2, '0'); };
  const DB = [-40, -30, -20, -10, -5, 0, 3, 6], DBX = [0, .13, .29, .5, .625, .765, .875, 1];
  function drawGlass() {
    const b = G.glass, u = fit(glass, gctx, b); if (!u) return;
    if (!power) return;
    const q = gctx, [x0, y0, x1] = b, L = x0 + 34, R = x1 - 34; q.textBaseline = 'middle';
    const mode = wind || windUntil ? (speed < 0 ? 'REWIND' : 'F. FWD') : playing ? (buffering ? 'LOADING' : 'PLAY') : prog > 0 ? 'PAUSE' : 'STOP';
    put(q, mode, L, y0 + 42, '600 29px ' + MONO, playing ? AMBER : AQUA, 'left', 7 * u);
    q.font = '600 26px ' + MONO; q.letterSpacing = '0px';
    const msg = note || nameOf(tape(deck)); put(q, cutTo(q, msg.toUpperCase(), 560), L + 160, y0 + 42, '600 26px ' + MONO, note ? AMBER : AQUA, 'left', 6 * u);
    if (live) put(q, 'LIVE', R, y0 + 42, '600 29px ' + MONO, RED, 'right', 7 * u); else put(q, clock(pos), R, y0 + 43, '29px ' + SEG, AQUA, 'right', 7 * u);
    q.fillStyle = 'rgba(125,243,225,.2)'; q.fillRect(L, y0 + 72, R - L, 1.6);
    const X0 = L + 42, X1 = R - 44, n = 48, sw = (X1 - X0) / n, rows = [[y0 + 92, y0 + 126], [y0 + 176, y0 + 210]];
    rows.forEach(([a, z], r) => {
      put(q, r ? 'R' : 'L', L, (a + z) / 2 + 1, '600 29px ' + MONO, AQUA, 'left', 6 * u);
      const m = bars[r], lit = playing ? Math.max(1, Math.round(m.v * n)) : Math.round(m.v * n), pk = Math.round(m.pk * n) - 1;
      for (let i = 0; i < n; i++) {
        const f = (i + .5) / n, c = f > .765 ? RED : f > .625 ? AMBER : AQUA, on = i < lit || (i === pk && pk > 0);
        q.globalAlpha = on ? 1 : .11; q.fillStyle = c; q.shadowColor = c; q.shadowBlur = on ? 7 * u : 0; q.fillRect(X0 + i * sw, a, sw - 4.5, z - a);
      }
      q.globalAlpha = 1; q.shadowBlur = 0;
    });
    DB.forEach((d, i) => put(q, d > 0 ? '+' + d : String(d).replace('-', '\u2212'), X0 + DBX[i] * (X1 - X0) - (i ? 2 : -10), y0 + 152, '600 21px ' + MONO, d > 0 ? RED : AQUA, 'center', 3 * u));
    put(q, 'dB', R, y0 + 152, '600 21px ' + MONO, AQUA, 'right', 3 * u);
  }
  // one name plate above each favorite key
  function lines(q, s, w) {
    const words = s.toUpperCase().split(/\s+/), out = ['']; q.font = '600 25px ' + MONO;
    for (const t of words) { const c = (out[out.length - 1] + ' ' + t).trim(); if (q.measureText(c).width <= w || !out[out.length - 1]) out[out.length - 1] = c; else out.push(t); }
    if (out.length > 2) out.splice(1, out.length, out.slice(1).join(' '));
    return out.map(t => cutTo(q, t, w));
  }
  function drawStrip(ts) {
    const b = G.strip, u = fit(strip, sctx, b); if (!u) return;
    if (!power) return;
    const q = sctx, [x0, y0, x1, y1] = b, cy = (y0 + y1) / 2; q.textBaseline = 'middle';
    G.favs.forEach(([x, , w], i) => {
      const a = Math.max(x + 4, x0), z = Math.min(x + w - 4, x1), c = (a + z) / 2, f = favUi[i], t = tape(presets[i]), here = t && t.id === deck;
      if (i) { q.fillStyle = 'rgba(125,243,225,.26)'; q.fillRect(x - 7 * 1, y0 + 12, 1.6, y1 - y0 - 24); }
      if (f.saved > ts) { q.fillStyle = AMBER; q.shadowColor = AMBER; q.shadowBlur = 12 * u; q.fillRect(a + 4, y0 + 8, z - a - 8, y1 - y0 - 16); q.shadowBlur = 0; put(q, 'SAVED', c, cy + 1, '600 32px ' + MONO, '#1a0f03', 'center', 0); return; }
      if (f.hold > 0) {
        q.fillStyle = 'rgba(255,179,71,.2)'; q.fillRect(a + 4, y0 + 8, z - a - 8, y1 - y0 - 16); q.fillStyle = 'rgba(255,179,71,.62)'; q.fillRect(a + 4, y0 + 8, (z - a - 8) * f.hold, y1 - y0 - 16);
        put(q, 'SAVING', c, cy + 1, '600 30px ' + MONO, '#fff1d8', 'center', 4 * u); return;
      }
      if (!t) { q.globalAlpha = .5; put(q, 'EMPTY', c, cy + 1, '600 25px ' + MONO, AQUA, 'center', 0); q.globalAlpha = 1; return; }
      const on = here && playing, col = here ? AMBER : AQUA, pad = here ? 34 : 0, tx = lines(q, nameOf(t), z - a - 26 - pad);
      if (here) { q.fillStyle = col; q.shadowColor = col; q.shadowBlur = 8 * u; const px0 = a + 14; q.beginPath(); if (on) { q.moveTo(px0, cy - 12); q.lineTo(px0 + 18, cy); q.lineTo(px0, cy + 12); } else { q.rect(px0, cy - 11, 6, 22); q.rect(px0 + 11, cy - 11, 6, 22); } q.fill(); q.shadowBlur = 0; }
      q.globalAlpha = here ? 1 : .78;
      tx.forEach((s, k) => put(q, s, c + pad / 2, cy + 1 + (k - (tx.length - 1) / 2) * 29, '600 25px ' + MONO, col, 'center', (here ? 7 : 3) * u)); q.globalAlpha = 1;
    });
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
    // reels: spin up and coast down like motors with some mass
    const goal = wind || windUntil ? windDir * WIND_SPEED : playing && !buffering && power ? 1 : 0;
    speed += (goal - speed) * ease(dt, goal ? 120 : 90); if (!goal && Math.abs(speed) < .01) speed = 0;
    if (speed) for (const i of [0, 1]) ang[i] = (ang[i] + speed * TAPE_SPEED / radius(i) * dt / 1000) % (Math.PI * 2);
    let busy = !!(speed || goal);
    if (seen && (busy || dirty)) drawReels();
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
    if (!busy && !dirty) { cancelAnimationFrame(raf); raf = 0; lastTs = 0; }
  }
  let seen = true;   // off screen, the reels keep turning but nothing is painted
  const watcher = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { dirty = true; kick(); } }); watcher.observe(root);
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const sizer = new ResizeObserver(() => { dirty = true; kick(); }); for (const c of [reels, glass, strip]) sizer.observe(c);
  const fonts = new URL(base + '../../fonts/', document.baseURI).href;
  Promise.all([new FontFace('TCM5 Seg', 'url(' + fonts + 'DSEG7Classic-Regular.woff2)'), new FontFace('TCM5 Mono', 'url(' + fonts + 'IBMPlexMono-SemiBold.woff2)', { weight: '600' })].map(f => { document.fonts.add(f); return f.load(); })).then(() => { dirty = true; kick(); }, () => {});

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
  function applyVolume() { if (!playerReady) return; try { player.setVolume(Math.round(level.output * 10)); muted ? player.mute() : player.unMute(); } catch {} }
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
    if (!power) setPower(true);
    if (prog >= 1) rewind();
    playing = true; startTape(); persist(); renderAll(); emit();
  }
  function pause() { if (playerReady) { try { player.pauseVideo(); } catch {} } playing = false; renderAll(); emit(); }
  function stop() {
    if (playerReady) { try { player.pauseVideo(); player.seekTo(0, true); } catch {} }
    playing = false; rewind(); renderAll(); emit();
  }
  const toggle = () => { click('clunk'); playing ? pause() : play(); };
  function load(id, autoplay) {
    deck = id; rewind(); loaded = ''; live = false;
    if (autoplay && power) { playing = true; startTape(); } else { if (playing) pause(); playing = false; }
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
  function setPower(isOn) {
    power = isOn; root.dataset.power = isOn ? 'on' : 'off';
    if (!isOn && playing) pause();
    renderAll();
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
      if (!power) setPower(true);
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
      row.addEventListener('click', () => { if (!power) setPower(true, false); load(t.id, true); });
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
    root.dataset.theme = theme; dirty = true; kick();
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
    getState: () => ({ tape: tape(deck), deckA: tape(deck), deckB: null, activeDeck: 'A', playing, speed, presets: presets.map(tape), tapes: lib.map(t => ({ ...t })), counter: counterVal, progress: prog, theme, power, muted, repeat, outputLevel: output }),
    destroy: () => { cancelAnimationFrame(raf); raf = 1; sizer.disconnect(); watcher.disconnect(); clearInterval(pollTimer); clearTimeout(noteTimer); for (const l of Object.values(levers)) l.stop(); try { player && player.destroy(); } catch {} root.remove(); },
  };
}

export default mountCassetteUnit;
