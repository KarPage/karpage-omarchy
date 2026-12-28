// Every key, switch and cap the hand can move. Each is a strip of path-traced positions (controls-*.webp);
// this module decides which position shows, so a control's state is always something that has visibly moved there.
import data from './controls-data.js';
import { setPlate } from '../../plates.js';

const DWELL = 80;                                           // ms a key stays home even on the quickest tap, so the stroke is seen
const PLAY = 1.4;                                           // how far the power switch gives under the hand before it is thrown, in positions of 10
const RATE = { key: 45, back: 90, power: 170, fader: 60 };  // ms for a full stroke
const { latch: LATCH, end: END } = data.pose;
const ease = t => t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);

/** wake() must get step(now) called on the coming frames until it returns false. */
export function createControls(root, { plateBase, wake, still, onPower }) {
  const parts = {}; // by control id; the same control in both views moves as one
  for (const view of ['front', 'top']) {
    const layer = root.querySelector(`[data-ctl-layer=${view}]`), { sprites, sheet } = data[view];
    for (const [id, s] of Object.entries(sprites)) {
      const el = document.createElement('i'), [x, y, w, h] = s.box;
      el.className = 'ctl'; el.dataset.ctl = id;
      Object.assign(el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      const faces = ['day', 'night'].map(t => {
        const f = document.createElement('b'); f.className = t;
        setPlate(f, `${plateBase}controls-${view}-${t}.webp`, t);
        f.style.backgroundSize = `${sheet[0]}px ${sheet[1]}px`;
        el.append(f); return f;
      });
      layer.append(el);
      const p = parts[id] ||= { id, pos: 0, goal: 0, from: 0, t0: 0, dur: 0, down: false, hand: false, latched: false, stroke: false, until: 0, views: [] };
      p.views.push({ el, faces, at: s.at, led: s.led && { at: s.led, el: root.querySelector(`[data-led=${view[0]}-${id.slice(3)}]`) }, shown: -1 });
    }
  }
  const all = Object.values(parts), { power } = parts;

  function show(p) {
    const k = Math.round(p.pos);
    for (const v of p.views) {
      if (v.shown === k) continue;
      v.shown = k;
      const [x, y] = v.at[k];
      for (const f of v.faces) f.style.backgroundPosition = `${-x / 2}px ${-y / 2}px`;
      if (v.led) Object.assign(v.led.el.style, { left: v.led.at[k][0] + 'px', top: v.led.at[k][1] + 'px' });
    }
  }

  const goalOf = (p, now) => {
    if (p === power) return p.held ?? (p.latched ? 10 - (p.down && PLAY) : p.down && PLAY);
    if (p.id === 'fader') return p.down || p.stroke || p.latched ? 3 : 0;
    return p.down || p.stroke || now < p.until ? END : p.latched ? LATCH : 0;
  };
  const strokeOf = (p, to) => {
    const d = Math.abs(to - p.pos);
    return p === power ? RATE.power * d / 10 : p.id === 'fader' ? RATE.fader * d / 3 : (to > p.pos ? RATE.key : RATE.back) * d / END;
  };

  let watch = []; // [part, callback]: waiting to be seen in place
  function step(now) {
    let busy = false;
    for (const p of all) {
      const to = goalOf(p, now);
      if (to !== p.goal) { p.goal = to; p.from = p.pos; p.t0 = now - 16; p.dur = still.matches ? 0 : strokeOf(p, to); }
      const t = p.dur ? Math.min(1, Math.max(0, now - p.t0) / p.dur) : 1;
      p.pos = p.from + (p.goal - p.from) * ease(t);
      show(p);
      if (p.stroke && t === 1) { p.stroke = false; p.until = now + DWELL; } // home, and drawn there
      busy ||= t < 1 || p.stroke || now < p.until;
    }
    if (watch.length) watch = watch.filter(([p, done]) => p.pos !== p.goal || p.stroke || void setTimeout(done, 90));
    return busy;
  }

  const press = id => {
    const p = parts[id]; if (!p) return;
    p.down = p.hand = true; p.stroke = p !== power; wake();
  };
  const release = () => {
    if (!all.some(p => p.down)) return;
    for (const p of all) p.down = false;
    setTimeout(() => { for (const p of all) if (!p.down) p.hand = false; }, 60); // the click that belongs to this press has passed by then
    wake();
  };
  const idOf = e => { const el = e.target.closest?.('[data-control],[data-press]'); return el && (el.dataset.press || el.dataset.control); };
  const typed = e => (e.key === 'Enter' || e.key === ' ') && e.target.matches?.('button');

  root.addEventListener('pointerdown', e => { if (e.button === 0) press(idOf(e)); });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, release, true);
  addEventListener('blur', e => { if (e.target === window) release(); });
  root.addEventListener('keydown', e => { if (typed(e) && !e.repeat) press(idOf(e)); });
  root.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') release(); });

  /* The power switch can also be thrown by hand: pushed up and down in front, turned on top. It follows the finger and
     snaps to the nearer end. where() reads the pointer in positions; a turn is read round the knob's own centre. */
  const { throw: THROW } = data.front, { turn } = data.top;
  const where = {
    front: (e, el) => -e.clientY / (el.getBoundingClientRect().height / el.offsetHeight || 1) / THROW * 10, // the stack is drawn scaled
    top: (e, el) => { const r = el.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI / turn * 10; },
  };
  let drag = null, slid = false;
  for (const view of ['front', 'top']) {
    const sw = root.querySelector(`.${view[0]}-power`), at = where[view], lap = 3600 / turn;
    sw.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      slid = false; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, last: at(e, sw), moved: false };
      sw.setPointerCapture?.(e.pointerId);
    });
    sw.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id || !e.buttons) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
      const now = at(e, sw); let d = now - drag.last;
      if (view === 'top') d -= Math.round(d / lap) * lap; // past nine o'clock the angle starts over
      if (!drag.moved) { drag.moved = true; drag.to = power.latched ? 10 : 0; }
      drag.last = now; drag.to += d; // may run past the stop: the hand has to come back as far before the switch does
      power.held = Math.max(0, Math.min(10, drag.to));
      power.pos = power.from = power.goal = power.held; power.dur = 0; show(power);
    });
    const drop = e => {
      if (!drag) return;
      if (drag.moved) {
        const on = e.type === 'pointerup' ? power.held >= 5 : power.latched;
        slid = true; power.held = undefined; if (on !== power.latched) onPower(on); wake();
      }
      drag = null;
    };
    sw.addEventListener('pointerup', drop);
    sw.addEventListener('pointercancel', drop);
    sw.addEventListener('keydown', e => {
      const on = { ArrowUp: true, ArrowDown: false }[e.key]; if (on === undefined) return;
      e.preventDefault(); if (on !== power.latched) sw.click();
    });
  }

  for (const p of all) show(p);

  const { el: cap } = parts.fader.views[0], { half } = data.top.sprites.fader;
  let gliding = 0;
  return {
    step,
    /** A click that didn't come from a hand on the key (assistive tech, script): play the whole stroke. */
    tap(id) {
      const p = parts[id]; if (!p || p === power || p.hand) return;
      p.stroke = true; wake();
    },
    /** True once if the last gesture slid the power switch, so the click that ends it doesn't toggle it back. */
    slid() { const s = slid; slid = false; return s; },
    /** Runs done() once the control has finished moving in front of the user (or after a second, if nothing is being drawn). */
    seen(id, done) {
      let ran = false; const once = () => { if (!ran) { ran = true; done(); } };
      watch.push([parts[id], once]); setTimeout(once, 1000); wake();
    },
    latch(states) {
      let moved = false;
      for (const [id, on] of Object.entries(states)) if (parts[id].latched !== !!on) { parts[id].latched = !!on; moved = true; }
      if (moved) wake();
    },
    /** Put every control where its state says at once, without travel (first paint). */
    seat() { for (const p of all) { p.pos = p.from = p.goal = goalOf(p, Infinity); p.dur = 0; show(p); } },
    faderAt(pitch) { cap.style.transform = `translateY(${(pitch / 8 * half).toFixed(2)}px)`; },
    /** The cap runs to its next place instead of jumping there. */
    glide() { cap.classList.add('is-gliding'); clearTimeout(gliding); gliding = setTimeout(() => cap.classList.remove('is-gliding'), 260); },
    frame: id => Math.round(parts[id].pos),
  };
}
