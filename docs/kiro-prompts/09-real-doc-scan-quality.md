# Task 09: measure and improve scan reading on REAL public documents

Why: Task 08 measured scan reading only on two invented letters (28 of 42 fields right). Judges and buyers will try real documents. We need honest numbers on real public pages, and real improvements where we can get them. Time-box: about 2.5 hours. Branch `claude/09-real-docs` from `origin/main`. Do not push, merge or deploy. Do not touch rule packs or forbidden wording.

## A. Real public test set
1. Use the real public PDFs already in `docs/samples/`. Add at most 6 more real PUBLIC documents (FEMA fact sheets or print-to-PDF pages, the RD4U A3.1 claim form in English and in Ukrainian from https://rd4u.coe.int/en/documents, one public Ukrainian-language page). Download with curl from the official site only. Record URL, date fetched and any licence/terms note in `docs/samples/README.md`. If a site blocks the download, say so and skip it; never invent a replacement.
2. Ground truth: for each page, write the expected type, date and subject into a JSON file a human can check (`docs/validation-data/real-docs-truth.json`), taken from the PDF text layer. Mark any field the page does not really contain as "none" (a correct result is then "not read", not a guess).

## B. Phone-like degradations (deterministic, seeded)
Rasterize each page (150 and 200 DPI) and make variants: slight rotation (2 and 5 degrees), perspective skew, blur, uneven shadow, low light plus noise, JPEG quality 40, downscale to 1280 px wide, and one combined "bad phone photo". Run every variant through the real app scan path in headless Chrome with the existing harness (same code the user runs). Extend `scripts/` and `scripts/write-validation-doc.mjs`; keep Task 05 and Task 08 results.

## C. Measure, then improve only what the numbers support
Report per field (type, date, subject): right, wrong with a flag, wrong without a flag (the worst case), not read. Ideas, keep only if the numbers improve and clean images do not get worse: deskew, upscale small images before OCR, a second OCR pass with a different preprocessing when confidence is low and keeping the better result, choosing eng, ukr or eng+ukr from the page script, page segmentation mode. Record every idea tried, including the ones dropped.

## D. Honesty and docs
- `docs/VALIDATION.md` gets a new "Real public documents" section with the table, the wrong-without-flag count, and what did not work. No claim beyond what ran.
- Update README "Known limits" and `docs/KIRO_USE.md` (Task 09 entry; state Claude wrote this prompt and reviewed).
- Add to `docs/MANUAL_TEST.md` a short real-phone checklist (print a real public FEMA page, photograph it, drop the photo in the app; record type/date/subject and the flags) with a table to fill in.
- Run tsc, vitest `--maxWorkers=4`, build and `npm run smoke:browser`. Do not loosen or delete any existing check. Commit in small commits. Final report: what ran, what failed, what is unverified.
