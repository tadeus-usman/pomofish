// Pomofish service worker: makes the app work offline.
// Strategy: network first (you always get the newest files when online), cache fallback (works offline).
// Bump VERSION when you want old caches thrown away.
const VERSION = "pomofish-v1";
const CORE = [
  "./", "index.html", "manifest.webmanifest",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png",
  "src/main.js", "src/timer/timer.js", "src/ui/overlay.js", "src/ui/panel.js",
  "src/scene/mathx.js", "src/scene/swimmer.js", "src/scene/fish.js", "src/scene/anemone.js", "src/scene/reef.js", "src/scene/render.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")))
  );
});
