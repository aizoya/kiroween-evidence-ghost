# Sample documents

Everything here is real public material (a public document, a public-domain photograph) or a clearly labelled copy of one. The invented sample story and the invented validation letters live in the code (`src/sample/`, `scripts/validation-letters.mjs`), not in this folder.

## Real public documents

| File | What it is | Source | Licence |
|---|---|---|---|
| `fema_8_tips_appealing_decision.pdf` | FEMA fact sheet "8 Tips for Appealing FEMA's Decision", released Jul 23, 2024 (printed from the web page) | https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision (print view `https://www.fema.gov/print/pdf/node/680692`) | US federal agency publication; works of the US government are not subject to copyright in the US (17 U.S.C. 105). Check the live page for any third-party content. |
| `fema_ia_decision_appeal_scenario.pdf` | FEMA scenario "How to Appeal a Decision from FEMA" (the story of a fictional person, Malva) | https://fema.gov/sites/default/files/documents/fema_ia_decision_appeal_scenario.pdf | US federal agency publication; works of the US government are not subject to copyright in the US (17 U.S.C. 105). Check the live page for any third-party content. |
| `commons_bright_lights_ceiling.jpg` | Photograph "! Bright Lights Ceiling !" (1280 x 720, 187,554 bytes). Used to test EXIF date reading and metadata stripping. EXIF `DateTimeOriginal` is 2024:09:20 13:08:22, orientation 1. It has no GPS data. | https://commons.wikimedia.org/wiki/File:!_Bright_Lights_Ceiling_!.jpg, author Wikimedia Commons user Accusedtoppat ("Own work"), original file downloaded unmodified. SHA-1 `2839dc0b1831d1d4e80ef56adaeefa81b4205009` matches the Commons record. | CC0 1.0 Universal (public domain dedication), https://creativecommons.org/publicdomain/zero/1.0/ |

The FEMA documents are not official copies for any purpose. Evidence Ghost does not decide eligibility.

## Derived copies

These are made by `scripts/make-capture-fixtures.mjs` from `fema_8_tips_appealing_decision.pdf`. They are rasterized copies of page 1 of that real FEMA document, not new documents. They live in `src/capture/__tests__/fixtures/`.

| File | What it is |
|---|---|
| `fema_8_tips_page1.png` | Page 1 of the FEMA fact sheet rendered to an image with pdf.js. |
| `fema_8_tips_page1_scanned.pdf` | The same page as an image-only PDF with no text layer, standing in for a scanned PDF. |

## Test input that is not a document

`src/capture/__tests__/exif.test.ts` builds a few tiny byte strings by hand to exercise the EXIF parser (big-endian input, orientation values, a GPS pointer, truncated data). They are labelled "parser test input, not a photo" in the test. `files.test.ts` uses header bytes only (PNG, WebP, HEIC signatures) for the same reason.
