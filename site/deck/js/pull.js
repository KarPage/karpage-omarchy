// PREVIEW (Nik, Dec 15, 2026 11:06 PM): pull down from the top to refresh the phone deck.
// Home-screen web apps on iPhone/iPad have no reload button and no built-in pull-to-refresh, so the deck draws its own.
// Phone layout only (<= 760px). Touch only. Starts only when the page is already at the very top, and only after a clear
// downward drag, so normal scrolling, the ticker / tape sideways swipes and taps are left alone. A touch that starts on
// any radio knob (volume, tune), a slider (including an EQ fader), a field or an open sheet never starts a pull, whatever the knob does with the drag.
const mq = matchMedia('(max-width: 760px)');
const SLOP = 10;        // px of movement before the gesture is judged
const TRIGGER = 64;     // px of resisted pull to arm the refresh
const RESIST = 0.5;     // pull distance grows at half the finger speed
const GAP_PAD = 8;      // px kept clear between the indicator and the OMAKARDECK title and between it and LIVE

let t = null, box = null, refreshing = false;

const topOf = () => (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0) <= 0;

function nestedScrolled(el) {   // a list under the finger that is scrolled down scrolls itself first
  for (let n = el instanceof Element ? el : null; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    if (n.scrollTop > 0 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return true;
  }
  return false;
}

function indicator() {
  if (box) return box;
  box = document.createElement('div');
  box.className = 'm-ptr';
  box.setAttribute('aria-hidden', 'true');
  const ar = document.createElement('i'); ar.className = 'm-ptr-ar';
  const tx = document.createElement('span'); tx.className = 'm-ptr-tx';
  box.append(ar, tx);
  document.body.append(box);
  return box;
}

// Put the indicator in the middle of the gap between the OMAKARDECK title and LIVE, and shrink its type if the widest
// label (PULL TO REFRESH) would leave less than GAP_PAD on either side. Measured from the rendered text, so it follows
// the header at every phone width.
function place(b) {
  const brand = document.querySelector('.hd .brand');
  const live = [...document.querySelectorAll('.hd .hbtn, .hd > *')].find(e => e !== brand && e.getBoundingClientRect().width > 0 && /LIVE/i.test(e.textContent));
  const sw = document.querySelector('.hd .m-theme');
  const right = sw && sw.getBoundingClientRect().width > 0 ? sw : live;
  b.style.removeProperty('--m-ptr-k');
  if (!brand || !right) { b.style.left = '50%'; return; }
  const rg = document.createRange(); rg.selectNodeContents(brand);
  const L = rg.getBoundingClientRect().right, R = right.getBoundingClientRect().left;
  b.style.left = ((L + R) / 2).toFixed(1) + 'px';
  const tx = b.querySelector('.m-ptr-tx'), keep = tx.textContent;
  tx.textContent = 'PULL TO REFRESH';
  const w = b.getBoundingClientRect().width;
  tx.textContent = keep;
  const avail = R - L - 2 * GAP_PAD;
  if (w > avail && w > 0) b.style.setProperty('--m-ptr-k', Math.max(0.6, avail / w).toFixed(3));
}

function paint(d, ready) {
  const b = indicator();
  b.classList.remove('back');
  b.classList.add('on');
  b.classList.toggle('ready', ready);
  place(b);
  b.querySelector('.m-ptr-tx').textContent = ready ? 'RELEASE' : 'PULL TO REFRESH';
}

function hide() {
  if (!box) return;
  box.classList.remove('on', 'ready');
  box.classList.add('back');
  setTimeout(() => box && box.classList.remove('back'), 220);
}

function reset() { if (!t) return; if (t.mode === 'pull') hide(); t = null; }

addEventListener('touchstart', e => {
  if (refreshing || !mq.matches) return;
  if (t) reset();
  if (e.touches.length !== 1) return;
  const el = e.target;
  if (el instanceof Element && el.closest('.rd-vol, .rd-knob, .hw-knob, .eq-col, input, textarea, select, [contenteditable="true"], dialog[open], .rd-pk, .rd-pk-shade, .hw-pick')) return;
  if (!topOf() || nestedScrolled(el)) return;
  const p = e.touches[0];
  t = { x0: p.clientX, y0: p.clientY, mode: 'wait', d: 0 };
}, { passive: true, capture: true });

addEventListener('touchmove', e => {
  if (!t || t.mode === 'off') return;
  if (e.touches.length !== 1) { reset(); return; }
  const p = e.touches[0], dx = p.clientX - t.x0, dy = p.clientY - t.y0;
  if (t.mode === 'wait') {
    if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
    // sideways (ticker, tape) or upward (normal scroll down the page), or the page is no longer at the top: not ours
    if (dy <= 0 || Math.abs(dx) >= dy || !topOf()) { t.mode = 'off'; return; }
    t.mode = 'pull';
  }
  if (dy <= 0) { reset(); return; }                   // finger came back up past the start: give the gesture back
  if (e.cancelable) e.preventDefault();                // no native bounce / native refresh on top of ours
  t.d = dy * RESIST;
  paint(t.d, t.d >= TRIGGER);
}, { passive: false, capture: true });

addEventListener('touchend', () => {
  if (!t) return;
  const go = t.mode === 'pull' && t.d >= TRIGGER;
  const wasPull = t.mode === 'pull';
  t = null;
  if (!go) { if (wasPull) hide(); return; }
  refreshing = true;
  const b = indicator();
  b.classList.add('on', 'ready', 'busy');
  b.classList.remove('back');
  b.querySelector('.m-ptr-tx').textContent = 'REFRESHING';
  place(b);
  setTimeout(() => location.reload(), 250);
}, { passive: true, capture: true });

addEventListener('touchcancel', reset, { passive: true, capture: true });
// coming back from the back/forward cache: clear any leftover indicator
addEventListener('pageshow', e => { if (e.persisted) { refreshing = false; if (box) box.classList.remove('on', 'ready', 'busy'); } });
