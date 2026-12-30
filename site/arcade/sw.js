const CACHE = "kp-arcade-v20";
const SHELL = [
  "/arcade",
  "/arcade/index.html",
  "/arcade/arcade.css",
  "/arcade/arcade.js",
  "/arcade/pwa.js",
  "/arcade/games.json",
  "/arcade/manifest.webmanifest",
  "/arcade/icons/icon.svg",
  "/arcade/icons/nes-pad.svg",
  "/arcade/icons/icon-192.png",
  "/arcade/icons/icon-512.png",
  "/styles.css",
  "/board.js",
  "/fonts/ShareTechMono-Regular.woff2"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith("kp-arcade-")).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (!(url.pathname === "/arcade" || url.pathname.startsWith("/arcade/") || url.pathname === "/styles.css" || url.pathname === "/board.js")) return;
  e.respondWith(
    caches.match(e.request).then((hit) => {
      const fetched = fetch(e.request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit || Response.error());
      return hit || fetched;
    })
  );
});
