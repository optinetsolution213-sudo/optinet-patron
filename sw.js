// Keeps the app's own files on the phone so it opens without Internet. Data requests go to another
// origin and are never touched here.
const CACHE = 'optinet-owner-v2';
// The server may add "Vary" headers: a stored file must still be found again.
const FIND = { ignoreVary: true };

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./index.html', './icon.png', './manifest.webmanifest'])));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The page lists what it already loaded before this worker took over.
self.addEventListener('message', (event) => {
  const files = (event.data?.files || []).filter((u) => new URL(u).origin === self.location.origin);
  event.waitUntil(caches.open(CACHE).then((c) => Promise.all(files.map((u) => c.add(u).catch(() => {})))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const page = request.mode === 'navigate';
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Built files carry their version in their name: a stored copy never goes stale.
      if (!page && url.pathname.includes('/assets/')) {
        const hit = await cache.match(request, FIND);
        if (hit) return hit;
      }
      try {
        const response = await fetch(request);
        if (response.ok) cache.put(page ? './index.html' : request, response.clone());
        return response;
      } catch (error) {
        const hit = await cache.match(page ? './index.html' : request, FIND);
        if (hit) return hit;
        throw error;
      }
    })()
  );
});
