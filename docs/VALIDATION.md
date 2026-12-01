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

Measured during Task 08 at commit `8bb60236b935` (PR #8), clean working tree. Google Chrome (headless), as installed on the test Mac. Raw rows: `docs/validation-data/task08-final.json`. This file was last written at `beb07fefcd21` ("data(validation): real-document results remeasured on the fixed variants (Codex P2, PR #10)").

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

## Real public documents (Task 09)

The invented letters above are easy: one font, one layout. This section uses 18 pages of 8 real public documents (FEMA fact sheets and pages, the FEMA training scenario, the Register of Damage A3.1 claim form in English and in Ukrainian, and the Register's Ukrainian FAQ page printed to PDF; sources in `docs/samples/README.md`). Each page was rasterized at 150 and 200 DPI and made into 11 phone-like variants by code (rotation 2 and 5 degrees, perspective skew, blur, uneven shadow, low light plus noise, JPEG quality 40, downscale to 1280 px, and one combined "bad phone photo"), 198 images in all. Every image went through the app's own scan path in headless Chrome (smoke run 8: `SMOKE_RUNS=8 node scripts/browser-smoke.mjs`).

**These are synthetic degradations of real pages, on a desktop, not photos from a phone.** The expected values are in `docs/validation-data/real-docs-truth.json`, written by reading each page. Most real pages have **no** document date and **no** subject (fact sheets carry release dates, which the app ignores on purpose), so for them the right answer is "not read", and any value the app reads there is a wrong value. The document type is scored only for the FEMA pages (the RD4U pages are not FEMA case documents). Raw rows: `docs/validation-data/real-docs-baseline.json` and `real-docs-final.json`.

Buckets, per field: **right** (the read value equals the truth; for a truth of "none" nothing was read), **wrong, flagged** (a wrong value that carries "Needs your eye"), **wrong, unflagged** (a wrong value with no flag: the worst case), **not read** (the truth has a value and nothing was read).

### Totals

"Start" is the app at the start of Task 09, measured on the faulty variants (see the correction under "What these real pages show"). "Shipped" is the Task 11 build on the remade variants. The two columns differ in the images as well as the app.

| | App at the start of Task 09 (faulty variants) | App as shipped (Task 11 build, remade variants) |
|---|---|---|
| Images run | 198 | 198 |
| Fields scored | 506 | 506 |
| Right | 446 (88%) | 457 (90%) |
| Wrong, flagged "Needs your eye" | 55 | 46 |
| **Wrong, not flagged (worst case)** | **0** | **0** |
| Not read | 5 | 3 |
| Images with no result (the app failed) | 0 | 0 |
| Images that showed the "may be incomplete" note | 0 | 0 |
| Images that showed the low-quality note | 90 | 55 |

### By field

| Field | Start: right | Start: wrong flagged | Start: wrong unflagged | Start: not read | Shipped: right | Shipped: wrong flagged | Shipped: wrong unflagged | Shipped: not read |
|---|---|---|---|---|---|---|---|---|
| type | 72 of 110 | 38 | 0 | 0 | 80 of 110 | 30 | 0 | 0 |
| date | 181 of 198 | 17 | 0 | 0 | 182 of 198 | 16 | 0 | 0 |
| subject | 193 of 198 | 0 | 0 | 5 | 195 of 198 | 0 | 0 | 3 |

### By degradation

| Variant | Start: right | Shipped: right |
|---|---|---|
| clean150 | 42 of 46 (91%) | 42 of 46 (91%) |
| clean200 | 42 of 46 (91%) | 42 of 46 (91%) |
| rot2 | 41 of 46 (89%) | 42 of 46 (91%) |
| rot5 | 40 of 46 (87%) | 42 of 46 (91%) |
| skew | 42 of 46 (91%) | 42 of 46 (91%) |
| blur | 40 of 46 (87%) | 40 of 46 (87%) |
| shadow | 44 of 46 (96%) | 43 of 46 (93%) |
| lowlight | 35 of 46 (76%) | 42 of 46 (91%) |
| jpeg40 | 43 of 46 (93%) | 43 of 46 (93%) |
| down1280 | 42 of 46 (91%) | 42 of 46 (91%) |
| combined | 35 of 46 (76%) | 37 of 46 (80%) |

### By page

| Page | Start: right | Shipped: right | Wrong on the clean text layer already? |
|---|---|---|---|
| fema_8_tips_appealing_decision-p1 | 31 of 33 | 31 of 33 | no |
| fema_8_tips_appealing_decision-p2 | 23 of 33 | 22 of 33 | yes |
| fema_8_tips_appealing_decision-p3 | 31 of 33 | 32 of 33 | no |
| fema_how_to_appeal_631239-p1 | 31 of 33 | 32 of 33 | no |
| fema_how_to_appeal_631239-p2 | 28 of 33 | 31 of 33 | no |
| fema_ia_decision_appeal_scenario-p1 | 18 of 33 | 19 of 33 | no |
| fema_print_decision_letter_source_696902-p1 | 31 of 33 | 33 of 33 | no |
| fema_print_decision_letter_source_696902-p2 | 31 of 33 | 32 of 33 | no |
| fema_six_tips_appealing_684801-p1 | 31 of 33 | 33 of 33 | no |
| fema_six_tips_appealing_684801-p2 | 31 of 33 | 32 of 33 | no |
| rd4u_claim_form_a3_1_en-p1 | 22 of 22 | 22 of 22 | no |
| rd4u_claim_form_a3_1_en-p3 | 21 of 22 | 21 of 22 | yes |
| rd4u_claim_form_a3_1_en-p5 | 19 of 22 | 21 of 22 | yes |
| rd4u_claim_form_a3_1_uk-p1 | 22 of 22 | 22 of 22 | no |
| rd4u_claim_form_a3_1_uk-p3 | 16 of 22 | 14 of 22 | yes |
| rd4u_claim_form_a3_1_uk-p5 | 16 of 22 | 16 of 22 | yes |
| rd4u_a3_1_faq_page_uk_printed-p1 | 22 of 22 | 22 of 22 | no |
| rd4u_a3_1_faq_page_uk_printed-p2 | 22 of 22 | 22 of 22 | no |

### Wrong without a flag

None in this run: 46 wrong values were read and every one carried "Needs your eye". That is by construction, not a measurement of the reader: since Task 08 the app flags every value read from a scan, so a wrong value cannot be unflagged unless the person marks it as checked, which the harness never does. What this count cannot tell you is whether a person who sees "Needs your eye" on every field still looks at each one.

### Ideas tried

Each idea was run on a subset (4 pages x 9 variants = 36 images, 90 fields scored) and compared with the unchanged app on the same images. A difference of one or two fields on a subset this small is within the noise of OCR, so only a large or consistent gain was taken to the full set. Kept means it is in the shipped app.

| Idea | Setting | Right of 90 | Wrong flagged | Wrong unflagged | Images better / worse | Decision | Why |
|---|---|---|---|---|---|---|---|
| Unchanged app (control) | `preprocess on` | 70 | 15 | 0 | 0 / 0 | reference | The app as it was at the start of Task 09 (Task 08 thresholding). |
| No thresholding | `preprocess off` | 72 | 13 | 0 | 3 / 1 | reference for the full set | The plain image, used as the floor every idea had to beat. |
| Enlarge small images | `minSide 2200` | 71 | 14 | 0 | 2 / 1 | taken to the full set, then dropped | +1 field on the subset. See the full-set row. |
| Straighten a tilted page (deskew) | `deskew on` | 71 | 14 | 0 | 1 / 0 | taken to the full set, KEPT | +1 field on the subset with no image worse; on the full set it was the best setting and made no image worse. |
| Second pass when confidence is low, keep the better | `secondPass on` | 72 | 13 | 0 | 2 / 0 | dropped | +2 on the subset, but with deskew and the page-segmentation mode it lost 11 fields on the full set (435 vs 446). It also reads the page twice. |
| Read both languages at once | `lang eng+ukr` | 69 | 16 | 0 | 0 / 1 | dropped | -1 field: on a tilted English page it read the name Malva as a Ukrainian word. |
| Page segmentation: one block of text | `psm 6` | 70 | 15 | 0 | 0 / 0 | dropped | No change on any image. |
| Page segmentation: one column of text | `psm 4` | 77 | 8 | 0 | 6 / 0 | taken to the full set, then dropped | +7 on the subset. On the full set +2 over the start, but it made 8 images worse and lost 3 fields on the invented letters (28 to 25). |
| Deskew plus second pass | `deskew on, secondPass on` | 73 | 12 | 0 | 3 / 0 | dropped | +3 on the subset; the second pass was dropped on the full set (above). |
| Deskew plus second pass plus enlarge | `deskew on, secondPass on, minSide 2200` | 73 | 12 | 0 | 3 / 0 | dropped | +3 on the subset, the same as without enlarging. |
| Column mode plus second pass | `psm 4, secondPass on` | 74 | 11 | 0 | 7 / 4 | dropped | +4 on the subset but 4 images worse. |

Full set (all 198 images):

| Setting | Right | Wrong flagged | Wrong unflagged | Not read | Images better / worse than the start | Decision |
|---|---|---|---|---|---|---|
| `preprocess on (the start of Task 09)` | 446 of 506 (88%) | 55 | 0 | 5 | 0 / 0 | start |
| `preprocess off` | 443 of 506 (88%) | 58 | 0 | 5 | 7 / 10 | floor: everything kept had to beat this |
| `preprocess on, deskew on` | 449 of 506 (89%) | 52 | 0 | 5 | 3 / 0 | KEPT (Task 09 build; measured on the faulty variants, see the correction below) |
| `preprocess on, deskew on, variants remade from a fresh render (Task 11 build 676fc7b)` | 457 of 506 (90%) | 46 | 0 | 3 | 14 / 3 | SHIPPED: the current measurement |
| `preprocess on, minSide 2200` | 449 of 506 (89%) | 52 | 0 | 5 | 7 / 4 | dropped (same total as deskew, but 4 images worse than the start; deskew had none; the two together were not run on the full set) |
| `preprocess on, psm 4` | 448 of 506 (89%) | 53 | 0 | 5 | 11 / 8 | dropped (8 images worse, letters 28 to 25) |
| `preprocess on, psm 4, deskew on` | 448 of 506 (89%) | 53 | 0 | 5 | 7 / 6 | dropped (below deskew alone, 6 images worse than the start) |
| `preprocess on, psm 4, deskew on, secondPass on` | 435 of 506 (86%) | 66 | 0 | 5 | 11 / 23 | dropped (below the start) |

**Task 09 letters line:** the 16 invented-letter images from Task 08, re-run on the final Task 09 build in the release gate: 29 of 42 fields right (Task 08: 28 of 42). Raw rows: `docs/validation-data/task09-letters.json`.

### What these real pages show

- **Correction (Task 11, after an automated review of PR #10).** In Task 09 every variant of a page at the same DPI was cut from one cached render, and blur, noise and shadow change the image they are given. So the shadow, low-light, JPEG-40 and combined images also carried damage from the variants made before them. `scripts/make-real-doc-images.mjs` now makes each variant from a fresh copy, and a test checks it. The images were remade and run 8 was run again: **457 of 506 right**, against 449 on the faulty images. That rerun used the Task 11 build (`676fc7b`), so it also includes the Task 10 changes (a hard photo is read twice, and disagreeing dates leave the date empty). The two causes are not separated. The clean, rotated, skewed, blurred and downscaled images (126) and the JPEG-40 images scored exactly as before; the changes are all in shadow (44 to 43 of 46), low light (35 to 42) and combined (35 to 37). Everything else in this section measured before the fix (the start column, the no-thresholding floor and every idea tried) used the faulty images and was **not** run again, so the start-to-shipped difference mixes the fix with the settings.
- **Thresholding and straightening help a little; nothing helped a lot.** On the faulty images: 449 of 506 with straightening, 446 at the start of Task 09 and 443 with no thresholding. The gain was 3 images, all tilted pages where a date was no longer misread, and no image got worse. On the invented letters the same setting gave 29 of 42 (Task 08: 28).
- **The clean pages decide most of the result.** The two clean renders of every page scored 84 of 92 with every setting tried. The 8 misses are not scan errors: on the clean text layer the app already types the 8 Tips page 2 as proof of ownership, and reads 24 February 2022 (the invasion date in the text of the RD4U form) as the document's date. Better scanning cannot fix a classifier that is wrong on perfect text.
- **The worst variant is the combined bad photo** (37 of 46 shipped), then blur (40 of 46). Every blurred, low-light and combined image showed the low-quality note; 1 of 18 JPEG-40 images and no shadowed image did. (On the faulty images every shadowed and JPEG-40 image showed it too, because they had inherited the blur.) No image showed the may-be-incomplete note: real pages are dense, and even bad reads returned over 100 letters.
- **A wrong value is never unflagged here, by design.** Since Task 08 every value read from a scan carries "Needs your eye" until the person marks it, so this harness, which never marks anything, cannot produce an unflagged wrong value. The real question, whether people still check when every field is flagged, is not measured.
- **The type is still the weakest field** (80 of 110 right shipped; 72 on the faulty images, at the start and with straightening). Degraded FEMA fact sheets are often typed as proof of occupancy, because the words "utility bills" and "lease" appear in their text. On the faulty images the column page-segmentation mode raised the type to 78 of 110 but cost dates (177 of 198 against 184) and made 8 images worse, so it was not kept. Dates shipped: 182 of 198 right (184 on the faulty images).
- **How each column was measured.** The start column and every idea tried come from one experiment build (commit fd24c91) in which each setting was switched on through a temporary test hook, on the faulty images. The shipped column is run 8 on the remade images with the Task 11 build (`676fc7b`), which sets thresholding and straightening as defaults and has no hook. The invented letters were re-run on the Task 09 build in its release gate (see the Task 09 letters line below).
- **OCR time was not compared.** Runs were made four at a time on one loaded desktop, so the times in the raw rows say nothing about a phone or about one setting against another.

## Still not verified

- A real phone camera, real lighting, real paper. The real-document numbers above are synthetic damage applied to real pages; `docs/MANUAL_TEST.md` has the real-phone checklist (tests R1 to R8), and its table is empty.
- Native Ukrainian readers checking the Ukrainian text and OCR.
- Real users, and whether "Needs your eye" gets them to check.
