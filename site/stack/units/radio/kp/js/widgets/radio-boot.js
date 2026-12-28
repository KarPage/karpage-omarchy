// Modular KP Radio LCD boot sequence. Swap BOOT_SPEC (or this renderer) to drop in custom boot graphics.
import { kpMark } from './kp-mark.js';

export const BOOT_SPEC = {
  ms: 2600,
  brand: 'KARPAGE LABS',
  product: 'WORLD RADIO',
  checks: [
    ['SYNTH LOCK', 'OK'],
    ['RX DSP', 'OK'],
    ['ANT MATCH', 'OK'],
    ['LCD BIAS', 'OK']
  ]
};

export function mountBoot(screen, { unit = 'UNIT-07', reduce } = {}) {
  const root = document.createElement('div');
  root.className = 'hw-boot';
  root.hidden = true;
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');

  const head = document.createElement('div');
  head.className = 'hw-boot-h';
  const brand = document.createElement('b');
  brand.textContent = BOOT_SPEC.brand;
  const product = document.createElement('span');
  product.textContent = BOOT_SPEC.product;
  const model = document.createElement('em');
  model.textContent = unit;
  head.append(brand, product, model);

  const list = document.createElement('ul');
  list.className = 'hw-boot-list';
  const rows = BOOT_SPEC.checks.map(([name, ok]) => {
    const li = document.createElement('li');
    const n = document.createElement('span');
    n.textContent = name;
    const d = document.createElement('i');
    d.textContent = '··';
    const s = document.createElement('b');
    s.textContent = ok;
    li.append(n, d, s);
    list.append(li);
    return li;
  });

  const bar = document.createElement('div');
  bar.className = 'hw-boot-bar';
  const fill = document.createElement('i');
  bar.append(fill);

  const sweep = document.createElement('div');
  sweep.className = 'hw-boot-sweep';
  const hint = document.createElement('div');
  hint.className = 'hw-boot-skip';
  hint.textContent = 'TAP TO SKIP';

  root.append(kpMark('hw-boot-mark'), head, list, bar, sweep, hint);
  screen.append(root);

  let raf = 0, t0 = 0, on = false;
  const dur = () => (reduce?.matches ? 420 : BOOT_SPEC.ms);

  const paint = now => {
    if (!on) return;
    const t = Math.min(1, (now - t0) / dur());
    root.style.setProperty('--boot-t', t.toFixed(3));
    fill.style.width = Math.round(t * 100) + '%';
    const lit = Math.min(rows.length, Math.floor(t * (rows.length + 0.35)));
    rows.forEach((li, i) => li.classList.toggle('ok', i < lit));
    sweep.style.setProperty('--boot-x', (t * 100).toFixed(2) + '%');
    if (t >= 1) { stop(); return; }
    raf = requestAnimationFrame(paint);
  };

  const stop = () => {
    on = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    root.hidden = true;
    root.classList.remove('flicker');
    screen.classList.remove('hw-booting');
  };

  const start = () => {
    on = true;
    t0 = performance.now();
    root.hidden = false;
    screen.classList.add('hw-booting');
    root.classList.remove('flicker');
    void root.offsetWidth;
    root.classList.add('flicker');
    rows.forEach(li => li.classList.remove('ok'));
    fill.style.width = '0%';
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(paint);
  };

  root.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); stop(); });
  root.addEventListener('pointerdown', e => { e.stopPropagation(); });

  return {
    el: root,
    start,
    stop,
    skip: stop,
    active: () => on,
    unmount() { stop(); root.remove(); }
  };
}
