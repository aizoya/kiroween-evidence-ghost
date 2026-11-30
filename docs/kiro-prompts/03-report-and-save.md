# Kiro task 03: report, save, and appeal-ready page IDs

Work on branch claude/steering. Follow .kiro/steering and the existing spec style. Create a new spec at .kiro/specs/report-and-save/ (requirements.md, design.md, tasks.md), then build it task by task. Commit locally after each task with a clear message. Do NOT push, deploy, or download anything. Run tsc and the full vitest suite before each commit. Do not weaken or delete existing tests.

Why: a person who gets a FEMA decision letter needs something to keep, print and mail with an appeal, and must not lose work if the phone closes. The FEMA "8 Tips" says to write the application number and disaster number on every page of an appeal. Everything stays on the device. English and Ukrainian (add Spanish keys with a parity test if the i18n pattern supports it).

Build:
(a) Report view: after evaluate(), a printable "Evidence readiness report" with the pack name and the "not official" label, evaluation date, per-requirement status, which document and page supports each item, what is missing, and the public-source citation for each rule. No eligibility or legal wording. A "Print / Save as PDF" button using window.print() with a print stylesheet (no new dependency).
(b) Export JSON of the claim file and results, and import it back (validate with AJV; reject bad files with a plain message).
(c) Save and resume on this device only (localStorage or IndexedDB, your call, justify it in design.md). Show a plain "Saved on this device only" line. Add "Delete everything on this device" with a confirm step. Never store images unless the user opts in; text only by default.
(d) Appeal page-ID helper: user enters application number and disaster number; the app produces a printable sheet that repeats "Application no. X, Disaster no. Y" with page n of N, plus a cover checklist from the decision-letter items the app found. Label it "a helper, not an official form". Validate formats loosely and say so.
(e) Deadline helper: if the user enters the decision-letter date, show the 60-day appeal window as a date with the clear wording "check your letter, the date on it controls". Pull the rule from the rule pack data, not hard-coded in UI.
(f) Tests with real documents already in docs/samples (the two FEMA PDFs) plus property tests for export/import round trip. Add an accessibility pass: headings, labels, focus order, print contrast.
(g) Update docs/CAPTURE_MANUAL_TEST.md into docs/MANUAL_TEST.md with report/save steps, fix the stale "65 tests" README line, and keep the README honest about what is verified (local tests only) versus unverified (real phone, live site).

Report at the end: files changed, test counts, what you could not verify. Say if you used any Claude-written code you did not write yourself.
