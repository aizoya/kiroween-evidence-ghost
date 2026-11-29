# Report and Save: Tasks

Each task ends with `npx tsc --noEmit` and `npx vitest run` passing (all 244 existing tests included), then a local commit on `claude/steering`. No push, no deploy, no download.

## TASK-1 Data additions and the deadline rule (REQ-5)
- Add the optional `EvidenceItem` fields and `RulePackRule.anchorsDeadline` to `types.ts`.
- Add `anchorsDeadline` to `rulePack.schema.json`; set it on `fema-07`.
- Add `src/report/dates.ts` and `src/report/deadline.ts`.
- Tests: schema accepts and rejects the new flag; the FEMA pack gives last day 2026-03-02 for a letter dated 2026-01-01 (the same value `femaDeadline.test.ts` expects from the engine); the RD4U pack gives null; a pack copy with `maxAgeDays: 30` moves the date; removing the flag removes the helper; bad dates give null; a property test that `lastDay` equals the engine's `expiryDate` for the same inputs.
- Commit: `feat(report): deadline rule marker and appeal-window helper`.

## TASK-2 Report model (REQ-1)
- Add `src/report/buildReport.ts`.
- Tests: statuses (present, missing, stale, conflict); documents per requirement; other documents; sources are unique and sorted; flags for guidance and unverified; property tests (evidence order does not change the report; no evidence gives every requirement missing; adding a matching document never makes a present requirement missing).
- Real-document test (node): read both FEMA PDFs, classify, evaluate, build the report; render with `react-dom/server` once `ReportView` exists (done in TASK-6).
- Commit: `feat(report): derived report model`.

## TASK-3 Export and import (REQ-2)
- Add `exportFile.schema.json` and `src/report/transfer.ts`.
- Tests: every failure code; export then import; results ignored; calendar check; size limit; fast-check round trip, tamper and garbage properties.
- Commit: `feat(report): export and import with AJV validation`.

## TASK-4 Save and resume storage (REQ-3.1 to 3.7, logic)
- Add `src/persist/storage.ts` with an injectable storage.
- Tests with an in-memory storage that can throw: save, load, invalid, clear removes only our prefix, prefs, quota error, blocked storage; property test that load(save(x)) is x.
- Commit: `feat(persist): local-only save, load and delete`.

## TASK-5 Appeal helper logic (REQ-4)
- Add `src/report/appeal.ts`.
- Tests: `checkId`; page count default; stamps are numbered 1..N exactly with the exact text; blank numbers; checklist agrees with the report; property tests.
- Commit: `feat(report): appeal page-ID sheet model`.

## TASK-6 UI (REQ-1, 2, 3, 4, 5 and the accessibility pass)
- Add `ViewNav`, `FileBar`, `ReportView`, `AppealHelper`, `print.css`, and the `report`, `save`, `appeal`, `nav` strings in `en.ts` and `uk.ts`.
- Wire `App.tsx`: view state, restore, autosave, delete and remount, import, export, `html lang`.
- Record page information in `DocumentsPanel` and add `pdfInfo.ts`.
- Tests: navigation and focus; report content for the real documents (SSR); FileBar behaviour; appeal form and sheet; deadline line; forbidden-word scan of new strings; heading levels; labels; focus order; CSS contrast; the existing 244 tests.
- Commit: `feat(ui): report, save, export, appeal helper and deadline helper`.

## TASK-7 Browser check, manual test, README (REQ-7)
- Extend `scripts/browser-smoke.mjs`: open the report, emulate print media, check that only the print area shows, produce a PDF.
- `git mv docs/CAPTURE_MANUAL_TEST.md docs/MANUAL_TEST.md`; add report, save, export, appeal and deadline steps; update every reference.
- Fix the README test line; add what is verified and what is not.
- Commit: `docs: manual test plan, honest README`.

## Final report
Files changed, test counts, what could not be verified, and whether any code came from someone else.

## Status (as built)

All seven tasks are done and committed locally. Nothing was pushed, deployed or downloaded. Differences from the plan:

- **Deadline marker.** `RulePackRule.anchorsDeadline` is a new optional schema field, set on `fema-07`. This is a change to the FEMA rule pack data and to the rule pack schema, which the brief did not forbid but did not mention. Without it the UI would have had to hard-code a document type name.
- **Schema file.** `exportFile.schema.json` has no `$schema` key. The editor tool refuses to write a JSON file that names a remote schema in supervised mode. AJV 8 uses draft-07 by default, so behaviour is the same.
- **Stand-in dates.** A document with no date is stored with today's date and `unverified: ['date']`, and the report says "date not checked". This was found while checking the real-browser output: the app had always used today's date silently, and a printed report made that misleading. It was not in the brief.
- **Local date.** The as-of date now comes from the device's calendar (`localToday`), not the UTC date, so a report printed in the evening in the Americas is not dated tomorrow. This changes the evaluation date for everyone in those time zones.
- **Sort bug fixed.** The order-independence property test found that `buildReport` did not sort documents that differ only in a flag. Fixed and covered by a deterministic test.
- **Existing styles.** Two colours in older stylesheets failed WCAG AA (the stale card label and the evidence source line). Both were darkened. A checker that reads every stylesheet now guards this.
- **Smoke script.** `scripts/browser-smoke.mjs` gained a third run (save, report, print PDF, appeal sheet, export, delete), a random debugging port per browser, and cleanup on failure, after a stale browser from a crashed run caused false camera failures.
- **Not built:** a Spanish interface, and the opt-in to store photos. Photos are never stored.
- **Not verified:** real phones, a real printer, the live site. See `docs/MANUAL_TEST.md` and the README.
