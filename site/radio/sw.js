const CACHE = 'kp-radio-v2';
const SHELL = [
  '/radio/',
  '/radio/index.html',
  '/radio/app.js',
  '/radio/app.css',
  '/radio/manifest.webmanifest',
  '/radio/icons/icon-192.png',
  '/radio/icons/icon-512.png',
  '/deck/css/deck.css',
  '/deck/css/radio.css',
  '/deck/css/radio-skin.css',
  '/deck/css/mobile.css',
  '/deck/js/util.js',
  '/deck/js/wx.js',
  '/deck/js/widgets/radio.js',
  '/deck/js/widgets/radio-skin.js',
  '/deck/js/widgets/radio-link.js',
  '/deck/radio-skins/skins.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (!(url.pathname.startsWith('/radio') || url.pathname.startsWith('/deck/'))) return;
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    const copy = res.clone();
    if (res.ok) caches.open(CACHE).then(c => c.put(e.request, copy));
    return res;
  }).catch(() => hit)));
});
