# Report and Save: Requirements

## Goal

A person who gets a FEMA decision letter needs something to keep, print and mail with an appeal, and must not lose work if the phone closes. FEMA's "8 Tips for Appealing FEMA's Decision" (docs/samples/fema_8_tips_appealing_decision.pdf, TIP 4) says to write the application number and the disaster number on every page of an appeal. Everything stays on the device.

Source brief: `docs/kiro-prompts/03-report-and-save.md`.
Baseline before this spec: 244 tests passing, `tsc --noEmit` clean, main bundle 760.62 kB (gzip 234.90 kB).

## Constraints

1. Nothing is pushed, deployed or downloaded. No new dependency is added (so no `fast-check` upgrade, no IndexedDB fake, no PDF library, no `ajv-formats`).
2. No eligibility or legal wording in anything the app writes. No claim of affiliation with FEMA or any registry. Rule packs stay labelled "not official".
3. Status is derived from the evidence and an as-of date every time. It is never stored as a source of truth (steering).
4. Existing tests are not weakened or deleted.
5. English and Ukrainian. A Spanish UI is not added: rule packs carry only `en` and `uk` text and the language toggle has two states, so Spanish would need a new pack schema and a new toggle. This is noted, not built.
6. Test material is the real public documents already in `docs/samples/`. Test inputs that are not documents (application and disaster numbers) are labelled as test input.

## Requirements

### REQ-1 Report view (a)
1. After `evaluate()`, a report view shows an "Evidence readiness report" with: the rule pack name and version, the label "Example rules, not official", the pack's own disclaimer, the evaluation date, and the claim type.
2. For every rule in the pack: its description, a status (document found, missing, past its window, or conflict), the documents that support it (file name, document date, subject, number of pages or the photo names), and the public source for the rule (the rule's `sourceUrl`, else the pack's).
3. A "What is missing" list and the "what would make this file ready" conditions from the evaluation.
4. Documents that match no rule are listed as "other documents".
5. A document the user marked as general guidance, or whose date or subject was unverified, is labelled as such.
6. The report is derived from the claim, the pack and the evaluation, in a fixed order that does not depend on the order evidence was added.
7. The text the app writes never states or implies eligibility, approval, entitlement or legal advice. The pack's own disclaimer is shown verbatim.
8. The app records whole documents. It does not find which page holds which fact, and the report says so in one line.
9. "Print / Save as PDF" calls `window.print()`. A print stylesheet shows only the report, in black on white, with no reliance on colour.

### REQ-2 Export and import (b)
1. "Export" downloads a JSON file with: format name and version, the rule pack id and version, the as-of date, the claim file, the appeal helper fields, and a snapshot of the results for people who read the file.
2. "Import" reads such a file, validates it against a JSON Schema with AJV, and replaces the current work after the user confirms.
3. Results in an imported file are ignored. Status is recomputed on import.
4. A bad file is refused with a plain message that says what is wrong, near which field when known, and that nothing was changed. Cases: not JSON, too large (over 1 MB), not an Evidence Ghost file, a newer version, an unknown rule pack, a field with the wrong type or an impossible date.
5. Export then import returns the same claim file and the same results, for any valid claim file.

### REQ-3 Save and resume on this device (c)
1. Work is saved on this device only, as text. No image is stored. An opt-in photo store is not built.
2. The page shows the line "Saved on this device only" whenever saving is on.
3. When the app opens and saved work exists, it is restored and the page says so.
4. "Delete everything on this device" removes every key the app wrote, clears the work on screen including the photo tray, and needs a confirm step. The confirm step is in the page, not `window.confirm`.
5. The user can turn saving off. Turning it off deletes what was saved. The choice is remembered.
6. If the browser blocks or fills storage, the page says work is not being saved and points to Export.
7. Saved data that cannot be read is ignored with a plain message and is never used.

### REQ-4 Appeal page-ID helper (d)
1. The user enters the application number and the disaster number. The app produces a printable sheet that repeats "Application no. X, Disaster no. Y, page n of N" for every page, plus a cover with a checklist.
2. The checklist has one line per rule in the pack: ticked with the document name when a document was found, empty when not, and a line for the decision letter and its date when one was found.
3. The sheet says "a helper, not an official form".
4. The numbers are checked loosely (letters, digits, hyphen, space, slash, up to 30 characters) and the page says so. An unusual value gets a warning and can still be used. Empty values print as blanks to fill in by hand.
5. N defaults to the total pages of the documents in the claim and can be changed (1 to 200).
6. The stamp text is English, as FEMA reads it. In Ukrainian mode a Ukrainian line is added under it.

### REQ-5 Deadline helper (e)
1. If the user enters the decision letter date, the page shows the end of the appeal window as a date, with the wording "check your letter, the date on it controls".
2. The number of days and the document type that starts the window come from the rule pack data. A rule marks itself with `anchorsDeadline: true` and carries `maxAgeDays`. The UI contains no hard-coded day count or document type.
3. A pack with no such rule shows no deadline helper.
4. The date is computed the same way the engine computes staleness (letter date plus `maxAgeDays`, last day inclusive).

### REQ-6 Tests (f)
1. Real documents: the two FEMA PDFs in `docs/samples/` are read with pdf.js in Node, classified, evaluated and turned into a report, an export and an appeal sheet.
2. Property tests (fast-check): export then import is the identity; imported results always equal recomputed results; tampered results are ignored; garbage and mutated files are rejected without throwing; the report does not depend on evidence order; the tray-independent page stamps are numbered 1..N exactly.
3. Accessibility pass: heading levels do not skip; every form control has a name; focus moves to the view heading after navigation; Tab order of the toolbar; print colours meet WCAG AAA contrast (7:1) on white; screen colours added by this spec meet AA (4.5:1).
4. All 244 existing tests still pass. `npx tsc --noEmit` and `npx vitest run` pass before each commit.

### REQ-7 Docs (g)
1. `docs/CAPTURE_MANUAL_TEST.md` becomes `docs/MANUAL_TEST.md` with report, save, export, appeal and deadline steps.
2. The stale "65 tests" README line is fixed.
3. The README says what is verified (local tests and a local desktop-browser check) and what is not (a real phone, the live site).

### REQ-8 Honesty
1. The final report lists files changed, test counts, what could not be verified, and whether any code was written by someone else.
