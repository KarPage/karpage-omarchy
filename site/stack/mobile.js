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
const TOUCH_CSS = ':host,.amp-unit,.knob,.lever,.dial,.throw,.geq-throw,.geq-fader,.geq-knob,.pitch-hit,.hw-btn,.key{touch-action:pan-y!important}';

const LABELS = { 'vt-m5': 'TV', 'st-m5': 'RADIO', 'ge-m5': 'EQ', 'ta-m5': 'AMP', 'tc-m5': 'DECK', 'sl-m5': 'VINYL' };
const K = () => window.KPStack;
const S = () => window.KPStackSources;
const order = () => K()?.activeOrder || [];
const unitNode = id => document.getElementById(id === 'vt-m5' ? 'unit' : id);
let focus = 'vt-m5';
let handset = null, foot = null, more = null, fold = null;

function insets() {
  const probe = document.createElement('div');
  probe.className = 'kp-safe-probe';
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  const box = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  probe.remove();
  return box;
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
    if (!consoleEl.classList.contains('hand-collapsed')) return;
    if (e.target.closest('#tab, .vfd, #hand-fold, button, a, input')) return;
    setCollapsed(false);
  });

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
  consoleEl.classList.toggle('hand-collapsed', on);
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
  const dock = side ? box.b : tall ? Math.floor(room) : Math.ceil(consoleEl.getBoundingClientRect().height);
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
  // Initial phone boot stays hidden until DOMContentLoaded, after mobile-decks.js has run.
  if (html.dataset.phoneBoot !== '1' || html.dataset.phoneReady === '1') html.dataset.phoneReady = '1';
}
function leave() {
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
  if (phone()) { if (html.dataset.layout === 'mobile' && handset) fit(); else enter(); }
  else if (html.dataset.layout === 'mobile') leave();
});
addEventListener('stack:order', e => {
  if (!phone()) return;
  const added = e.detail?.added?.[0];
  if (added) focus = added;
  paintHandset();
  fit();
  if (added) setTimeout(() => show(added), 0);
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
function revealPhone() {
  if (!phone()) return;
  fit();
  html.dataset.phoneReady = '1';
}
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', revealPhone);
else revealPhone();
