# Task 04: offline install, accessibility pass, one-story demo, honest Kiro disclosure

Read first: README.md, docs/MANUAL_TEST.md, docs/KIRO_USE.md, .kiro/specs/*, src/ui/__tests__/strings.test.ts, src/ui/__tests__/contrast.test.ts, scripts/browser-smoke.mjs.
Work in the existing repo and branch. No new repo, no framework change, no new runtime dependency unless unavoidable (say why).

## Hard rules (unchanged)
- Never loosen, skip or exempt a failing guard (wording, contrast, time zone, 44px controls). Fix the product.
- Rule packs stay "Example rules, not official." No eligibility or legal advice wording.
- Do not push, deploy, or run scripts outside the repo. Normal file edits only.
- Do not claim anything you did not run. Report real counts.

## Spec 1: installable and offline after first load (honest)
- Add a hand-written service worker (no plugin) that caches the built app shell, the tessdata and tesseract assets, and the PDF worker, after first successful load. Versioned cache name; old caches removed on activate.
- Add a web app manifest (name, short_name, icons from existing assets or simple generated ones, display standalone, theme and background colors that pass the contrast tests).
- Register the worker only in production builds. Show a small status line "Ready to work offline" ONLY after the worker reports all required assets cached; otherwise "Offline use not ready yet" in plain words. EN and UK strings.
- Extend browser-smoke: after first load, serve with network blocked for everything except the local server being stopped, and prove a text-based sample still produces a report. If true offline cannot be proven, the README must say so.
- Docs: README section "Offline" stating exactly what works offline and what does not.

## Spec 2: accessibility pass
- Every control has an accessible name in both languages; focus order follows reading order; visible focus ring passes contrast; Escape closes dialogs and returns focus.
- Report region announced politely when it updates (aria-live), without announcing on every keystroke.
- Respect prefers-reduced-motion and prefers-color-scheme without breaking the contrast tests.
- Add tests (Testing Library role queries) and smoke checks for keyboard-only completion of: add sample, run check, open report, save, export.

## Spec 3: one-story demo flow
- A "Try the sample story" button that loads a synthetic, clearly labelled sample claim (no real person data) and walks: upload, check, report, appeal page-ID sheet, export. Reuse docs/samples.
- The sample text must be labelled as sample in the UI and in exported files.
- Add the story as a scripted run in browser-smoke and as steps in docs/MANUAL_TEST.md.

## Spec 4: docs/KIRO_USE.md
- Update honestly: which parts Kiro's agent wrote, which parts Claude planned or reviewed or wrote (list files if any), how specs and steering were used, and what hooks exist (only describe hooks that actually exist in .kiro).

## Stretch (only after 1-4 pass): Spanish interface
- Add src/ui/i18n/es.ts with a FORBIDDEN_ES wording list in strings.test.ts (same self-check pattern as EN and UK), and label in the UI that the Spanish text needs native review. Skip if it risks the guards; say so.

## Done when
npx tsc --noEmit clean; npx vitest run all pass; npm run build ok; npm run smoke:browser all checks pass. Commit in small commits with clear messages, locally only. End with: Done, Evidence (exact command outputs), Blocked, Next action and owner.
