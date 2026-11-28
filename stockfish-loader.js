/* Chess Inspector: local Stockfish loader for GitHub Pages.
   Uses the documented browser setup: new Worker("stockfish-XX-lite-single.js").
   The matching .wasm file is beside the engine .js file.
   This wrapper preloads/caches both assets and forwards UCI messages.
*/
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
    label: 'Stockfish 17.1 Lite Single',
    js: './stockfish-17-lite-single.js',
    wasm: './stockfish-17-lite-single.wasm'
  }
};

const params = new URL(self.location.href).searchParams;
const requestedVersion = params.get('engine') || '19.0.1';
const selected = ENGINE_FILES[requestedVersion];
const ASSET_CACHE = 'sf2-stockfish-assets-v2';

let engineWorker = null;
let pendingCommands = [];
let failed = false;

function report(percent, detail) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  postMessage(`engine-progress:${value}|${detail}`);
}

function fail(error) {
  if (failed) return;
  failed = true;
  const message = error && error.message ? error.message : String(error);
  postMessage(`loader-error:${message}`);
  if (engineWorker) {
    try { engineWorker.terminate(); } catch (_) {}
    engineWorker = null;
  }
}

self.addEventListener('message', event => {
  if (engineWorker) {
    engineWorker.postMessage(event.data);
  } else {
    pendingCommands.push(event.data);
  }
});

async function openAssetCache() {
  try {
    return 'caches' in self ? await caches.open(ASSET_CACHE) : null;
  } catch (_) {
    return null;
  }
}

async function preloadAsset(url, label, start, width, cache) {
  let response = null;
  let fromCache = false;

  if (cache) {
    try {
      response = await cache.match(url.href);
      fromCache = Boolean(response);
    } catch (_) {
      response = null;
    }
  }

  if (!response) {
    report(start, `Завантаження ${label} з твого GitHub Pages…`);

    response = await fetch(url.href, {
      cache: 'force-cache',
      credentials: 'same-origin'
    });
  }

  if (!response || !response.ok) {
    const status = response ? `HTTP ${response.status}` : 'немає відповіді';
    throw new Error(
      `${label}: ${status}. Перевір наявність файлу за адресою ${url.href}`
    );
  }

  // Cache a copy BEFORE reading the response stream.
  if (!fromCache && cache) {
    try {
      const cacheCopy = response.clone();
      await cache.put(url.href, cacheCopy);
    } catch (_) {
      // If Cache Storage is unavailable, the browser HTTP cache may still help.
    }
  }

  const total = Number(response.headers.get('content-length')) || 0;

  if (!response.body || typeof response.body.getReader !== 'function') {
    const bytes = await response.arrayBuffer();
    report(
      start + width,
      `${label}: ${fromCache ? 'кеш' : 'завантажено'} (${(bytes.byteLength / 1048576).toFixed(2)} МБ)`
    );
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
      report(
        start + width * ratio,
        `${label}: ${(received / 1048576).toFixed(2)} / ${(total / 1048576).toFixed(2)} МБ`
      );
    }
  }

  report(
    start + width,
    `${label}: ${fromCache ? 'знайдено в кеші' : 'завантажено'} (${(received / 1048576).toFixed(2)} МБ)`
  );
}

(async () => {
  try {
    if (!selected) {
      throw new Error(`Невідома версія Stockfish: ${requestedVersion}`);
    }

    // Resolve relative to the repository's actual GitHub Pages base path:
    // https://arkadiipro.github.io/SF2/
    const scriptUrl = new URL(selected.js, self.location.href);
    const wasmUrl = new URL(selected.wasm, self.location.href);

    if (
      scriptUrl.origin !== self.location.origin ||
      wasmUrl.origin !== self.location.origin
    ) {
      throw new Error('Stockfish JS і WASM мають бути в цьому GitHub Pages репозиторії.');
    }

    const cache = await openAssetCache();

    report(0, `Підготовка ${selected.label}`);
    await preloadAsset(scriptUrl, selected.js.slice(2), 0, 8, cache);
    await preloadAsset(wasmUrl, selected.wasm.slice(2), 8, 88, cache);

    report(98, `Запуск ${selected.label}…`);

    // IMPORTANT: do not add a hash, blob: URL or custom WASM parameter.
    // Stockfish.js resolves its matching .wasm from its own .js URL.
    engineWorker = new Worker(scriptUrl.href, {
      name: `Stockfish-${requestedVersion}`
    });

    engineWorker.onmessage = event => {
      if (failed) return;
      if (typeof event.data === 'string' && event.data.includes('uciok')) {
        report(99, 'Stockfish відповів UCI, перевірка готовності…');
      }
      postMessage(event.data);
    };

    engineWorker.onerror = event => {
      const where = event.filename
        ? ` (${event.filename}${event.lineno ? ':' + event.lineno : ''})`
        : '';
      fail(new Error(
        `Не вдалося запустити ${selected.label}: ${event.message || 'помилка Worker'}${where}`
      ));
    };

    engineWorker.onmessageerror = () => {
      fail(new Error(`Помилка передачі повідомлення від ${selected.label}.`));
    };

    // The page sends "uci" immediately after creating this wrapper worker.
    // Forward all early commands once Stockfish's real worker is ready.
    for (const command of pendingCommands) {
      engineWorker.postMessage(command);
    }
    pendingCommands = [];

  } catch (error) {
    fail(error);
  }
})();
