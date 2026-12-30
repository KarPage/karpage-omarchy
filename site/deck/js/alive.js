// 0.7.86 CALM / ALIVE. CALM is the default deck. ALIVE ignites the header neon and the TIMER / WORLD RADIO title bars.
const KEY = 'omakardeck.alive.v1';

function wanted() {
  const q = new URLSearchParams(location.search).get('alive');
  if (q === '1' || q === '0') return q === '1';
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function mountAlive(root, button) {
  let flickerTimer = 0;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const paint = (on) => {
    root.dataset.alive = on ? '1' : '0';
    if (button) {
      button.lastChild.textContent = on ? 'ALIVE' : 'CALM';
      button.setAttribute('aria-pressed', String(on));
      button.setAttribute('aria-label', on ? 'Switch deck to CALM' : 'Switch deck to ALIVE');
    }
  };

  const stopFlicker = () => {
    clearTimeout(flickerTimer);
    flickerTimer = 0;
    for (const el of document.querySelectorAll('.neon-flick')) el.classList.remove('neon-flick');
  };

  const scheduleFlicker = () => {
    stopFlicker();
    if (root.dataset.alive !== '1' || reduced()) return;
    const wait = 5000 + Math.random() * 8000;
    flickerTimer = setTimeout(() => {
      const nodes = [
        document.querySelector('.hd .brand'),
        document.querySelector('.hd .w-news .nl .stamp'),
        document.querySelector('.w-timer > .ph .ttl'),
        document.querySelector('.w-radio > .ph .ttl'),
      ].filter(Boolean);
      const el = nodes[Math.floor(Math.random() * nodes.length)];
      if (el) {
        el.classList.add('neon-flick');
        setTimeout(() => el.classList.remove('neon-flick'), 200);
      }
      scheduleFlicker();
    }, wait);
  };

  const setAlive = (on, ignite) => {
    paint(on);
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
    root.classList.remove('alive-ignite');
    if (on && ignite && !reduced()) {
      void root.offsetWidth;
      root.classList.add('alive-ignite');
      setTimeout(() => root.classList.remove('alive-ignite'), 760);
    }
    if (on) scheduleFlicker();
    else stopFlicker();
  };

  paint(wanted());
  if (root.dataset.alive === '1') {
    // Title bars are created by the first render, which runs after this module starts.
    setTimeout(() => {
      if (root.dataset.alive !== '1') return;
      if (!reduced()) {
        root.classList.add('alive-ignite');
        setTimeout(() => root.classList.remove('alive-ignite'), 760);
      }
      scheduleFlicker();
    }, 0);
  }
  if (button) button.addEventListener('click', () => setAlive(root.dataset.alive !== '1', true));
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => {
    if (root.dataset.alive === '1') scheduleFlicker();
    else stopFlicker();
  });
}
