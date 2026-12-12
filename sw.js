// Offline support: cache the app shell, serve from cache first, refresh in the background.
const CACHE = "hue-v1";
const FILES = ["./", "index.html", "style.css", "palettes.js", "engine.js", "outfit.js", "app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "fonts/dmserif.woff2", "fonts/figtree.woff2"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
