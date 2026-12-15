const CACHE_NAME = 'cronicas-shell-v2';
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/arcane-64.png',
  '/icons/arcane-apple.png', '/icons/arcane-192.png', '/icons/arcane-512.png', '/icons/arcane-maskable.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('cronicas-shell-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      if (request.mode !== 'navigate') {
        const cached = await caches.match(request);
        if (cached) return cached;
      }

      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
          if (request.mode === 'navigate') {
            await cache.put('/index.html', response.clone());
          }
        }
        return response;
      } catch (error) {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const appShell = await caches.match('/index.html');
          if (appShell) return appShell;
        }
        console.error('No se pudo cargar un recurso sin conexión.', error);
        return Response.error();
      }
    })(),
  );
});
