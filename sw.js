/* Chess Inspector Service Worker
   Stockfish JS/WASM is cached by stockfish-loader.js.
   This worker does not clone runtime responses.
*/

const SHELL_CACHE = 'chess-inspector-shell-v9';

const SHELL_FILES = [
  './',
  './index.html',
  './stockfish-loader.js',
  './manifest.webmanifest',
  './icon.svg',
  './chess.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.addAll(SHELL_FILES))
  );

  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key =>
          key.startsWith('chess-inspector-shell-') &&
          key !== SHELL_CACHE
        )
        .map(key => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);

    const cached = await cache.match(request, {
      ignoreSearch: true
    });

    if (cached) return cached;

    // Stockfish loader independently caches JS and WASM.
    return fetch(request);
  })());
});
