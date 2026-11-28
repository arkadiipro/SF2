/* Chess Inspector: local multi-version Stockfish loader.
   Loads Stockfish directly from your GitHub Pages repository.
   No CDN and no blob URLs for the engine. */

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

const workerUrl = new URL(self.location.href);
const requestedVersion = workerUrl.searchParams.get('engine') || '19.0.1';
const selected = ENGINE_FILES[requestedVersion];
const CACHE_NAME = 'chess-inspector-coach-v8';

function report(percent, detail) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  postMessage(`engine-progress:${value}|${detail}`);
}

async function readProgress(response, label, start, width, fromCache) {
  const total = Number(response.headers.get('content-length')) || 0;

  if (!response.body || typeof response.body.getReader !== 'function') {
    const data = await response.arrayBuffer();

    report(
      start + width,
      `${label}: ${fromCache ? 'кеш' : 'завантажено'} (${(data.byteLength / 1048576).toFixed(2)} МБ)`
    );

    return;
  }

  const reader = response.body.getReader();
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    received += value.byteLength;

    const ratio = total > 0 ? Math.min(1, received / total) : 0;
    const percent = total > 0 ? start + width * ratio : start;

    const sizeText = `${(received / 1048576).toFixed(2)} МБ`;
    const totalText = total > 0
      ? ` / ${(total / 1048576).toFixed(2)} МБ`
      : '';

    report(percent, `${label}: ${sizeText}${totalText}`);
  }

  report(
    start + width,
    `${label}: ${fromCache ? 'знайдено в кеші' : 'завантажено'} (${(received / 1048576).toFixed(2)} МБ)`
  );
}

async function prepareAsset(url, label, start, width, cache) {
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
    report(start, `Завантаження ${label} з GitHub Pages…`);

    response = await fetch(url.href, {
      cache: 'force-cache'
    });
  }

  if (!response || !response.ok) {
    const status = response
      ? `HTTP ${response.status}`
      : 'немає відповіді';

    throw new Error(
      `${label}: ${status}. Перевір, що файл лежить у корені SF2 поруч з index.html: ${url.href}`
    );
  }

  if (!fromCache && cache) {
    try {
      await cache.put(url.href, response.clone());
    } catch (_) {
      // Browser HTTP cache can still be used.
    }
  }

  await readProgress(response, label, start, width, fromCache);
}

(async () => {
  try {
    if (!selected) {
      throw new Error(`Невідома версія Stockfish: ${requestedVersion}`);
    }

    const scriptUrl = new URL(selected.js, self.location.href);
    const expectedWasmUrl = new URL(selected.wasm, self.location.href);

    const encodedWasmUrl = workerUrl.hash.slice(1).split(',')[0];

    if (!encodedWasmUrl) {
      throw new Error(
        'Не передано адресу WASM. Онови index.html разом зі stockfish-loader.js.'
      );
    }

    let wasmUrl;

    try {
      wasmUrl = new URL(
        decodeURIComponent(encodedWasmUrl),
        self.location.href
      );
    } catch (_) {
      throw new Error(
        'Некоректна адреса WASM у worker URL. Перевір оновлення index.html.'
      );
    }

    if (
      wasmUrl.origin !== self.location.origin ||
      wasmUrl.href !== expectedWasmUrl.href
    ) {
      throw new Error(
        `Адреса WASM не відповідає вибраній версії (${requestedVersion}). Очікується ${expectedWasmUrl.href}`
      );
    }

    let cache = null;

    try {
      if ('caches' in self) {
        cache = await caches.open(CACHE_NAME);
      }
    } catch (_) {
      cache = null;
    }

    report(0, `Підготовка ${selected.label}`);

    await prepareAsset(
      scriptUrl,
      selected.js.slice(2),
      0,
      8,
      cache
    );

    await prepareAsset(
      wasmUrl,
      selected.wasm.slice(2),
      8,
      88,
      cache
    );

    report(98, `Запуск ${selected.label}…`);

    // Import from the real GitHub Pages URL.
    // Stockfish reads the WASM address from this worker's URL hash.
    importScripts(scriptUrl.href);

    report(99, 'Stockfish завантажений, очікування UCI…');

  } catch (error) {
    postMessage(
      `loader-error:${error && error.message ? error.message : String(error)}`
    );
  }
})();
