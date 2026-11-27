# Feature Review — Rule Packs, Document Intake, UI

## Evidence

**Test results (from commit message, confirmed by spot-check run):**
- 13 test files, 58 tests, all passed.
- `npx tsc --noEmit` recorded as exit 0.

Spot-check re-run of `vitest run` confirmed 58/58 pass.

---

## Feature 1 — Schema Extension

**src/schemas/rulePack.schema.json**
- `sourceUrl` (string, minLength: 1) added to top-level properties — optional, `additionalProperties: false` retained.
- `disclaimer` (`$ref: LocalizedString`) added to top-level properties — optional.
- `sourceUrl` added to `RulePackRule` properties — optional.
- Backward-compatible: no new required fields; existing packs without these fields continue to validate.

**src/engine/types.ts**
- `sourceUrl?: string` added to `RulePackRule`.
- `sourceUrl?: string` and `disclaimer?: LocalizedString` added to `RulePack`.
- Matches schema additions exactly.

## Feature 1 — Rule Packs

**fema-individual-assistance.json**
- Six rules: `proof_of_occupancy`, `proof_of_ownership` (contradicts `proof_of_occupancy`), `insurance_document`, `proof_of_identity`, `third_party_authorization`, `appeal_support` (maxAgeDays: 60). All required by spec.
- Each rule has bilingual `description` (en + uk) and `sourceUrl`.
- Pack has `disclaimer` (en + uk) and `sourceUrl`.
- Passes `validateRulePack` (confirmed by `rulepacks.test.ts`).
- No real personal names or ID numbers present.

**rd4u-a3-1.json**
- Four rules: `ownership_document`, `damage_evidence`, `repair_evidence`, `registration_attempt`.
- Each rule has bilingual `description` and `sourceUrl`.
- Pack has `disclaimer` noting no specific document types mandated (en + uk) and `sourceUrl`.
- Passes `validateRulePack`.
- No real personal names or ID numbers.

## Feature 2 — Document Intake

**src/intake/extract.ts**
- `.txt` / `text/plain` → `File.text()` (UTF-8). Correct.
- `.pdf` / `application/pdf` → `pdfjs-dist` page-by-page extraction.
- Other types → empty string.

**src/intake/classify.ts**
- Deterministic keyword map covers all 10 evidence types from both packs: `proof_of_occupancy`, `proof_of_ownership`, `insurance_document`, `proof_of_identity`, `third_party_authorization`, `appeal_support`, `ownership_document`, `damage_evidence`, `repair_evidence`, `registration_attempt`.
- Confidence `high` when ≥ 2 keywords match, `low` otherwise. Pure function; no side effects.
- Date extraction handles MM/DD/YYYY → ISO, YYYY-MM-DD passthrough, written month "Month D, YYYY".
- Subject extraction uses title-case heuristic; month names filtered via stop list.
- When no keywords match, falls back to first rule in the pack (deterministic default).

**src/intake/__tests__/classify.test.ts**
- 5 unit tests: high-confidence match, low-confidence match, date extraction, unknown-text fallback, determinism assertion.
- Tests load actual rule pack JSON through `validateRulePack`, exercising the full code path.

## Feature 3 — UI

**Files present:** `index.html`, `src/main.tsx`, `vite.config.ts`, `src/ui/App.tsx`, `src/ui/App.module.css`, `src/ui/context/LangContext.tsx`, `src/ui/i18n/en.ts`, `src/ui/i18n/uk.ts`, `src/ui/components/DocumentsPanel.tsx + .module.css`, `src/ui/components/GhostView.tsx + .module.css`, `src/ui/components/ReadinessPanel.tsx + .module.css`, `src/ui/__tests__/GhostView.test.tsx`, `src/ui/__tests__/ReadinessPanel.test.tsx`, `src/ui/__tests__/LangContext.test.tsx`, `src/ui/__tests__/setup.ts`, `src/ui/css.d.ts`.

**Three-panel layout:** `App.module.css` uses `grid-template-columns: 1fr 2fr 1fr`; responsive breakpoint at 768px collapses to single column.

**i18n coverage:** All UI strings (`heading`, `missingLabel`, `staleLabel`, `readyMessage`, `readinessPanel.heading`, `appTitle`, `langToggleLabel`, `documentsPanel.*`, `rulePackSelector.*`) are in `en.ts` and `uk.ts`; components look them up via `useLang()`.

**One hardcoded UI string not in i18n:** `GhostView.tsx` line 66 renders `"Expires: "` as a string literal rather than a key from `i18n[lang].ghostView`. This string is not in `en.ts` or `uk.ts`. The spec says "UI strings are in i18n files, not hardcoded in components." This is a violation of the stated requirement.

**Ghost card styling:**
- `.card--ghost` in `GhostView.module.css`: `border-style: dashed`, `opacity: 0.35`. ✓

**prefers-reduced-motion:**
- `GhostView.module.css` contains `@media (prefers-reduced-motion: reduce) { .card { transition: none; } }`. ✓

**Keyboard accessibility on drop zone:**
- `DocumentsPanel.tsx`: drop zone `<div>` has `role="button"`, `tabIndex={0}`, `onKeyDown` handler responding to `Enter` and `Space`. ✓

**React version:** React 19 (`react@19.3.1`) is installed, not React 18 as required. The spec states "React 18 + Vite + TypeScript SPA". The code functions correctly with React 19, but it does not satisfy the stated version requirement.

**UI tests:**
- `GhostView.test.tsx`: tests matched state (no missing labels) and gap state (Missing label present).
- `ReadinessPanel.test.tsx`: tests ready state and condition list state.
- `LangContext.test.tsx`: tests initial language and toggle.

---

## Summary of Blockers

1. **Hardcoded "Expires:" string in GhostView (GhostView.tsx:66).** The label `"Expires: "` is rendered directly in JSX, not from the i18n files. The `uk` locale will display English. Required fix: add `expiryDateLabel` (or equivalent) to both `en.ts` and `uk.ts`, and reference it in `GhostView.tsx`.

2. **React 19 installed, spec requires React 18.** `package.json` lists `react@^19.3.1` and `react-dom@^19.3.1`; `package-lock.json` resolves to `19.3.1`. The original user request specifies "React 18 + Vite + TypeScript SPA." The app works, but the version does not match the approved requirement.
