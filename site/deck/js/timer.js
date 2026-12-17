// OmaKarDeck 0.6.19 · TIMER: its own deck panel on the PRO board (no longer inside the clock panel).
// COUNTDOWN · STOPWATCH (with LAP), switched by a guarded toggle; a NOTE line, and an optional pulse (WAVE and/or SOUND) while a countdown runs.
// Every control is one component (.kb): ON = lit jade fill + bright text + lit lamp; OFF = dark + dim text + dark lamp; amber focus ring.
// At 0 the readout pulses and the market tape + header news show the NOTE (or TIMER DONE) with hazard marks until STOP / Esc / Space.
// The running state is stored as timestamps (end / start), never ticks, so it survives reloads. R focuses START; R again starts / pauses.
import { h, bus, pad } from './util.js';

const KEY = 'omakardeck.timer.v1', MODES = ['down', 'stop'], LABEL = { down: 'COUNTDOWN', stop: 'STOPWATCH' }, PRESETS = [1, 5, 10, 25];
const clampDur = v => Math.min(99 * 60000, Math.max(60000, v));
const fresh = () => ({ v: 1, mode: 'down', dur: 5 * 60000, left: 5 * 60000, end: 0, start: 0, el: 0, run: false, fired: false, note: '', laps: [] });
function fmt(ms, tenths) {
  const t = Math.max(0, ms), s = Math.floor(t / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60;
  const base = hh ? hh + ':' + pad(mm) + ':' + pad(ss) : pad(mm) + ':' + pad(ss);
  return tenths ? base + '.' + Math.floor(t / 100) % 10 : base;
}
// inline SVG icons (sharp corners only)
const svg = (...kids) => h('svg:svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' }, ...kids);
const ICO = {
  play: () => svg(h('svg:path', { d: 'M4 2.5 13.5 8 4 13.5Z', fill: 'currentColor' })),
  pause: () => svg(h('svg:rect', { x: 3.5, y: 2.5, width: 3.2, height: 11, fill: 'currentColor' }), h('svg:rect', { x: 9.3, y: 2.5, width: 3.2, height: 11, fill: 'currentColor' })),
  reset: () => svg(h('svg:path', { d: 'M13.2 8A5.2 5.2 0 1 1 8 2.8', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9 }), h('svg:path', { d: 'M8.3.4v4.8L4.9 2.8Z', fill: 'currentColor' })),
  stop: () => svg(h('svg:rect', { x: 3.5, y: 3.5, width: 9, height: 9, fill: 'currentColor' })),
};

// 0.7.44 (Nik): idle marquee letters in the digits' LCD segment style: 14-segment glyphs (a b c d e f g1 g2 h i j k l m), drawn once as inline SVG.
const SEG14 = {
  a: '1.1,.3 9.1,.3 8.4,1.4 1.9,1.4',
  b: '9.25,.55 8.85,7.45 8.2,8 7.75,7.45 8.15,1.65',
  c: '8.8,8 8.4,15.05 7.3,13.95 7.7,8.55',
  d: '.95,15.3 8.3,15.3 7.6,14.2 1.75,14.2',
  e: '1.25,8 1.55,8.55 1.15,13.95 .1,15.05 .5,8.55',
  f: '1.7,.55 2.1,1.65 1.7,7.45 1.2,8 .6,7.45 1.05,1.65',
  g1: '1.45,7.8 2.05,7.3 4.6,7.3 5,7.8 4.55,8.3 2,8.3',
  g2: '5.4,7.8 5.8,7.3 8.35,7.3 8.75,7.8 8.15,8.3 5.85,8.3',
  h: '2.45,1.9 4.55,7 3.8,7.15 1.9,2.5',
  i: '5.15,1.7 4.95,7.05 4.5,7.45 4.2,7.05 4.45,1.7',
  j: '7.85,1.9 5.95,7.15 5.2,7 7.1,2.5',
  k: '1.85,13.1 3.75,8.45 4.5,8.6 2.4,13.7',
  l: '4.95,8.55 4.75,13.9 4.3,13.9 4.15,8.55 4.55,8.15',
  m: '5.9,8.6 6.65,8.45 7.6,13.7 7.05,13.1',
  dot: '4.5,7 5.6,7 5.5,8.6 4.4,8.6',
};
// lit segments per character
const CH14 = { A: 'abcefg1g2', C: 'adef', D: 'abcdil', E: 'adefg1g2', I: 'adil', K: 'efg1jm', M: 'bcefhj', O: 'abcdef', P: 'abefg1g2',
  R: 'abefg1g2m', S: 'acdfg1g2', T: 'ail', Y: 'hjl', '\u00B7': 'dot', ' ': '' };
const MQ_TEXT = 'OMAKARDECK TIMER \u00B7 READY \u00B7 PRESS START';
const SVGNS = 'http://www.w3.org/2000/svg';
function seg14Text(text) {
  const chars = [...text], step = 12.6, svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + chars.length * step + ' 16'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  chars.forEach((ch, n) => {
    const g = document.createElementNS(SVGNS, 'g'); g.setAttribute('transform', 'translate(' + (n * step + 1) + ' 0) skewX(-4)');
    const on = CH14[ch].split(/\s+/).join('');
    const lit = new Set(on.match(/g1|g2|dot|[a-m]/g) || []);
    for (const [k, pts] of Object.entries(SEG14)) {
      if (k === 'dot' && ch !== '\u00B7') continue;
      if (k !== 'dot' && ch === '\u00B7') continue;
      const p = document.createElementNS(SVGNS, 'polygon'); p.setAttribute('points', pts);
      if (!lit.has(k)) p.setAttribute('class', 'off');
      g.append(p);
    }
    svg.append(g);
  });
  return svg;
}

// ---- focus pulse while a countdown runs: every interval one slow WAVE plays, with an optional soft OM sound.
const PKEY = 'omakardeck.timer.pulse.v1', IVS = [[0, 'OFF'], [5, '5S'], [15, '15S'], [30, '30S'], [60, '1M']];
let AC = null;
const deckVol = () => { const v = parseFloat(document.querySelector('.w-radio .rd-vread .kval')?.textContent); return isFinite(v) ? Math.min(1, Math.max(0, v / 100)) : 0.7; };
function unlockAudio() { try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch {} }
let verb = null;
function reverb(ac) {   // generated impulse response (created once): soft decaying stereo noise, ~2.6 s
  if (verb) return verb;
  const len = Math.floor(ac.sampleRate * 2.6), buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8); }
  verb = ac.createConvolver(); verb.buffer = buf; return verb;
}
// 0.6.14 (Nik): the OM drone, made more "3D futuristic" but still calm: generated reverb, slow low-pass sweep, a quiet shimmer layer,
// and stereo motion that spreads wide with the wave. Quiet, no harsh highs.
function chime(kind) {
  if (!AC || kind === 'mute') return;
  const ac = AC, t = ac.currentTime, vol = deckVol();
  const out = ac.createGain(); out.gain.value = vol;
  const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
  const dry = ac.createGain(); dry.gain.value = 0.8;
  const wet = ac.createGain(); wet.gain.value = 0.55;
  const tail = pan || out;
  dry.connect(tail); wet.connect(reverb(ac)); reverb(ac).connect(wet);
  if (pan) { pan.connect(out); }
  out.connect(ac.destination);
  // slow filter sweep: opens gently then closes again
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(320, t); lp.frequency.exponentialRampToValueAtTime(1400, t + 1.1); lp.frequency.exponentialRampToValueAtTime(380, t + 3.2);
  lp.connect(dry); lp.connect(wet);
  const tone = (f, type, peak, a, d, delay = 0, dest = lp) => {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + delay); g.gain.exponentialRampToValueAtTime(peak, t + delay + a); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + a + d);
    o.connect(g); g.connect(dest); o.start(t + delay); o.stop(t + delay + a + d + 0.05);
  };
  // OM: low warm drone ~110 Hz + soft fifth, slow attack, ~2 s release
  tone(110, 'sine', 0.16, 0.45, 2.0); tone(165, 'sine', 0.05, 0.6, 1.9); tone(220, 'sine', 0.025, 0.7, 1.6);
  {   // shimmer: quiet high partials, slow swell, kept soft by the low-pass
  tone(660, 'sine', 0.018, 1.0, 1.8, 0.15); tone(990, 'sine', 0.010, 1.2, 1.6, 0.3); tone(440, 'triangle', 0.012, 0.9, 1.8, 0.1); }
  // stereo motion
  if (pan) {
    {   // starts centred and spreads wide: a short widening via two delayed side voices
      pan.pan.setValueAtTime(0, t);
      for (const [side, dl] of [[-1, 0.18], [1, 0.26]]) {
        const sp = ac.createStereoPanner(); sp.pan.value = 0; sp.pan.linearRampToValueAtTime(side * 0.85, t + 1.6);
        const g = ac.createGain(); g.gain.value = 0.35; sp.connect(g); g.connect(out);
        tone(110.6, 'sine', 0.05, 0.6, 1.8, dl, sp);
      }
    }
  }
}

// ---- 0.6.17 (Nik): WAVE = a slow, calm band of light drifting across the deck (replaces the RIPPLE rings and the panel glow).
// One fixed canvas at a third of the resolution (cheap, and naturally soft), ~25 fps, a few layered sine strokes, long period, low amplitude.
// It only exists while a pulse plays, and only when WAVE is on; reduced-motion users get no moving wave.
const RM = matchMedia('(prefers-reduced-motion: reduce)');
function makeWave() {
  const cv = h('canvas', { class: 'tw-wave', 'aria-hidden': 'true' }); document.body.append(cv);
  const cx = cv.getContext('2d'); let raf = 0, t0 = 0, dur = 0, last = 0;
  const ease = x => x * x * (3 - 2 * x);
  function frame(now) {
    const el = now - t0; if (el >= dur) return stop();
    raf = requestAnimationFrame(frame);
    if (now - last < 40) return; last = now;
    const W = cv.width, H = cv.height, p = el / dur, s = el / 1000;
    const env = p < .3 ? ease(p / .3) : p > .55 ? ease((1 - p) / .45) : 1;
    cx.clearRect(0, 0, W, H);
    const lam = W * 1.15, amp = H * .05, yb = H * (.5 + .025 * Math.sin(s * .35));
    for (const [dy, k, ph] of [[0, 1, 0], [H * .06, .55, 2.1], [-H * .07, .4, 4.2]]) {
      for (const [lw, a, c] of [[H * .14, .07, '90,240,200'], [H * .06, .09, '110,250,215'], [Math.max(1.5, H * .006), .28, '205,255,238']]) {
        const g = cx.createLinearGradient(0, 0, W, 0), al = (a * k * env).toFixed(3);
        g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(.18, 'rgba(' + c + ',' + al + ')'); g.addColorStop(.82, 'rgba(' + c + ',' + al + ')'); g.addColorStop(1, 'rgba(' + c + ',0)');
        cx.strokeStyle = g; cx.lineWidth = lw; cx.beginPath();
        for (let x = 0; x <= W; x += 4) {
          const y = yb + dy + amp * Math.sin(2 * Math.PI * x / lam + ph - s * .55) + amp * .3 * Math.sin(2 * Math.PI * x / (lam * .45) + s * .4 + ph);
          x ? cx.lineTo(x, y) : cx.moveTo(x, y);
        }
        cx.stroke();
      }
    }
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; cx.clearRect(0, 0, cv.width, cv.height); cv.classList.remove('on'); }
  function play(ms) {
    cv.width = Math.max(1, Math.round(innerWidth / 3)); cv.height = Math.max(1, Math.round(innerHeight / 3));
    cancelAnimationFrame(raf); t0 = performance.now(); dur = ms; last = 0; cv.classList.add('on'); raf = requestAnimationFrame(frame);
  }
  return { play, stop, el: cv };
}

// ---- the one control component: a sharp button with a square lamp. aria-pressed drives ON / OFF; no lamp for momentary buttons.
function kb(txt, { lamp = true, cls = '', label, onclick } = {}) {
  const b = h('button', { class: 'kb' + (cls ? ' ' + cls : ''), type: 'button', title: label || txt, 'aria-label': label || null, onclick },
    lamp ? h('i', { class: 'kl', 'aria-hidden': 'true' }) : null, h('span', { class: 'kt' }, txt));
  if (lamp) b.setAttribute('aria-pressed', 'false');
  return b;
}
const group = (label, cls, ...kids) => h('div', { class: 'tg ' + cls, role: 'group', 'aria-label': label }, h('span', { class: 'tgl', 'aria-hidden': 'true' }, label), h('div', { class: 'tgb' }, ...kids));
const lock = (el, off) => { el.disabled = off; };

export function mountTimer(body) {
  let S = fresh();
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.v === 1) S = { ...fresh(), ...j, mode: j.mode === 'stop' ? 'stop' : 'down', ...(j.mode === 'up' ? { run: false, el: 0 } : {}), laps: Array.isArray(j.laps) ? j.laps.slice(-20).map(Number) : [], note: String(j.note || '').slice(0, 60) }; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  // 0.6.19: WAVE is a plain on/off (wav); any saved style becomes WAVE on
  let P = { iv: 0, snd: 'om', wav: true };
  try { const j = JSON.parse(localStorage.getItem(PKEY) || 'null'); if (j) P = { iv: IVS.some(([v]) => v === j.iv) ? j.iv : 0, snd: j.snd === 'mute' ? 'mute' : 'om', wav: j.wav !== false }; } catch {}
  const saveP = () => { try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch {} };

  // readout: the hero. Status line (mode · state lamp) over big tabular digits, in its own ice-blue type (not the clock's amber segments).
  // 0.6.18: 7-segment LCD digits like the big clock (DSEG7, dim ghost segments, square colon dots); ice-blue so it stays apart from the amber seconds
  const dgGhost = h('span', { class: 'ghost', 'aria-hidden': 'true' }), dgLive = h('span', { class: 'live' });
  // 0.6.18: at 0 the readout box alternates the 00:00 with the NOTE (or TIME'S UP); click on the box dismisses
  // 0.7.44 (Nik): while idle at READY the dimmed readout scrolls "OMAKARDECK TIMER \u00B7 READY \u00B7 PRESS START" as an LCD ticker (CSS animation only)
  const mqTrack = h('div', { class: 'tw-mqt' }, ...[0, 1, 2, 3].map(() => h('span', { class: 'tw-mqi' }, seg14Text(MQ_TEXT))));
  const mq = h('div', { class: 'tw-mq', 'aria-hidden': 'true' }, mqTrack);
  mq.append(h('div', { class: 'tw-mqs' }, seg14Text('OMAKARDECK TIMER'), seg14Text('READY \u00B7 PRESS START')));
  const msg = h('div', { class: 'tw-msg', 'aria-hidden': 'true' }), dig = h('span', { class: 'tw-dig seg7 dseg' }, dgGhost, dgLive), modeTxt = h('span', { class: 'tw-mtxt' }), stTxt = h('span', { class: 'tw-sttxt' });
  const read = h('div', { class: 'tw-read', role: 'timer', 'aria-label': 'Timer readout' },
    h('div', { class: 'tw-st' }, modeTxt, h('span', { class: 'tw-state' }, h('i', { class: 'kl', 'aria-hidden': 'true' }), stTxt)), h('div', { class: 'tw-digbox' }, dig, msg, mq));

  // 0.6.19: one guarded toggle switch (cockpit style) between COUNTDOWN and STOPWATCH; the active side is lit
  const setMode = m => { if (!S.run && !S.fired && S.mode !== m) { S.mode = m; reset(); } };
  // 0.7.4: the MODE toggle's two sides are piano keys (aria-pressed), calling the same guarded setMode
  const mlD = h('button', { class: 'tw-ml kb', type: 'button', 'data-v': 'down', 'aria-pressed': 'true', title: 'Countdown mode', onclick: () => setMode('down') }, h('i', { class: 'kl', 'aria-hidden': 'true' }), h('span', { class: 'kt' }, 'COUNTDOWN'));
  const mlS = h('button', { class: 'tw-ml kb', type: 'button', 'data-v': 'stop', 'aria-pressed': 'false', title: 'Stopwatch mode', onclick: () => setMode('stop') }, h('i', { class: 'kl', 'aria-hidden': 'true' }), h('span', { class: 'kt' }, 'STOPWATCH'));
  const flip = h('button', { class: 'tw-sw', type: 'button', role: 'switch', 'aria-checked': 'false', 'aria-label': 'Stopwatch mode (off = countdown)', title: 'Flip between COUNTDOWN and STOPWATCH' },
    h('span', { class: 'tw-swg', 'aria-hidden': 'true' }, h('span', { class: 'tw-swl' })));
  flip.addEventListener('click', () => setMode(S.mode === 'stop' ? 'down' : 'stop'));
  flip.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); setMode('down'); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); setMode('stop'); }
  });
  const modeG = h('div', { class: 'tw-modes tg tg-mode', role: 'group', 'aria-label': 'Timer mode' }, h('span', { class: 'tgl', 'aria-hidden': 'true' }, 'MODE'), h('div', { class: 'tgb' }, mlD, mlS, flip));

  const go = kb('START', { lamp: false, cls: 'kb-go', label: 'Start (R)', onclick: () => (S.run ? pause() : start()) });
  go.setAttribute('aria-keyshortcuts', 'R');
  const rst = kb('RESET', { lamp: false, cls: 'kb-rst', label: 'Reset', onclick: () => (S.fired ? dismiss() : reset()) });
  const act = h('div', { class: 'tw-act' }, go, rst);

  const preBs = PRESETS.map(m => { const b = kb(String(m), { label: m + ' minutes', onclick: () => { if (S.run || S.fired || S.mode !== 'down') return; S.dur = m * 60000; S.left = S.dur; save(); paint(); } }); b.dataset.v = m; return b; });
  const minus = kb('−1', { lamp: false, cls: 'kb-push', label: 'One minute less', onclick: () => adjust(-60000) });
  const plus = kb('+1', { lamp: false, cls: 'kb-push', label: 'One minute more', onclick: () => adjust(60000) });
  const minG = group('MINUTES', 'tg-min', ...preBs, minus, plus);
  const lapB = kb('LAP', { lamp: false, label: 'Lap', onclick: () => { if (S.run && S.mode === 'stop') { S.laps.push(elapsed()); save(); paint(); } } });
  const lapTxt = h('span', { class: 'tw-laps', 'aria-live': 'off' });
  const lapG = group('LAP', 'tg-lap', lapB, lapTxt);
  const slot = h('div', { class: 'tw-slot' }, minG, lapG);   // MINUTES and LAP share one slot: same footprint in every mode

  const exclusive = (items, set, label) => items.map(([v, t]) => { const b = kb(t, { label: label + ' ' + t, onclick: () => { set(v); saveP(); syncP(); } }); b.dataset.v = v; return b; });
  const ivBs = exclusive(IVS, v => { P.iv = v; armPulse(true); }, 'Pulse every');
  const pulseG = group('PULSE', 'tg-pulse', ...ivBs);
  const wavB = kb('WAVE', { label: 'Wave effect on the pulse', onclick: () => { P.wav = !P.wav; saveP(); syncP(); if (!P.wav) wave.stop(); } });
  const sndB = kb('SOUND', { label: 'Sound', onclick: () => { P.snd = P.snd === 'om' ? 'mute' : 'om'; saveP(); syncP(); if (P.snd === 'om') { unlockAudio(); chime('om'); } } });
  const styG = h('div', { class: 'tg tg-sty', role: 'group', 'aria-label': 'Pulse effects' }, h('span', { class: 'tgl', 'aria-hidden': 'true' }, 'OUTPUT'), h('div', { class: 'tgb' }, wavB, sndB));
  const prev = h('button', { class: 'kb kb-try', type: 'button', title: 'Preview the pulse once', 'aria-label': 'Preview the pulse once' }, h('span', { class: 'kt' }, 'TRY'));
  prev.addEventListener('click', () => firePulse(true));
  styG.querySelector('.tgb').append(prev);
  const syncP = () => {
    for (const b of ivBs) b.setAttribute('aria-pressed', String(+b.dataset.v === P.iv));
    wavB.setAttribute('aria-pressed', String(P.wav));
    lamps.pulse.classList.toggle('on', P.iv > 0);
    sndB.setAttribute('aria-pressed', String(P.snd === 'om'));
  };

  const note = h('input', { class: 'tw-note', id: 'tw-note', type: 'text', maxlength: '60', placeholder: 'what for?', 'aria-label': 'Note: what this is for', spellcheck: 'false', autocomplete: 'off', value: S.note });
  note.addEventListener('input', () => { S.note = note.value.slice(0, 60); save(); if (S.fired) bus.emit('timer:alert', { on: true, text: alertText() }); });
  note.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); note.blur(); } });
  act.append(h('div', { class: 'tw-nbox' }, h('label', { class: 'tw-nlab', for: 'tw-note' }, 'NOTE'), note));

  // DOM order = keyboard order: MODE, START, RESET, NOTE, MINUTES / LAP, PULSE, WAVE, SOUND, TRY (CSS grid places them per layout)
  // 0.7.4: military rack-unit look, sibling of the World Radio: model plate strip with READY / RUN / PULSE lamps, corner screws
  const lamp = t => h('span', { class: 'tw-lamp', 'data-l': t.toLowerCase(), 'aria-hidden': 'true' }, h('i'), t);
  const lamps = { ready: lamp('READY'), run: lamp('RUN'), pulse: lamp('PULSE') };
  const strip = h('div', { class: 'tw-strip' },
    h('span', { class: 'hf-badge tw-badge' }, h('b', null, 'OMA'), h('i', null, 'TM-0005'), h('span', { class: 'hf-d1' }, 'INTERVAL TIMER'), h('span', { class: 'hf-d2' }, 'COUNTDOWN \u00B7 STOPWATCH')),
    h('span', { class: 'tw-lamps' }, lamps.ready, lamps.run, lamps.pulse));
  const runG = group('RUN', 'tg-run', go, rst);
  const scr = [1, 2, 3, 4].map(n => h('i', { class: 'hf-scr s' + n, 'aria-hidden': 'true' }));
  const root = h('div', { class: 'tw twm', role: 'group', 'aria-label': 'Timer', 'data-mode': S.mode, 'data-st': 'ok', 'data-run': '0' }, ...scr, strip, modeG, read, runG, act, slot, pulseG, styG);
  body.append(root);

  const wave = makeWave();

  const alertText = () => (S.note.trim() || 'TIMER DONE').toUpperCase();
  const boxText = () => (S.note.trim() || "TIME'S UP").toUpperCase();
  // fit the note into the readout box: wrap onto up to 3 lines, shrink until it fits (sharp type, no clipping)
  const fitMsg = () => {
    const H = msg.clientHeight;
    if (!(msg.clientWidth > 0 && H > 0)) return;
    let fs = Math.min(H * 0.62, 64);
    for (; fs > 9; fs -= 1) { msg.style.fontSize = fs + 'px'; if (msg.scrollWidth <= msg.clientWidth && msg.scrollHeight <= H) break; }
  };
  new ResizeObserver(() => { if (S.fired) fitMsg(); }).observe(msg.parentElement);
  read.addEventListener('click', () => { if (S.fired) dismiss(); });
  const onKey = e => {
    if (!S.fired || (e.key !== 'Escape' && e.key !== ' ' && e.key !== 'Enter')) return;
    if (e.key !== 'Escape' && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    e.preventDefault(); e.stopPropagation(); dismiss();
  };
  addEventListener('keydown', onKey, true);

  // pulse scheduler: counts from the start of the current run; stops on pause, reset or zero
  let pt = 0, pBase = 0;
  const pulseActive = () => S.run && S.mode === 'down' && P.iv > 0;
  function armPulse(restart) {
    clearTimeout(pt); pt = 0;
    if (!pulseActive()) return;
    if (restart || !pBase) pBase = performance.now();
    const iv = P.iv * 1000, k = Math.floor((performance.now() - pBase) / iv) + 1;
    pt = setTimeout(() => { firePulse(); armPulse(false); }, Math.max(0, pBase + k * iv - performance.now()));
  }
  function firePulse(manual) {
    if (!manual && (!pulseActive() || root.offsetParent === null)) return;
    if (P.wav && !RM.matches) wave.play(Math.max(4000, Math.min(9000, (P.iv || 10) * 1000 - 400))); else wave.stop();
    if (manual) unlockAudio();
    chime(P.snd);
  }

  const now = () => Date.now();
  const left = () => S.run ? S.end - now() : S.left;
  const elapsed = () => S.run ? now() - S.start : S.el;
  let iv = 0, dl = 0;
  function loop(on) {
    clearInterval(iv); iv = 0; clearTimeout(dl); dl = 0;
    if (!on) return;
    if (S.mode === 'down') dl = setTimeout(tick, Math.max(0, S.end - now()) + 20);   // fires at 0 even while hidden
    iv = setInterval(tick, S.mode === 'stop' ? 100 : 250);
  }
  const onVis = () => { if (S.run && S.mode === 'down') { tick(); loop(S.run); } };
  document.addEventListener('visibilitychange', onVis);
  function start() {
    if (S.fired) return;
    if (S.mode === 'down') { if (!(S.left > 0)) S.left = S.dur; S.end = now() + S.left; }
    else S.start = now() - S.el;
    S.run = true; save(); unlockAudio(); loop(true); pBase = 0; armPulse(true); paint();
  }
  function pause() { if (S.mode === 'down') S.left = Math.max(0, S.end - now()); else S.el = now() - S.start; S.run = false; save(); loop(false); armPulse(false); paint(); }
  function reset() { S.run = false; S.fired = false; armPulse(false); S.left = S.dur; S.el = 0; S.laps = []; save(); loop(false); paint(); }
  function adjust(d) { if (S.mode !== 'down' || S.run || S.fired) return; S.dur = clampDur(S.dur + d); S.left = S.dur; save(); paint(); }
  function dismiss() { if (!S.fired) return; armPulse(false); S.fired = false; S.run = false; S.left = S.dur; save(); loop(false); paint(); rst.focus({ preventScroll: true }); }
  function tick() {
    if (S.run && S.mode === 'down' && S.end - now() <= 0) { S.run = false; S.left = 0; S.fired = true; save(); loop(false); armPulse(false); }
    paint();
  }

  // 0.7.44: idle screensaver. On while READY and the timer has not been touched for SAVE_MS; any pointer / key / focus inside the timer wakes it.
  const SAVE_MS = 4000;
  let awake = false, wakeT = 0, saver = null;
  const setSaver = on => { if (on !== saver) { saver = on; root.dataset.saver = on ? '1' : '0'; } };
  const syncSaver = () => setSaver(root.dataset.state === 'ready' && !awake);
  const wake = () => { awake = true; syncSaver(); clearTimeout(wakeT); wakeT = setTimeout(() => { awake = false; syncSaver(); }, SAVE_MS); };
  for (const ev of ['pointerdown', 'keydown', 'focusin', 'input']) root.addEventListener(ev, wake);

  let lastTxt = '', alertWas = false;
  const setTxt = (b, t) => { const k = b.querySelector('.kt'); if (k.textContent !== t) k.textContent = t; };
  function paint() {
    const m = S.mode, down = m === 'down';
    const ms = down ? (S.fired ? 0 : S.run ? left() : S.left > 0 && S.left < S.dur ? S.left : S.dur) : elapsed();
    const shown = fmt(Math.max(0, ms), m === 'stop');
    if (shown !== lastTxt) { lastTxt = shown; const put = (el, t) => el.replaceChildren(...t.split(':').flatMap((p, i) => i ? [h('span', { class: 'colon' }, ':'), p] : [p])); put(dgLive, shown); put(dgGhost, shown.replace(/\d/g, '8')); }
    const rem = down ? (S.run ? left() : S.left) : Infinity;
    root.dataset.st = S.fired ? 'done' : down && S.run && rem <= 30000 ? 'crit' : down && S.run && rem <= 60000 ? 'warn' : 'ok';
    root.dataset.mode = m; root.dataset.run = S.run ? '1' : '0';
    const paused = !S.run && !S.fired && (down ? S.left > 0 && S.left < S.dur : S.el > 0);
    const idle = !S.run && !S.fired && (down ? S.left === S.dur : S.el === 0 && !S.laps.length);
    const state = S.fired ? 'DONE' : S.run ? 'RUNNING' : paused ? 'PAUSED' : 'READY';
    root.dataset.state = state.toLowerCase();
    syncSaver();
    modeTxt.textContent = down ? 'COUNTDOWN · ' + Math.round(S.dur / 60000) + ' MIN' : LABEL[m];
    stTxt.textContent = state;
    // START / PAUSE / RESUME: icon + word, so it is obvious what a press will do
    const gl = S.run ? 'PAUSE' : paused ? 'RESUME' : 'START';
    if (go.dataset.g !== gl) { go.dataset.g = gl; go.replaceChildren(ICO[S.run ? 'pause' : 'play'](), h('span', { class: 'kt' }, gl)); }
    go.dataset.run = S.run ? '1' : '0'; go.setAttribute('aria-label', gl[0] + gl.slice(1).toLowerCase() + ' (R)'); go.title = go.getAttribute('aria-label'); lock(go, S.fired);
    const rl = S.fired ? 'STOP' : 'RESET';
    if (rst.dataset.g !== rl) { rst.dataset.g = rl; rst.replaceChildren(ICO[S.fired ? 'stop' : 'reset'](), h('span', { class: 'kt' }, rl)); }
    rst.classList.toggle('kb-alert', S.fired); rst.setAttribute('aria-label', S.fired ? 'Stop alert (Esc or Space)' : 'Reset'); rst.title = rst.getAttribute('aria-label');
    lock(rst, idle);
    flip.setAttribute('aria-checked', String(m === 'stop')); lock(flip, S.run || S.fired);
    mlD.classList.toggle('on', m === 'down'); mlS.classList.toggle('on', m === 'stop');
    mlD.setAttribute('aria-pressed', String(m === 'down')); mlS.setAttribute('aria-pressed', String(m === 'stop'));
    for (const x of [mlD, mlS]) lock(x, S.run || S.fired);
    lamps.ready.classList.toggle('on', state === 'READY' || state === 'PAUSED');
    lamps.run.classList.toggle('on', S.run);
    lamps.pulse.classList.toggle('on', P.iv > 0);
    const preOff = !down || S.run || S.fired;
    for (const b of preBs) { b.setAttribute('aria-pressed', String(down && +b.dataset.v * 60000 === S.dur)); lock(b, preOff); }
    for (const b of [minus, plus]) lock(b, preOff);
    // MINUTES shows in COUNTDOWN; STOPWATCH swaps it for LAP in the same slot
    const sw = m === 'stop';
    minG.classList.toggle('tw-off', sw); lapG.classList.toggle('tw-off', !sw);
    minG.inert = sw; lapG.inert = !sw;
    lock(lapB, !(sw && S.run));
    const L = S.laps; lapTxt.textContent = sw && L.length ? 'LAP ' + L.length + ' · ' + fmt(L[L.length - 1] - (L[L.length - 2] || 0), true) + ' · TOTAL ' + fmt(L[L.length - 1], true) : sw ? 'NO LAPS YET' : '';
    if (S.fired !== alertWas) { alertWas = S.fired; bus.emit('timer:alert', { on: S.fired, text: alertText() }); }
    if (note.value !== S.note && document.activeElement !== note) note.value = S.note;
    const bt = S.fired ? boxText() : '';
    if (msg.textContent !== bt) { msg.textContent = bt; if (bt) fitMsg(); }
    read.classList.toggle('tw-done', S.fired);
  }
  if (S.run && S.mode === 'down' && S.end - now() <= 0) { S.run = false; S.left = 0; S.fired = true; save(); }
  if (S.run) { loop(true); armPulse(true); }
  syncP(); paint();
  const offQ = bus.on('timer:alert?', () => { if (S.fired) bus.emit('timer:alert', { on: true, text: alertText() }); });
  const offKey = bus.on('key:timer', () => {
    if (root.offsetParent === null) return;
    if (S.fired) return dismiss();
    if (root.contains(document.activeElement)) (S.run ? pause() : start()); else go.focus();
  });
  return { unmount() { loop(false); clearTimeout(wakeT); offKey(); offQ(); document.removeEventListener('visibilitychange', onVis); removeEventListener('keydown', onKey, true); clearTimeout(pt); wave.stop(); wave.el.remove(); } };
}
