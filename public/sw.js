// ============================================================
// Service Worker — Cartothèque Kankyo PWA
// Enables offline use and installable on Android
// ============================================================

const CACHE_NAME = "cartotheque-kankyo-v1";
const STATIC_CACHE = "cartotheque-static-v1";
const TILE_CACHE = "cartotheque-tiles-v1";

// Resources to cache on install (app shell)
const APP_SHELL = [
  "/",
  "/manifest.json",
  "/icon-192.svg",
  "/icon-512.svg",
];

// Install event — cache the app shell
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(APP_SHELL).catch(() => {
        // Ignore individual failures
      });
    })
  );
});

// Activate event — clean old caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== STATIC_CACHE && name !== TILE_CACHE)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

// Fetch event — serve from cache, fallback to network
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== "GET") return;

  // Skip Next.js HMR and dev requests
  if (url.pathname.startsWith("/_next/webpack-hmr")) return;

  // Handle map tiles separately (cache-first, long expiry)
  if (
    url.hostname.includes("tile.openstreetmap.org") ||
    url.hostname.includes("arcgisonline.com") ||
    url.hostname.includes("opentopomap.org")
  ) {
    event.respondWith(
      caches.open(TILE_CACHE).then((cache) => {
        return cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request).then((response) => {
            // Cache successful tile responses
            if (response.ok) {
              cache.put(request, response.clone());
            }
            return response;
          }).catch(() => cached);
        });
      })
    );
    return;
  }

  // Handle API requests — network-first (don't cache stale data)
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request).catch(() => {
        return caches.match(request) || new Response(
          JSON.stringify({ error: "Hors connexion — données non disponibles" }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      })
    );
    return;
  }

  // Handle app shell — network-first, fallback to cache
  event.respondWith(
    fetch(request)
      .then((response) => {
        // Cache successful responses (except redirects)
        if (response.ok && response.type === "basic") {
          const responseClone = response.clone();
          caches.open(STATIC_CACHE).then((cache) => {
            cache.put(request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        return caches.match(request).then((cached) => {
          if (cached) return cached;
          // Fallback to main page for navigation requests
          if (request.mode === "navigate") {
            return caches.match("/");
          }
          return new Response("Hors connexion", { status: 503 });
        });
      })
  );
});

// Listen for messages from the app (e.g., manual cache clear)
self.addEventListener("message", (event) => {
  if (event.data === "clear-cache") {
    caches.keys().then((names) => {
      names.forEach((name) => caches.delete(name));
    });
  }
});
