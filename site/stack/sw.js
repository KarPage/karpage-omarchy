const CACHE = 'kp-stack-v20';
const SHELL = [
  '/stack',
  '/stack/index.html',
  '/stack/boot-light.js',
  '/stack/boot-phone.js',
  '/stack/boot-frame.js',
  '/stack/boot-plates.js',
  '/stack/style.css',
  '/stack/stack-mount.css',
  '/stack/junctions.css',
  '/stack/stack-nav.css',
  '/stack/speaker-grille.css',
  '/stack/wood-brand.css',
  '/stack/mobile.css',
  '/stack/click-sound.js',
  '/stack/click-engage.js',
  '/stack/stack-mount.js',
  '/stack/junctions.js',
  '/stack/speaker-grille.js',
  '/stack/app.js',
  '/stack/stack-sources.js',
  '/stack/stack-nav.js',
  '/stack/mobile.js',
  '/stack/mobile-decks.js',
  '/stack/pwa.js',
  '/stack/plates.js',
  '/stack/phone-plates.js',
  '/stack/manifest.webmanifest'
];

const isImage = (req, url) => req.destination === 'image' || /\.(?:webp|jpe?g|png|gif|svg|ico|avif)$/i.test(url.pathname);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k.startsWith('kp-stack-')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (!(url.pathname === '/stack' || url.pathname.startsWith('/stack/'))) return;
  // Plates and unit photos stay on the network. A cached miss on a phone can leave the image empty, and the plates are large.
  if (isImage(e.request, url)) return;
  e.respondWith(fetch(e.request).then(res => {
    const copy = res.clone();
    if (res.ok) caches.open(CACHE).then(c => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request).then(hit => hit || Response.error())));
});
