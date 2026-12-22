const CACHE = 'kp-radio-v24';
const SHELL = [
  '/radio/',
  '/radio/index.html',
  '/radio/app.js?v=0762',
  '/radio/app.css?v=0762',
  '/radio/manifest.webmanifest',
  '/radio/icons/icon-192.png?v=0762',
  '/radio/icons/icon-512.png?v=0762',
  '/deck/css/deck.css?v=0762',
  '/deck/css/radio.css?v=0762',
  '/deck/css/radio-skin.css?v=0762',
  '/deck/css/mobile.css?v=0762',
  '/deck/js/util.js',
  '/deck/js/wx.js',
  '/deck/js/widgets/radio.js',
  '/deck/js/widgets/radio-skin.js',
  '/deck/js/widgets/radio-boot.js',
  '/deck/js/widgets/kp-mark.js',
  '/deck/js/widgets/radio-link.js',
  '/deck/radio-skins/skins.json?v=0762',
  '/deck/radio-skins/unit-07/skin.json?v=0762',
  '/deck/radio-skins/unit-08/skin.json?v=0762',
  '/deck/radio-skins/unit-09/skin.json?v=0762'
];

const isImage = (req, url) => req.destination === 'image' || /\.(?:webp|jpe?g|png|gif|svg|ico|avif)$/i.test(url.pathname);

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
  // Chassis, knobs, and switches must load from the network. A cached miss on iOS Safari can leave the image empty.
  if (isImage(e.request, url)) return;
  e.respondWith(fetch(e.request).then(res => {
    const copy = res.clone();
    if (res.ok) caches.open(CACHE).then(c => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request).then(hit => hit || Response.error())));
});
