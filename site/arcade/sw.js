const CACHE = "kp-arcade-v10";
const SHELL = [
  "/arcade",
  "/arcade/index.html",
  "/arcade/app.css",
  "/arcade/app.js",
  "/arcade/my9.js",
  "/arcade/library.json",
  "/arcade/browser-games.json",
  "/arcade/browser.js",
  "/arcade/manifest.webmanifest",
  "/arcade/plates/cab-desk.webp",
  "/arcade/plates/cab-desk-on.webp",
  "/arcade/plates/cab-phone.webp",
  "/arcade/plates/cab-phone-on.webp"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith("kp-arcade-")).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/arcade/emu/") || url.pathname.startsWith("/arcade/roms/")) return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
