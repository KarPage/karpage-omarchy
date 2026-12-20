// KP Radio PWA shell. Mounts the same World Radio player and skins as /deck.
import * as radio from '/deck/js/widgets/radio.js';

const root = document.documentElement;
const panel = document.querySelector('.w-radio');
const body = panel.querySelector('.body');
const installBtn = document.querySelector('.kp-install');
const iosHint = document.querySelector('.kp-ios');

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function pickLayout() {
  const w = innerWidth, hgt = innerHeight;
  const mobile = Math.min(w, hgt) <= 520;
  root.dataset.layout = mobile ? 'mobile' : 'standard';
  if (mobile) root.style.fontSize = Math.max(16, Math.min(w / 24.5, 18)) + 'px';
  else root.style.fontSize = '';
  fitRack();
}

function fitRack() {
  const face = document.querySelector('.w-radio .rd.hf');
  if (!face) return;
  face.style.transform = '';
  if (root.dataset.radioSkin && root.dataset.radioSkin !== 'rack') return;
  const box = body.getBoundingClientRect();
  const r = face.getBoundingClientRect();
  if (!r.width || !r.height || !box.width || !box.height) return;
  const s = Math.min(1, box.width / r.width, box.height / r.height);
  if (s < 0.999) {
    face.style.transformOrigin = 'top center';
    face.style.transform = 'scale(' + s + ')';
  }
}

radio.mount(body, { panel });
pickLayout();
addEventListener('resize', pickLayout);
new MutationObserver(() => { fitRack(); }).observe(root, { attributes: true, attributeFilter: ['data-radio-skin'] });

let deferred = null;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferred = e;
  if (!standalone()) installBtn.hidden = false;
});
installBtn.addEventListener('click', async () => {
  if (!deferred) return;
  deferred.prompt();
  try { await deferred.userChoice; } catch {}
  deferred = null;
  installBtn.hidden = true;
});
if (standalone()) {
  installBtn.hidden = true;
  iosHint.hidden = true;
} else if (ios()) {
  iosHint.hidden = false;
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/radio/sw.js', { scope: '/radio/', updateViaCache: 'none' }).catch(() => {});
}
