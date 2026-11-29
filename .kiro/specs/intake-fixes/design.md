# Intake Fixes: Design

## Module layout

```
src/intake/
  classify.ts            classifyText (public), keyword tables
  fields.ts              extractSubject, extractDate, looksLikeGuidance (pure, exported)
  extract.ts             unchanged
  __tests__/
    helpers/pdfNode.ts   Node pdf.js extractor shared by the real-document tests
    fields.test.ts       unit tests for dates, subject, guidance
    fields.property.test.ts   fast-check properties
    realDocs.test.ts     existing, switched to the helper, date assertion updated
    realDocsRegression.test.ts  regression tests on the two real PDFs
    classify.test.ts     existing plus Ukrainian and heading cases
src/ui/components/DocumentsPanel.tsx   guidance notice
src/ui/i18n/en.ts, uk.ts               guidanceNotice string
```

`classify.ts` re-exports nothing new from `fields.ts`; the tests import from `fields.ts` directly. `classifyText` keeps its signature and gains one result field.

```ts
interface ClassificationResult {
  suggestedType: string;
  confidence: 'high' | 'low';
  extractedDate: string | null;
  extractedSubject: string | null;
  isGuidance: boolean;
}
```

## Dates (`extractDate(text, opts?)`)

1. Scan the text with one combined regex per format and collect candidates `{ iso, start, end }`. Validate each with a calendar check (round trip through `Date.UTC`).
2. Sort by `start`. For each candidate, `before` is the lowercased text from the end of the previous candidate (or text start) to this candidate's start, limited to the last 90 characters. Bounding by the previous candidate stops one date's label from leaking to the next.
3. Excluded if `before` contains an exclusion phrase.
4. Labelled if `before` matches `LABEL_RE` at its end, allowing a colon and spaces: `(date of (the )?(letter|decision|notice)|decision date|letter date|dated|дата(\s+(листа|рішення|документа))?)\s*[:\-]?\s*$`.
5. Result: first labelled, non-excluded candidate. Else, if `opts.allowUnlabelled` is true and the set of distinct non-excluded ISO values has exactly one member, that value. Else `null`.

`classifyText` passes `allowUnlabelled: !isGuidance`.

Ukrainian months use genitive forms: січня, лютого, березня, квітня, травня, червня, липня, серпня, вересня, жовтня, листопада, грудня. Matching is case-insensitive on the lowercased text. `\b` is not used with Cyrillic; boundaries are lookarounds on `[\p{L}\d]`.

## Subject (`extractSubject(text)`)

1. Take `head = text.slice(0, 800)`.
2. Find label occurrences with `(?:^|\n|\s{2,})(LABELS)\s*:\s*` (case-insensitive, Unicode). `LABELS` is the English and Ukrainian list from REQ-1.
3. The value runs from the end of the label match to the first of: a newline, a following field separator `\s{2,}[\p{L}][\p{L} ']{0,25}:`, or the end of `head`. Trim, collapse inner whitespace.
4. Reject by `isAcceptableSubject`: length 1 to 60, contains a letter, at most 6 words, not a month name (English full or 3-letter, Ukrainian), not in `SUBJECT_STOP_LIST` (case-insensitive).
5. Return the first accepted value, else `null`.

`SUBJECT_STOP_LIST` is exported so the property test can use it: yes, no, none, n/a, unknown, release date, page, tip, decision, the scenario, and the month names.

## Guidance (`looksLikeGuidance(text)`)

Count distinct signals from `GUIDANCE_SIGNALS` (regexes on lowercased text). Return `count >= 2`. Signals: `release date`, `page printed|printed at`, `fema\.gov|disasterassistance\.gov`, `how to appeal`, `fact sheet`, `fictional characters`, `tips for`.

Sample check: the scenario PDF has "how to appeal", "fictional characters", and "fema.gov/ia" (3). The 8 Tips PDF has "release date", "printed at", "tips for", and "fema.gov" (4).

## Classifier order

1. `isGuidance = looksLikeGuidance(text)`.
2. If guidance: collect heading phrases with `/\b(how to|tips for|guide to|what to know about)\b[^.:\n]{0,60}/gi`. Match keywords inside those phrases only. If exactly one rule type matches, return it with `confidence: 'low'`.
3. Title area = first 300 characters plus labelled Re or Subject values. If exactly one rule type matches there, return it. Confidence is `high` unless guidance.
4. Body scoring as today (unique keywords per type, margin of 2 for high confidence). Guidance forces `low`.
5. Date and subject come from the functions above.

New keywords: `appeal_support` gets "how to appeal" and "appeal request form". Cyrillic keywords are added for the RD4U types; `kwMatch` treats any keyword containing a Cyrillic character as a plain substring match.

## UI

`DocumentsPanel` stores `isGuidance` in `PendingItem` and renders `<div role="status">` with `t.guidanceNotice` above the type selector when true. The confirm button is unchanged, so the user can still add the document.

## Testing approach

- `helpers/pdfNode.ts` sets the legacy worker path from `process.cwd()` instead of a hard-coded absolute path.
- Regression tests quote short excerpts and assert each excerpt occurs in the extracted text, so the excerpts are provably from the real PDFs.
- Property tests use `fc.assert(fc.property(...))`. The release-date property builds text from letter-only filler, "Release Date: ", and one formatted date, so the date can appear nowhere else.
- A `DocumentsPanel` test mocks `extractText` (so the Vite `?url` import is never loaded) and checks that the notice appears for guidance text and not for evidence text.

## Known limits

- The type suggestion for guidance documents is a heading-based guess. The user can always change it.
- Real decision letters are not publicly available, so labelled-date and labelled-subject paths are covered by unit tests on short strings, not on a real letter.
- Subject extraction returns a labelled value even for a fictional person in a guidance document ("Malva"). The guidance notice covers that case.
- Field boundaries are a newline or two or more spaces before the next "Label:". Text where fields are separated by a single space ("Name: A Age: 27") is not split. A value that contains a colon is rejected, so the result is `null` instead of a run of fields.
- pdf.js drops the "fi" ligature in the scenario PDF ("fctional characters"). The guidance signal accepts both spellings.
- The Ukrainian keywords, labels and dates are tested on short strings only. No public Ukrainian case document was available to use as a real fixture.
