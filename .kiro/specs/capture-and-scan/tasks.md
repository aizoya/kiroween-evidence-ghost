# Capture and Scan: Tasks

Each task ends with `npx tsc --noEmit` and `npx vitest run` passing (all 119 existing tests included), then a commit on `claude/steering`. No push.

## TASK-1 Files, EXIF, page tray (REQ-1.3, 1.4, REQ-3, REQ-6.1 to 6.4, REQ-7)
- Add `src/capture/files.ts`, `exif.ts`, `pageTray.ts`.
- Add the real CC0 JPEG `docs/samples/commons_bright_lights_ceiling.jpg` and `docs/samples/README.md` with source, author, licence, hash, and the origin of every other sample.
- Tests: validation (size, type, damaged, HEIC, empty) on real bytes from the sample JPEG and PDF; EXIF date, orientation and no-GPS on the real JPEG; strip removes APP1 and keeps the image bytes; hand-built TIFF input for big-endian, orientation values, truncated data, GPS pointer ignored; tray operations; fast-check properties (order preserved, delete removes exactly one, four quarter turns are identity, move keeps the same set).
- Commit: `feat(capture): file validation, EXIF reader and stripper, page tray`.

## TASK-2 OCR engine and scanned PDFs (REQ-4, REQ-5.3, REQ-10.1, 10.2)
- `npm install tesseract.js`. Add `public/tessdata/{eng,ukr,spa}.traineddata.gz`, `public/tesseract/worker.min.js`, `public/tesseract/tesseract-core-lstm.wasm.js`, and licence and source notes.
- Add `src/ocr/paths.ts`, `src/ocr/ocr.ts`, `src/capture/raster.ts`, `ocrQuality.ts`, `scan.ts`.
- Add `scripts/make-capture-fixtures.mjs` and the two fixtures (rasterized PNG, image-only PDF).
- Tests (node environment): OCR on the PNG recovers "appeal" and mean confidence is above 70; the image-only PDF has an empty text layer and `extractWithOcrFallback` returns source `ocr` with "appeal"; the real text-layer PDF returns source `text-layer` and OCR is not called; progress goes up and ends at 1; abort rejects and stops; `applyOcrQuality` lowers confidence and flags date and subject; `fitWithin` and `rotatedSize` unit tests.
- Commit: `feat(ocr): local tesseract.js OCR, scanned PDF fallback, real-document tests`.

## TASK-3 Camera (REQ-2)
- Add `src/capture/camera.ts`.
- Tests with a fake `mediaDevices`: success asks for `facingMode` containing `environment` and `audio: false`; stopping stops every track; `NotAllowedError` gives `blocked`; missing `mediaDevices` gives `unavailable`; other errors give `failed`; `stopStream` is safe on null.
- Commit: `feat(capture): camera access with fallback reasons`.

## TASK-4 UI (REQ-1, 2, 3, 4, 5, 6, 7, 8, 9)
- Add `CameraCapture.tsx`, `PageTray.tsx`, `OcrReview.tsx`; extend `DocumentsPanel.tsx`; add paste handling; add the `capture` strings to `en.ts` and `uk.ts`; update the drop hint; mobile-first CSS with 44 px targets and reduced-motion rules.
- Lazy-load `ocr.ts` with dynamic `import()`.
- UI tests: drop an image adds a page; rotate, move and delete update the tray and have accessible names; oversized, unsupported, damaged and HEIC files show the right message; camera blocked shows the fallback line; read text shows progress and Cancel; the OCR box is editable and shows the mistakes warning; low OCR confidence shows the unverified tags and a low classification; the EXIF offer fills the date; en and uk strings have the same keys; the existing `DocumentsPanel` tests still pass.
- Commit: `feat(ui): photo capture, page tray, OCR review in the documents panel`.

## TASK-5 Manual test document, build check, report (REQ-11, REQ-12, REQ-13)
- Add `docs/MANUAL_TEST.md` (first written as `CAPTURE_MANUAL_TEST.md`).
- Run `npm run build`; record bundle sizes and confirm the tesseract.js code is a separate lazy chunk and the first-load JS did not grow by more than the new UI code.
- Run the whole suite and `tsc --noEmit`.
- Commit: `docs: capture manual test plan`.

## Final report
Summarise changes, test counts, bundle size impact, and anything not fixed or not verifiable (real-device camera).

## Status (as built)

All five tasks are done and committed. Differences from the plan:

- **Asset download script.** `scripts/fetch-ocr-assets.sh` was added and reviewed before it ran. It fetches only the three `tessdata_fast` raw files from github.com, checks exact sizes and pinned SHA-256 values, and copies the tesseract.js worker and core from `node_modules`. The language files are shipped gzipped (4.7 MB instead of 10.2 MB).
- **Lazy page rendering.** `runOcr` accepts a function for each page, so only one rendered page exists at a time.
- **Real-browser smoke test.** `scripts/browser-smoke.mjs` (`npm run smoke:browser`) drives desktop Chrome at 375 px with every non-local host blocked and Chrome's fake camera. It is not a phone test.
- **Existing tests.** `DocumentsPanelGuidance.test.tsx` now gives its stub PDF a `%PDF-` header, because intake checks file bytes.
- **Spanish UI (`es.ts`)** was skipped: a third UI language is not a small change in this i18n structure. Spanish is available as an OCR language.
- **HEIC** shows the plain message. No conversion library was added.
- **Not verified here:** a real phone camera, iPhone Safari and Android Chrome. See `docs/MANUAL_TEST.md`.
