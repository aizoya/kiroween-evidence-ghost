# Validation: reading degraded scans

This file reports what happened when the app read **synthetic, degraded images** of invented letters, before and after Task 08. It is a measurement of one narrow thing, with the failures left in.

## What this is, and is not

- **Synthetic images.** Each image is drawn by `scripts/make-validation-images.mjs` from two invented letters in `scripts/validation-letters.mjs` ("Sample Applicant", no real person, no real case), then degraded by code: rotation, blur, low contrast, noise, a shadow, low resolution. Fixed random seed.
- **Desktop headless Chrome on one Mac,** driven by `SMOKE_RUNS=6 node scripts/browser-smoke.mjs`. Each image goes through the app's own path: choose the file, "Read text from pages" (tesseract.js with the small, fast models in `public/tessdata`), "Use this text", then the type, date and subject the app proposes are read from the screen.
- **Not real phones, not real cameras, not real claimant documents.** A phone photo has glare, folds, fingers, perspective and compression that these images do not. Real documents have stamps, tables, handwriting and small print that these letters do not. These numbers say nothing about how the app does on those.
- **Two letters, 16 images.** That is a probe, not a sample. Do not turn the counts below into a percentage you quote elsewhere. The preprocessing setting below was chosen with these same images, so its gain may not carry over to other images.

## What changed in Task 08

1. **Everything read from a scan is flagged "Needs your eye"** (type, date and subject), at any OCR confidence, until the person edits it or presses "Mark as checked". Before, only the date and subject were flagged, and only when OCR confidence was under 70; the type was never flagged. Text-layer PDFs and typed text files are not flagged.
2. **A "scan may be incomplete" note** appears when a page returns fewer than 100 letters and digits. The threshold comes from the Task 05 run: complete reads gave 188 to 252, the pages that lost lines gave 27 to 65.
3. **Preprocessing before OCR** (`src/capture/preprocess.ts`): grayscale, then a Bradley adaptive threshold (window one eighth of the width, 15% darker than the local mean). Applied to tray pages (photos) only, not to PDF pages.

## How to read the tables

- **Fields:** the document type, the date and the subject (the Ukrainian letter is measured on date and subject only, see the limits below).
- **Right** means the field equals what a person reads in the letter. **Wrong** means it differs, either **not read** (left empty, so the person has to fill it in) or **read as** a different value.
- **Flagged "Needs your eye"** means the field carries that tag in the pending item. In the report it shows as "Needs your eye".
- **Low-quality note** is "Low scan quality: check the date and subject." (OCR confidence under 70). **Incomplete note** is "This scan may have missed part of the page."

## Results (Task 08 as shipped)

Measured at commit `8bb60236b935` ("docs(validation): doc writer states net gain and the regressions from the data"), clean working tree. Google Chrome (headless), as installed on the test Mac. Raw rows: `docs/validation-data/task08-final.json`.

| Image | Degradation | Fields read right | Fields wrong | Flagged "Needs your eye" | Low-quality note | Incomplete note | OCR time |
|---|---|---|---|---|---|---|---|
| en-clean | none (baseline) | type, date, subject | none | type, date, subject | no | no | 1214 ms |
| en-rot3 | rotated 3 degrees | type, date, subject | none | type, date, subject | no | no | 1010 ms |
| en-rot8 | rotated 8 degrees | type, date, subject | none | type, date, subject | no | no | 1010 ms |
| en-blur | blur (box, radius 3, three passes) | none | type: read as "proof_of_occupancy"; date: read as "2036-02-04"; subject: not read | type, date | yes | no | 1414 ms |
| en-blur-heavy | heavy blur (radius 6) | none | type: read as "proof_of_occupancy"; date: not read; subject: not read | type, date | yes | yes | 1433 ms |
| en-lowcontrast | low contrast (grey ink #b0b0b0 on #e6e6e6) | type, date, subject | none | type, date, subject | no | no | 1215 ms |
| en-noise | noise (grain plus 4% speckle) | type, date | subject: read as "Sample decision letter \| ee ee" | type, date, subject | yes | no | 1635 ms |
| en-shadow | shadow gradient across the page | type, date, subject | none | type, date, subject | no | no | 1214 ms |
| en-small | low resolution (45% size) | type, date, subject | none | type, date, subject | no | no | 811 ms |
| en-combo | rotated 3 degrees + blur + noise + shadow | none | type: read as "proof_of_occupancy"; date: not read; subject: not read | type, date | yes | no | 811 ms |
| uk-clean | none (baseline) | date, subject | none | type, date, subject | no | no | 1232 ms |
| uk-rot3 | rotated 3 degrees | subject | date: not read | type, date, subject | no | no | 1214 ms |
| uk-blur | blur (box, radius 3, three passes) | none | date: not read; subject: not read | type, date | yes | no | 1411 ms |
| uk-noise | noise (grain plus 4% speckle) | date | subject: not read | type, date | yes | no | 1830 ms |
| uk-lowcontrast | low contrast (grey ink #b0b0b0 on #e6e6e6) | date, subject | none | type, date, subject | no | no | 1219 ms |
| uk-shadow | shadow gradient across the page | date, subject | none | type, date, subject | no | no | 1437 ms |

## Before and after

Fields read right, out of 3 per English image and 2 per Ukrainian image. Three runs of the same harness on the same images:

- **Task 05 baseline:** the app before Task 08 (origin/main `bd914e3`). Raw rows: `docs/validation-data/task05-baseline.json`.
- **Task 08, no preprocessing:** the flags and the incomplete note, with `PREPROCESS_BEFORE_OCR = false` in `src/capture/browserRaster.ts`. Raw rows: `docs/validation-data/task08-no-preprocessing.json`.
- **Task 08 as shipped:** flags, note and preprocessing.

| Image | Task 05 baseline | Task 08, no preprocessing | Task 08 as shipped | Incomplete note without preprocessing |
|---|---|---|---|---|
| en-clean | 3 of 3 | 3 of 3 | 3 of 3 | no |
| en-rot3 | 3 of 3 | 3 of 3 | 3 of 3 | no |
| en-rot8 | 3 of 3 | 3 of 3 | 3 of 3 | no |
| en-blur | 1 of 3 | 1 of 3 | 0 of 3 | no |
| en-blur-heavy | 0 of 3 | 0 of 3 | 0 of 3 | yes |
| en-lowcontrast | 3 of 3 | 3 of 3 | 3 of 3 | no |
| en-noise | 2 of 3 | 2 of 3 | 2 of 3 | no |
| en-shadow | 0 of 3 | 0 of 3 | 3 of 3 | yes |
| en-small | 3 of 3 | 3 of 3 | 3 of 3 | no |
| en-combo | 0 of 3 | 0 of 3 | 0 of 3 | yes |
| uk-clean | 2 of 2 | 2 of 2 | 2 of 2 | no |
| uk-rot3 | 2 of 2 | 2 of 2 | 1 of 2 | no |
| uk-blur | 0 of 2 | 0 of 2 | 0 of 2 | no |
| uk-noise | 1 of 2 | 1 of 2 | 1 of 2 | no |
| uk-lowcontrast | 2 of 2 | 2 of 2 | 2 of 2 | no |
| uk-shadow | 0 of 2 | 0 of 2 | 2 of 2 | yes |
| **Total** | **25 of 42** | **25 of 42** | **28 of 42** | 4 images |

## Totals (Task 08 as shipped)

- 16 images, 42 fields checked: **28 right**, **14 wrong** (9 not read, 5 read as something else). Before Task 08: 25 right, 17 wrong (13 not read, 4 read as something else).
- 7 of 16 images had at least one wrong field (before: 8).
- **Fields read as a wrong value (5):** 5 carried the "Needs your eye" flag, 0 did not. Before Task 08: 4 wrong values and 4 of them unflagged.
- **Fields not read (9):** a field with nothing in it has nothing to mark. On 8 of them the page showed the low-quality or the incomplete note; on 1 it showed neither (the other values read on that page were still flagged).
- **Images with a wrong field and no warning at all** (no flag on any value, no note): none. Before Task 08: `en-shadow`, `uk-shadow`.
- 28 field(s) were read right and flagged anyway. That is by design now: a flag means "checked by nobody yet", not "wrong".
- Improved vs the baseline: `en-shadow` (0 to 3), `uk-shadow` (0 to 2). **Got worse:** `en-blur` (1 to 0), `uk-rot3` (2 to 1). The clean baselines did not get worse.

## What the measurements show

- **The shadow problem is fixed by preprocessing, and caught by the note when preprocessing is off.** Without preprocessing the shadowed pages returned 51 and 65 letters and digits (the rest of the letter was lost with high confidence) and the incomplete note appeared on `en-blur-heavy`, `en-shadow`, `en-combo`, `uk-shadow`. With preprocessing the shadowed pages were read in full (`en-shadow`: 3 of 3 right, `uk-shadow`: 2 of 2 right).
- **Blur and noise still garble the text.** The low-quality note appears, the values are flagged, and some are read wrong or not at all. Preprocessing does not help blurred text. It made 2 image(s) worse than the baseline (`en-blur`, `uk-rot3`), so its net gain (3 fields) is the shadow images (`en-shadow`, `uk-shadow`) minus those losses.
- **In this run every wrong value was flagged (5 of 5), the type included.** That is a count from 16 images, not a guarantee. The design rule is that nothing read from a scan counts as checked until the person edits it or presses "Mark as checked".
- **A wrong value can still look plausible.** On the blurred English image the date was read as a date that exists but is wrong. The flag is the only protection; there is no way for the app to know.

## Known limits of this measurement

- The Ukrainian letter is measured on date and subject only. The FEMA pack's classification keywords are English, so the app suggests `proof_of_occupancy` for a Ukrainian decision letter even on a perfect image. That is a limit of the app, not of the scan.
- The text is drawn in one clean sans-serif font. Real print, fax and handwriting are harder.
- Dates are written as "February 24, 2026" and "24 лютого 2026", the forms the date reader supports.
- OCR times are for headless Chrome on one desktop Mac under load, not a phone.
- Preprocessing is applied to photos from the tray only. Scanned PDF pages are not thresholded, and were not measured here.
- The preprocessing setting (the usual Bradley values, 1/8 window and 15%) was not tuned beyond one measurement, but it was kept because of these 16 images. On other images it could be neutral or worse.
- The 100-letter threshold for the incomplete note will also fire on a real page that simply has little text (a receipt, a small card). The note says "may".
- Results can change if the OCR models, the date reader or the classifier change. To refresh the last column group:

```
npm run build
SMOKE_RUNS=6 node scripts/browser-smoke.mjs
node scripts/write-validation-doc.mjs
```

## Still not verified

- A real phone camera, real lighting, real paper.
- Native Ukrainian readers checking the Ukrainian text and OCR.
- Real users, and whether "Needs your eye" gets them to check.
