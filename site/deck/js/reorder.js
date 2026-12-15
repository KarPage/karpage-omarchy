// 0.7.10 edit mode: drag tiles to reorder them inside one panel (mouse, pen and touch). Pointer events only, no dependencies.
// Tiles carry data-i (their index in the config list); onMove(from, to) gets those indices.
export function sortable(body, sel, onMove) {
  let d = null;
  const items = () => [...body.querySelectorAll(sel)].filter(e => e.offsetParent !== null);
  const clear = () => { for (const e of body.querySelectorAll('.drop')) e.classList.remove('drop'); };
  const down = e => {
    if (!document.documentElement.dataset.edit || e.button !== 0) return;
    const it = e.target.closest(sel);
    if (!it || !body.contains(it) || e.target.closest('.rm,.tsrch,input')) return;
    d = { it, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, to: null };
  };
  const move = e => {
    if (!d || e.pointerId !== d.id) return;
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      d.on = true; try { d.it.setPointerCapture(e.pointerId); } catch {}
      d.it.classList.add('drg'); body.classList.add('sorting');
    }
    e.preventDefault();
    d.it.style.transform = 'translate(' + (e.clientX - d.x) + 'px,' + (e.clientY - d.y) + 'px)';
    let best = null, bd = Infinity;
    for (const el of items()) {
      if (el === d.it) continue;
      const r = el.getBoundingClientRect();
      const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), dist = Math.hypot(dx, dy);
      if (dist < bd) { bd = dist; best = el; }
    }
    clear(); d.to = best && bd < 40 ? best : null; d.to?.classList.add('drop');
  };
  const end = e => {
    if (!d || e.pointerId !== d.id) return;
    const x = d; d = null; if (!x.on) return;
    x.it.classList.remove('drg'); x.it.style.transform = ''; body.classList.remove('sorting'); clear();
    const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };   // the click that follows a drag must not open the tile
    addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 0);
    if (e.type === 'pointerup' && x.to) onMove(+x.it.dataset.i, +x.to.dataset.i);
  };
  body.addEventListener('pointerdown', down);
  addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  return () => { body.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); };
}
// Move item from -> to inside an array (in place).
export const moveItem = (a, from, to) => { const [x] = a.splice(from, 1); a.splice(to, 0, x); return a; };
