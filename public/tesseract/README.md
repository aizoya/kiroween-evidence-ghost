# tesseract.js worker and core

Served locally so OCR never needs a CDN.

| File | From | Bytes |
|---|---|---|
| `worker.min.js` | `tesseract.js@7.0.0` `dist/worker.min.js` | 111,307 |
| `tesseract-core-lstm.wasm.js` | `tesseract.js-core@7.0.0` `tesseract-core-lstm.wasm.js` | 3,896,484 |
| `worker.min.js.LICENSE.txt`, `LICENSE-tesseract.js-core.txt` | the same packages | 466, 11,358 |

Both packages are Apache-2.0. `scripts/fetch-ocr-assets.sh` copies the files from `node_modules` and checks their SHA-256 before installing them.

Only the non-SIMD, LSTM-only core is shipped. It runs on every browser that supports WebAssembly. SIMD builds are faster on modern phones but add about 4 MB each, so they are left out. If OCR speed on phones matters more than repository size, add `tesseract-core-simd-lstm.wasm.js` and pick the file at runtime in `src/ocr/paths.ts`.
