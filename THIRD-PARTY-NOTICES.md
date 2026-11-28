# Third-party notices

## chess.js

- Package: `chess.js` 1.4.0
- Local file: `chess.js` (upload beside `index.html` in the repository root).
- Used for PGN parsing, move generation, legal move validation and chess rules.
- License: BSD 2-Clause.
- Project: https://github.com/jhlywa/chess.js

## Stockfish.js

This site supports three locally hosted, single-threaded Lite WebAssembly builds:

| Engine | Package version | Required local files |
|---|---:|---|
| Stockfish 19 | `stockfish` 19.0.1 | `stockfish-19-lite-single.js`, `stockfish-19-lite-single.wasm` |
| Stockfish 18 | `stockfish` 18.0.8 | `stockfish-18-lite-single.js`, `stockfish-18-lite-single.wasm` |
| Stockfish 17 | `stockfish` 17.1.0 | `stockfish-17-lite-single.js`, `stockfish-17-lite-single.wasm` |

All engine files must be uploaded beside `index.html` in the repository root. The application fetches the selected version from the same origin. No Stockfish CDN is used at runtime.

- License: GNU General Public License v3.0. See `COPYING.txt`.
- Project: https://github.com/nmrugg/stockfish.js
- Upstream engine: https://github.com/official-stockfish/Stockfish

The Stockfish JS and WASM files are distributed as separate program files under their upstream license. Keep the upstream copyright and license notices when redistributing them. The corresponding source is available from the upstream project and versioned package releases.
