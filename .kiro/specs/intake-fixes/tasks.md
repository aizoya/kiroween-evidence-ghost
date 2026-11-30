# Intake Fixes: Tasks

Each task ends with `npx vitest run` and `npx tsc --noEmit` passing, then a commit on `claude/steering`. No push.

## TASK-1 Date extraction (REQ-2, part of REQ-5)
- Create `src/intake/fields.ts` with `extractDate(text, opts)` per the design.
- Create `src/intake/__tests__/fields.test.ts` date cases: labelled wins over unlabelled; "Release Date: Jul 23, 2024" gives null; "Page printed at fema.gov/x   11/27/2026" gives null; "on or after March 22, 2024" gives null; single unlabelled `01/15/2024` is accepted when allowed; two different unlabelled dates give null; `22 березня 2024` and `22.03.2024` parse to 2024-03-22; `Дата: 5 травня 2023 р.` is labelled; month 13 is rejected.
- Create `src/intake/__tests__/fields.property.test.ts` with the release-date property.
- Switch `classify.ts` to import `extractDate` and remove the old one.
- Update the date assertion in `realDocs.test.ts` for the 8 Tips file from 2024-07-23 to `null`.
- Commit: `fix(intake): label-aware date extraction, ignore release and print dates`.

## TASK-2 Subject extraction (REQ-1, part of REQ-5)
- Add `extractSubject` and `SUBJECT_STOP_LIST` to `fields.ts`; remove the old function from `classify.ts`.
- Unit tests: "Name:   Malva  Age:   27" gives "Malva"; a heading with no label gives null; "Name: January" gives null; "Name: Yes" gives null; `Заявник: Іваненко Петро` is accepted; labels deeper than 800 characters are ignored.
- Property test: for arbitrary text, and for text containing labelled lines whose values are month names or stop-list entries, `extractSubject` never returns a month name or stop-list string.
- Commit: `fix(intake): subject only from labelled fields`.

## TASK-3 Guidance detection and classifier (REQ-3.1, 3.2, 3.4, REQ-4, REQ-5.1, 5.2)
- Add `looksLikeGuidance` to `fields.ts`.
- Rework `classifyText` per the design: guidance headings, title area with labelled Re or Subject, body scoring, `isGuidance` in the result, low confidence for guidance.
- Add `how to appeal` and `appeal request form` keywords; add Ukrainian keywords for the four RD4U types; make `kwMatch` handle Cyrillic.
- Tests in `classify.test.ts`: Ukrainian text typed `damage_evidence` and `registration_attempt` against the RD4U pack; the existing guidance-low-confidence test still passes; guidance text with many "insurance" words is not typed `insurance_document`.
- Commit: `feat(intake): guidance detection, heading-first classifier, Ukrainian keywords`.

## TASK-4 Intake panel notice (REQ-3.3, REQ-5.4)
- Add `guidanceNotice` to `documentsPanel` in `en.ts` and `uk.ts`.
- Show it in `DocumentsPanel.tsx` with `role="status"` when `isGuidance`.
- Add `src/ui/__tests__/DocumentsPanel.test.tsx` with `extractText` mocked: guidance text shows the notice in English and Ukrainian, evidence text does not, and Confirm still adds the item.
- Commit: `feat(ui): general-guidance notice in the intake panel`.

## TASK-5 Real-document regression tests (REQ-6)
- Create `__tests__/helpers/pdfNode.ts` and use it from `realDocs.test.ts`.
- Create `realDocsRegression.test.ts` using the FEMA pack: for both PDFs assert type `appeal_support`, confidence `low`, `isGuidance` true, date `null`; scenario subject is "Malva"; 8 Tips subject is `null`. Assert each quoted excerpt exists in the extracted text.
- Run the full suite and `tsc --noEmit`; record counts.
- Commit: `test(intake): regression tests on the two real FEMA PDFs`.

## Final report
Summarise changes, test counts, and anything not fixed.
