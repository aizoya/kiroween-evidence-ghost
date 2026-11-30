# Intake Fixes: Requirements

## Problem

Two real public FEMA PDFs in `docs/samples/` expose wrong suggestions in `src/intake/classify.ts`.

| File | Current suggestion | Problem |
|---|---|---|
| `fema_ia_decision_appeal_scenario.pdf` | type `insurance_document`, subject "Malva  Age", date 2024-03-22 | The document is a guidance scenario. The subject runs the label "Name:" value into the next label "Age:". The date comes from "disasters declared on or after March 22, 2024", which is not a document date. |
| `fema_8_tips_appealing_decision.pdf` | type `appeal_support`, subject "Decision  Release Date", date 2024-07-23 | The subject is a heading. The date follows "Release Date:", which is the publication date. The footer date 11/27/2026 follows "Page printed at". |

Root causes: `extractSubject` takes the first Title Case phrase anywhere. `extractDate` takes the first written date anywhere. The classifier counts keywords in guidance text as if it were evidence.

Scope: `src/intake/`, the intake panel in `src/ui/components/DocumentsPanel.tsx`, and the two i18n files. The engine and rule packs are not changed. All test data comes from the two real public PDFs; no synthetic documents.

## Requirements

### REQ-1 Subject extraction
1. The subject is taken only from a labelled field in the first 800 characters. Accepted labels: Name, Applicant, Claimant, Re, Subject, Property address, and the Ukrainian Заявник, Ім'я, Прізвище, Тема, Адреса майна.
2. A label counts only at the start of the text, after a newline, or after two or more spaces, and must be followed by a colon.
3. The value ends at the next label, a newline, or the end of the text. It is trimmed and at most 60 characters.
4. If no labelled field is found, or the value is rejected, the result is `null`. The UI keeps its existing fallback to the file name.
5. A value is rejected when it is a month name (English or Ukrainian), is in the stop list (for example "Yes", "No", "None", "N/A", "Unknown", "Release Date"), has no letters, or has more than 6 words.
6. The function never returns a heading, a month name, or an unlabelled Title Case phrase.

### REQ-2 Date extraction
1. A date labelled as the document date wins. Accepted labels: Date of letter, Date of decision, Decision date, Letter date, Dated, and the Ukrainian Дата, Дата листа, Дата рішення.
2. A date is excluded when the text before it, back to the previous date, contains "release date", "page printed", "printed at", "printed on", "last updated", "on or after", "on or before", "no later than", or the Ukrainian "дата публікації", "надруковано".
3. If no labelled date exists, an unlabelled date is accepted only when exactly one distinct, non-excluded date appears in the text and the text is not guidance. Otherwise the result is `null` and the user enters the date.
4. Supported formats: `Month D, YYYY`, `Mon D, YYYY`, `D Month YYYY`, `MM/DD/YYYY`, `YYYY-MM-DD`, `DD.MM.YYYY`, and Ukrainian `D <genitive month> YYYY` (for example 22 березня 2024), with an optional trailing "р.".
5. Impossible dates (month 13, day 31 in April) are discarded.

### REQ-3 Guidance detection
1. `classifyText` returns `isGuidance: boolean`.
2. A text is guidance when it contains at least two of these signals: "release date", "page printed" or "printed at", a `fema.gov` or `disasterassistance.gov` address, "how to appeal", "fact sheet", "fictional characters", "tips for".
3. The intake panel shows the notice "This looks like general guidance, not a document from your case." in English and Ukrainian when `isGuidance` is true. The user can still add the document.
4. Guidance always gets `confidence: "low"`.

### REQ-4 Classifier
1. A guidance heading (text after "how to", "tips for", "guide to", "what to know about") decides the type when exactly one evidence type matches inside that heading.
2. Otherwise a keyword match in the first 300 characters (and in labelled Re or Subject values) decides the type when exactly one evidence type matches.
3. Otherwise the highest body keyword count decides, and confidence stays low unless the top score leads the runner-up by 2 or more and the text is not guidance.
4. "how to appeal" and "appeal request form" are added as `appeal_support` keywords.
5. Both sample PDFs are typed `appeal_support` with low confidence. Neither is typed `insurance_document`.

### REQ-5 Ukrainian text
1. Keyword matching works for Cyrillic. JavaScript `\b` does not, so Cyrillic keywords use plain substring matching.
2. Ukrainian keywords are added for the four RD4U types: `ownership_document`, `damage_evidence`, `repair_evidence`, `registration_attempt`.
3. Ukrainian dates and labels from REQ-1 and REQ-2 are recognised.
4. The guidance notice text exists in `en.ts` and `uk.ts`.

### REQ-6 Tests
1. Regression tests read the two PDFs with the Node pdf.js extractor used in `realDocs.test.ts` and assert type, subject, date, and guidance flag. Excerpts quoted in tests are asserted to exist in the extracted text.
2. Property tests (fast-check): `extractSubject` never returns a month name or stop-list string. `extractDate` never returns a date that appears only after "release date".
3. All 65 existing tests still pass, except the one `realDocs` assertion that expects 2024-07-23, which this change makes wrong by design (REQ-2.2).
4. `npx tsc --noEmit` and `npx vitest run` pass.

### REQ-7 Constraints
1. Everything runs locally and deterministically. No network, no randomness, no clock.
2. Real public documents only. No synthetic documents are added.
3. Nothing is pushed. Each task is committed on `claude/steering`.
