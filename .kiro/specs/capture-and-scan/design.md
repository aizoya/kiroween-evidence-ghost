# Capture and Scan: Design

## Flow

```
file picker / drop / paste / camera
        |
   validateFile (bytes, size)  --error--> plain-language message
        |
   +----+-----------------+----------------------+
   | image (jpg/png/webp) |   pdf                |   txt
   v                      v                      v
 page tray            extractText (text layer)   existing path
 (rotate/reorder/     non-empty -> existing path
  delete)             empty -> rasterize pages
        |                      |
        +----> OCR (worker, one page at a time, progress, cancel)
                       |
              editable text + warning line + confidence
                       |  "Use this text"
              classifyText -> applyOcrQuality -> pending panel
              (type, date, subject, EXIF date offer, guidance notice)
                       |  Confirm
                  claim file (type, date, source, subject). No image bytes.
```

## Modules

```
src/capture/
  files.ts       sniffFileKind(bytes), validateFile(file) -> ok | error code, MAX_FILE_BYTES
  exif.ts        readExif(bytes) -> { dateTimeOriginal, orientation }, stripJpegMetadata(bytes), orientationToRotation
  pageTray.ts    pure functions on PageItem[]: addPage, removePage, movePage, rotatePage, MAX_PAGES
  camera.ts      openCamera(media?), stopStream, cameraFailureReason, frameToBlob
  raster.ts      fitWithin(w,h,max), rotatedSize, rasterizePdfPages(lib, data, makeCanvas, opts), renderPageToBlob (browser)
  ocrQuality.ts  LOW_OCR_CONFIDENCE, applyOcrQuality(result, confidence)
  scan.ts        extractWithOcrFallback(file, deps) -> { text, source: 'text-layer' | 'ocr', confidence }
src/ocr/
  paths.ts       local langPath/corePath/workerPath from BASE_URL (and overrides for Node tests)
  ocr.ts         runOcr(images, { lang, onProgress, signal, paths }) -> { text, confidence, pages }
src/ui/components/
  CameraCapture.tsx, PageTray.tsx, OcrReview.tsx        new
  DocumentsPanel.tsx                                    extended, same props
public/tessdata/    eng, ukr, spa .traineddata.gz (tessdata_fast, Apache-2.0) + README with source and hashes
public/tesseract/   worker.min.js, tesseract-core-lstm.wasm.js (+ licences)
```

`DocumentsPanel` keeps its props (`claimFile`, `onChange`, `rulePack`) so `App.tsx` is unchanged.

## File validation (`files.ts`)

`sniffFileKind(bytes)` reads magic bytes:

| Kind | Bytes |
|---|---|
| jpeg | `FF D8 FF` |
| png | `89 50 4E 47 0D 0A 1A 0A` |
| webp | `RIFF` at 0 and `WEBP` at 8 |
| heic | `ftyp` at 4 and brand `heic`, `heix`, `hevc`, `hevx`, `heim`, `heis`, `mif1`, `msf1` |
| pdf | `%PDF-` |
| text | none of the above, no NUL byte in the first 512 bytes, name ends `.txt` or type is `text/plain` |

`validateFile(file)` returns `{ ok: true, kind }` or `{ ok: false, error }` with `error` one of `empty`, `too_large`, `heic`, `unsupported`, `corrupt`. Order: empty, too large (> 25 MB = 25 * 1024 * 1024 bytes), then bytes. A file whose name says `.jpg`, `.png`, `.webp` or `.pdf` but whose bytes do not match is `corrupt`. A file with an unknown extension and unknown bytes is `unsupported`. HEIC is `heic` whether detected by bytes or by `.heic` / `.heif` name. A JPEG, PNG or WebP that passes the byte check but fails to decode in the browser is reported as `corrupt` by the UI when the thumbnail errors.

## Page tray (`pageTray.ts`)

```ts
interface PageItem { id: string; name: string; blob: Blob; rotation: 0 | 90 | 180 | 270; exifDate: string | null }
addPage(pages, page) -> PageItem[]          // rejects past MAX_PAGES (30) by returning the same array
removePage(pages, id) -> PageItem[]         // removes exactly the page with that id
movePage(pages, id, delta: -1 | 1) -> PageItem[]   // swaps with the neighbour; no-op at the ends
rotatePage(pages, id, dir: 'left' | 'right') -> PageItem[]
```

All functions are pure and return new arrays. `id` comes from a counter in the UI layer, not from the functions, so they stay deterministic.

## EXIF (`exif.ts`)

Own parser, about 100 lines, no dependency. It walks JPEG segments to APP1 `Exif\0\0`, reads the TIFF header (II or MM), IFD0, follows tag `0x8769` to the Exif IFD, and reads `0x9003` DateTimeOriginal (`YYYY:MM:DD HH:MM:SS`) and IFD0 `0x0112` Orientation. It converts the date to `YYYY-MM-DD` after a calendar check. It never follows the GPS IFD pointer (`0x8825`). Any malformed input returns nulls; the parser never throws.

`stripJpegMetadata(bytes)` copies the JPEG but drops APP1 (EXIF, XMP), APP13 (Photoshop and IPTC) and COM segments. APP0 and APP2 (colour profile) are kept. Bytes from SOS on are copied unchanged. Because the orientation lives in APP1, `orientationToRotation` (3 gives 180, 6 gives 90, 8 gives 270, others 0) is applied before stripping and stored as the page rotation. The app keeps only the stripped bytes.

## Camera (`camera.ts`)

`openCamera(media = navigator.mediaDevices)` calls `getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })`. Failures map to `'unavailable'` (no `mediaDevices` or `NotFoundError`) or `'blocked'` (`NotAllowedError`, `SecurityError`) or `'failed'`. `CameraCapture.tsx` attaches the stream to a `<video playsInline muted>`, captures a frame to a canvas, encodes JPEG (quality 0.92, no EXIF by construction), and stops every track on Done, Close and unmount. On failure it clicks a file input with `capture="environment"` and shows one line of explanation.

## OCR (`ocr.ts`, `paths.ts`)

`runOcr` imports `tesseract.js` dynamically, creates one worker with `createWorker(lang, 1, { workerPath, corePath, langPath, cacheMethod: 'none', logger })`, runs `worker.recognize(image)` for each page in order, and terminates the worker in `finally`. Progress = `(pageIndex + pageProgress) / pageCount`. Cancel: `AbortSignal` aborts, the worker is terminated, and `runOcr` rejects with an `AbortError`. Result: page texts joined by a blank line, and confidence = mean of page confidences (0 to 100).

Local files: `workerPath = BASE_URL + 'tesseract/worker.min.js'`, `corePath = BASE_URL + 'tesseract/tesseract-core-lstm.wasm.js'` (a `.js` path is loaded directly), `langPath = BASE_URL + 'tessdata'`. Language files are `<lang>.traineddata.gz`, which tesseract.js reads by default. Only the non-SIMD LSTM core is shipped: it runs everywhere, and a SIMD build would add about 4 MB per variant. The cost is slower OCR on modern phones. In Node tests `paths` is overridden with `langPath` pointing at `public/tessdata`; the worker and core use the packages in `node_modules`.

Images are decoded to a canvas, rotated by the page rotation, scaled to at most 2400 px on the long side, and passed as a Blob (`renderPageToBlob`, browser only).

## Scanned PDFs (`scan.ts`, `raster.ts`)

`extractWithOcrFallback(file, deps)` reads the text layer with the existing `extractText`. If the trimmed text has fewer than 20 characters and the file is a PDF, it rasterizes up to 20 pages (`rasterizePdfPages`, scale chosen so the long side is about 2000 px) and OCRs them. `deps` carries `extractText`, `rasterize` and `ocr`, so tests inject the Node versions and assert that OCR is not called when a text layer exists. `rasterizePdfPages` takes the pdf.js module and a canvas factory so it runs in the browser (`document.createElement('canvas')`) and in Node (`@napi-rs/canvas`, already installed through pdfjs-dist).

## OCR quality (`ocrQuality.ts`)

`applyOcrQuality(result, confidence)` returns the classification with `confidence: 'low'` and `dateUnverified` / `subjectUnverified` set when `confidence < LOW_OCR_CONFIDENCE (70)`. The pending panel shows an "unverified" tag next to those fields, and a one-line note.

## UI

`DocumentsPanel` gets an intake area: a drop zone (now "photo, PDF or TXT"), a "Take photo" button, and a "Choose file" button (the whole drop zone stays clickable). A document-level `paste` listener adds pasted images. Below it, in order: error line (`role="alert"`), camera view, page tray with a "Read text" button, language select, progress bar with Cancel, the OCR review box, then the existing pending panel.

Page cards show a thumbnail (an object URL, revoked on delete and unmount, rotated with CSS), page number, and four icon buttons (rotate left, rotate right, earlier, later) plus Delete, each at least 44 x 44 px with an `aria-label` that includes the page number. Drag-to-reorder is not built; the buttons cover touch and keyboard.

The EXIF offer appears in the pending panel: a button "Use photo date YYYY-MM-DD (from photo data, unverified)". It fills the date field when pressed.

Layout: the existing grid collapses to one column at 768 px. New CSS is single-column by default, wraps controls with `flex-wrap`, uses `min-width: 0`, and adds `@media (prefers-reduced-motion: reduce)` rules. Existing buttons and the header controls get `min-height: 44px`.

## Strings

New `capture` section in `en.ts` and `uk.ts` with identical keys: drop hint, take photo, choose file, camera close/capture/done, camera fallback lines (blocked, unavailable), tray labels, rotate/move/delete labels with `{n}` page numbers, read text, scan language label, progress and cancel labels, OCR review heading, mistakes warning, use text, low-confidence note, unverified tag, photo-date offer, HEIC message, and each validation error. `documentsPanel.dropHint` is updated to include photos.

## Testing approach

- Real documents only. `scripts/make-capture-fixtures.mjs` rasterizes page 1 of `docs/samples/fema_8_tips_appealing_decision.pdf` to `src/capture/__tests__/fixtures/fema_8_tips_page1.png`, then wraps a JPEG of that page in an image-only PDF, `fema_8_tips_page1_scanned.pdf` (no text layer). Both are labelled in `docs/samples/README.md` as rasterized copies of the real public FEMA document.
- The EXIF test reads `docs/samples/commons_bright_lights_ceiling.jpg` (CC0, Wikimedia Commons, source recorded in `docs/samples/README.md`). A few tests build tiny TIFF byte strings by hand to cover big-endian input, orientation values, truncated data and the GPS pointer. These are labelled parser test input, not photos.
- OCR tests run tesseract.js in Node (`@vitest-environment node`) with the local gz language files. They take a few seconds each, so the OCR tests share one worker run where possible and have a 60 s timeout.
- UI tests mock `../../ocr/ocr.js` and `../../capture/raster.js` (no canvas in jsdom) and stub `URL.createObjectURL`. Camera tests inject a fake `mediaDevices`.
- Property tests with fast-check for the tray.

## Known limits

- Real-device camera behaviour cannot be verified here. `docs/CAPTURE_MANUAL_TEST.md` covers it.
- OCR accuracy depends on the photo. `tessdata_fast` is smaller and less accurate than `tessdata_best`.
- Non-SIMD core is slower on phones that support SIMD.
- WebP and PNG carry no EXIF handling. PNG has no GPS in practice; WebP EXIF is not read or stripped, but the app re-encodes nothing and keeps no exported image.
- Mirrored EXIF orientations (2, 4, 5, 7) are treated as unrotated.
- Ukrainian and Spanish OCR quality is tested on whatever real text is available. The only real fixtures are English.
