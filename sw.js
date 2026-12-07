// Verbes service worker (v6.19): lets the home-screen app open offline. Network first, so an online phone always gets
// the latest version and never sticks on an old one; the saved copy is used only when the network fails.
// Audio clips are left alone: the app keeps them in IndexedDB. Progress lives in localStorage and is never touched here.
"use strict";
const CACHE = "verbes-shell";
const SHELL = ["./", "index.html", "verbs.js", "js/core.js", "js/conjugate.js", "js/audio.js", "js/study.js", "js/screens.js",
  "js/scheduler.js", "js/app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "audio/manifest.json"];

self.addEventListener("install", e => {
  // A missing file (audio/manifest.json before any recording) must not block the install.
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

function handled(req) {
  const u = new URL(req.url);
  return req.method === "GET" && u.origin === self.location.origin && !(/\/audio\//.test(u.pathname) && !/\/audio\/manifest\.json$/.test(u.pathname));
}
self.addEventListener("fetch", e => {
  const req = e.request;
  if (!handled(req)) return;
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
if (typeof module !== "undefined") module.exports = { handled, SHELL };
