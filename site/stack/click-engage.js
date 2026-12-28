import { noteAdjust } from "./click-sound.js";
// Click-to-engage for every rotary knob, stepped dial and fader in KarPage Stack.
// One still click (press + release within 4px) engages a control and keeps it engaged: moving the
// pointer anywhere, with no button held, adjusts it, and the wheel adjusts it too. A second click
// anywhere (or Escape) releases it, and that release click is swallowed so nothing underneath fires.
// A press that drags more than 4px stays a classic click-and-drag and never leaves the control engaged.
// While nothing is engaged the wheel is never touched, so it always scrolls the page.

const registry = new WeakMap();
let engaged = null;      // { el, spec }
let press = null;        // still-click candidate on a registered control
let swallow = null;      // the second click that releases the engaged control
let eatClick = false;    // swallow the click/auxclick/dblclick that follows a release
let hx = 0, hy = 0;      // last pointer position while engaged
let wheelAcc = 0;
let engagedAt = 0, travel = 0; // double-click reset only when the pointer stayed put between the two clicks

const stop = e => { e.kpSwallowed = true; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }; // click-sound.js ignores swallowed release clicks
const controlOf = e => { for (const n of e.composedPath()) { const s = n && n.nodeType === 1 && registry.get(n); if (s) return { el: n, spec: s }; } return null; };

function engage(c, x, y) {
  engaged = c; hx = x; hy = y; wheelAcc = 0; engagedAt = performance.now(); travel = 0;
  c.el.classList.add('is-engaged');
  document.documentElement.classList.add('kp-engaged');
  try { c.spec.engage?.(); } catch (err) { console.error(err); }
}
function release() {
  if (!engaged) return;
  const c = engaged; engaged = null;
  c.el.classList.remove('is-engaged');
  document.documentElement.classList.remove('kp-engaged');
  try { c.spec.release?.(); } catch (err) { console.error(err); }
}

addEventListener('pointerdown', e => {
  if (engaged) {
    if (e.button !== 0) return;
    swallow = { x: e.clientX, y: e.clientY, t: performance.now(), c: engaged, moved: false };
    stop(e);
    return;
  }
  if (e.button !== 0) { press = null; return; }
  const c = controlOf(e);
  press = c ? { c, x: e.clientX, y: e.clientY, far: 0, id: e.pointerId } : null;
}, true);

addEventListener('pointermove', e => {
  if (swallow) { if (Math.hypot(e.clientX - swallow.x, e.clientY - swallow.y) > 4) swallow.moved = true; return; }
  if (press && e.pointerId === press.id && e.buttons) press.far = Math.max(press.far, Math.hypot(e.clientX - press.x, e.clientY - press.y));
  if (!engaged || e.buttons) return;
  const dx = e.clientX - hx, dy = e.clientY - hy;
  hx = e.clientX; hy = e.clientY; travel += Math.hypot(dx, dy);
  if (dx || dy) { engaged.spec.hover?.(dx, dy, e); noteAdjust(engaged.el); }
}, true);

addEventListener('pointerup', e => {
  if (swallow) {
    const s = swallow; swallow = null;
    release();
    eatClick = true; setTimeout(() => { eatClick = false; }, 0);
    // a quick second click on the same resettable control is a double-click: recentre it
    if (!s.moved && s.c.spec.reset && performance.now() - engagedAt < 600 && travel <= 4 && e.composedPath().includes(s.c.el)) {
      try { s.c.spec.reset(); } catch (err) { console.error(err); }
    }
    stop(e);
    press = null;
    return;
  }
  if (!press || e.pointerId !== press.id) return;
  const p = press; press = null;
  p.far = Math.max(p.far, Math.hypot(e.clientX - p.x, e.clientY - p.y));
  if (p.far <= 4 && !engaged) engage(p.c, e.clientX, e.clientY);
}, true);

addEventListener('pointercancel', () => { press = null; if (swallow) { swallow = null; release(); } }, true);

for (const type of ['mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu']) {
  addEventListener(type, e => {
    if (swallow && type !== 'dblclick') { stop(e); return; }
    if (eatClick && (type === 'click' || type === 'auxclick' || type === 'dblclick' || type === 'mouseup')) stop(e);
  }, true);
}

addEventListener('wheel', e => {
  if (!engaged) return;            // nothing engaged: the wheel always scrolls the page
  e.preventDefault(); e.stopPropagation();
  let d = e.deltaY; if (e.deltaMode === 1) d *= 16; else if (e.deltaMode === 2) d *= 400;
  if (!d && e.deltaX) d = e.deltaX;
  wheelAcc += d;
  const notch = engaged.spec.wheelNotch || 40;
  while (Math.abs(wheelAcc) >= notch) { const dir = wheelAcc < 0 ? 1 : -1; wheelAcc -= -dir * notch; { travel += 99; engaged.spec.wheel?.(dir, e); noteAdjust(engaged.el); } }
}, { capture: true, passive: false });

addEventListener('keydown', e => {
  if (e.key === 'Escape' && engaged) { release(); swallow = null; e.preventDefault(); e.stopPropagation(); }
}, true);

export function clickEngage(el, spec) {
  registry.set(el, spec);
  el.classList.add('kp-engageable');
  return el;
}
export const engagedControl = () => engaged?.el || null;
