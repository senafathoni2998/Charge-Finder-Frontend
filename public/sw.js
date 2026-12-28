/*
 * Charge Finder service worker (hand-rolled, no build-step dependency).
 *
 * Responsibilities:
 *  - Make the app installable + launchable offline by caching the SPA shell.
 *  - Serve the last-known "nearby stations" response when the network is down.
 *  - Cache hashed build assets and map tiles so repeat/offline loads are fast.
 *  - Show what the server says while the app is closed (Web Push).
 *
 * Strategy per request kind:
 *  - navigations      -> network-first, fall back to cached shell, then offline.html
 *  - GET /stations    -> network-first, fall back to the last cached list (offline)
 *  - map tiles        -> cache-first with an LRU cap (tiles are immutable per z/x/y)
 *  - same-origin asset -> stale-while-revalidate (hashed filenames self-bust)
 *  - everything else  -> passthrough (never cache auth/mutating/other API calls)
 *
 * Live availability (/stations/:id/availability) and single-station detail are
 * intentionally NOT cached here — the backend marks availability `no-store`, and
 * stale port counts would be worse than a failed poll.
 *
 * Version __BUILD__, which vite.config.ts makes another one for every build. A browser
 * only installs this file again when it has changed.
 */

// These names stay the same from one version to the next, or every release would take
// away the map and the stations that somebody has for when there is no connection.
// Give one another number when what it holds is no good any more.
const SHELL_CACHE = "cf-shell-v1";
const ASSETS_CACHE = "cf-assets-v2";
const TILES_CACHE = "cf-tiles-v1";
const STATIONS_CACHE = "cf-stations-v2";
const CURRENT_CACHES = new Set([
  SHELL_CACHE,
  ASSETS_CACHE,
  TILES_CACHE,
  STATIONS_CACHE,
]);

// Bounds so runtime caches can't grow without limit on a long-lived install.
const MAX_TILES = 350;
const MAX_STATION_ENTRIES = 60;
// One version of the app has about 50 files.
const MAX_ASSETS = 200;

// App-shell resources at stable (non-hashed) URLs. Hashed JS/CSS are cached at
// runtime instead — their names aren't known here at build time.
const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/offline.html",
  "/manifest.json",
  "/app-logo.svg",
  "/icon-192.png",
  "/icon-512.png",
];

const STATIC_DESTINATIONS = new Set([
  "script",
  "style",
  "image",
  "font",
  "manifest",
]);

// ---------------------------------------------------------------------------
// Request classifiers
// ---------------------------------------------------------------------------

const isNavigationRequest = (request) => request.mode === "navigate";

// The public nearby-stations list: pathname ends in `/stations` (covers both a
// same-origin `/api/stations` and a cross-origin backend `.../api/stations`).
// Excludes `/stations/:id` and `/stations/:id/availability`, which end elsewhere.
const isStationsListRequest = (request, url) =>
  request.method === "GET" && /\/stations\/?$/.test(url.pathname);

const isMapTile = (url) => {
  const host = url.hostname;
  return host === "api.maptiler.com" || /(^|\.)tile\.openstreetmap\.org$/.test(host);
};

const isStaticAsset = (request, url) => {
  if (url.origin !== self.location.origin) return false;
  if (STATIC_DESTINATIONS.has(request.destination)) return true;
  return /\.(?:js|mjs|css|woff2?|ttf|otf|png|jpe?g|gif|svg|webp|ico|json|txt|map)$/i.test(
    url.pathname,
  );
};

const isCacheableResponse = (response) =>
  Boolean(response) && response.ok && response.type !== "opaque";

const isPage = (response) =>
  (response.headers.get("content-type") || "").includes("text/html");

// ---------------------------------------------------------------------------
// LRU trim: Cache.keys() preserves insertion order, so the oldest entries are
// first. Delete from the front until we're back under the cap.
// ---------------------------------------------------------------------------

const trimCache = async (cacheName, maxEntries) => {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
  } catch {
    // best-effort
  }
};

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

// Network-first; the SPA shell (index.html) backs every route when offline.
const handleNavigation = async (request) => {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && isPage(response)) {
      // Keep the shell fresh so offline navigations get the latest deploy.
      cache.put("/index.html", response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return (
      (await cache.match("/index.html")) ||
      (await cache.match("/offline.html")) ||
      (await cache.match("/")) ||
      new Response("You are offline.", {
        status: 503,
        headers: { "Content-Type": "text/plain" },
      })
    );
  }
};

const keepList = async (cache, request, response) => {
  const list = JSON.stringify({ ...(await response.json()), savedAt: Date.now() });
  const headers = { "Content-Type": "application/json" };
  await cache.put(request, new Response(list, { headers }));
};

// Network-first with a cached fallback so the map still shows the last stations
// you loaded while offline. `savedAt` in it tells the app that it is one, and how old.
// On a total miss we return an empty 503 so the app's own last-known cache
// (localStorage) can take over.
const handleStationsList = async (request) => {
  const cache = await caches.open(STATIONS_CACHE);
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      keepList(cache, request, response.clone()).then(
        () => trimCache(STATIONS_CACHE, MAX_STATION_ENTRIES),
        () => {},
      );
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    return new Response(JSON.stringify({ stations: [], offline: true }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
};

// Cache-first: a given z/x/y tile never changes. Opaque (no-cors <img>) tiles are
// cached too — we can't read their status, but stale tiles beat blank ones.
const handleMapTile = async (request) => {
  const cache = await caches.open(TILES_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && (response.ok || response.type === "opaque")) {
      cache.put(request, response.clone()).then(
        () => trimCache(TILES_CACHE, MAX_TILES),
        () => {},
      );
    }
    return response;
  } catch {
    return cached || Response.error();
  }
};

// The host may answer with the start page for a file that is gone. That is not kept.
const keepAsset = async (cache, request, response) => {
  if (!isCacheableResponse(response) || isPage(response)) return;
  await cache.put(request, response);
  await trimCache(ASSETS_CACHE, MAX_ASSETS);
};

// Stale-while-revalidate for build assets: serve cache instantly, refresh in the
// background. Vite's content-hashed filenames mean an updated asset is a new URL.
const handleStaticAsset = async (request) => {
  const cache = await caches.open(ASSETS_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      keepAsset(cache, request, response.clone()).catch(() => {});
      return response;
    })
    .catch(() => undefined);
  return cached || (await network) || Response.error();
};

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Precache individually so one 404 can't abort the whole install.
      await Promise.allSettled(
        SHELL_ASSETS.map((asset) =>
          cache.add(new Request(asset, { cache: "reload" })),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith("cf-") && !CURRENT_CACHES.has(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

// A page says which files it had loaded before this worker was there to keep them.
// Without them, whoever has only been here once gets the logo and nothing else offline.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "KEEP") return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(ASSETS_CACHE);
      await Promise.allSettled(
        event.data.files.map(
          async (file) =>
            (await cache.match(file)) || keepAsset(cache, file, await fetch(file)),
        ),
      );
    })(),
  );
});

// ---------------------------------------------------------------------------
// Notifications from the server: src/services/push in the backend
// ---------------------------------------------------------------------------

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      let news;
      try {
        news = event.data?.json();
      } catch {
        // Something has to be shown all the same, or the browser does it for us.
      }
      const { title = "Charge Finder", body, tag, url = "/" } = news ?? {};

      const pages = await self.clients.matchAll({ type: "window" });
      const isLooking = pages.some(
        (page) =>
          page.visibilityState === "visible" && new URL(page.url).pathname === url,
      );
      if (isLooking) return;
      await self.registration.showNotification(title, {
        body,
        tag,
        icon: "/icon-192.png",
        data: { url },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const { href, pathname } = new URL(
        event.notification.data?.url || "/",
        self.location.origin,
      );
      const pages = await self.clients.matchAll({ type: "window" });
      const open = pages.find((page) => new URL(page.url).pathname === pathname);
      await (open ? open.focus() : self.clients.openWindow(href));
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  if (isNavigationRequest(request)) {
    event.respondWith(handleNavigation(request));
    return;
  }
  if (isStationsListRequest(request, url)) {
    event.respondWith(handleStationsList(request));
    return;
  }
  if (isMapTile(url)) {
    event.respondWith(handleMapTile(request));
    return;
  }
  if (isStaticAsset(request, url)) {
    event.respondWith(handleStaticAsset(request));
    return;
  }
  // Anything else (auth, profile, other API calls) is left untouched.
});
