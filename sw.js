/* Chess Inspector Service Worker
   App shell plus preloaded local Stockfish assets.
   The loader stores Stockfish files in sf2-stockfish-assets-v1.
   This worker serves those cached assets without cloning responses.
*/
const SHELL_CACHE = 'chess-inspector-shell-v11';
const ASSET_CACHE = 'sf2-stockfish-assets-v1';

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

  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    // The loader pre-caches the Stockfish JS/WASM pair here.
    const assets = await caches.open(ASSET_CACHE);
    const engineAsset = await assets.match(request);
    if (engineAsset) return engineAsset;

    // Serve the app shell from its versioned cache.
    const shell = await caches.open(SHELL_CACHE);
    const shellAsset = await shell.match(request, { ignoreSearch: true });
    if (shellAsset) return shellAsset;

    // Do not clone or asynchronously consume the live response.
    return fetch(request);
  })());
});
