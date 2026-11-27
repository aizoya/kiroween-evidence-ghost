# Readiness fixes: design

## Schema and types
- `src/schemas/rulePack.schema.json`: add `"optional": { "type": "boolean" }` to `RulePackRule.properties` (`additionalProperties: false` stays).
- `src/engine/types.ts`: `optional?: boolean` on `RulePackRule`.

## Engine
- `gaps.ts`: skip rules where `rule.optional === true`.
- `validate.ts`: add `isCalendarDate(s)`: matches `^\d{4}-\d{2}-\d{2}$` and round-trips through `Date.UTC(y, m-1, d)` to the same y/m/d. Use it in `validateEvidenceItem`.
- `staleness.ts`: unchanged logic; it is now only reached with valid dates.
- `evaluate.ts`: unchanged. `ready` stays `gaps = 0 && stale = 0 && contradictions = 0`, which is now reachable for FEMA.

## Rule pack
- `fema-02`: delete `contradicts`.
- `fema-05`: add `"optional": true`; description en: "Third-party authorisation (only if someone else files for you) — signed statement ..."; matching uk text.
- Bump pack `version` to `1.1.0`. Update `docs/rulepack-sources/fema-individual-assistance.md` with a short change note.

## Shared helper
- `src/ui/today.ts`: `export function localToday(d = new Date()): string` returning local `YYYY-MM-DD`.

## UI
- `DocumentsPanel.tsx`
  - Pending item keeps `date: ''` when none was extracted (no fallback).
  - Shows `t.noDateFound` under the date input when `date` is empty; shows `t.futureDate` when date > `localToday()`.
  - Subject becomes an `<input id="pending-subject">`, prefilled with extracted subject or `file.name` minus extension.
  - Confirm `disabled` unless `isCalendarDate(date) && date <= localToday() && subject.trim() !== ''`.
  - `handleConfirm` stores `pending.date` and `pending.subject.trim()` as-is.
- `App.tsx`: use `localToday()`; when `evaluate` returns a `ValidationError`, render `<div role="alert">{t.validationError}</div>` with the message.
- `GhostView.tsx`: optional rules without evidence render as a muted "If it applies" card, not a ghost gap.
- i18n `en.ts` / `uk.ts`: add `documentsPanel.noDateFound`, `documentsPanel.futureDate`, `ghostView.optionalLabel`, `validationError`.

## Tests
- `rulepacks.test.ts`: complete FEMA claim (fema-01..04 and fema-06, dated within 60 days) → `ready: true`, no contradictions. Same claim plus fema-05 → still ready.
- `gaps.test.ts`: optional rule never yields a gap.
- `validate.test.ts`: `2024-02-30`, `24-1-1`, `not-a-date`, `""` → `INVALID_CLAIM_FILE`; `2024-02-29` passes.
- `properties.test.ts`: `evaluate` never throws for arbitrary `date` strings; monotonicity properties still hold with optional rules in the pack.
- New `DocumentsPanel.test.tsx`: no-date document → message shown, Confirm disabled; entering a date enables it; stored item has the entered date, not today. Empty subject → prefilled with file name.
- `realDocs.test.ts`: portable worker path; suite passes on a clean clone.
