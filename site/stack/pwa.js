// Home-screen install for KarPage Stack, same shell as KP Radio.
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const hint = document.createElement('p');
hint.className = 'kp-ios';
hint.hidden = true;
hint.textContent = 'Tap Share, then Add to Home Screen to install KarPage Stack.';
document.getElementById('drawer').append(hint); // under MORE, clear of the stack

let deferred = null;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferred = e;
  const btn = document.getElementById('stack-install');
  if (btn && !standalone()) btn.hidden = false;
});
document.addEventListener('click', async e => {
  const btn = e.target.closest?.('#stack-install');
  if (!btn || !deferred) return;
  deferred.prompt();
  try { await deferred.userChoice; } catch { /* dismissed */ }
  deferred = null;
  btn.hidden = true;
});
if (standalone()) hint.hidden = true;
else if (ios() && document.documentElement.dataset.layout === 'mobile') hint.hidden = false;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/stack/sw.js', { scope: '/stack', updateViaCache: 'none' }).catch(() => {});
}
