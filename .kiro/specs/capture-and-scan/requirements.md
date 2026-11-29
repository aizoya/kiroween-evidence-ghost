# Capture and Scan: Requirements

## Goal

A person with a phone can get real evidence into Evidence Ghost: a camera photo, a photo upload, a scanned PDF, or several photos that form one document. Everything stays on the device. Works first, pretty second.

Source brief: `docs/kiro-prompts/02-capture-and-scan.md`. Baseline before this spec: 119 tests passing, `tsc --noEmit` clean, main bundle 731.92 kB (gzip 224.81 kB), pdf.js worker 1.27 MB.

Out of scope: the engine, the rule packs, the classifier keyword tables, and any network or server feature. Nothing is uploaded, ever.

## Requirements

### REQ-1 Image intake (a)
1. The intake accepts JPG, PNG and WebP from the file picker, drag and drop, and paste.
2. Each added image appears as a thumbnail with rotate-left, rotate-right and delete.
3. The file type is decided from the first bytes of the file, not the file name or the declared type.
4. Errors are plain language and name the limit: unsupported type, damaged or not really an image, empty file, and larger than 25 MB ("This file is larger than 25 MB.").
5. PDF and TXT intake behaves as before.

### REQ-2 Camera capture (b)
1. A "Take photo" button opens the camera with `navigator.mediaDevices.getUserMedia` and `facingMode` `environment`.
2. If the camera is blocked or unavailable, the file input with `capture="environment"` is used instead, and one line explains why.
3. The camera stream is stopped when the user is done, when the camera view closes, and when the component unmounts.
4. No image or frame leaves the device.

### REQ-3 Multi-page documents (c)
1. Added photos go into a page tray. Several pages form one document.
2. A page can be moved earlier or later, rotated left or right, and deleted. Moving uses buttons, so it works by touch and keyboard.
3. The document the rules see is the pages in tray order.
4. The tray holds at most 30 pages and says so when full.

### REQ-4 OCR (d)
1. OCR uses tesseract.js in a web worker. Pages run one at a time.
2. A progress bar shows overall progress and the current page. A cancel button stops the work and ends the worker.
3. OCR is used for images, and for PDFs whose text layer is empty (each page is rendered with pdf.js to a canvas first, at most 20 pages).
4. Languages: English (`eng`), Ukrainian (`ukr`), Spanish (`spa`). The default follows the UI language and the user can switch.
5. `tessdata_fast` files, the tesseract.js worker and the core are served from this app (`public/tessdata`, `public/tesseract`). `langPath`, `corePath` and `workerPath` point to local files. No CDN is used at runtime.
6. OCR code and data load only when OCR is first used. The first page load does not include tesseract.js.
7. Large photos are scaled down to at most 2400 px on the long side before OCR.

### REQ-5 Review before rules (e)
1. The OCR text is shown in an editable box before any rule runs, with the line "Scanned text can contain mistakes. Check dates and names."
2. The user confirms ("Use this text") and only then is the text classified.
3. When mean OCR confidence is below 70, the classification confidence is forced to `low` and the date and subject are marked "unverified".

### REQ-6 Photo date from EXIF (f)
1. For JPEG photos, `DateTimeOriginal` is read and offered as the evidence date, labelled "from photo data" and "unverified". It is offered, not applied automatically.
2. GPS data is never read, stored or shown.
3. EXIF, XMP and other metadata segments are stripped from the image bytes kept by the app, so nothing exported contains GPS.
4. The EXIF orientation is converted to an explicit page rotation before stripping, so photos are not shown sideways.

### REQ-7 HEIC (g)
1. `.heic` and `.heif` files are detected by their bytes and by name.
2. The user sees: "Share as JPEG from your Photos app, or choose Most Compatible in camera settings." No HEIC library is added, to keep the bundle small.

### REQ-8 Existing behaviour unchanged (h)
1. PDF and TXT intake, the classifier, the guidance notice, the editable type/date confirmation, and the English and Ukrainian strings keep working. All 119 existing tests pass.
2. Every new string exists in `en.ts` and `uk.ts`.
3. Spanish UI strings (`es.ts`) are added only if that is a small change. The i18n structure is a per-component `{ en, uk }` map and a two-state toggle, so a third UI language is not small. It is skipped and noted. Spanish is still available as an OCR language.

### REQ-9 Mobile-first (i)
1. The panel works at 375 px width without horizontal scrolling.
2. Touch targets are at least 44 px high and wide.
3. Everything is keyboard accessible with a visible focus ring and ARIA labels. Progress is announced with `role="progressbar"`; errors with `role="alert"`.
4. `prefers-reduced-motion` disables transitions and the progress animation.

### REQ-10 Tests with real documents (j)
1. A page of `docs/samples/fema_8_tips_appealing_decision.pdf` is rasterized with pdf.js to a PNG fixture, and OCR recovers key words such as "appeal".
2. A scanned-PDF fixture (the same real page as an image-only PDF, no text layer) proves the empty-text-layer to OCR path. The real PDF with a text layer does not call OCR.
3. File validation tests cover size, type, damaged and HEIC files.
4. Page tray tests cover reorder, rotate and delete.
5. EXIF date parsing is tested on a real public-domain or CC0 JPEG. Its source and licence are recorded in `docs/samples/README.md`. No photo is fabricated.
6. fast-check property tests: the tray keeps order, delete removes exactly one page, rotation by four quarter turns is the identity, a move keeps the same set of pages.
7. `getUserMedia` is mocked in unit tests. A manual phone test is documented.

### REQ-11 Manual test document (k)
`docs/MANUAL_TEST.md` (renamed from `CAPTURE_MANUAL_TEST.md` by the report-and-save spec) gives steps for camera, photo, HEIC and scanned PDF on iPhone Safari and Android Chrome, with expected results and a table to fill in.

### REQ-12 Honesty (l)
1. No synthetic document poses as a real one.
2. A fixture made from a real public document is labelled as a rasterized copy of that document.
3. Hand-built byte strings used to test the EXIF parser are labelled as parser test input, not as photos.

### REQ-13 Constraints
1. Nothing is pushed. Each task is committed on `claude/steering`.
2. After each task `npx tsc --noEmit` and `npx vitest run` pass.
