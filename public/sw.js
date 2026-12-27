// Orion Worship Service Worker
// ------------------------------
// Precaches the whole built app so it works offline after a single visit.
//
// BUILD_ID and BUILD_ASSETS are filled in after `vite build` by
// scripts/inject-precache.mjs. Each build gets its own cache.

const BUILD_ID = "dev";
const BUILD_ASSETS = [];

const CACHE_PREFIX = "orion-worship-";
const CACHE_NAME = CACHE_PREFIX + BUILD_ID;
const PAGES = ["/", "/present", "/library/songs", "/library/scripture"];

// Install: cache everything, or fail and retry on a later visit. A new version
// takes over only once every app window is closed, never mid-service.
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(
        [...PAGES, ...BUILD_ASSETS].map((url) => new Request(url, { cache: "reload" })),
      );
    })(),
  );
});

// Activate: clean up caches from earlier builds.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

// Fetch: cache first for same-origin GET requests, network for anything new.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  // Only handle GET requests; skip cross-origin and extension requests.
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Skip Vite HMR and dev-specific requests.
  if (url.pathname.startsWith("/@") || url.pathname.includes("hot-update")) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, {
        ignoreVary: true,
        ignoreSearch: request.mode === "navigate",
      });
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        // Offline on a page we haven't saved (e.g. a service item opened for
        // the first time): open the workspace, which holds all the same data.
        if (request.mode === "navigate") {
          const shell = await cache.match("/", { ignoreVary: true });
          if (shell) return shell;
        }
        throw error;
      }
    })(),
  );
});

// Allow the page to trigger immediate activation.
self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});
