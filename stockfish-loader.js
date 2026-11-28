/* Local Stockfish multi-version loader.
   All engine JS/WASM files must be in the same repository root as index.html.
   No CDN or other external network source is used. */
const ENGINE_FILES = {
  '19.0.1': { label: 'Stockfish 19 Lite Single', js: './stockfish-19-lite-single.js', wasm: './stockfish-19-lite-single.wasm' },
  '18.0.8': { label: 'Stockfish 18 Lite Single', js: './stockfish-18-lite-single.js', wasm: './stockfish-18-lite-single.wasm' },
  '17.1.0': { label: 'Stockfish 17 Lite Single', js: './stockfish-17-lite-single.js', wasm: './stockfish-17-lite-single.wasm' },
};
const requestedVersion = new URL(self.location.href).searchParams.get('engine') || '19.0.1';
const selected = ENGINE_FILES[requestedVersion];

function report(percent, detail) {
  const safePercent = Math.max(0, Math.min(100, Math.round(percent)));
  postMessage(`engine-progress:${safePercent}|${detail}`);
}

async function readStream(response, fileName, start, width) {
  const total = Number(response.headers.get('content-length')) || 0;
  if (!response.body || !response.body.getReader) {
    const buffer = await response.arrayBuffer();
    report(start + width, `${fileName}: ${(buffer.byteLength / 1048576).toFixed(2)} МБ`);
    return new Uint8Array(buffer);
  }
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    const ratio = total > 0 ? received / total : 0;
    report(total > 0 ? start + width * ratio : start, `${fileName}: ${(received / 1048576).toFixed(2)} / ${total ? (total / 1048576).toFixed(2) : '?'} МБ`);
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  report(start + width, `${fileName}: завантажено`);
  return bytes;
}

async function loadLocalAsset(path, label, start, width) {
  const url = new URL(path, self.location.href);
  report(start, `Завантаження локального файлу ${label}`);
  const response = await fetch(url.href, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`Не знайдено ${label} (HTTP ${response.status}). Поклади цей файл у корінь репозиторію поруч з index.html.`);
  }
  return readStream(response, label, start, width);
}

(async () => {
  try {
    if (!selected) throw new Error(`Невідома версія Stockfish: ${requestedVersion}`);
    report(0, `Підготовка ${selected.label}`);
    const jsBytes = await loadLocalAsset(selected.js, selected.js.slice(2), 0, 10);
    const wasmBytes = await loadLocalAsset(selected.wasm, selected.wasm.slice(2), 10, 87);
    report(98, 'Запуск локального шахового рушія…');

    const jsBlobUrl = URL.createObjectURL(new Blob([jsBytes], { type: 'text/javascript' }));
    const wasmBlobUrl = URL.createObjectURL(new Blob([wasmBytes], { type: 'application/wasm' }));
    self.Module = {
      wasmBinary: wasmBytes,
      locateFile: (path) => path.endsWith('.wasm') ? wasmBlobUrl : path,
    };
    importScripts(jsBlobUrl);
    report(99, 'Перевірка готовності Stockfish…');
    postMessage(`info string ${selected.label} loaded from repository`);
  } catch (error) {
    postMessage(`loader-error: ${error.message || error}`);
  }
})();
