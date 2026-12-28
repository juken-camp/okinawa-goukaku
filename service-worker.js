const CACHE_VERSION = "okinawa-goukaku-pwa-v5";
const APP_SHELL = [
  "/index.html",
  "/privacy.html",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
  "/favicon-32.png",
  "/favicon-16.png",
  "/favicon.ico"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.all(
        APP_SHELL.map(async (url) => {
          try {
            await cache.add(url);
          } catch (error) {
            console.warn("Precache skipped:", url, error);
          }
        })
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("okinawa-goukaku-pwa-") && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // HTML/navigation: network first, cached page as offline fallback.
  if (request.mode === "navigate") {
    const path = url.pathname === "/" ? "/index.html" : url.pathname;
    if (path !== "/index.html" && path !== "/privacy.html") return;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_VERSION);
      let response;
      try {
        response = await fetch(request);
      } catch (error) {
        const saved = await cache.match(path);
        if (saved) return saved;
        throw error;
      }
      if (response.ok && !response.redirected && response.headers.get("content-type")?.includes("text/html")) {
        await cache.put(path, response.clone()).catch(() => {});
      }
      return response;
    })());
    return;
  }

  // Local static files: cache first, then network.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
