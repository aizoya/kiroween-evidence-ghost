# Task 08: make scan reading trustworthy (no hiding of failures)

Branch: create `claude/08-scan-trust` from `main` (`git checkout main && git pull` is NOT needed; main is local bd914e3 or later, check `git log --oneline -1`). Supervised mode. No push, no deploy. Commit on the branch at the end.

Goal: the validation table in `docs/VALIDATION.md` shows two honest weaknesses: (1) shadowed scans lose whole lines with no warning, (2) wrong values (especially a wrong document type) carry no flag. Fix the product, then re-measure. Do not tune the harness or loosen any check to make numbers look better.

## A. Never silently wrong (highest priority)
1. Every field that came from OCR (type, date, subject) shows "Needs your eye" until the person edits or confirms it. This includes the document type, which today is never flagged. Text-layer PDFs and typed .txt files are unchanged.
2. Add a "scan may be incomplete" signal: when OCR returns very little text for the page (choose a threshold from the 16 validation images, e.g. fewer than N characters or fewer than M lines for a full letter), show a visible note in English and Ukrainian: the scan may have missed part of the page; retake in even light. Cover `en-shadow` and `uk-shadow`. Add the strings to `src/ui/i18n/en.ts` and `uk.ts`, with the forbidden-wording test passing.
3. Tests for every new branch (unit + a UI test), including a regression test that a high-confidence shadowed result with little text produces the note.

## B. Better reading before OCR (only keep what measurably helps)
In `src/capture/browserRaster.ts` (and the pure helpers beside it) add preprocessing before OCR: grayscale, then local contrast normalization or adaptive threshold (Bradley/Sauvola style) so a shadow gradient does not wipe out text. Write the pure pixel function so it can be unit tested with synthetic arrays.
Run the validation harness (`scripts/make-validation-images.mjs`, `scripts/write-validation-doc.mjs`, see `docs/VALIDATION.md` for how it was run) before and after. Keep the preprocessing only if total right fields go up and no clean image gets worse. If it does not help, remove it and say so in the doc.

## C. Wording bug
The report banner shows "Example rules, not official." twice in a row (bold label, then the same sentence at the start of the body). Show it once. Fix English and Ukrainian, and the print version, and update the tests that assert on it.

## D. Re-measure and write it down honestly
- Regenerate `docs/VALIDATION.md` with the new numbers, keep the failures in, and update the README line that quotes 16 images / 17 of 42.
- Update `docs/KIRO_USE.md` ("Review rounds and Task 05, 05b, 06" section) with a short Task 08 entry. Hooks wording stays as is (defined, run by hand, not seen firing on their own).
- Run: `npx tsc --noEmit`, `npx vitest run --maxWorkers=4`, `npm run build`, `npm run smoke:browser`. Report exact counts. Update README/landing counts only to numbers you actually saw.
- Report: what changed, before/after table totals, anything that still fails, `git log --oneline -5`, `git status --short`.
