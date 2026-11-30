# Task 05: fixes from the independent reviews (Nov 29)

Hard rules: never loosen or delete an existing test, guard or smoke check; no push, no deploy, no scripts outside this repo; no new dependencies; report real counts only; commit locally in small commits on the current branch. Write command output to .ocr-cache/ files and read them. If something cannot be done, say so instead of faking it.

Why: five reviewers (ChatGPT, Gemini, Grok, Perplexity, Codex) agreed on these gaps. Fix the ones code can fix, and be honest about the rest.

## Spec 1: required vs recommended vs conditional evidence (reviewer attack #1)
- Add optional `necessity` to `RulePackRule`: `"required"` (default when absent, so old packs and tests still pass), `"recommended"`, `"conditional"` (with an optional localized `appliesWhen` string).
- Engine: a missing `recommended` or `conditional` item NEVER makes the status not-ready and never counts as a gap that blocks readiness. It appears in the report in its own section: "Helpful, not required" / "Check whether this applies to you", EN and UK.
- Update `src/schemas` for rule packs. Review both packs against their cited public sources and set necessity honestly (for RD4U A3.1, supporting damage evidence and valuations are examples, not mandatory; the registration-attempt rule is conditional). Cite the source for each change in the commit message.
- Tests: a property test (fast-check) that adding or removing recommended/conditional evidence never changes the required-status; report and print tests for the new sections; forbidden-wording test passes for new strings.

## Spec 2: trust metadata (reviewer attack #3 and Grok)
- Add optional `lastVerified` (ISO date) per rule and pack, plus pack-level `notChecked` (localized list of what this pack does NOT check). Show sourceUrl and lastVerified per rule in the report, and the "What this pack does not check" list in the report and in print. Fill in values only from what the packs already cite; use today's date only where the source was actually re-read in this task, otherwise leave absent (absent shows nothing, never a fake date).

## Spec 3: unresolved OCR is never "confirmed"
- Check how `unverified` flows into the report. A date or subject marked unverified must display as "needs your eye" next to the item in the report and appeal sheet, and must never be summarised as confirmed. Add or strengthen tests. If this is already true, add the test that proves it and say so.

## Spec 4: validation harness with real numbers (reviewer attack #2)
- Generate at least 12 synthetic degraded images from the invented sample letters with `@napi-rs/canvas` (rotate 3 and 8 degrees, blur, low contrast, noise, shadow gradient, Ukrainian text). Run them through the app's own OCR path in a new smoke run 6, and write `docs/VALIDATION.md` with a table: image, degradation, fields read right, fields wrong, flagged "needs your eye". Include failures. State plainly: synthetic images, desktop headless Chrome, not real phones, not real claimant documents. Include the commit SHA.
- README: link docs/VALIDATION.md and keep the "Not verified" list (real phone, native Ukrainian, real users).

## Done when
`npx tsc --noEmit`, `npx vitest run`, `npm run build`, `node scripts/browser-smoke.mjs` all pass, output saved to .ocr-cache/final-verify-05.txt. Report: counts, which specs are done, what you could not do.
