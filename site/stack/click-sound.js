// Mechanical click sounds for every control in KarPage Stack.
// One shared module: buttons, keys and toggle switches click on press; knobs, dials and faders tick as their
// value crosses a step while the user moves them. Future units are covered automatically as long as their
// controls are buttons / role=button / levers, or rotary controls registered with click-engage.js (.kp-engageable).
// Synthesised with WebAudio (no samples). Played on a private AudioContext straight to the output, so the
// amp's mute, volume and processing never touch the clicks and the clicks never touch the programme sound.
// Controls that already make their own mechanical sound (VT-M5, GE-M5 throws) are left alone: sound.js counts
// its mech() calls in window.__kpMech, and a control whose own sound fired for this gesture is not doubled.

const SWITCH_SEL = '.lever, .geq-throw, .throw, [role=switch]';
const KNOB_SEL = '.kp-engageable, [role=slider]';
const BUTTON_SEL = 'button, [role=button], [role=switch], [role=menuitemradio], [role=menuitem], [role=tab], summary';
const EXCLUDE_SEL = '#fbframe, #pins, #pinlist, #fb, #util, input, textarea, select, [contenteditable]';
const HEAVY_SEL = '.powerkey, .amp-btn-power, .key.power, [data-btn=power], [data-control=power], [aria-pressed]';

const MIN_TICK_MS = 34;     // fastest ratchet; quicker steps are dropped so fast spins never buzz
const USER_WINDOW_MS = 900; // a value change counts as user-driven only this soon after the user's own input

const stats = window.__kpClicks = { button: 0, heavy: 0, switch: 0, tick: 0, skippedOwn: 0, log: [] };
const log = (kind, el) => { stats[kind]++; if (stats.log.length < 400) stats.log.push([Math.round(performance.now()), kind, describe(el)]); };
const describe = el => el ? (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + (el.getAttribute?.('aria-label') ? '[' + el.getAttribute('aria-label').slice(0, 28) + ']' : '') : '';

/* ---------- synthesis ---------- */
let ac = null, noise = null, bus = null;
function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    bus = new GainNode(ac, { gain: 0.9 });
    // gentle ceiling so overlapping clicks never clip
    const lim = new DynamicsCompressorNode(ac, { threshold: -10, knee: 4, ratio: 8, attack: .001, release: .06 });
    bus.connect(lim).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
// Each voice: noise strikes [offset s, centre Hz, Q, decay s, level] and body modes [offset s, Hz, decay s, level].
const VOICES = {
  button: { hit: [[0, 3600, 1.4, .004, .34], [.011, 2300, 1.1, .009, .5]], mode: [[.011, 1450, .016, .13], [.011, 3900, .009, .07]] },
  heavy:  { hit: [[0, 2400, 1.0, .006, .32], [.024, 1200, .8, .016, .62]], mode: [[.024, 165, .07, .34], [.024, 360, .045, .18], [.024, 1750, .018, .08]] },
  switch: { hit: [[0, 4200, 1.3, .004, .26], [.017, 2600, 1.1, .011, .55]], mode: [[.017, 1200, .022, .14], [.017, 3200, .02, .1]] },
  tick:   { hit: [[0, 4300, 2.2, .003, .2]], mode: [[0, 2100, .007, .05]] },
};
function play(kind) {
  const c = audio(); if (!c) return;
  const v = VOICES[kind], t = c.currentTime + .001, vary = .96 + Math.random() * .08; // no two clicks identical
  const env = (level, at, len) => { const g = new GainNode(c, { gain: 0 }); g.gain.setValueAtTime(Math.max(level, .0005), at); g.gain.exponentialRampToValueAtTime(.0004, at + len); g.connect(bus); return g; };
  for (const [s, f, Q, len, level] of v.hit) {
    const n = new AudioBufferSourceNode(c, { buffer: noise }), b = new BiquadFilterNode(c, { type: 'bandpass', frequency: f * vary, Q });
    n.connect(b).connect(env(level, t + s, len * 2.2));
    n.start(t + s, Math.random() * .5, len * 3);
  }
  for (const [s, f, len, level] of v.mode) {
    const o = new OscillatorNode(c, { type: 'sine', frequency: f * vary });
    o.connect(env(level, t + s, len * 2.2));
    o.start(t + s); o.stop(t + s + len * 3);
  }
}

/* ---------- helpers ---------- */
const mechCount = () => window.__kpMech || 0;
const path = e => e.composedPath ? e.composedPath() : [e.target];
// Desktop leaves the light switch silent. On the phone it sits on the remote, so it clicks there.
const excludedNode = n => n.matches?.(EXCLUDE_SEL) && !(n.id === 'util' && document.documentElement.dataset.layout === 'mobile');
function find(e, sel) { for (const n of path(e)) { if (n.nodeType !== 1) continue; if (excludedNode(n)) return null; if (n.matches?.(sel)) return n; } return null; }
const excluded = e => path(e).some(n => n.nodeType === 1 && excludedNode(n));
const isSwitch = el => el.matches(SWITCH_SEL);

/* ---------- buttons and keys: click on press ---------- */
let down = null; // { el, mech, x, y, moved }
addEventListener('pointerdown', e => {
  if (e.button !== 0 || excluded(e)) { down = null; return; }
  const sw = find(e, SWITCH_SEL);
  if (sw) { armSwitch(sw); down = null; return; }
  const knob = find(e, '.kp-engageable');
  if (knob && knob.getAttribute('role') !== 'button') { down = null; armKnob(knob); return; }
  const b = find(e, BUTTON_SEL) || knob;
  down = b && !b.disabled ? { el: b, mech: mechCount(), x: e.clientX, y: e.clientY } : null;
  if (knob) armKnob(knob);
}, true);

addEventListener('click', e => {
  const d = down; down = null;
  // Decide after the whole event has been dispatched: click-engage may still swallow this click (the second
  // click that releases an engaged knob), and a control's own sound may play later in the same click.
  const base0 = d ? d.mech : (keyClick && performance.now() - keyClick.t < 1500 ? keyClick.mech : mechCount());
  keyClick = null;
  const nodes = path(e); // composedPath() is emptied once dispatch ends, so keep it now
  const findIn = sel => { for (const n of nodes) { if (n.nodeType !== 1) continue; if (excludedNode(n)) return null; if (n.matches?.(sel)) return n; } return null; };
  const excludedNow = nodes.some(n => n.nodeType === 1 && excludedNode(n));
  setTimeout(() => {
  if (e.kpSwallowed) return; // swallowed by click-engage (other handlers may preventDefault legitimately)
  if (excludedNow) return;
  const sw = findIn(SWITCH_SEL); if (sw) return;
  const b = findIn(BUTTON_SEL) || findIn('.kp-engageable[role=button]');
  if (!b || b.disabled) return;
  if (d && d.el !== b && !d.el.contains(b) && !b.contains(d.el)) return; // press started elsewhere
  const own = mechCount() - base0;
  if (own > 0) { stats.skippedOwn++; return; } // the control already made its own mechanical sound
  const heavy = b.matches(HEAVY_SEL) || /power/i.test(b.getAttribute('aria-label') || '');
  play(heavy ? 'heavy' : 'button'); log(heavy ? 'heavy' : 'button', b);
  }, 0);
}, true);

// keyboard activation (Enter / Space) dispatches a click with detail 0 and no pointerdown
let keyClick = null;
addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') keyClick = { mech: mechCount(), t: performance.now() };
  const k = find(e, KNOB_SEL) || find(e, SWITCH_SEL);
  if (k && /^Arrow/.test(e.key) && !e.repeat) { if (isSwitch(k)) armSwitch(k); else { const s = knobs.get(k); if (s) { s.own = false; s.mech = mechCount(); } armKnob(k); } } else if (k && /^Arrow/.test(e.key)) { if (isSwitch(k)) armSwitch(k); else armKnob(k); }
}, true);

/* ---------- toggle switches / levers: snap when the throw actually moves ---------- */
const switches = new Map(); // el -> { sig, armedUntil, mech }
function switchSig(el) { return (el.getAttribute('aria-valuenow') ?? '') + '|' + (el.getAttribute('aria-valuetext') ?? '') + '|' + (el.getAttribute('aria-checked') ?? ''); } // not the frame strip: a throw animates through several frames
function armSwitch(el) { const s = switches.get(el) || { sig: switchSig(el) }; s.own = false; s.armedUntil = performance.now() + USER_WINDOW_MS; s.mech = mechCount(); switches.set(el, s); observe(el); }
function checkSwitch(el) {
  const s = switches.get(el); const sig = switchSig(el);
  if (!s) { switches.set(el, { sig, armedUntil: 0 }); return; }
  if (sig === s.sig) return;
  s.sig = sig;
  if (performance.now() > (s.armedUntil || 0)) return;
  if (s.own || mechCount() > s.mech) { stats.skippedOwn++; s.own = true; s.mech = mechCount(); return; }
  const power = /power/i.test(el.getAttribute('aria-label') || '') || el.dataset.btn === 'power';
  play(power ? 'heavy' : 'switch'); log(power ? 'heavy' : 'switch', el);
}

/* ---------- knobs, dials, faders: detent tick per step ---------- */
const knobs = new Map(); // el -> { val, armedUntil, lastTick, mech }
function knobValue(el) {
  const a = el.getAttribute('aria-valuenow');
  if (a !== null && a !== '' && Number.isFinite(+a)) return +a;
  // fall back to the visible rotation / travel of the control
  const txt = (el.getAttribute('style') || '') + [...el.querySelectorAll('*')].map(c => c.getAttribute('style') || '').join('');
  const m = txt.match(/rotate\(\s*(-?[\d.]+)deg/) || txt.match(/--a:\s*(-?[\d.]+)deg/) || txt.match(/translate[XY]?\(\s*(-?[\d.]+)/);
  return m ? +m[1] : null;
}
function stepOf(el) {
  const min = +el.getAttribute('aria-valuemin'), max = +el.getAttribute('aria-valuemax');
  if (Number.isFinite(min) && Number.isFinite(max) && max > min) {
    const span = max - min;
    if (span <= 12) return span / 24;       // small ranges (0..10, -12..12 dB): fine detents
    if (span <= 30) return 1;
    return span / 40;                        // 0..100 volume: a tick about every 2.5 %
  }
  return 0;
}
function armKnob(el) {
  let s = knobs.get(el);
  if (!s) { s = { val: knobValue(el), lastTick: 0, mech: mechCount() }; knobs.set(el, s); }
  s.armedUntil = performance.now() + USER_WINDOW_MS;
  observe(el);
}
function checkKnob(el) {
  const s = knobs.get(el); const v = knobValue(el);
  if (!s) { knobs.set(el, { val: v, lastTick: 0, armedUntil: 0, mech: mechCount() }); return; }
  if (v === null || s.val === null) { s.val = v; return; }
  const step = stepOf(el) || 1;
  if (Math.abs(v - s.val) < step * 0.999) return;
  s.val = v;
  const now = performance.now();
  if (now > (s.armedUntil || 0)) return;          // load, restore, preset glide, programmatic: silent
  s.armedUntil = now + USER_WINDOW_MS;             // keep following a user-driven glide (amp volume wheel)
  if (s.own || mechCount() > s.mech) { s.own = true; s.mech = mechCount(); stats.skippedOwn++; return; } // control already ticked itself (for the rest of this gesture)
  if (el.closest('#controls')) { stats.skippedOwn++; return; } // VT-M5 knobs and dials already tick themselves, even between their own detents
  if (now - s.lastTick < MIN_TICK_MS) return;
  s.lastTick = now;
  // The control may make its own detent sound a moment after the value lands in the DOM; decide on the next task.
  const m0 = mechCount();
  setTimeout(() => {
    if (s.own || mechCount() > m0 || mechCount() > s.mech) { s.own = true; s.mech = mechCount(); stats.skippedOwn++; return; }
    // GE-M5 faders play their own detent when they land on or cross 0 dB: don't double it (only this one tick)
    if (el.matches('.geq-unit [role=slider], .geq-fader, .geq-cap') || el.closest('.geq-unit')) {
      const z = window.__kpEqZeroTick || 0;
      if (performance.now() - z < 80 && Math.abs(knobValue(el) ?? 99) < 0.05) { stats.skippedOwn++; return; }
    }
    play('tick'); log('tick', el);
  }, 0);
}
// called by click-engage.js while an engaged control is moved or wheeled
export function noteAdjust(el) { if (el && !isSwitch(el)) armKnob(el); }

/* ---------- observe value changes everywhere, including shadow roots ---------- */
const pending = new Set();
let scheduled = false;
function flush() {
  scheduled = false;
  for (const el of pending) { if (isSwitch(el)) checkSwitch(el); else checkKnob(el); }
  pending.clear();
}
const mo = new MutationObserver(records => {
  for (const r of records) {
    let el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
    for (let i = 0; el && i < 4; i++, el = el.parentElement || el.getRootNode()?.host) {
      if (el.nodeType === 1 && (el.matches(SWITCH_SEL) || el.matches(KNOB_SEL))) { pending.add(el); break; }
    }
    if (r.type === 'childList') for (const n of r.addedNodes) if (n.nodeType === 1) scan(n);
  }
  if (pending.size && !scheduled) { scheduled = true; queueMicrotask(flush); }
});
const watched = new WeakSet();
function scan(root) {
  const all = root.querySelectorAll ? [root, ...root.querySelectorAll('*')] : [];
  for (const n of all) {
    if (n.shadowRoot && !watched.has(n.shadowRoot)) { watched.add(n.shadowRoot); mo.observe(n.shadowRoot, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'aria-valuenow', 'aria-valuetext', 'aria-description'] }); scan(n.shadowRoot); }
  }
}
mo.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'aria-valuenow', 'aria-valuetext', 'aria-description'] });
function observe() { scan(document.documentElement); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observe); else observe();
addEventListener('load', observe);
setTimeout(observe, 1500); // units mounted asynchronously

// drag (button held) on a knob: pointermove marks it user-driven
addEventListener('pointermove', e => { if (!e.buttons) return; const k = find(e, '.kp-engageable'); if (k) armKnob(k); }, true);
addEventListener('pointerdown', e => { const k = find(e, KNOB_SEL); if (k && !isSwitch(k)) { const s = knobs.get(k); if (s) { s.own = false; s.mech = mechCount(); } armKnob(k); } }, true);
