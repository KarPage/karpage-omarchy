// Kinematics of the SL-M5 tonearm: an oil-damped cue lift, a swing on jewel bearings and a slow, damped descent.
// Travel u runs 0 at the arm rest, 1 at the lead-in groove, 2 at the run-out. Pitch is degrees above the record.
export const UP = 2.6, REST = 1.7;
const VIEWS = { front: [0, 25.0, 47.0], top: [0, 32.9, 52.5] };

/** Yaw of the arm in one view for a travel position. */
export function yawOf(view, u) {
  const [a, b, c] = VIEWS[view];
  return u <= 1 ? a + (b - a) * u : b + (c - b) * Math.min(1, u - 1);
}

const quint = x => x * x * x * (x * (x * 6 - 15) + 10);
const sine = x => .5 - .5 * Math.cos(Math.PI * x);
// Damped descent: eases in, sinks steadily, slows as the stylus nears the groove but still arrives with a touch of speed.
const FALL = (() => {
  const t = [0], ss = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (let i = 1; i <= 120; i++) { const x = (i - .5) / 120; t.push(t[i - 1] + ss(0, .2, x) * (1 - .84 * ss(.25, .95, x))); }
  return x => { const f = Math.min(1, x) * 120, k = Math.min(119, Math.floor(f)); return (t[k] + (t[k + 1] - t[k]) * (f - k)) / t[120]; };
})();

export function createArmMotion({ onEvent }) {
  const m = { u: 0, pitch: REST, phase: 'rest', t: 0, sway: 0 };
  let plan = [], seg = null, from = null, clock = 0, hold = false;

  function begin(list) { plan = list; seg = null; next(); }
  function next() {
    const was = seg; seg = plan.shift() || null;
    if (was?.done) onEvent(was.done);
    if (!seg) { if (was) m.phase = was.then; return; }
    from = { u: m.u, pitch: m.pitch }; m.t = 0; m.phase = seg.name;
    if (seg.start) onEvent(seg.start, seg.time);
  }
  const lift = time => ({ name: 'lift', time, pitch: UP, ease: sine, start: m.phase === 'playing' || m.phase === 'settle' || m.pitch < .05 ? 'unground' : 'cue' });

  const api = {
    get moving() { return !!seg; },
    get grounded() { return m.phase === 'settle' || m.phase === 'playing'; },
    /** Wait at the top of the lift until the next frames are decoded. */
    set hold(v) { hold = v; },
    /** Go to the groove at travel u and lower the stylus. */
    cue(u) {
      const far = Math.abs(u - m.u), list = [];
      if (m.pitch < UP - .02) list.push(lift(m.pitch < .05 ? .85 : .95 * Math.max(.35, (UP - m.pitch) / (UP - REST))));
      if (far > .002) list.push({ name: 'swing', time: 1.1 + 1.35 * Math.sqrt(Math.min(1, far)), u, ease: quint, start: 'swing' });
      list.push({ name: 'hover', time: .22 }, { name: 'lower', time: 2.35, pitch: 0, ease: FALL, start: 'lower', done: 'contact' }, { name: 'settle', time: .9, then: 'playing', done: 'settled' });
      begin(list);
    },
    /** Lift off, swing home, and lay the arm in its cradle. */
    home(quick) {
      if (m.phase === 'rest') return;
      const list = [];
      if (m.pitch < UP - .02 && m.u > .002) list.push(lift(quick ? .6 : .95));
      if (m.u > .002) list.push({ name: 'return', time: .95 + 1.25 * Math.sqrt(Math.min(1, m.u)), u: 0, ease: quint, start: 'swing' });
      list.push({ name: 'park', time: .8, pitch: REST, ease: sine, then: 'rest', done: 'parked' });
      begin(list);
    },
    /** Reduced motion: no travel, only the result. */
    jump(playing, u) { plan = []; seg = null; m.u = playing ? u : 0; m.pitch = playing ? 0 : REST; m.phase = playing ? 'playing' : 'rest'; },
    track(u) { if (m.phase === 'playing' || m.phase === 'settle') m.u += (u - m.u) * .05; },
    step(dt, turn) {
      clock += dt; m.t += dt;
      if (seg) {
        if (hold && seg.name === 'swing' && m.t < .02) { m.t = 0; return; }
        const x = Math.min(1, m.t / seg.time);
        if (seg.ease) { const e = seg.ease(x); if (seg.u !== undefined) m.u = from.u + (seg.u - from.u) * e; if (seg.pitch !== undefined) m.pitch = from.pitch + (seg.pitch - from.pitch) * e; }
        // the suspension takes the weight: a small dip, one soft rebound, then still
        if (seg.name === 'settle') m.pitch = -.075 * Math.exp(-5.2 * m.t) * Math.sin(m.t * 15);
        if (x >= 1) next();
      }
      // a real pressing is never perfectly flat or centred, so the arm breathes once per turn
      const live = m.phase === 'playing' ? Math.min(1, (m.life = (m.life || 0) + dt) / 1.5) : (m.life = 0);
      if (m.phase === 'playing') m.pitch = live * .022 * (Math.sin(turn) + .35 * Math.sin(turn * 2 + 1));
      m.sway = live * .028 * Math.sin(turn + .8);
    },
  };
  return Object.defineProperties(m, Object.getOwnPropertyDescriptors(api)); // keeps the getters live
}
