# Readiness fixes: tasks

Run `npm test` and `npx tsc --noEmit` after each task. Do them in order.

- [ ] FIX-1 Portable real-document test (RF-8). Replace the hardcoded worker path in `src/intake/__tests__/realDocs.test.ts`. Verify: full suite passes on a clean clone (currently 2 of 61 fail off the original Mac).
- [ ] FIX-2 Calendar-date validation (RF-4). Add `isCalendarDate` to `validate.ts`, use it for evidence dates, add unit and property tests. Verify: `evaluate` never throws on arbitrary date strings.
- [ ] FIX-3 Optional rules (RF-2). Schema + types + `gaps.ts` + tests. Verify: monotonicity properties still pass.
- [ ] FIX-4 FEMA pack 1.1.0 (RF-1, RF-2). Remove `contradicts` from fema-02; mark fema-05 optional; update source notes. Verify: complete FEMA claim → `ready: true`.
- [ ] FIX-5 Local today helper (RF-7). `src/ui/today.ts`, used in App and DocumentsPanel.
- [ ] FIX-6 Intake never invents a date or blank subject (RF-3, RF-5). DocumentsPanel changes, i18n strings, new `DocumentsPanel.test.tsx`.
- [ ] FIX-7 Visible validation errors and optional cards (RF-2, RF-6). App and GhostView changes, i18n, tests.
- [ ] FIX-8 End-to-end check. `npm run build`; `npm run dev`; add both sample PDFs plus text files for the other required types; confirm the panel reaches "This file meets all requirements." Record the result in `.agents/tasks/features/review.md`.
