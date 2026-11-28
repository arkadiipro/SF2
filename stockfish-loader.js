/* Chess Inspector: local multi-version Stockfish bridge.
   Keep the matching Stockfish JS and WASM files beside index.html.
   The engine runs from its real same-origin URL (not a blob URL), and receives
   the exact WASM URL through location.hash. */

const ENGINE_FILES = {
  '19.0.1': {
    label: 'Stockfish 19 Lite Single',
    js: './stockfish-19-lite-single.js',
    wasm: './stockfish-19-lite-single.wasm'
  },
  '18.0.8': {
    label: 'Stockfish 18 Lite Single',
    js: './stockfish-18-lite-single.js',
    wasm: './stockfish-18-lite-single.wasm'
  },
  '17.1.0': {
    label: 'Stockfish 17 Lite Single',
    js: './stockfish-17-lite-single.js',
    wasm: './stockfish-17-lite-single.wasm'
  }
};

const params = new URL(self.location.href).searchParams;
const requestedVersion = params.get('engine') || '19.0.1';
const selected = ENGINE_FILES[requestedVersion];
const ASSET_CACHE = 'sf2-stockfish-assets-v1';

let engineWorker = null;
const pendingCommands = [];

function report(percent, detail) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  postMessage(`engine-progress:${value}|${detail}`);
}

// The outer worker is a small bridge: commands from the page are queued until
// the actual Stockfish worker has started, then forwarded unchanged.
self.onmessage = (event) => {
  if (engineWorker) {
    engineWorker.postMessage(event.data);
  } else {
    pendingCommands.push(event.data);
  }
};

async function openAssetCache() {
  try {
    return ('caches' in self) ? await caches.open(ASSET_CACHE) : null;
  } catch (_) {
    return null; // The browser's normal HTTP cache can still be used.
  }
}

async function preloadAsset(url, label, start, width, cache) {
  let response = null;
  if (cache) {
    try { response = await cache.match(url.href); } catch (_) {}
  }

  const fromCache = Boolean(response);
  if (!response) {
    report(start, `Завантаження ${label} з GitHub Pages…`);
    response = await fetch(url.href, { cache: 'force-cache' });
  }

  if (!response || !response.ok) {
    const status = response ? `HTTP ${response.status}` : 'немає відповіді';
    throw new Error(`${label}: ${status}. Перевір, що файл лежить поруч з index.html: ${url.href}`);
  }

  // Store the response before consuming its body, so the real engine worker
  // can load the exact same file from Cache Storage on the next request.
  if (!fromCache && cache) {
    try { await cache.put(url.href, response.clone()); } catch (_) {}
  }

  const total = Number(response.headers.get('content-length')) || 0;
  if (!response.body || !response.body.getReader) {
    const data = await response.arrayBuffer();
    report(start + width, `${label}: ${fromCache ? 'кеш' : 'завантажено'} (${(data.byteLength / 1048576).toFixed(2)} МБ)`);
    return;
  }

  const reader = response.body.getReader();
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (total > 0) {
      const ratio = Math.min(1, received / total);
      report(start + width * ratio, `${label}: ${(received / 1048576).toFixed(2)} / ${(total / 1048576).toFixed(2)} МБ`);
    }
  }
  report(start + width, `${label}: ${fromCache ? 'знайдено в кеші' : 'завантажено'} (${(received / 1048576).toFixed(2)} МБ)`);
}

(async () => {
  try {
    if (!selected) throw new Error(`Невідома версія Stockfish: ${requestedVersion}`);

    const scriptUrl = new URL(selected.js, self.location.href);
    const wasmUrl = new URL(selected.wasm, self.location.href);
    const cache = await openAssetCache();

    report(0, `Підготовка ${selected.label}`);
    await preloadAsset(scriptUrl, selected.js.slice(2), 0, 8, cache);
    await preloadAsset(wasmUrl, selected.wasm.slice(2), 8, 88, cache);

    report(98, `Запуск ${selected.label}…`);

    // Stockfish's generated worker reads the WASM URL from its own URL hash.
    // This avoids the broken blob: URL resolution that caused the HTTP 404.
    const workerUrl = `${scriptUrl.href}#${encodeURIComponent(wasmUrl.href)}`;
    engineWorker = new Worker(workerUrl, { name: `Stockfish-${requestedVersion}` });

    engineWorker.onmessage = (event) => {
      const line = event.data;
      if (typeof line === 'string' && line.includes('uciok')) {
        report(99, 'Рушій запущено, перевірка готовності…');
      }
      postMessage(line);
    };

    engineWorker.onerror = (event) => {
      const detail = event && event.message ? event.message : 'невідома помилка Worker';
      postMessage(`loader-error:Помилка запуску ${selected.label}: ${detail}`);
      try { engineWorker.terminate(); } catch (_) {}
      engineWorker = null;
    };

    while (pendingCommands.length) {
      engineWorker.postMessage(pendingCommands.shift());
    }
  } catch (error) {
    postMessage(`loader-error:${error && error.message ? error.message : String(error)}`);
  }
})();