# Sample documents

Everything here is real public material (a public document, a public-domain photograph) or a clearly labelled copy of one. The invented sample story and the invented validation letters live in the code (`src/sample/`, `scripts/validation-letters.mjs`), not in this folder.

## Real public documents

| File | What it is | Source | Licence |
|---|---|---|---|
| `fema_8_tips_appealing_decision.pdf` | FEMA fact sheet "8 Tips for Appealing FEMA's Decision", released Jul 23, 2024 (printed from the web page) | https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision (print view `https://www.fema.gov/print/pdf/node/680692`) | US federal agency publication; works of the US government are not subject to copyright in the US (17 U.S.C. 105). Check the live page for any third-party content. |
| `fema_ia_decision_appeal_scenario.pdf` | FEMA scenario "How to Appeal a Decision from FEMA" (the story of a fictional person, Malva) | https://fema.gov/sites/default/files/documents/fema_ia_decision_appeal_scenario.pdf | US federal agency publication; works of the US government are not subject to copyright in the US (17 U.S.C. 105). Check the live page for any third-party content. |
| `commons_bright_lights_ceiling.jpg` | Photograph "! Bright Lights Ceiling !" (1280 x 720, 187,554 bytes). Used to test EXIF date reading and metadata stripping. EXIF `DateTimeOriginal` is 2024:09:20 13:08:22, orientation 1. It has no GPS data. | https://commons.wikimedia.org/wiki/File:!_Bright_Lights_Ceiling_!.jpg, author Wikimedia Commons user Accusedtoppat ("Own work"), original file downloaded unmodified. SHA-1 `2839dc0b1831d1d4e80ef56adaeefa81b4205009` matches the Commons record. | CC0 1.0 Universal (public domain dedication), https://creativecommons.org/publicdomain/zero/1.0/ |

The FEMA documents are not official copies for any purpose. Evidence Ghost does not decide eligibility.

## Added in Task 09 (fetched 2026-12-01 with curl from the official sites)
These are used only to measure scan reading (`docs/VALIDATION.md`, "Real public documents"). Each is a public page or form from the issuing body. The terms of use were not read in full for every site; none of this is redistributed as an official copy, and the files are kept here for testing only. If a site's terms do not allow that, remove the file.

| File | What it is | Source (exact URL) | Date fetched | Terms note |
|---|---|---|---|---|
| `fema_how_to_appeal_631239.pdf` | FEMA page "How to Appeal FEMA's Decision", release date Jan 7, 2022 (FEMA's own print-to-PDF view) | https://www.fema.gov/print/pdf/node/631239 | 2026-12-01 | US federal agency publication, not subject to copyright in the US (17 U.S.C. 105). Third-party content on the live page was not checked. |
| `fema_print_decision_letter_source_696902.pdf` | FEMA page "How to Appeal a FEMA Decision", release date Jun 20, 2025 (print view; the page the FEMA pack cites for the decision letter rule) | https://www.fema.gov/print/pdf/node/696902 | 2026-12-01 | Same as above. |
| `fema_six_tips_appealing_684801.pdf` | FEMA fact sheet "Six Tips for Appealing FEMA's Decision", release date Sep 17, 2024 (print view) | https://www.fema.gov/print/pdf/node/684801 | 2026-12-01 | Same as above. |
| `rd4u_claim_form_a3_1_en.pdf` | Register of Damage for Ukraine, "Claim Form and Rules", category A3.1, English (RD4U-Board(2024)08-Rev1-EN) | link on https://rd4u.coe.int/en/documents ("Claim Form A3.1 Damage or Destruction of Residential Immovable Property"), file under `/documents/358068/424321/` | 2026-12-01 | Council of Europe public document. No licence statement was read; kept for testing only. |
| `rd4u_claim_form_a3_1_uk.pdf` | The same form in Ukrainian, a translation (RD4U-Board(2024)08-Rev1-UA); it says "official text in English and French" | link on https://rd4u.coe.int/uk/documents, file under `/documents/358068/424503/` | 2026-12-01 | Same as above. |
| `rd4u_a3_1_faq_page_uk_printed.pdf` | The Ukrainian FAQ page for category A3.1, printed to PDF by headless Chrome (2 pages) | https://rd4u.coe.int/uk/a3.1-damage-or-destruction-of-residential-immovable-property | 2026-12-01 | Public web page of the Register. Same note. |

Checked, not downloaded: the FEMA fact-sheet HTML pages return HTTP 403 to some clients; the `print/pdf` views above downloaded normally with curl. The RD4U `ua` address returned 404; the `uk` address is the working Ukrainian one. Nothing was replaced or invented where a download failed (none failed).

Sizes: 32 KB, 32 KB, 34 KB, 150 KB, 226 KB, 281 KB.

## Derived copies

These are made by `scripts/make-capture-fixtures.mjs` from `fema_8_tips_appealing_decision.pdf`. They are rasterized copies of page 1 of that real FEMA document, not new documents. They live in `src/capture/__tests__/fixtures/`.

| File | What it is |
|---|---|
| `fema_8_tips_page1.png` | Page 1 of the FEMA fact sheet rendered to an image with pdf.js. |
| `fema_8_tips_page1_scanned.pdf` | The same page as an image-only PDF with no text layer, standing in for a scanned PDF. |

## Test input that is not a document

`src/capture/__tests__/exif.test.ts` builds a few tiny byte strings by hand to exercise the EXIF parser (big-endian input, orientation values, a GPS pointer, truncated data). They are labelled "parser test input, not a photo" in the test. `files.test.ts` uses header bytes only (PNG, WebP, HEIC signatures) for the same reason.
