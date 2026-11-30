# Task 05b: fix two review findings (Codex bot, PR #4)

Branch: `claude/review-fixes` (stay on it). Commit only. Do NOT push, do NOT open or merge a PR, do NOT touch main.

## Hard rules
- Do not loosen, delete or skip any existing test or guard (forbidden wording EN/UK, contrast, time zones, 44px, cssAccessibility, smoke runs 1-6). Add tests; change a test only when the old behaviour was wrong, and say why in the commit message.
- Edit files with your edit tool, not sed or heredocs.
- Same wording rules as before: never eligibility or legal advice; every new string in English and Ukrainian (uk.ts marked for native review in docs).

## Finding 1: unchecked requirement is still counted as "found with no problem"
Where: `src/report/buildReport.ts` (`needsEye` is set but `status` stays `present`, so `summary.present` includes it) and the App summary line.
Fix:
- Add a separate summary count, e.g. `summary.presentUnchecked` (requirements present but with an unverified date or subject). `summary.present` must then mean present AND fully checked. Keep totals consistent: present + presentUnchecked + other statuses = total required.
- The summary sentence (report, appeal sheet, UI, print) must say it plainly, e.g. "5 found and checked, 1 found but needs your eye, 1 missing". No green check or "confirmed" mark on a "needs your eye" requirement.
- Update the schema/types, en.ts and uk.ts, and the announcer (live region) text.
- Tests: a requirement with an unverified date is NOT in `present`; it IS in `presentUnchecked`; counts add up (add a fast-check property for the sum); the rendered report shows no confirmed mark for it.

## Finding 2: appeal checklist lost supplied optional documents
Where: `buildReport.ts` filters `requirements` to required rules; `buildAppealSheet()` builds the checklist only from `report.requirements` and never reads `report.notRequired`.
Fix:
- The appeal cover checklist must list every document the person supplied: required ones as today, plus supplied recommended and conditional ones in a clearly labelled second group ("Also attached (not required by this pack)"). Missing recommended/conditional documents are NOT listed as missing.
- Unverified (needs your eye) values on those attachments get the same warning as on required ones.
- Tests: with the real FEMA pack and a claim file containing an insurance document, an identity document and an appeal-support document, all three appear in the checklist in the second group; an unverified date on one shows "Needs your eye"; a missing optional document does not appear.

## Done when
`npx tsc --noEmit`, `npx vitest run`, `npm run build && node scripts/browser-smoke.mjs` all pass (6 runs). Save output to `.ocr-cache/final-verify-05b.txt`. Refresh `docs/VALIDATION.md` only if its numbers changed (run `node scripts/write-validation-doc.mjs`). Update README counts. Commit with clear messages. Report: tests passed/total, smoke checks, and any test you changed and why.
