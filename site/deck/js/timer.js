// OmaKarDeck 0.6.0 · focus timer under the big clock (PRO board). COUNTDOWN · TIMER (count up) · STOPWATCH (with LAP), plus a note line.
// Countdown: digits turn amber at 1:00, blink red in the last 30 s, and at 0 the whole clock display flashes with the note until dismissed (Esc or click).
// The running state is stored as timestamps (end / start), never ticks, so it survives reloads. R focuses the strip; R again starts / pauses.
import { h, bus, pad } from './util.js';

const KEY = 'omakardeck.timer.v1', MODES = ['down', 'up', 'stop'], LABEL = { down: 'COUNTDOWN', up: 'TIMER', stop: 'STOPWATCH' }, PRESETS = [1, 5, 10, 25];
const clampDur = v => Math.min(99 * 60000, Math.max(60000, v));
const fresh = () => ({ v: 1, mode: 'down', dur: 5 * 60000, left: 5 * 60000, end: 0, start: 0, el: 0, run: false, fired: false, note: '', laps: [] });
function fmt(ms, tenths) {
  const t = Math.max(0, ms), s = Math.floor(t / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60;
  const base = hh ? hh + ':' + pad(mm) + ':' + pad(ss) : pad(mm) + ':' + pad(ss);
  return tenths ? base + '.' + Math.floor(t / 100) % 10 : base;
}
export function mountTimer(body, card) {
  let S = fresh();
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.v === 1 && MODES.includes(j.mode)) S = { ...fresh(), ...j, laps: Array.isArray(j.laps) ? j.laps.slice(-20).map(Number) : [], note: String(j.note || '').slice(0, 60) }; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const btn = (cls, txt, label, fn) => h('button', { class: 'tm-b ' + cls, type: 'button', 'aria-label': label, title: label, onclick: fn }, txt);

  const ghost = h('span', { class: 'ghost', 'aria-hidden': 'true' }), live = h('span', { class: 'live' });
  const lcd = h('div', { class: 'tm-lcd', role: 'timer', 'aria-label': 'Timer display' }, h('span', { class: 'seg7 dseg tm-dig' }, ghost, live));
  const modeB = btn('tm-mode', '', 'Change mode', () => { if (S.run) return; S.mode = MODES[(MODES.indexOf(S.mode) + 1) % 3]; reset(); });
  const minus = btn('tm-adj', '−', 'Minus one minute', () => adjust(-60000)), plus = btn('tm-adj', '+', 'Plus one minute', () => adjust(60000));
  const pre = h('span', { class: 'tm-pre' }, PRESETS.map(m => btn('tm-p', m, 'Start a ' + m + ' minute countdown', () => { S.dur = m * 60000; start(true); })));
  const go = btn('tm-go', 'START', 'Start or pause (R)', () => (S.run ? pause() : start()));
  go.setAttribute('aria-keyshortcuts', 'R');
  const lapB = btn('tm-lap', 'LAP', 'Lap', () => { if (S.run && S.mode === 'stop') { S.laps.push(elapsed()); save(); paint(); } });
  const rstB = btn('tm-rst', 'RESET', 'Reset', () => reset());
  const note = h('input', { class: 'tm-note', id: 'tm-note', type: 'text', maxlength: '60', placeholder: '—', 'aria-label': 'Note: what this is for', spellcheck: 'false', autocomplete: 'off', value: S.note });
  const noteSlot = h('span', { class: 'tm-noteslot' }, h('label', { class: 'tm-notelab', for: 'tm-note', title: 'What this is for' }, 'NOTE'), note);
  note.addEventListener('input', () => { S.note = note.value.slice(0, 60); save(); });
  note.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); note.blur(); } });
  const lapTxt = h('span', { class: 'tm-laps', 'aria-live': 'off' });
  // 0.6.1 (Nik): one tidy module: a thin sharp frame with a small TIMER tag; row 1: mode · readout · ± · START / RESET; row 2: presets · NOTE slot
  const row = h('div', { class: 'tm-row' }, modeB, lcd, h('span', { class: 'tm-adjs' }, minus, plus), h('span', { class: 'sp' }), go, lapB, rstB);
  const row2 = h('div', { class: 'tm-row tm-r2' }, pre, noteSlot, lapTxt);
  const root = h('div', { class: 'tmr', role: 'group', 'aria-label': 'Timer', 'data-mode': S.mode, 'data-st': 'ok', 'data-run': '0' }, h('span', { class: 'tm-tag', 'aria-hidden': 'true' }, 'TIMER'), row, row2);
  body.append(root);

  // alarm: flashes the whole big clock display, with the note, until dismissed
  const alK = h('span', { class: 'tm-al-k' }), alN = h('span', { class: 'tm-al-n' });
  const alarm = h('button', { class: 'tm-alarm', type: 'button', hidden: true, 'aria-label': 'Timer finished. Dismiss', onclick: () => dismiss() }, alK, alN);
  card.querySelector('.lcd')?.append(alarm);
  const onEsc = e => { if (e.key === 'Escape' && S.fired) { e.preventDefault(); e.stopPropagation(); dismiss(); } };
  addEventListener('keydown', onEsc, true);

  const now = () => Date.now();
  const left = () => S.run ? S.end - now() : S.left;
  const elapsed = () => S.run ? now() - S.start : S.el;
  let iv = 0;
  function loop(on) { clearInterval(iv); iv = 0; if (on) iv = setInterval(tick, S.mode === 'stop' ? 100 : 250); }
  function start(fromPreset) {
    if (S.fired) { S.fired = false; }
    if (S.mode === 'down') { if (fromPreset || !(S.left > 0)) S.left = S.dur; S.end = now() + S.left; }
    else S.start = now() - S.el;
    S.run = true; save(); loop(true); paint(); if (fromPreset) go.focus();
  }
  function pause() { if (S.mode === 'down') S.left = Math.max(0, S.end - now()); else S.el = now() - S.start; S.run = false; save(); loop(false); paint(); }
  function reset() { S.run = false; S.fired = false; S.left = S.dur; S.el = 0; S.laps = []; save(); loop(false); paint(); }
  function adjust(d) {
    if (S.mode !== 'down') return;
    if (S.run) { if (S.end - now() + d >= 5000) S.end += d; }
    else { S.dur = clampDur(S.dur + d); S.left = S.dur; }
    save(); paint();
  }
  function dismiss() { if (!S.fired) return; S.fired = false; S.run = false; S.left = S.dur; save(); loop(false); paint(); go.focus({ preventScroll: true }); }
  function tick() {
    if (S.run && S.mode === 'down' && S.end - now() <= 0) { S.run = false; S.left = 0; S.fired = true; save(); loop(false); }
    paint();
  }
  let lastTxt = '', lastSt = '';
  function paint() {
    const m = S.mode, tenths = m === 'stop';
    const ms = m === 'down' ? (S.run ? Math.ceil(left() / 1000) * 1000 : S.left) : elapsed();
    const txt = fmt(Math.max(0, ms), tenths);
    if (txt !== lastTxt) { lastTxt = txt; live.textContent = txt; ghost.textContent = txt.replace(/\d/g, '8'); }
    const rem = m === 'down' ? (S.run ? left() : S.left) : Infinity;
    const st = S.fired ? 'done' : m === 'down' && S.run && rem <= 30000 ? 'crit' : m === 'down' && S.run && rem <= 60000 ? 'warn' : 'ok';
    if (st !== lastSt) { lastSt = st; root.dataset.st = st; }
    root.dataset.mode = m; root.dataset.run = S.run ? '1' : '0';
    modeB.textContent = LABEL[m]; modeB.setAttribute('aria-label', 'Mode: ' + LABEL[m].toLowerCase() + (S.run ? ' (reset to change)' : '. Change mode')); modeB.disabled = S.run;
    go.textContent = S.run ? 'PAUSE' : S.mode === 'down' ? (S.left < S.dur && S.left > 0 ? 'RESUME' : 'START') : (S.el > 0 ? 'RESUME' : 'START');
    rstB.disabled = !S.run && !S.fired && (m === 'down' ? S.left === S.dur : S.el === 0 && !S.laps.length);
    lapB.hidden = m !== 'stop'; minus.hidden = plus.hidden = pre.hidden = m !== 'down';
    const L = S.laps; lapTxt.textContent = m === 'stop' && L.length ? 'LAP ' + L.length + ' · ' + fmt(L[L.length - 1] - (L[L.length - 2] || 0), true) + ' · TOTAL ' + fmt(L[L.length - 1], true) : '';
    alarm.hidden = !S.fired;
    if (S.fired) { alK.textContent = 'TIME UP · ESC OR CLICK TO DISMISS'; alN.textContent = (S.note || "TIME'S UP").toUpperCase(); }
    if (note.value !== S.note && document.activeElement !== note) note.value = S.note;
  }
  // a countdown that ended while the deck was closed shows its alarm again on load
  if (S.run && S.mode === 'down' && S.end - now() <= 0) { S.run = false; S.left = 0; S.fired = true; save(); }
  if (S.run) loop(true);
  paint();

  const offKey = bus.on('key:timer', () => {
    if (root.offsetParent === null) return;
    if (S.fired) return dismiss();
    if (root.contains(document.activeElement)) (S.run ? pause() : start()); else go.focus();
  });
  return { unmount() { loop(false); offKey(); removeEventListener('keydown', onEsc, true); alarm.remove(); } };
}
