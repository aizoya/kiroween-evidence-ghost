# Readiness fixes: requirements

Bugfix spec. Written as a plan for Kiro's agent to implement; no application code is changed by this spec itself.

## Reproduced defects (on `claude/steering` @ c50f261, evaluation date 2026-11-27)

| ID | What happens now | Evidence |
|---|---|---|
| D1 | A FEMA claim holding all six evidence types is never ready. `fema-02` (proof_of_ownership) lists `contradicts: ["proof_of_occupancy"]`, so having both always yields a contradiction, and having one leaves a gap. "Ready" is unreachable. | `evaluate(all six types)` → `ready: false`, contradiction `proof_of_occupancy|proof_of_ownership` |
| D2 | `third_party_authorization` is always required, but FEMA asks for it only when someone else files for the applicant (docs/rulepack-sources/fema-individual-assistance.md). A person filing for themself is never ready. | gap `third_party_authorization` for a self-filer |
| D3 | When intake finds no date, Confirm silently stores today's date. A 2024 document then looks fresh and is never flagged stale. | same appeal document: dated 2024-07-23 → 1 stale item; date defaulted to today → 0 stale items |
| D4 | An invalid date string makes `evaluate` throw (`RangeError: Invalid time value` in `staleness.ts addDays`), which breaks the "never throws" contract (REQ-1). | `evaluate({date:"not-a-date"})` throws |
| D5 | When intake finds no subject, the item is stored with `subject: ""`. `validateClaimFile` rejects the whole claim, `App.tsx` turns the error into `result = null`, and the UI goes silently blank and not-ready. | `evaluate(subject "")` → `INVALID_CLAIM_FILE` |
| D6 | "Today" is computed with `new Date().toISOString()` (UTC). After 4 PM Pacific the app evaluates against tomorrow. | `App.tsx`, `DocumentsPanel.tsx` |
| D7 | `realDocs.test.ts` hardcodes `/Users/franklynrosario/...` for the pdf.js worker, so the suite fails on any other machine (including a judge's). | 2 of 61 tests fail off that Mac |

## Requirements

### RF-1 A complete FEMA file can be ready
- **MUST** remove `contradicts` from `fema-02`. FEMA asks homeowners for both occupancy and ownership; they do not conflict.
- **MUST** hold: a claim with one valid, in-window item for every *required* FEMA rule evaluates to `ready: true`.

### RF-2 Conditional evidence does not block readiness
- **MUST** add an optional boolean `optional` to `RulePackRule` (schema + types). Default `false`.
- An optional rule **MUST NOT** produce a gap. It still appears in the type picker, and still participates in staleness and contradiction checks when its evidence is present.
- **MUST** mark `fema-05` (third_party_authorization) `optional: true`, with description text saying it is needed only when someone else files.
- The UI **SHOULD** show optional rules as "If it applies" rather than as a ghost gap.
- Existing properties **MUST** still hold: adding valid evidence never creates new gaps, removing evidence never removes gaps.

### RF-3 Missing dates are never invented
- Intake **MUST NOT** default a missing date to today.
- When no date is extracted, the pending panel **MUST** show "No date found. Enter the date printed on the document." (en + uk), and Confirm **MUST** stay disabled until a valid date is entered.
- A date in the future **SHOULD** be rejected with a clear message.

### RF-4 Dates are validated, never thrown on
- `validateClaimFile` **MUST** reject any `date` that is not a real `YYYY-MM-DD` calendar date (e.g. `2024-02-30`, `not-a-date`) with `INVALID_CLAIM_FILE` and a message naming the item index.
- `evaluate` **MUST NOT** throw for any input (extend the property test with arbitrary strings for `date`).

### RF-5 Missing subjects do not break the file
- The pending panel **MUST** show an editable Subject field, prefilled with the extracted subject, else the file name without extension.
- Confirm **MUST** stay disabled while Subject is empty.

### RF-6 Validation errors are visible
- When `evaluate` returns a `ValidationError`, the UI **MUST** show it (role="alert", en + uk) instead of rendering a blank, not-ready state.

### RF-7 Local calendar date
- "Today" **MUST** be the user's local calendar date (`YYYY-MM-DD` from local year/month/day), in one shared helper used by App and DocumentsPanel.

### RF-8 Portable real-document test
- `realDocs.test.ts` **MUST** resolve the pdf.js worker relative to the installed package (e.g. `createRequire(import.meta.url).resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')`), with no absolute user path.

## Out of scope
- No new rule packs, no eligibility statements, no server calls.
- Subject-mismatch contradictions (listed in the FEMA source notes) are a follow-up, not part of this fix.
