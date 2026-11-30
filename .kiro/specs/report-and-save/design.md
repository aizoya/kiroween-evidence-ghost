# Report and Save: Design

## Data model changes (small, optional, backward compatible)

`EvidenceItem` gains optional fields. The claim validator checks only the four required fields, so older files and tests are unaffected.

```ts
interface EvidenceItem {
  type; date; source; subject;      // unchanged
  pageCount?: number;               // pages in the document, when known
  pageNames?: string[];             // photo names, in tray order, for multi-photo documents
  guidance?: boolean;               // the user added a document the app flagged as general guidance
  unverified?: ('date' | 'subject')[]; // came from a low-confidence scan or a photo date
}
```

`RulePackRule` gains `anchorsDeadline?: boolean`. The rule pack schema allows it. In `fema-individual-assistance.json`, rule `fema-07` (decision letter, `maxAgeDays: 60`) gets `"anchorsDeadline": true`. The RD4U pack has no such rule, so it shows no deadline helper. Its source says only that a claim can be amended until it is forwarded, which is not a dated window.

The engine is otherwise untouched. `evaluate()` still gets the same inputs and returns the same values.

## Modules

```
src/report/
  dates.ts          addDays(iso, n) and isCalendarDate(iso). Same arithmetic as the engine's staleness.
  deadline.ts       appealWindow(pack, letterDate) -> null | { days, anchorType, ruleId, letterDate, lastDay, sourceUrl }
  buildReport.ts    buildReport(claim, pack, result) -> ReportModel (derived, sorted, never stored)
  appeal.ts         checkId(value), appealPageCount(claim), buildAppealSheet(...)
  transfer.ts       serializeState, parseImport (AJV), ImportFailure codes
src/persist/
  storage.ts        saveState, loadState, clearAll, savePrefs, loadPrefs (injectable Storage)
src/schemas/
  exportFile.schema.json
src/capture/
  pdfInfo.ts        countPdfPages(file), lazy pdf.js import, never throws
src/ui/components/
  ReportView.tsx, AppealHelper.tsx (form + printable sheet), FileBar.tsx (save line, export, import, delete), ViewNav.tsx
src/ui/
  print.css         global print rules keyed on data attributes
```

`App.tsx` keeps the three-panel work view. It adds a `view` state (`work`, `report`, `appeal`), restores saved work at start, and saves on every change.

## Report model

```ts
interface ReportModel {
  pack: { id, version, label, disclaimer?, sourceUrl? };
  evaluatedOn: string; claimType: string; ready: boolean;
  requirements: Array<{
    ruleId; description: LocalizedString; sourceUrl?: string;
    status: 'present' | 'missing' | 'stale' | 'conflict';   // computed here from the EvaluationResult
    windowEnds?: string;                                      // stale items: expiry date
    conflictsWith?: string[];                                 // other evidence types
    documents: DocumentRef[];                                 // sorted by date, then source
  }>;
  missing: Array<{ ruleId; description }>;
  conditions: LocalizedString[];                              // from the evaluation
  otherDocuments: DocumentRef[];
  sources: Array<{ url: string; ruleIds: string[] }>;         // unique, sorted
}
interface DocumentRef {
  source; type; date; subject;
  pageCount: number | null; pageNames: string[];   // the view turns these into "3 pages" or "2 photos: a.jpg, b.jpg"
  guidance: boolean; unverified: Array<'date' | 'subject'>;
  windowEnds?: string;                              // this document is past its window, which ended on this date
}
```

Status precedence matches the ghost view: conflict, then stale, then missing, then present. `buildReport` is a pure function of its inputs. It sorts every list of documents by date, source, subject and type with plain string comparison (no locale), so shuffling the evidence changes nothing. Requirements keep the pack's rule order.

`ReportView` renders the model. Headings: `h2` for the report title, `h3` for Requirements, What is missing, What would make this file ready, Other documents and Sources. Each requirement is a list item with its name in bold, not a heading, so heading levels never skip. Status is a word plus a symbol, never colour alone.

Strings the app writes live in `en.ts` and `uk.ts` under `report`. Nothing in them uses the words eligible, eligibility, qualify, approved, denied, entitled, legal, lawyer or guarantee. A test scans the strings. The pack disclaimer is shown as written.

The line about page granularity: "The app lists whole documents. It does not find which page holds which detail."

## Printing

No dependency. `window.print()` plus `src/ui/print.css`, imported once in `main.tsx`:

```css
@media print {
  [data-screen-only] { display: none !important; }
  html, body, #root { background: #fff; color: #000; }
  @page { margin: 16mm; }
  [data-print-area] { display: block !important; }
  .page-break { break-before: page; }
  a { color: #000; text-decoration: underline; }
}
```

`App` marks the header, view navigation, file bar, work view and toolbars with `data-screen-only`. The report and the appeal sheet carry `data-print-area`. Screen styles for the report use `--ink: #000` and borders of at least 3:1. Colours in the report stylesheets are limited to black, white and a dark grey (`#212121`, 16.1:1 on white), so print needs no colour adjustment. A test parses the CSS and checks every `color` value against white.

## Export and import

`exportFile.schema.json` (draft-07, `additionalProperties: false` everywhere):

```
{ format: "evidence-ghost-export", version: 1, savedAt: string (YYYY-MM-DD),
  rulePackId, rulePackVersion, evaluatedOn: YYYY-MM-DD,
  claimFile: { claimType, evidence: [ { type, date, source, subject, pageCount?, pageNames?, guidance?, unverified? } ] (max 500) },
  appeal?: { applicationNumber, disasterNumber, decisionLetterDate, pages: integer 1..200 | null },
  results?: { ... snapshot of EvaluationResult ... } }
```

Strings have `maxLength` (500). Dates use a pattern, then a calendar check (no `ajv-formats` available).

`parseImport(text, knownPacks)` returns `{ ok: true, state }` or `{ ok: false, code, where? }`:

| code | when |
|---|---|
| `too_large` | text is over 1 MB |
| `not_json` | `JSON.parse` fails |
| `not_ours` | `format` is missing or different |
| `newer_version` | `version` greater than 1 |
| `unknown_pack` | `rulePackId` is not one of the app's packs |
| `bad_file` | schema or calendar check fails; `where` is the first failing path such as `claimFile.evidence[2].date` |

`results` is validated for shape but never used: after import the app calls `evaluate()` again. The export snapshot is for human readers, which is why it is not a stored status flag. The UI shows a message per code, in English and Ukrainian, and always ends with "Nothing was changed."

`serializeState` takes `savedAt` as an argument, so it is deterministic and testable (no clock inside).

## Save and resume

**Choice: `localStorage`.** The saved data is a few kilobytes of text (claim items and a few fields). `localStorage` is synchronous, available in every target browser including iOS Safari, needs no wrapper, and can be tested in jsdom with no extra package. IndexedDB would only be needed for images, which are not stored, and we cannot download an IndexedDB fake for tests. Limits we accept and state: about 5 MB per site, strings only, unavailable or full in some private modes (handled), and browsers may clear site data after a period without a visit (Safari can do this after about 7 days). The export file is the durable backup, and the page says so.

Keys, all under the prefix `evidence-ghost:` so one function can remove everything:

| Key | Value |
|---|---|
| `evidence-ghost:v1:state` | the export format without `results` |
| `evidence-ghost:v1:prefs` | `{ "save": true | false }` |

`saveState(storage, state, savedAt)` returns `'saved'` or `'unavailable'` (any exception from `setItem` or `getItem`). `loadState(storage)` returns `none`, `ok` (state and `savedAt`) or `invalid`. It goes through `parseImport`, so saved data gets the same validation. `clearAll(storage)` removes every key with the prefix and returns how many it removed.

`FileBar` shows, in this order: the status line ("Saved on this device only", or "Not saved. Closing this page loses your work. Use Export to keep a copy."), a "Save my work on this device" checkbox, Export, Import, and "Delete everything on this device". Delete opens an in-page confirm group ("Delete everything on this device? This cannot be undone. Files you exported are not touched." with "Yes, delete everything" and "Keep my work"). Focus moves into the group and returns to the Delete button on cancel. After deleting, `App` resets its state and remounts `DocumentsPanel` with a new `key`, which drops the photo tray, pending item and OCR text from memory.

Autosave: a `useEffect` on `{ claimFile, packId, appeal }` calls `saveState` when saving is on. The data is small enough that no debounce is needed.

## Appeal helper

`AppealHelper` is one view with a form (screen only) and a printable sheet (`data-print-area`).

Form fields, each with a visible label: Application number, Disaster number, Decision letter date, Pages in your appeal. Under the number fields: "We only check that this looks like a number or code (letters, digits, hyphens, spaces and slashes, up to 30 characters). Copy it exactly from your letter." An unusual value shows a warning in `role="alert"` text but does not block anything.

`checkId(value)` returns `{ value: trimmed, state: 'empty' | 'ok' | 'unusual' }`. `unusual` means a character outside `A-Za-z0-9 -/` or more than 30 characters. Empty values print as `________`.

The sheet:

1. Cover: title "Appeal page-ID sheet", the line "A helper, not an official form.", the numbers, the decision letter and its date (from the entered date, or the claim's decision-letter document), the deadline sentence when available, and the checklist.
2. A page break, then N stamps, one per page: `Application no. X, Disaster no. Y, page n of N`. They print in a two-column grid with `break-inside: avoid`, to cut apart or to copy by hand onto each page. In Ukrainian mode a Ukrainian line sits under each English line.

N defaults to the sum of `pageCount ?? 1` over the claim's evidence, at least 1, and the user can override it.

Checklist item states come from `buildReport`, so the sheet and the report always agree.

## Deadline helper

`appealWindow(pack, letterDate)`:

1. Find the first rule with `anchorsDeadline === true` and a `maxAgeDays`. None: return null.
2. If `letterDate` is not a real calendar date, return null.
3. `lastDay = addDays(letterDate, rule.maxAgeDays)`. This is the same sum as `detectStaleness`; the window is inclusive, so the item is stale only after this date.
4. Return the days, the rule id, its `requiredType`, and the source URL.

The UI line comes from strings with placeholders: "The {days}-day window in this rule pack ends on {date}. Check your letter: the date on it controls." No number or type name is in the UI code. Tests change `maxAgeDays` in a copy of the pack and see the date move, and remove the flag and see the helper disappear.

The letter date field is prefilled only when the user presses "Use the date from my decision letter document" (shown when the claim has a document of the anchor type). It is never filled in silently.

## Capturing page information

`DocumentsPanel` already knows, when it creates an evidence item: the photo names and count (tray), the OCR page count (scanned PDF), and the guidance and unverified flags. It adds them to the item only when they are known. For a PDF that has a text layer, `countPdfPages(file)` reads the page count with a lazy `import('pdfjs-dist')` inside a try/catch (never throws; returns `undefined` on any problem). The panel does not call any new function from `extract.ts`, so the existing tests that mock that module keep working.

## Accessibility

- Landmarks: header (banner), `nav` with an `aria-label`, `main`.
- Headings: `h1` app title, `h2` per view, `h3` per section. A test walks each view and fails on a skipped level.
- Every input has a `<label>`; hints and warnings are tied with `aria-describedby`.
- After a view change, focus moves to the view's `h2` (`tabIndex={-1}`), so keyboard and screen-reader users start at the top of the new content.
- `html lang` follows the UI language.
- Targets are at least 44 px; focus rings are 3 px and visible on white and on the dark header.
- Print: black on white, 7:1 or better, status as words and symbols.
- Reduced motion: no animation is added.

## Testing approach

- `src/report/__tests__/` (node environment): `deadline`, `buildReport`, `appeal`, `transfer`, `storage` unit tests; fast-check properties; and `realDocs.test.ts`, which reads the two FEMA PDFs with the existing Node pdf.js helper, classifies them as the UI does, and builds a report, an export and an appeal sheet. The report is rendered to HTML with `react-dom/server` so no DOM is needed.
- `src/ui/__tests__/` (jsdom): navigation and focus, FileBar (save line, toggle, delete confirm, export, import errors), appeal form validation and sheet, report view, accessibility checks, i18n parity (the existing parity test covers new keys).
- Print contrast test parses the report and print CSS for `color:` values.
- `scripts/browser-smoke.mjs` is extended (local Chrome only) to open the report, apply print media, check that only the print area is visible, and produce a PDF with `Page.printToPDF`.

## Known limits

- The report names the document, not the page that holds a fact.
- The deadline is as good as the pack data and the date the user enters. It is a reminder to check the letter, not a legal date.
- Saved work can be cleared by the browser. Export is the backup.
- No Spanish UI, and no opt-in image storage.
- Not verified here: real phones, a real printer, the live site.
