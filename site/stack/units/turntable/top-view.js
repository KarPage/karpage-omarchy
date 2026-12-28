// The full-screen top view. It is a modal <dialog>, so the browser itself draws it above the whole page (whatever the
// stack is scaled or clipped by) and keeps the mouse, keyboard and screen readers off everything underneath while it is open.
const W = 1836, H = 1281, FADE = 240;

export function createTopView(dialog, stage, crate, { still, onEscape, onGone }) {
  let open = false, leaving = 0, lockedOverflow = null;
  const page = document.documentElement;

  // showModal() focuses the pitch slider while the stage is still unscaled, and the browser used to scroll the dialog to it,
  // which shifted the fitted deck and its backdrop. The dialog never scrolls: overflow: clip, and its scroll is kept at 0.
  const unscroll = () => { if (dialog.scrollLeft) dialog.scrollLeft = 0; if (dialog.scrollTop) dialog.scrollTop = 0; };
  dialog.addEventListener('scroll', unscroll);

  function fit() {
    unscroll();
    const w = dialog.clientWidth, h = dialog.clientHeight;
    if (!w || !h) { if (open) onGone(); return; } // the unit was taken off the stack: a dialog nobody can see must not hold the page
    const air = Math.max(12, Math.min(w, h) * .035), k = Math.min((w - 2 * air) / W, (h - 2 * air) / H);
    stage.style.transform = `translate(-50%, -50%) scale(${k.toFixed(5)})`;
    crate.style.transform = `scale(${Math.min(1.7, Math.max(1, .95 / k)).toFixed(3)})`; // its small print stays readable
  }
  new ResizeObserver(() => { if (dialog.open) fit(); }).observe(dialog);

  function finish() {
    clearTimeout(leaving); leaving = 0;
    if (dialog.open) dialog.close();
    if (lockedOverflow !== null) { page.style.overflow = lockedOverflow; lockedOverflow = null; }
  }

  dialog.addEventListener('cancel', e => { e.preventDefault(); onEscape(); });
  dialog.addEventListener('close', () => { if (open && !dialog.open) onGone(); });
  dialog.addEventListener('wheel', e => { if (!crate.contains(e.target)) e.preventDefault(); }, { passive: false });
  // the page's own shortcuts belong to the units underneath
  dialog.addEventListener('keydown', e => e.stopPropagation());
  addEventListener('keydown', e => { if (open && !e.composedPath().includes(dialog)) e.stopPropagation(); }, true);

  return {
    get fading() { return !!leaving; },
    open() {
      if (open) return;
      open = true; clearTimeout(leaving); leaving = 0;
      stage.append(crate);
      if (lockedOverflow === null) { lockedOverflow = page.style.overflow; page.style.overflow = 'hidden'; }
      if (!dialog.open) dialog.showModal();
      dialog.focus({ preventScroll: true });
      unscroll();
      fit();
      void dialog.offsetWidth; // start the fade from nothing
      dialog.classList.add('is-in');
    },
    close(home) {
      if (!open) return;
      open = false;
      crate.style.transform = ''; home.append(crate);
      dialog.classList.remove('is-in');
      if (still.matches || !dialog.clientWidth) finish();
      else leaving = setTimeout(finish, FADE);
    },
  };
}
