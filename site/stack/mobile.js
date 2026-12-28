// Phone layout for KarPage Stack. Desktop framing stays in app.js.
// The bottom unit's shelf rests on the remote, and the rest of the stack rises above it, so home is the bottom of the page here too.
import { releasePlates } from './plates.js';

const html = document.documentElement;
const stage = document.querySelector('#stage');
const consoleEl = document.querySelector('#console');
const drawer = document.querySelector('#drawer');
const tab = document.querySelector('#tab');
const util = document.querySelector('#util');
const home = { parent: consoleEl.parentNode, next: consoleEl.nextSibling };
const phone = () => Math.min(innerWidth, innerHeight) <= 520;
const wide = () => innerWidth > innerHeight;
const UNIT_X = 42, UNIT_W = 1836; // stage px
const SHELF_Y = 870;              // stage y the bottom unit stands on
const LIP = 92;                   // stage px of walnut left showing under it
const SIDE_REMOTE = 320;          // remote width beside the stack in landscape
const TOUCH_CSS = ':host,.amp-unit,.amp-knob,.knob,.lever,.dial,.throw,.geq-throw,.geq-fader,.geq-knob,.pitch-hit,.hw-btn,.key{touch-action:none!important}';

const LABELS = { 'vt-m5': 'TV', 'st-m5': 'RADIO', 'ge-m5': 'EQ', 'ta-m5': 'AMP', 'tc-m5': 'DECK', 'sl-m5': 'VINYL' };
const K = () => window.KPStack;
const S = () => window.KPStackSources;
const order = () => K()?.activeOrder || [];
const unitNode = id => document.getElementById(id === 'vt-m5' ? 'unit' : id);
let focus = 'vt-m5';
let handset = null, foot = null, more = null, fold = null;
let handY = 0, handMute = false;

let insetBox = null;
function insets() {
  if (insetBox) return insetBox;
  const probe = document.createElement('div');
  probe.className = 'kp-safe-probe';
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  insetBox = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  probe.remove();
  return insetBox;
}

/* ---------- controls that only a phone has ---------- */
const button = (text, act) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  if (act) b.dataset.act = act;
  return b;
};
function ensureChrome() {
  if (handset) return;
  handset = document.createElement('div');
  handset.id = 'handset';
  handset.innerHTML = '<div class="hand-pick" role="group" aria-label="Choose a unit to control"></div><div class="hand-keys" role="group" aria-label="Unit controls"></div>';
  handset.querySelector('.hand-pick').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    focus = b.dataset.unit;
    paintHandset();
    fit();
    if (watching()) K()?.goTo(); else show(focus);
  });
  handset.querySelector('.hand-keys').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) run(b.dataset.act);
  });
  consoleEl.insertBefore(handset, drawer);

  fold = button('');
  fold.id = 'hand-fold';
  fold.setAttribute('aria-expanded', 'true');
  fold.setAttribute('aria-controls', 'console');
  fold.setAttribute('aria-label', 'Collapse remote');
  fold.textContent = '▾';
  fold.onclick = () => setCollapsed(!consoleEl.classList.contains('hand-collapsed'));
  consoleEl.querySelector('.deck').prepend(fold);
  consoleEl.addEventListener('click', e => {
    if (handMute) { handMute = false; e.preventDefault(); e.stopPropagation(); return; }
    if (!consoleEl.classList.contains('hand-collapsed')) return;
    // Touch targeting can snap a nearby tap onto POWER or the screen. Use the finger's point.
    if (controlAtPoint(e.clientX, e.clientY, '#tab, .vfd, #hand-fold, button, a, input')) return;
    setCollapsed(false);
  }, true);

  foot = document.createElement('div');
  foot.id = 'phone-foot';
  const menu = button('MENU');
  menu.id = 'stack-menu';
  menu.setAttribute('aria-controls', 'kp-nav');
  menu.onclick = () => { setMore(false); window.KPStackNav?.open(); };
  more = button('MORE');
  more.id = 'stack-more';
  more.setAttribute('aria-controls', 'drawer');
  more.setAttribute('aria-expanded', 'false');
  more.onclick = () => setMore(!consoleEl.classList.contains('more-open'));
  foot.append(menu, more);
  consoleEl.append(foot);

  const install = button('INSTALL');
  install.id = 'stack-install';
  install.hidden = true;
  drawer.append(install);
  tab.addEventListener('click', () => { if (phone() && tab.getAttribute('aria-expanded') !== 'true') setMore(false); });
}
function setCollapsed(on) {
  if (on && consoleEl.classList.contains('more-open')) setMore(false);
  // Drop the snap offset with the transform transition still off. Turning it back on
  // while the old translate is painted slides the shorter strip off the screen.
  consoleEl.classList.add('hand-snapping');
  handY = 0;
  consoleEl.style.setProperty('--hand-y', '0px');
  consoleEl.classList.remove('hand-dragging');
  delete html.dataset.handDrag;
  dragSeat = null;
  consoleEl.classList.toggle('hand-collapsed', on);
  void consoleEl.offsetHeight;
  requestAnimationFrame(() => consoleEl.classList.remove('hand-snapping'));
  if (fold) {
    fold.setAttribute('aria-expanded', String(!on));
    fold.setAttribute('aria-label', on ? 'Expand remote' : 'Collapse remote');
    fold.textContent = on ? '▴' : '▾';
  }
  fit();
  setTimeout(fit, 180);
}
function setMore(on) {
  if (on && tab.getAttribute('aria-expanded') !== 'true') tab.click(); // channels need the remote on
  if (on && consoleEl.classList.contains('hand-collapsed')) setCollapsed(false);
  consoleEl.classList.toggle('more-open', on);
  more.setAttribute('aria-expanded', String(on));
  more.textContent = on ? 'CLOSE' : 'MORE';
  drawer.scrollTop = 0;
  fit();
}

const ACTIONS = {
  'vt-m5': [['power', 'POWER'], ['ch-down', 'CH −'], ['ch-up', 'CH +'], ['sound', 'MUTE']],
  'st-m5': [['power', 'POWER'], ['radio-prev', 'PREV'], ['play', 'PLAY'], ['radio-next', 'NEXT']],
  'ge-m5': [['power', 'POWER'], ['eq-flat', 'FLAT'], ['eq-warm', 'WARM'], ['eq-latenight', 'NIGHT']],
  'ta-m5': [['power', 'POWER'], ['vol-down', 'VOL −'], ['vol-up', 'VOL +'], ['sound', 'MUTE']],
  'tc-m5': [['power', 'POWER'], ['tape-prev', 'PREV'], ['play', 'PLAY'], ['tape-next', 'NEXT'], ['eject', 'EJECT']],
  'sl-m5': [['power', 'POWER'], ['play', 'PLAY'], ['rpm33', '33'], ['rpm45', '45'], ['view-top', 'TOP']],
};
function lit(act) {
  const st = S()?.getUnitState(focus);
  if (!st) return false;
  if (act === 'power') return st.power;
  if (act === 'play') return st.playing;
  if (act === 'sound') return st.power && st.muted;
  if (act?.startsWith('eq-')) return st.power && K().eq.getState().preset === act.slice(3);
  return false;
}
function paintLights() {
  for (const b of handset?.querySelectorAll('.hand-keys button') || []) {
    const on = !!lit(b.dataset.act);
    b.classList.toggle('lit', on);
    if (/^(power|play|sound|eq-.*)$/.test(b.dataset.act)) b.setAttribute('aria-pressed', String(on));
    if (b.dataset.act === 'play') b.lastChild.data = on ? 'PAUSE' : 'PLAY';
  }
}
function paintHandset() {
  if (!handset) return;
  const ids = order();
  if (!ids.includes(focus)) focus = ids[ids.length - 1] || '';
  handset.querySelector('.hand-pick').replaceChildren(...(ids.length ? ids : ['']).map(id => {
    const b = button(LABELS[id] || 'EMPTY SHELF');
    b.dataset.unit = id;
    b.disabled = !id;
    b.setAttribute('aria-pressed', String(!!id && id === focus));
    return b;
  }));
  handset.querySelector('.hand-keys').replaceChildren(...(ACTIONS[focus] || Array(4).fill(['', ' '])).map(([act, label]) => {
    const b = button('', act), i = document.createElement('i');
    i.setAttribute('aria-hidden', 'true');
    b.append(i, label);
    b.disabled = !act;
    return b;
  }));
  paintLights();
}

function channelStep(dir) {
  const all = [...document.querySelectorAll('#log .key')].filter(k => !k.hidden && k.querySelector('b') && !k.matches('.mem,.bank,.last'));
  const at = all.findIndex(k => k.getAttribute('aria-current') === 'true');
  all[at < 0 ? (dir > 0 ? 0 : all.length - 1) : (at + dir + all.length) % all.length]?.click();
}
function run(act) {
  const api = K();
  const volume = by => api.amp.setVolume(Math.min(1, Math.max(0, (api.amp.getState().volume || 0) + by)));
  switch (act) {
    case 'power': S().toggleUnitPower(focus); break;
    case 'play': case 'sound':
      if (S().getUnitState(focus).power) S().runUnitAction(focus);
      else S().toggleUnitPower(focus);
      break;
    case 'ch-down': channelStep(-1); break;
    case 'ch-up': channelStep(1); break;
    case 'radio-prev': api.radio.prev(); break;
    case 'radio-next': api.radio.next(); break;
    case 'tape-prev': api.tape.prev(); break;
    case 'tape-next': api.tape.next(); break;
    case 'vol-down': volume(-0.08); break;
    case 'vol-up': volume(0.08); break;
    case 'eject': api.slots['tc-m5'].querySelector('[aria-label^=Eject]')?.click(); break;
    case 'rpm33': case 'rpm45': case 'view-top': api.slots['sl-m5'].querySelector('[data-control="' + act + '"]')?.click(); break;
    default: if (act?.startsWith('eq-')) api.eq.applyPreset(act.slice(3));
  }
  paintLights();
}

/* ---------- framing ---------- */
function collapsedExtent() { // stage px, including the feet that hang below the shelf junction
  let top = Infinity, bottom = -Infinity;
  for (const id of order()) {
    const el = unitNode(id);
    if (!el || el.hidden) continue;
    const y = parseFloat(el.style.top);
    if (!Number.isFinite(y)) continue;
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + el.offsetHeight);
    const junction = el.querySelector(':scope > .junction');
    if (junction) bottom = Math.max(bottom, y + (parseFloat(junction.style.top) || 0) + junction.offsetHeight + 24);
  }
  if (order().at(-1) === 'sl-m5') top -= 8; // the platter and lid rise a little above the chassis
  return Number.isFinite(top) ? { top, bottom } : null;
}
function remoteDock() {
  const r = consoleEl.getBoundingClientRect();
  const visible = Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top));
  // A transform still easing back can park the remote below the screen. Keep its settled height.
  if (!visible && r.top >= innerHeight) return Math.max(0, Math.min(r.height, innerHeight));
  return visible;
}
function fit() {
  if (!phone() || !handset) return;
  const box = insets(), side = wide();
  const w = innerWidth - box.l - box.r - (side ? SIDE_REMOTE : 0);
  let scale = (w - 4) / UNIT_W;
  html.style.setProperty('--safe-top', box.t + 'px');
  const base = unitNode(order()[0] || 'vt-m5');
  const baseH = ((base && base.offsetHeight) || 699) * scale;
  // MORE and the menu may grow until only the bottom unit is left above them, never over it
  const room = side ? innerHeight - box.t - box.b : Math.max(innerHeight * .5, innerHeight - box.t - 10 - baseH - LIP * scale);
  html.style.setProperty('--sheet', Math.floor(room) + 'px');
  const tall = document.getElementById('kp-nav')?.classList.contains('open');
  const dock = side ? box.b : tall ? Math.floor(room) : Math.ceil(remoteDock());
  html.style.setProperty('--dock', (side ? 0 : dock) + 'px');
  let frame = closeUp(box, w, dock) || drawing(box, w, dock);
  // Collapsed, the strip stays under the lowest feet. If the tower is taller than that space, scale it down.
  if (!frame && !side && consoleEl.classList.contains('hand-collapsed') && order().length) {
    const ext = collapsedExtent();
    if (ext) {
      const gap = 8, topPad = box.t + 6, span = ext.bottom - ext.top;
      const avail = innerHeight - dock - topPad - gap;
      // A slight shrink keeps the six-unit tower on a tall phone. Shorter screens keep the width scale and scroll.
      if (span > 0 && avail > 40 && span * scale > avail) {
        const fitted = avail / span;
        if (fitted >= scale * 0.88) scale = fitted;
      }
      const tx = box.l + (w - UNIT_W * scale) / 2 - UNIT_X * scale;
      const ty = innerHeight - dock - gap - ext.bottom * scale;
      frame = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
    }
  }
  if (!frame) frame = 'translate(' + (box.l + 2 - UNIT_X * scale) + 'px,' + (innerHeight - dock - (SHELF_Y + LIP) * scale) + 'px) scale(' + scale + ')';
  if (stage.style.transform !== frame) stage.style.transform = frame;
}
/* Twitch's player refuses to start in a frame as small as a phone's tube, so while a stream is tuned
   and the TV has the remote, the view moves in until the tube fills the space above it. */
const tallOpen = () => consoleEl.classList.contains('more-open') || !!document.getElementById('kp-nav')?.classList.contains('open');
const watching = () => !!html.dataset.twitch && focus === 'vt-m5' && !tallOpen();
let near = false, framed = null; // the stream frame last shown close up
function closeUp(box, w, dock) {
  const was = near;
  near = watching();
  if (!near) return '';
  const f = document.querySelector('#twlift iframe');
  if (!was && f && f === framed) dispatchEvent(new Event('stack:closeup')); // Twitch gave up while the tube was small
  framed = f;
  const st = stage.getBoundingClientRect(), r = document.querySelector('#raster').getBoundingClientRect(), now = st.width / stage.offsetWidth;
  const x = (r.left - st.left) / now, y = (r.top - st.top) / now, rw = r.width / now, rh = r.height / now;
  const pane = innerHeight - box.t - dock, k = Math.min((w - 12) / rw, (pane - 16) / rh);
  return 'translate(' + (box.l + w / 2 - (x + rw / 2) * k) + 'px,' + (box.t + pane / 2 - (y + rh / 2) * k) + 'px) scale(' + k + ')';
}
/* An empty shelf: the drawing fills the width, and the mini radio does once the screw has let it out. */
function drawing(box, w, dock) {
  if (order().length || tallOpen()) return '';
  const radio = !!stage.querySelector('.kpes-screw[aria-expanded=true]'), [x, y, rw] = radio ? [900, 440, 980] : [396, 130, 1198];
  const k = Math.min((w - 8) / rw, (innerHeight - box.t - dock - 8) / (SHELF_Y + LIP - y));
  return 'translate(' + (box.l + w / 2 - (x + rw / 2) * k) + 'px,' + (innerHeight - dock - (SHELF_Y + LIP) * k) + 'px) scale(' + k + ')';
}
stage.addEventListener('click', e => { if (e.target.closest?.('.kpes-screw')) setTimeout(fit, 0); });
function show(id) { // bring a unit into the clear, above the remote
  const node = unitNode(id);
  if (!node || node.hidden) return;
  const r = node.getBoundingClientRect(), low = innerHeight - (parseFloat(html.style.getPropertyValue('--dock')) || 0);
  if (r.top < insets().t || r.bottom > low + 1) K()?.goTo(id);
}

/* ---------- phone sheet and stack drag ---------- */
const HAND_SLOP = 8, STACK_SLOP = 12, FLICK = 0.42;
let handGesture = null, stackGesture = null, stackGlide = 0, muteClick = false;
let handFrame = 0, handPending = 0, stackFrame = 0, stackPending = 0;
let dragSeat = null, collapsedH = 0, snapFrame = 0;
function queueHand(y) {
  handPending = y;
  if (handFrame) return;
  handFrame = requestAnimationFrame(() => { handFrame = 0; setHandY(handPending, true); });
}
function queueStack(y) {
  stackPending = y;
  if (stackFrame) return;
  stackFrame = requestAnimationFrame(() => {
    stackFrame = 0;
    const max = Math.max(0, html.scrollHeight - innerHeight);
    scrollTo(0, Math.max(0, Math.min(max, stackPending)));
  });
}
const pathHas = (e, sel) => e.composedPath().some(n => n.nodeType === 1 && n.matches?.(sel));
function controlAtPoint(x, y, sel) {
  const el = document.elementFromPoint(x, y);
  return !!(el && el.closest(sel));
}
const remoteControl = e => controlAtPoint(e.clientX, e.clientY, '#tab, .vfd, button, a, input, textarea, select');
const scrollPort = e => e.composedPath().find(n => n.nodeType === 1 && n.matches?.('#drawer, .tape-more'));
function handMax() {
  if (wide() || consoleEl.classList.contains('hand-collapsed')) return 0;
  return Math.max(0, consoleEl.offsetHeight - 48);
}
function collapsedHeight() {
  if (collapsedH) return collapsedH;
  const open = !consoleEl.classList.contains('hand-collapsed');
  if (open) consoleEl.classList.add('hand-collapsed');
  collapsedH = consoleEl.offsetHeight;
  if (open) consoleEl.classList.remove('hand-collapsed');
  return collapsedH;
}
function beginHandDrag() {
  const m = new DOMMatrix(stage.style.transform || 'none');
  dragSeat = {
    tx: m.e, ty: m.f, scale: m.a || 1,
    dock: parseFloat(html.style.getPropertyValue('--dock')) || consoleEl.offsetHeight,
    height: consoleEl.offsetHeight,
  };
  html.dataset.handDrag = '1';
  consoleEl.classList.add('hand-dragging');
}
function seatHand() {
  if (!dragSeat) return;
  const dock = Math.max(0, dragSeat.height - handY);
  html.style.setProperty('--dock', Math.ceil(dock) + 'px');
  const ty = dragSeat.ty + (dragSeat.dock - dock);
  stage.style.transform = 'translate(' + dragSeat.tx + 'px,' + ty + 'px) scale(' + dragSeat.scale + ')';
}
function setHandY(y, dragging) {
  const max = consoleEl.classList.contains('hand-snapping') ? Math.max(0, consoleEl.offsetHeight - collapsedHeight()) : handMax();
  handY = Math.max(0, Math.min(max || handMax(), y));
  consoleEl.style.setProperty('--hand-y', handY + 'px');
  if (dragging) consoleEl.classList.add('hand-dragging');
  else if (!consoleEl.classList.contains('hand-snapping')) consoleEl.classList.remove('hand-dragging');
  if (dragSeat) seatHand();
  else fit();
}
function sample(list, y) {
  const last = list[list.length - 1];
  // Stillness, including finger jitter, must not refresh the flick clock.
  if (last && Math.abs(y - last.y) < 1.5) return;
  list.push({ y, t: performance.now() });
  if (list.length > 8) list.shift();
}
function velocity(list, endY) {
  const now = performance.now();
  const lastMove = list[list.length - 1];
  // A finger that stops before release is never a flick, including a hold past 160ms.
  if (!lastMove || now - lastMove.t > 160) return 0;
  if (endY != null) sample(list, endY);
  const recent = list.filter(s => now - s.t <= 120);
  if (recent.length < 2) return 0;
  const b = recent[recent.length - 1], a = recent[0];
  if (Math.abs(b.y - a.y) < 3) return 0;
  return (b.y - a.y) / Math.max(16, b.t - a.t);
}
function stopStackGlide() { if (stackGlide) { cancelAnimationFrame(stackGlide); stackGlide = 0; } }
function glideStack(v) {
  stopStackGlide();
  let last = performance.now();
  const step = now => {
    const dt = Math.min(32, now - last); last = now;
    v *= Math.exp(-dt / 320);
    const max = Math.max(0, html.scrollHeight - innerHeight);
    const next = scrollY + v * dt;
    if (Math.abs(v) < 0.015 || next <= 0 || next >= max) {
      scrollTo(0, Math.max(0, Math.min(max, next)));
      stackGlide = 0;
      return;
    }
    scrollTo(0, next);
    stackGlide = requestAnimationFrame(step);
  };
  if (Math.abs(v) >= 0.015) stackGlide = requestAnimationFrame(step);
}
function animateHand(to, done) {
  if (snapFrame) cancelAnimationFrame(snapFrame);
  consoleEl.classList.add('hand-snapping');
  if (!dragSeat) beginHandDrag();
  const from = handY, t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 220);
    setHandY(from + (to - from) * (1 - (1 - k) ** 3), true);
    if (k < 1) snapFrame = requestAnimationFrame(step);
    else {
      snapFrame = 0;
      setHandY(to, true);
      done?.();
    }
  };
  snapFrame = requestAnimationFrame(step);
}
function snapCollapsed() {
  const to = Math.max(0, consoleEl.offsetHeight - collapsedHeight());
  animateHand(to, () => setCollapsed(true));
}
let cancellingControl = false;
function cancelControl(g) {
  const node = g.target;
  const el = node && node.nodeType === 1 ? node : node?.parentElement;
  if (!el) return;
  cancellingControl = true;
  try { if (el.hasPointerCapture?.(g.id)) el.releasePointerCapture(g.id); } catch {}
  el.dispatchEvent(new PointerEvent('pointercancel', {
    bubbles: true, cancelable: true, composed: true, pointerId: g.id,
    pointerType: g.pointerType || 'touch', clientX: g.x, clientY: g.y,
  }));
  cancellingControl = false;
}
function onRemote(e) {
  return phone() && !wide() && handset && pathHas(e, '#console') && !document.getElementById('kp-nav')?.classList.contains('open');
}
function stageScrollPort(e) {
  for (const n of e.composedPath()) {
    if (n.nodeType !== 1 || n === document.body || n === html) continue;
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return null;
}
function onStack(e) {
  if (!phone() || !handset || pathHas(e, '#console, #kp-nav, #kp-notice, #totv, dialog, [role=dialog], .top-view, .rd-pk, .rd-pk-shade, .crate, input, textarea, select, [contenteditable]')) return false;
  if (stageScrollPort(e)) return false;
  return true;
}

addEventListener('pointerdown', e => {
  if (e.button !== 0 || !phone()) return;
  handMute = false;
  stopStackGlide();
  if (onRemote(e)) {
    const port = scrollPort(e);
    handGesture = {
      id: e.pointerId, x: e.clientX, y: e.clientY, y0: handY, moved: false, scroll: !!(port && port.scrollHeight > port.clientHeight + 1),
      collapsed: consoleEl.classList.contains('hand-collapsed'), samples: [], target: e.composedPath()[0], control: remoteControl(e),
      t: performance.now(),
    };
    sample(handGesture.samples, e.clientY);
    return;
  }
  if (!onStack(e)) return;
  // Keep the pointer stream. Without this, the browser cancels the touch and the stack never follows.
  // The unit still receives the press; a drag past the slop cancels that press and scrolls.
  e.preventDefault();
  stackGesture = {
    id: e.pointerId, x: e.clientX, y: e.clientY, sy: scrollY, moved: false, samples: [],
    target: e.composedPath()[0], pointerType: e.pointerType, t: performance.now(),
  };
  sample(stackGesture.samples, e.clientY);
}, { capture: true, passive: false });

addEventListener('pointermove', e => {
  if (handGesture && e.pointerId === handGesture.id) {
    const dy = e.clientY - handGesture.y;
    sample(handGesture.samples, e.clientY);
    if (handGesture.scroll) return;
    if (!handGesture.moved) {
      if (Math.hypot(e.clientX - handGesture.x, dy) < HAND_SLOP) return;
      handGesture.moved = true;
      handMute = true;
      if (pressed) { pressed.classList.remove('is-press'); pressed = null; }
      if (handGesture.collapsed) {
        const keep = consoleEl.offsetHeight;
        setCollapsed(false);
        handGesture.y0 = Math.max(0, consoleEl.offsetHeight - keep);
        handGesture.y = e.clientY;
        beginHandDrag();
        setHandY(handGesture.y0, true);
      } else {
        beginHandDrag();
        setHandY(handGesture.y0, true);
      }
    }
    e.preventDefault();
    queueHand(handGesture.y0 + (e.clientY - handGesture.y));
    return;
  }
  const g = stackGesture;
  if (!g || e.pointerId !== g.id) return;
  const dy = e.clientY - g.y;
  sample(g.samples, e.clientY);
  if (!g.moved) {
    if (Math.hypot(e.clientX - g.x, dy) < STACK_SLOP) return;
    g.moved = true;
    cancelControl(g);
  }
  e.preventDefault();
  queueStack(g.sy - (e.clientY - g.y));
}, { capture: true, passive: false });

function endHand(e) {
  const g = handGesture;
  if (!g || e.pointerId !== g.id) return;
  handGesture = null;
  if (handFrame) { cancelAnimationFrame(handFrame); handFrame = 0; setHandY(handPending, true); }
  if (g.scroll && !g.moved) return;
  if (!g.moved) {
    // Collapse on release. iOS Safari does not always follow with a click, and waiting for one
    // leaves the remote open until the next touch. The click, if it comes, is swallowed.
    if (g.control) return;
    handMute = true;
    setCollapsed(!g.collapsed);
    setTimeout(() => { handMute = false; }, 450);
    return;
  }
  const v = velocity(g.samples, e.clientY);
  if (v > FLICK && e.clientY - g.y > 24) snapCollapsed();
  else if (v < -FLICK && g.y - e.clientY > 24) animateHand(0, () => { delete html.dataset.handDrag; dragSeat = null; consoleEl.classList.remove('hand-dragging', 'hand-snapping'); fit(); });
  else {
    delete html.dataset.handDrag;
    dragSeat = null;
    consoleEl.classList.remove('hand-dragging', 'hand-snapping');
    fit();
  }
}
function endStack(e) {
  const g = stackGesture;
  if (!g || e.pointerId !== g.id) return;
  stackGesture = null;
  if (stackFrame) { cancelAnimationFrame(stackFrame); stackFrame = 0; scrollTo(0, stackPending); }
  if (!g.moved) return;
  muteClick = true;
  setTimeout(() => { muteClick = false; }, 350);
  glideStack(-velocity(g.samples, e.clientY));
}
addEventListener('pointerup', e => { endHand(e); endStack(e); }, true);
addEventListener('pointercancel', e => {
  if (cancellingControl) return;
  if (handGesture && e.pointerId === handGesture.id) {
    handGesture = null;
    delete html.dataset.handDrag;
    dragSeat = null;
    consoleEl.classList.remove('hand-dragging', 'hand-snapping');
    fit();
  }
  if (stackGesture && e.pointerId === stackGesture.id) stackGesture = null;
}, true);
addEventListener('click', e => {
  if (handMute) { handMute = false; e.preventDefault(); e.stopPropagation(); return; }
  if (!muteClick) return;
  muteClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

let touchSheet = null;
function freeTouch() { // a constructed sheet: the page's CSP refuses injected <style> elements
  if (!touchSheet) { touchSheet = new CSSStyleSheet(); touchSheet.replaceSync(TOUCH_CSS); }
  for (const slot of Object.values(K()?.slots || {})) {
    const root = slot.getRootNode();
    if (!root.adoptedStyleSheets.includes(touchSheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, touchSheet];
  }
}

function enter() {
  html.dataset.layout = 'mobile';
  html.style.removeProperty('--kp-drop');
  if (consoleEl.parentNode !== document.body) document.body.append(consoleEl);
  ensureChrome();
  if (util.parentNode !== drawer) drawer.append(util);
  freeTouch();
  if (tab.getAttribute('aria-expanded') !== 'true') tab.click();
  paintHandset();
  fit();
  warmShelfPlates();
  // Initial phone boot stays hidden until DOMContentLoaded, after mobile-decks.js has run.
  if (html.dataset.phoneBoot !== '1' || html.dataset.phoneReady === '1') html.dataset.phoneReady = '1';
}
function leave() {
  stopStackGlide();
  handY = 0;
  consoleEl.style.removeProperty('--hand-y');
  consoleEl.classList.remove('hand-dragging');
  setCollapsed(false);
  setMore(false);
  html.dataset.layout = 'standard';
  html.style.removeProperty('background');
  html.dataset.phoneReady = '1';
  if (tab.getAttribute('aria-expanded') === 'true') tab.click();
  document.body.append(util);
  home.parent.insertBefore(consoleEl, home.next);
  for (const v of ['--dock', '--safe-top', '--sheet']) html.style.removeProperty(v);
  releasePlates(); // grille and wood-brand plates were held back on the phone
  dispatchEvent(new Event('resize')); // app.js frames the stage again
  setTimeout(() => { if (!phone()) K()?.land(); }, 500);
}

addEventListener('resize', () => {
  insetBox = null;
  collapsedH = 0;
  if (phone()) { if (html.dataset.layout === 'mobile' && handset) fit(); else enter(); }
  else if (html.dataset.layout === 'mobile') leave();
});
addEventListener('stack:order', e => {
  if (!phone()) return;
  const added = e.detail?.added?.[0];
  if (added) focus = added;
  paintHandset();
  fit();
  // fit() can rewrite the stage transform, which queues layout() on the next microtask.
  // Reveal after that layout so the new unit is seated, then snap it into view in the same frame.
  if (added) queueMicrotask(() => show(added));
});
addEventListener('stack:state', () => { if (phone()) paintLights(); });
setInterval(() => { if (phone() && !document.hidden) paintLights(); }, 700); // a unit's own buttons change its state too

/* a key stays down long enough to see, even on a quick tap */
let pressed = null;
addEventListener('pointerdown', e => {
  if (!phone() || e.button !== 0) return;
  const b = e.composedPath()[0].closest?.('#console button,.phone-keys button'); // the turntable's keys are in its shadow root
  if (b && !b.disabled) (pressed = b).classList.add('is-press');
}, true);
const release = () => {
  if (!pressed) return;
  const b = pressed; pressed = null;
  setTimeout(() => b.classList.remove('is-press'), 140);
};
addEventListener('pointerup', release, true);
addEventListener('pointercancel', release, true);

new MutationObserver(() => { // a stream was tuned or left
  if (!phone() || !handset) return;
  if (html.dataset.twitch && consoleEl.classList.contains('more-open')) setMore(false); // the picture needs the room
  fit();
  if (html.dataset.twitch) K()?.goTo();
}).observe(html, { attributes: true, attributeFilter: ['data-twitch'] });

if (phone()) enter();
new ResizeObserver(() => fit()).observe(consoleEl);
const nav = document.getElementById('kp-nav');
if (nav) new MutationObserver(fit).observe(nav, { attributes: true, attributeFilter: ['class'] });
function warmShelfPlates() {
  // Hidden units keep their plates back until they join the rack. Warm the day plates while the phone is idle
  // so the first add paints a finished chassis instead of decoding piece by piece.
  const warm = () => {
    for (const id of ['st-m5', 'ge-m5', 'ta-m5', 'tc-m5', 'sl-m5']) {
      const host = document.getElementById(id);
      if (host) releasePlates(undefined, host); // warmHost: fetch chassis plates while the unit is still hidden
    }
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 900 });
  else setTimeout(warm, 200);
}
function revealPhone() {
  if (!phone()) return;
  fit();
  collapsedHeight();
  html.dataset.phoneReady = '1';
  warmShelfPlates();
}
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', revealPhone);
else revealPhone();
