# How we used Kiro (Kiroween 2026 write-up)

## Spec-driven build
- **Specs** (`/.kiro/specs/engine`): requirements, design and a 10-task plan for a pure, deterministic evaluation engine. Kiro's agent implemented TASK-1 to TASK-10 (commit `a470be9`).
- **Steering** (`/.kiro/steering`): product and engineering rules that Kiro reads every run: real public documents only, every rule cites a source, status derived never stored, no eligibility or legal-advice claims, English/Ukrainian strings separate.
- **Workflows**: Kiro's `feature-pipeline` workflow (create-workflow, plan, build-loop with code and review loops) built the rule packs, document intake and UI (commit `c052a94`), then its own review loop found two issues (F1, F2) that its code loop fixed (`3ca3fc4`). The files that back this claim are in the repository: the plan `/.agents/tasks/features/plan.md`, the review `/.agents/tasks/features/review.md` and its verdict `/.agents/tasks/features/review.json`. The commit history shows the same steps (`c052a94`, then `3ca3fc4`).
- **Supervised mode**: every shell command and file edit was approved by a person or by Claude acting for the founder; we declined unreadable one-liners.

## What real documents taught us
Dropping real FEMA PDFs (not fixtures) exposed bugs tests had missed, and Kiro's agent fixed them from the failing output:
1. "Release Date" matched the substring "lease" and mis-typed a document (fixed with word-boundary patterns).
2. Printed dates like "Jul 23, 2024" were not parsed (fixed).
3. pdf.js had no worker configured in the browser, so PDF upload failed silently although all Node tests passed (fixed; extraction errors are now shown).
A reviewer then caught a modelling error: FEMA's 60-day appeal window starts on the decision letter date, and supporting documents do not expire. The rule pack was corrected and locked with regression tests.

## Who wrote what (disclosure)
Kiro's agent wrote the application. When Kiro's free credits ran out, Claude committed these changes with `Co-Authored-By: Claude` trailers: the decision-letter rule correction and one keyword line (`1315d25`), a CSS readability and mobile header fix (`b654fb2`), a blank-subject fallback with one UI test and hint text (`8d433cf`), the `package.json` license and description (`001a74e`), one regression test and docs. Planning and review used Claude and other AI assistants before and during the build.

## Later build rounds (Nov 29)
Claude wrote the task prompts (`docs/kiro-prompts/02` to `04`) and reviewed the results; Kiro's agent wrote the code under supervised approval. Added this round: offline install (service worker, build-time precache list, manifest, icons), keyboard and screen-reader work (Escape handling, focus return, polite report announcer, reduced motion, focus-ring and contrast guards), and a guided sample story with invented documents plus the real public FEMA PDF, labelled everywhere and never saved. A real-Chrome smoke script (`scripts/browser-smoke.mjs`) checks offline use and the sample story with real key presses. One failing check (a timing wait on the announcer) was fixed by waiting, not by loosening the check.

## Review rounds and Task 05 to 11 (Nov 29 to Dec 1)
Claude wrote three more task prompts, in `docs/kiro-prompts/`, and the Kiro agent carried them out under supervised approval:
- `05-review-fixes.md`: five outside reviewers agreed on gaps. Rules gained required, recommended and conditional necessity; rule packs gained source dates and a "what this pack does not check" list; a date or subject read from a scan and not checked shows "Needs your eye"; a validation harness measured scan reading on 16 synthetic degraded images and `docs/VALIDATION.md` keeps the failures in.
- `05b-codex-findings.md`: two findings from an automated review on the pull request. A requirement that is found but not checked is no longer counted as "found with no problem", and the appeal checklist lists optional documents the person supplied.
- `06-haunted-polish-and-hooks.md`: a midnight theme and ghost motif for the Costume Contest, two Kiro agent hooks, proofreading fixes (the FEMA ownership/occupancy conflict removed, plainer labels, US spellings, page metadata) and README fixes.
- `08-scan-trust.md`: stop hiding scan failures. Every value read from a scan (the type too) says "Needs your eye" until edited or marked checked; a scan that returns very little text says it may be incomplete; photos are thresholded before OCR (kept because the validation harness showed 25 to 28 fields right with the clean images unchanged, and `docs/VALIDATION.md` also lists the two images it made worse); the doubled "Example rules, not official." line in the report was fixed. The Kiro agent wrote the code and ran the harness before and after; the baseline, the no-preprocessing run and the final run are stored in `docs/validation-data/`.
- `09-real-doc-scan-quality.md` (Claude wrote this prompt and reviewed the results; the Kiro agent did the work): measure scan reading on real public documents. Six more real public PDFs were downloaded from fema.gov and rd4u.coe.int (sources in `docs/samples/README.md`), 18 pages got hand-checked expected values, and each page was made into 11 phone-like variants (198 images) and read through the app in headless Chrome. Seven settings were run on all 198 images and more on a subset; only straightening tilted pages was kept (449 of 506 right, against 446 at the start and 443 with no thresholding). Every idea tried, including the dropped ones, is in `docs/VALIDATION.md`.
- `10-scan-review-trust.md` (Claude wrote this prompt from an outside review and Franklyn's first real-phone test, and reviewed the results; the Kiro agent did the work): make scan mistakes visible and correctable. A date that was not read no longer becomes today's date; each value shows the scanned words it came from or "Source not located" (text, not an image crop); unreadable scans say so instead of looking like missing evidence; a hard photo is read twice and disagreeing dates are offered for the person to choose; adding a photo gives a "Page N added" message, a page count, and a click and buzz where possible.
- `11-phone-and-buyer-readiness.md` (Claude wrote this prompt and reviewed the results; the Kiro agent did the work): phone use and material for an organisation that might adopt the tool. Main controls are at least 48 px and the capture buttons stack under 480 px; a "Needs your eye" card lists each value to check and one tap moves to its field; each value says whether it was read from a scan or typed; the report shows the measured scan accuracy, read from `docs/validation-data/summary.json`; FEMA rules show the date their sources were re-read; a deterministic readiness summary can be exported; `docs/RULE_PACKS.md`, a made-up example pack and `docs/BUYER_BRIEF.md` were added. Two findings from an automated review of PR #10 were fixed with regression tests: the phone-like variants in the real-document harness each start from a fresh copy of the page render (remeasured: 457 of 506 right, against 449 on the faulty images; `docs/VALIDATION.md` says what was not re-run), and a date corrected in the OCR review text is no longer blanked by the two-readings choice.
Ukrainian wording changed in these rounds is listed in `docs/UK_REVIEW.md` and has not been read by a native speaker.

## Agent hooks (defined, run by hand, not seen firing on their own)
Two hook definitions are in `/.kiro/hooks/`. They were created with the agent's `createHook` tool (the file format Kiro writes), not by clicking through the Hooks panel in the IDE. Both use the `PostFileSave` trigger and write their result to `.ocr-cache/hooks/` (git-ignored).

| Hook file | Fires when a saved file matches | Command it runs | Log |
|---|---|---|---|
| `rule-pack-validate.json` | `src/rulepacks/*.json` or `src/schemas/*.json` | `vitest run` on `rulepacks.test.ts`, `validate.test.ts`, `necessity.test.ts` and `ReportTrust.test.tsx` (rule-pack schema, validation, necessity values, trust metadata) | `.ocr-cache/hooks/rule-pack-validate.log` |
| `forbidden-wording.json` | `src/ui/i18n/*.ts` or `src/rulepacks/*.json` | `vitest run` on `strings.test.ts` (the English and Ukrainian forbidden-wording guard) | `.ocr-cache/hooks/forbidden-wording.log` |

What was actually verified, on Nov 30:
- **The commands were run by hand**, exactly as written in the hook files. `rule-pack-validate`: 4 test files, 30 tests passed, exit 0. `forbidden-wording`: 1 test file, 301 tests passed, exit 0.
- **The forbidden-wording command catches a hit.** With the word "eligible" temporarily put into an English string, it failed (`offline.notReadyHint matched /eligib/i`, 300 passed, 1 failed, exit 1). The string was restored and `git status` showed `src/ui/i18n/en.ts` clean.
- **Neither hook was seen firing on its own.** Kiro said the new hooks become active at the next session start. A save of a rule-pack file was made in the same session, and no log appeared in `.ocr-cache/hooks/` until the commands were run by hand. So this write-up does not claim that Kiro runs them on save; that has not been observed. The next session should save a rule-pack file and check whether `.ocr-cache/hooks/rule-pack-validate.log` appears.
- The forbidden-wording guard scans the interface strings. It does not read the text inside rule-pack JSON, so saving a rule pack runs the guard but the guard does not check the pack's own wording.

## Kiro features we have not used
MCP servers, custom agents and Kiro powers. We list them here rather than imply otherwise.

## Not yet done
Premium visual design pass, demo video.
