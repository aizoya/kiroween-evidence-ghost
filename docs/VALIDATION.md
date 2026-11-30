# Validation: reading degraded scans

This file reports what happened when the app read **synthetic, degraded images** of invented letters. It is a measurement of one narrow thing, with the failures left in.

## What this is, and is not

- **Synthetic images.** Each image is drawn by `scripts/make-validation-images.mjs` from two invented letters in `scripts/validation-letters.mjs` ("Sample Applicant", no real person, no real case), then degraded by code: rotation, blur, low contrast, noise, a shadow, low resolution. Fixed random seed.
- **Desktop headless Chrome on one Mac,** driven by `SMOKE_RUNS=6 node scripts/browser-smoke.mjs`. Each image goes through the app's own path: choose the file, "Read text from pages" (tesseract.js with the small, fast models in `public/tessdata`), "Use this text", then the type, date and subject the app proposes are read from the screen.
- **Not real phones, not real cameras, not real claimant documents.** A phone photo has glare, folds, fingers, perspective and compression that these images do not. Real documents have stamps, tables, handwriting and small print that these letters do not. These numbers say nothing about how the app does on those.
- **Two letters, 16 images.** That is a probe, not a sample. Do not turn the counts below into a percentage you quote elsewhere.

## How to read the table

- **Fields:** the document type, the date and the subject (the Ukrainian letter is measured on date and subject only, see the limits below).
- **Right** means the field equals what a person reads in the letter. **Wrong** means it differs, either **not read** (left empty, so the person has to fill it in) or **read as** a different value.
- **Flagged "needs your eye"** means the app marked the date or subject "unverified" because the scan's mean confidence was under 70. In the report that mark shows as "Needs your eye". The type is never flagged.

## Results

Measured at commit `9412fdbe3709` ("docs(validation): doc writer shows the low-quality note column and states what it measured"), clean working tree. Google Chrome (headless), as installed on the test Mac.

| Image | Degradation | Fields read right | Fields wrong | Flagged "needs your eye" | Low-quality note shown | OCR time |
|---|---|---|---|---|---|---|
| en-clean | none (baseline) | type, date, subject | none | none | no | 1421 ms |
| en-rot3 | rotated 3 degrees | type, date, subject | none | none | no | 1218 ms |
| en-rot8 | rotated 8 degrees | type, date, subject | none | none | no | 1219 ms |
| en-blur | blur (box, radius 3, three passes) | date | type: read as "proof_of_occupancy"; subject: not read | date | yes | 1238 ms |
| en-blur-heavy | heavy blur (radius 6) | none | type: read as "proof_of_occupancy"; date: not read; subject: not read | date | yes | 1619 ms |
| en-lowcontrast | low contrast (grey ink #b0b0b0 on #e6e6e6) | type, date, subject | none | none | no | 1419 ms |
| en-noise | noise (grain plus 4% speckle) | type, date | subject: not read | date | yes | 2022 ms |
| en-shadow | shadow gradient across the page | none | type: read as "proof_of_occupancy"; date: not read; subject: not read | none | no | 812 ms |
| en-small | low resolution (45% size) | type, date, subject | none | none | no | 811 ms |
| en-combo | rotated 3 degrees + blur + noise + shadow | none | type: read as "proof_of_occupancy"; date: not read; subject: not read | date | yes | 1821 ms |
| uk-clean | none (baseline) | date, subject | none | none | no | 1416 ms |
| uk-rot3 | rotated 3 degrees | date, subject | none | none | no | 1415 ms |
| uk-blur | blur (box, radius 3, three passes) | none | date: not read; subject: not read | date | yes | 1826 ms |
| uk-noise | noise (grain plus 4% speckle) | date | subject: not read | date | yes | 2226 ms |
| uk-lowcontrast | low contrast (grey ink #b0b0b0 on #e6e6e6) | date, subject | none | none | no | 1620 ms |
| uk-shadow | shadow gradient across the page | none | date: not read; subject: not read | none | no | 812 ms |

## Totals

- 16 images, 42 fields checked: **25 right**, **17 wrong** (13 not read, 4 read as something else).
- 8 of 16 images had at least one wrong field.
- Of the 17 wrong fields, **3 were flagged** "needs your eye" and **14 were not flagged**. Of the 4 fields read as a wrong value, 4 were not flagged.
- 8 image(s) had a wrong field with no flag: `en-blur`, `en-blur-heavy`, `en-noise`, `en-shadow`, `en-combo`, `uk-blur`, `uk-noise`, `uk-shadow`.
- 3 field(s) were read right and flagged anyway (the flag is cautious, not exact).

## What the failures show

- **A shadow makes the scan lose whole lines, and the app does not say so.** In the shadow image(s) the OCR returned only the lines in the lit part of the page, with high confidence, so nothing was flagged and the date and subject came back empty. An empty field is easy to see, but nothing tells the person that text is missing from the scan. Rows: `en-shadow`, `uk-shadow`.
- **Blur and noise garble the text, and then the low-quality warning appears.** The note "Low scan quality: check the date and subject." was shown on 6 of 16 images (`en-blur`, `en-blur-heavy`, `en-noise`, `en-combo`, `uk-blur`, `uk-noise`), and any date that was read carried the "unverified" mark. A field that was **not read** has nothing to mark, so only the note warns about it. The note was not shown on any image where every field came out right.
- **When the type is wrong, nothing flags it.** On badly read English letters the app proposed `proof_of_occupancy` instead of `decision_letter`. The type is a dropdown the person confirms; it has no "unverified" mark.
- **Mild rotation, low contrast and low resolution were read right** on this font and size. That is a statement about these images only.

## Known limits of this measurement

- The Ukrainian letter is measured on date and subject only. The FEMA pack's classification keywords are English, so the app suggests `proof_of_occupancy` for a Ukrainian decision letter even on a perfect image. That is a limit of the app, not of the scan.
- The text is drawn in one clean sans-serif font. Real print, fax and handwriting are harder.
- Dates are written as "February 24, 2026" and "24 лютого 2026", the forms the date reader supports.
- OCR times are for headless Chrome on one desktop Mac, not a phone.
- Results can change if the OCR models, the date reader or the classifier change. Run it again to refresh this file:

```
npm run build
SMOKE_RUNS=6 node scripts/browser-smoke.mjs
node scripts/write-validation-doc.mjs
```

## Still not verified

- A real phone camera, real lighting, real paper.
- Native Ukrainian readers checking the Ukrainian text and OCR.
- Real users, and whether the "Needs your eye" wording gets them to check.
