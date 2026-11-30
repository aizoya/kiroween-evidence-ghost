# Feature Review — Rule Packs, Document Intake, UI (Pass 2)

## Recorded verification evidence

- **npm test**: 13 test files, 58 tests, all passed (commit message, both commits).
- **npx tsc --noEmit**: exit 0 (both commits).

---

## Prior findings and their resolution

**F1 — Hardcoded "Expires:" string in GhostView (GhostView.tsx:66)**
Resolved in HEAD (3ca3fc4). `expiryDateLabel: 'Expires:'` added to `src/ui/i18n/en.ts`; `expiryDateLabel: 'Дійсний до:'` added to `src/ui/i18n/uk.ts`. GhostView.tsx line 63 now renders `{t.expiryDateLabel} {expiryDate}` using the looked-up key. No string literal remains.

**F2 — React 19 installed, spec requires React 18**
Resolved in HEAD. `package.json` now declares `react@^18.3.1`, `react-dom@^18.3.1`, `@types/react@^18.3.32`, `@types/react-dom@^18.3.7`, `@testing-library/react@^14.3.1`. Confirmed by reading `package.json` directly.

---

## Feature 1 — Schema Extension

`src/schemas/rulePack.schema.json`: `sourceUrl` (string, minLength: 1) and `disclaimer` (`$ref: LocalizedString`) added to top-level properties; `sourceUrl` added to `RulePackRule` properties. All new fields are optional; `additionalProperties: false` retained at both levels. Backward-compatible.

`src/engine/types.ts`: `sourceUrl?: string` on `RulePackRule`; `sourceUrl?: string` and `disclaimer?: LocalizedString` on `RulePack`. Matches schema exactly.

## Feature 1 — Rule Packs

**fema-individual-assistance.json**: six rules — `proof_of_occupancy`, `proof_of_ownership` (contradicts `proof_of_occupancy`), `insurance_document`, `proof_of_identity`, `third_party_authorization`, `appeal_support` (maxAgeDays: 60). Each rule has bilingual `description` and `sourceUrl`. Pack has `sourceUrl` and `disclaimer` (en + uk). No real personal names or ID numbers. Passes `validateRulePack` (confirmed by `rulepacks.test.ts`).

**rd4u-a3-1.json**: four rules — `ownership_document`, `damage_evidence`, `repair_evidence`, `registration_attempt`. Each rule has bilingual `description` and `sourceUrl`. Pack `disclaimer` notes no specific document types mandated (en + uk). No real personal names or ID numbers. Passes `validateRulePack`.

## Feature 2 — Document Intake

`extract.ts`: `.txt`/`text/plain` → `File.text()`; `.pdf`/`application/pdf` → `pdfjs-dist` page-by-page; other types → empty string.

`classify.ts`: deterministic keyword map covers all 10 evidence types from both packs (`proof_of_occupancy`, `proof_of_ownership`, `insurance_document`, `proof_of_identity`, `third_party_authorization`, `appeal_support`, `ownership_document`, `damage_evidence`, `repair_evidence`, `registration_attempt`). Confidence `high` ≥ 2 keyword hits, `low` otherwise. Date extraction handles MM/DD/YYYY, YYYY-MM-DD, and written-month formats. Subject extraction uses title-case heuristic with month-name stop list. Zero-match case falls back to first rule in pack (deterministic). Pure function; no side effects.

`classify.test.ts`: five tests — high-confidence match, low-confidence match, date extraction, unknown-text fallback, determinism. Tests load actual pack JSON through `validateRulePack`.

## Feature 3 — UI

All required files present. Three-panel layout via `grid-template-columns: 1fr 2fr 1fr`; responsive breakpoint at 768px collapses to single column.

All UI strings in `en.ts` and `uk.ts`; components look them up via `useLang()`. No hardcoded display strings remain after F1 fix.

Ghost card styling: `.card--ghost` has `border-style: dashed` and `opacity: 0.35`. Correct.

`prefers-reduced-motion`: `GhostView.module.css` contains `@media (prefers-reduced-motion: reduce) { .card { transition: none; } }`. Correct.

Keyboard accessibility: drop zone `<div>` has `role="button"`, `tabIndex={0}`, `onKeyDown` responding to `Enter` and `Space`. `focus-visible` ring defined in `DocumentsPanel.module.css`. Correct.

React 18 confirmed in `package.json`.

UI tests cover `GhostView`, `ReadinessPanel`, `LangContext`.

---

## Verdict

No blockers remain. All prior findings resolved. All stated requirements satisfied.
