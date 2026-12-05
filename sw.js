/* Chess Inspector Service Worker.
   App shell and local Stockfish assets only.
   No Response.clone() is used in the fetch handler.
*/
const SHELL_CACHE = 'chess-inspector-shell-v15';
const ASSET_CACHE = 'sf2-stockfish-assets-v2';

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
    caches.open(SHELL_CACHE).then(cache => cache.addAll(SHELL_FILES))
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

  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith((async () => {
    // Exact URL match for the JS/WASM pairs downloaded by the loader.
    const assets = await caches.open(ASSET_CACHE);
    const engineAsset = await assets.match(request);
    if (engineAsset) return engineAsset;

    // App shell cache: ignore query parameters only for shell files.
    const shell = await caches.open(SHELL_CACHE);
    const shellAsset = await shell.match(request, { ignoreSearch: true });
    if (shellAsset) return shellAsset;

    // Let the browser consume the network response normally.
    return fetch(request);
  })());
});
