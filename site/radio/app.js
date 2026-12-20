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

function blackenChassis(img) {
  if (!img || img.dataset.black === '1' || !img.naturalWidth) return;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const frame = g.getImageData(0, 0, c.width, c.height);
  const px = frame.data;
  const w = c.width, h = c.height;
  const stack = [];
  const near = (i, sr, sg, sb) => {
    const r = px[i], gv = px[i + 1], b = px[i + 2];
    const lum = 0.3 * r + 0.59 * gv + 0.11 * b;
    if (lum > 50) return false;
    const dr = r - sr, dg = gv - sg, db = b - sb;
    return dr * dr + dg * dg + db * db <= 18 * 18;
  };
  for (const [sx, sy] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) {
    const seen = new Uint8Array(w * h);
    const si = (sy * w + sx) * 4;
    const sr = px[si], sg = px[si + 1], sb = px[si + 2];
    stack.length = 0;
    stack.push(sx, sy);
    while (stack.length) {
      const y = stack.pop(), x = stack.pop();
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const p = y * w + x;
      if (seen[p]) continue;
      seen[p] = 1;
      const i = p * 4;
      if (!near(i, sr, sg, sb)) continue;
      px[i] = 0; px[i + 1] = 0; px[i + 2] = 0;
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
  }
  g.putImageData(frame, 0, 0);
  img.dataset.black = '1';
  img.src = c.toDataURL('image/png');
}
function paintChassis() {
  const img = document.querySelector('.hw-chassis');
  if (!img) return;
  if (img.complete) blackenChassis(img);
  else img.addEventListener('load', () => blackenChassis(img), { once: true });
}

radio.mount(body, { panel });
pickLayout();
addEventListener('resize', pickLayout);
new MutationObserver(() => { fitRack(); paintChassis(); }).observe(root, { attributes: true, attributeFilter: ['data-radio-skin'] });
new MutationObserver(paintChassis).observe(body, { childList: true, subtree: true });
paintChassis();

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
