# Implementation Plan

## Context

- **Build/test command**: `npm test` (runs `vitest run`)
- **Type check**: `npx tsc --noEmit`
- **Baseline**: 8 test files, 46 tests, all passing; `tsc --noEmit` exits 0.
- **No React, pdfjs-dist, or @testing-library packages are installed yet** — they must be added before the code that uses them is written.
- The schema uses `"additionalProperties": false` on both `RulePack` and `RulePackRule` — every new field must be declared there or it will fail `validateRulePack`.
- `vite.config.ts` currently only configures Vitest (`test: { globals: true }`). The UI requires a full Vite + React build config and an `index.html` entry point at the repo root.
- `tsconfig.json` has `"lib": ["ES2020"]` and `"include": ["src/**/*.ts"]` — UI `.tsx` files are outside the current include; the tsconfig must be updated to cover `.tsx`.

---

## Feature 1 — Rule packs

- [ ] 1. **Extend the schema and types to add `sourceUrl` and `disclaimer`.**

  In `src/schemas/rulePack.schema.json`:
  - Add `"sourceUrl": { "type": "string", "minLength": 1 }` as an optional property in the top-level `properties` block (the pack object).
  - Add `"disclaimer": { "$ref": "#/$defs/LocalizedString" }` as an optional property in the top-level `properties` block.
  - Add `"sourceUrl": { "type": "string", "minLength": 1 }` as an optional property inside the `RulePackRule` definition in `$defs`.
  - Both `RulePack` and `RulePackRule` have `"additionalProperties": false`, so each new field must be listed explicitly in `properties` even though it is not in `required`.

  In `src/engine/types.ts`:
  - Add `sourceUrl?: string` to the `RulePackRule` interface (after `description`).
  - Add `sourceUrl?: string` and `disclaimer?: LocalizedString` to the `RulePack` interface (after `rules`).

  Files: `src/schemas/rulePack.schema.json`, `src/engine/types.ts`

  Verify: `npm test` — all 46 existing tests still pass (the new fields are optional so no existing fixtures break). `npx tsc --noEmit` exits 0.

- [ ] 2. **Create `src/rulepacks/fema-individual-assistance.json`.**

  The file must validate against the extended schema (`validateRulePack` returns the typed object, not an error).

  Pack-level fields:
  - `id`: `"fema-individual-assistance-v1"`
  - `version`: `"1.0.0"`
  - `label`: `{ "en": "FEMA Individual Assistance", "uk": "FEMA Індивідуальна допомога" }`
  - `sourceUrl`: `"https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision"`
  - `disclaimer`: `{ "en": "Example rules, not official. Evidence Ghost does not decide eligibility.", "uk": "Приклади правил, не офіційні. Evidence Ghost не визначає право на отримання допомоги." }`

  Six rules, in this order. Each rule carries `"sourceUrl": "https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision"` and bilingual `description`:

  | id | requiredType | extras |
  |---|---|---|
  | `fema-01` | `proof_of_occupancy` | — |
  | `fema-02` | `proof_of_ownership` | `"contradicts": ["proof_of_occupancy"]` |
  | `fema-03` | `insurance_document` | — |
  | `fema-04` | `proof_of_identity` | — |
  | `fema-05` | `third_party_authorization` | — |
  | `fema-06` | `appeal_support` | `"maxAgeDays": 60` |

  Description strings (`en` / `uk`) for each rule:
  - `fema-01`: `"Proof of occupancy — utility bill, lease, or driver's licence showing primary residence"` / `"Підтвердження проживання — рахунок за комунальні послуги, договір оренди або водійське посвідчення"`
  - `fema-02`: `"Proof of ownership — mortgage, deed, insurance document, or tax receipt"` / `"Підтвердження права власності — іпотека, акт, страховий документ або квитанція про сплату податку"`
  - `fema-03`: `"Insurance document — settlement letter, denial letter, or policy coverage statement"` / `"Страховий документ — лист про врегулювання, лист про відмову або виписка зі страхового полісу"`
  - `fema-04`: `"Proof of identity — government-issued identification document"` / `"Підтвердження особи — документ, що посвідчує особу, виданий державним органом"`
  - `fema-05`: `"Third-party authorisation — signed statement authorising the representative to act on the applicant's behalf"` / `"Уповноваження третьої особи — підписана заява, що уповноважує представника діяти від імені заявника"`
  - `fema-06`: `"Appeal support — repair bid, condemnation notice, or other documentation supporting the basis for appeal"` / `"Документи для оскарження — кошторис ремонту, акт про знесення або інша документація, що обґрунтовує підставу для оскарження"`

  File: `src/rulepacks/fema-individual-assistance.json`

  Verify: `npm test` — all 46 existing tests still pass (this step adds no new test file; schema validation is covered by the test added in item 4). `npx tsc --noEmit` exits 0.

- [ ] 3. **Create `src/rulepacks/rd4u-a3-1.json`.**

  The file must validate against the extended schema.

  Pack-level fields:
  - `id`: `"rd4u-a3-1-v1"`
  - `version`: `"1.0.0"`
  - `label`: `{ "en": "RD4U A3.1 — Damage to Residential Property", "uk": "РД4У А3.1 — Пошкодження житлової нерухомості" }`
  - `sourceUrl`: `"https://rd4u.coe.int/en/a3.1-damage-or-destruction-of-residential-immovable-property"`
  - `disclaimer`: `{ "en": "Example rules, not official. The Register of Damage mandates no specific document types.", "uk": "Приклади правил, не офіційні. Реєстр збитків не визначає конкретних видів документів." }`

  Four rules, each carrying `"sourceUrl": "https://rd4u.coe.int/en/a3.1-damage-or-destruction-of-residential-immovable-property"` and bilingual `description`:

  | id | requiredType | extras |
  |---|---|---|
  | `rd4u-01` | `ownership_document` | — |
  | `rd4u-02` | `damage_evidence` | — |
  | `rd4u-03` | `repair_evidence` | — |
  | `rd4u-04` | `registration_attempt` | — |

  Description strings (`en` / `uk`):
  - `rd4u-01`: `"Ownership document — State Registry entry, title document, court decision, inheritance certificate, sale-purchase contract, deed of gift, or technical passport"` / `"Правовстановлюючий документ — запис у Держреєстрі прав, правовстановлюючий документ, рішення суду, свідоцтво про спадщину, договір купівлі-продажу, договір дарування або технічний паспорт"`
  - `rd4u-02`: `"Damage evidence — court decision, police report, State Emergency Service act, military administration report, local authority act, media report, or witness testimony"` / `"Докази пошкодження — рішення суду, поліцейський протокол, акт ДСНС, звіт військової адміністрації, акт органу місцевого самоврядування, медіаматеріали або свідчення"`
  - `rd4u-03`: `"Repair evidence (optional) — repair contract, completion certificate, receipt, or photos; for self-repair include material receipts and photos"` / `"Докази ремонту (необов'язково) — договір підряду, акт виконаних робіт, квитанція або фотографії; для власноручного ремонту — чеки на матеріали та фото"`
  - `rd4u-04`: `"Registration attempt (required only when title is unregistered and registration is impossible) — registration application and denial, or explanation of why registration is impossible"` / `"Спроба реєстрації (потрібна лише якщо право власності не зареєстроване і реєстрація неможлива) — заява про реєстрацію та відмова, або пояснення причин неможливості реєстрації"`

  File: `src/rulepacks/rd4u-a3-1.json`

  Verify: `npm test` — 46 existing tests pass. `npx tsc --noEmit` exits 0.

- [ ] 4. **Add rule-pack validation test for both new packs.**

  Create `src/engine/__tests__/rulepacks.test.ts`. It imports both JSON files with `with { type: 'json' }` (following the pattern in `fixtures.test.ts`) and calls `validateRulePack` on each. Assert that `isValidationError(result)` is `false` for each. This directly verifies the "both rule pack JSON files validate against the extended schema via validateRulePack" completion requirement.

  File: `src/engine/__tests__/rulepacks.test.ts`

  Verify: `npm test` — 2 new tests added, all tests pass. `npx tsc --noEmit` exits 0.

---

## Feature 2 — Document intake (`src/intake/`)

- [ ] 5. **Install `pdfjs-dist` and add `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `react`, `react-dom`, `@types/react`, `@types/react-dom` as dependencies** (needed before writing any intake or UI code so TypeScript can resolve the imports).

  Run:
  ```
  npm install pdfjs-dist
  npm install --save-dev @testing-library/react @testing-library/jest-dom @testing-library/user-event react react-dom @types/react @types/react-dom @vitejs/plugin-react
  ```

  Also update `tsconfig.json`:
  - Add `"DOM"` to the `lib` array (required for `File`, `Blob`, `fetch` types used by pdfjs and the browser intake module).
  - Add `"jsx": "react-jsx"` to `compilerOptions`.
  - Change `"include"` to `["src/**/*.ts", "src/**/*.tsx"]`.

  Also update `vite.config.ts` to add the React plugin and configure Vitest's jsdom environment for UI tests:
  ```ts
  import { defineConfig } from 'vitest/config';
  import react from '@vitejs/plugin-react';

  export default defineConfig({
    plugins: [react()],
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/ui/__tests__/setup.ts'],
    },
  });
  ```

  Create `src/ui/__tests__/setup.ts`:
  ```ts
  import '@testing-library/jest-dom';
  ```

  Files: `package.json` (modified by npm install), `tsconfig.json`, `vite.config.ts`, `src/ui/__tests__/setup.ts`

  Verify: `npm test` — all existing 46+ tests still pass (engine tests are unaffected by jsdom). `npx tsc --noEmit` exits 0.

- [ ] 6. **Create `src/intake/extract.ts`.**

  Export one function:
  ```ts
  export async function extractText(file: File): Promise<string>
  ```

  Implementation:
  - If `file.type === 'text/plain'` or `file.name.endsWith('.txt')`: return `await file.text()`.
  - If `file.type === 'application/pdf'` or `file.name.endsWith('.pdf')`: load pdfjs-dist (import `* as pdfjsLib from 'pdfjs-dist'`), call `pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise`, then iterate pages calling `page.getTextContent()`, join each item's `str` values with `' '`, join pages with `'\n'`, and return the result.
  - All other types: return `''`.
  - No Node `fs` calls — `File.text()` and `File.arrayBuffer()` are browser Web APIs.

  File: `src/intake/extract.ts`

  Verify: `npm test` — all existing tests still pass (no new tests for `extractText` are required by the spec; it is an async browser I/O wrapper tested indirectly via the UI). `npx tsc --noEmit` exits 0.

- [ ] 7. **Create `src/intake/classify.ts`.**

  Export the interface and function:
  ```ts
  import type { RulePack } from '../engine/types.js';

  export interface ClassificationResult {
    suggestedType: string;
    confidence: 'high' | 'low';
    extractedDate: string | null;
    extractedSubject: string | null;
  }

  export function classifyText(text: string, rulePack: RulePack): ClassificationResult
  ```

  **Keyword map** — a `const KEYWORDS: Record<string, string[]>` covering all 10 evidence types:
  ```
  proof_of_occupancy:      ["utility bill","electric bill","gas bill","lease","driver's license","driver license","primary residence"]
  proof_of_ownership:      ["deed","title","registry","mortgage","tax receipt"]
  insurance_document:      ["insurance","policy","settlement","coverage","insurer"]
  proof_of_identity:       ["passport","identity","identification","national id","birth certificate"]
  third_party_authorization: ["authorization","authorizes","power of attorney","on behalf"]
  appeal_support:          ["appeal","repair bid","condemnation","fema decision"]
  ownership_document:      ["ownership","title document","registry entry","inheritance","sale-purchase","deed of gift"]
  damage_evidence:         ["damage","destruction","police report","court decision","emergency service","shelling","explosion"]
  repair_evidence:         ["repair contract","completion certificate","repair receipt","self-repair","restoration"]
  registration_attempt:    ["registration denied","registration refused","unregistered","registration attempt","denial of registration"]
  ```

  **Type scoring**: lowercase the input text once; for each `requiredType` from the rule pack's `rules` (in pack order), count how many keywords in `KEYWORDS[requiredType] ?? []` appear in the lowercased text. Build a list of `{ type, count }` for all rules. Take the type with the highest count; if all counts are zero, use the first rule's `requiredType` as the default. `confidence` is `"high"` if the winning count ≥ 2, `"low"` otherwise.

  **Date extraction**: apply three regex patterns (in this priority order) to the original text; return the first ISO 8601 string found, or `null`:
  1. `MM/DD/YYYY` → `/\b(\d{2})\/(\d{2})\/(\d{4})\b/` — convert to `YYYY-MM-DD`
  2. `YYYY-MM-DD` → `/\b(\d{4})-(\d{2})-(\d{2})\b/` — return as-is
  3. Written month → `/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i` — convert to `YYYY-MM-DD`

  **Subject extraction**: split text into lines; for each line in order, apply `/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\b/` to find the first occurrence of two or more title-case words; skip lines where that match appears in the stop list `["January","February","March","April","May","June","July","August","September","October","November","December"]`; return the first qualifying match as a trimmed string, or `null` if none.

  File: `src/intake/classify.ts`

  Verify: `npm test` — all existing engine tests still pass. `npx tsc --noEmit` exits 0.

- [ ] 8. **Create `src/intake/__tests__/classify.test.ts`.**

  Five tests covering the cases specified:

  1. `classifyText("utility bill for primary residence", femaPackFixture)` → `{ suggestedType: "proof_of_occupancy", confidence: "high" }` (2 keyword hits: "utility bill" + "primary residence").
  2. `classifyText("deed of the property", rd4uPackFixture)` → `{ suggestedType: "ownership_document", confidence: "low" }` (1 keyword hit: "deed of gift" is not present; "deed" is a keyword for `proof_of_ownership` in the FEMA map, not `ownership_document` — but against the rd4u pack, only `ownership_document` has "deed of gift" and "sale-purchase"; plain "deed" appears in neither the rd4u-specific keywords... **correction**: the spec says `classifyText("deed" only → suggestedType: "ownership_document", confidence: "low")` — this implies the test must use the rd4u pack (the only pack that has `ownership_document` as a rule) with text containing exactly "deed". Since `ownership_document` keywords include "ownership", "title document", "registry entry", "inheritance", "sale-purchase", "deed of gift", and "deed" alone matches none of them (count=0), all types score 0, so the default fires: first rule's `requiredType` = `"ownership_document"` with `confidence: "low"`. Use `rd4u-a3-1.json` as the pack fixture for this test.
  3. Text containing `"01/15/2024"` → `extractedDate: "2024-01-15"`.
  4. Text with no recognisable keywords against either pack → `confidence: "low"` and `suggestedType` is a non-null string (the first rule's `requiredType`).
  5. Determinism property: calling `classifyText` twice with identical `text` and `rulePack` returns `===`-equal results (compare with `toEqual`).

  Import both JSON packs with `with { type: 'json' }` and pass them through `validateRulePack` to get typed `RulePack` values for the fixtures, asserting they are not errors.

  File: `src/intake/__tests__/classify.test.ts`

  Verify: `npm test` — 5 new tests pass, total test count increases. `npx tsc --noEmit` exits 0.

---

## Feature 3 — UI (`src/ui/`)

- [ ] 9. **Create the language context and i18n strings.**

  Create `src/ui/context/LangContext.tsx`:
  ```tsx
  import React, { createContext, useContext, useState } from 'react';

  export type Lang = 'en' | 'uk';

  interface LangContextValue {
    lang: Lang;
    toggle: () => void;
  }

  export const LangContext = createContext<LangContextValue>({ lang: 'en', toggle: () => {} });

  export function LangProvider({ children }: { children: React.ReactNode }) {
    const [lang, setLang] = useState<Lang>('en');
    const toggle = () => setLang(l => (l === 'en' ? 'uk' : 'en'));
    return <LangContext.Provider value={{ lang, toggle }}>{children}</LangContext.Provider>;
  }

  export function useLang(): LangContextValue {
    return useContext(LangContext);
  }
  ```

  Create `src/ui/i18n/en.ts` with all English UI strings as a typed `const`:
  ```ts
  export const en = {
    appTitle: 'Evidence Ghost',
    langToggleLabel: 'УК',
    documentsPanel: { heading: 'Documents', dropHint: 'Drop PDF or TXT here', addButton: 'Add', deleteButton: 'Delete', typeLabel: 'Type', dateLabel: 'Date', confirmButton: 'Confirm' },
    ghostView: { heading: 'Claim File View', missingLabel: 'Missing', staleLabel: 'Stale' },
    readinessPanel: { heading: 'What would make this file ready', readyMessage: 'This file meets all requirements.' },
    rulePackSelector: { label: 'Rule pack', resetConfirm: 'Switching rule packs will clear the current claim file. Continue?' },
  } as const;
  ```

  Create `src/ui/i18n/uk.ts` with the Ukrainian equivalents — same shape, same keys, all values in Ukrainian.

  Files: `src/ui/context/LangContext.tsx`, `src/ui/i18n/en.ts`, `src/ui/i18n/uk.ts`

  Verify: `npx tsc --noEmit` exits 0.

- [ ] 10. **Create `src/ui/components/ReadinessPanel.tsx`.**

  Props: `{ conditions: LocalizedString[]; disclaimer: LocalizedString | undefined; ready: boolean }`.
  - Reads `lang` from `useLang()`.
  - Renders the heading from `i18n[lang].readinessPanel.heading`.
  - If `ready` is `true`, renders the confirmation message (`i18n[lang].readinessPanel.readyMessage`) and no list.
  - If `ready` is `false`, renders an unordered list; each `<li>` shows `condition[lang]`.
  - If `disclaimer` is defined, renders it in a `<p>` with a low-contrast class below the list.
  - Use a plain CSS module (`ReadinessPanel.module.css`) or inline a `<style>` tag if CSS modules are not configured — choose CSS modules for consistency with the plan. Create the `.module.css` file alongside the component.

  Files: `src/ui/components/ReadinessPanel.tsx`, `src/ui/components/ReadinessPanel.module.css`

  Verify: `npx tsc --noEmit` exits 0.

- [ ] 11. **Create `src/ui/components/GhostView.tsx`.**

  Props: `{ result: EvaluationResult | null; rulePack: RulePack }`.
  - Reads `lang` from `useLang()`.
  - When `result` is `null`, renders an empty container.
  - For each rule in `rulePack.rules`, compute the card's state:
    - **Contradiction**: `result.contradictions.some(c => c.typeA === rule.requiredType || c.typeB === rule.requiredType)` → red border, label from `result.contradictions` description.
    - **Stale**: `result.staleItems.some(s => s.type === rule.requiredType)` → amber border, label `i18n[lang].ghostView.staleLabel` + expiry date.
    - **Gap**: `result.gaps.some(g => g.missingType === rule.requiredType)` → ghost style (opacity 0.35, dashed border), label `i18n[lang].ghostView.missingLabel`.
    - **Matched**: none of the above → solid card.
  - Animate card transitions with CSS `transition: opacity 0.3s, border-color 0.3s`. Wrap transitions in `@media (prefers-reduced-motion: reduce) { transition: none; }` inside the CSS module.
  - Render each card as a `<article>` with `role="region"` and `aria-label` set to the rule description in the active language.

  Files: `src/ui/components/GhostView.tsx`, `src/ui/components/GhostView.module.css`

  Verify: `npx tsc --noEmit` exits 0.

- [ ] 12. **Create `src/ui/components/DocumentsPanel.tsx`.**

  Props: `{ claimFile: ClaimFile; onChange: (cf: ClaimFile) => void; rulePack: RulePack }`.
  - Reads `lang` from `useLang()`.
  - **Drop zone**: a `<div>` with `onDragOver`, `onDrop`, and `onClick` (to trigger a hidden `<input type="file" accept=".pdf,.txt">` via `ref`). Both drag-and-drop and click must accept `.pdf` and `.txt` files. On file receipt, call `extractText(file)` then `classifyText(text, rulePack)` to build a pending classification.
  - **Pending classification UI**: show the auto-detected `suggestedType` in an editable `<select>` (options: all `requiredType` values from the pack's rules), the `extractedDate` in an `<input type="date">`, and the `extractedSubject` as a read-only preview. A "Confirm" button adds an `EvidenceItem` to the claim file by calling `onChange`. A "Cancel" button discards the pending item.
  - **Evidence list**: render each `EvidenceItem` in `claimFile.evidence` as a row showing `type`, `date`, `source`, and a "Delete" button. Delete calls `onChange` with the item removed.
  - Keyboard accessible: all interactive elements reachable by Tab and activated by Enter/Space.

  Files: `src/ui/components/DocumentsPanel.tsx`, `src/ui/components/DocumentsPanel.module.css`

  Verify: `npx tsc --noEmit` exits 0.

- [ ] 13. **Create `src/ui/App.tsx` and `src/main.tsx`.**

  `src/ui/App.tsx`:
  - Static imports of both rule packs: `import femaPackRaw from '../../src/rulepacks/fema-individual-assistance.json' with { type: 'json' }` — but since App.tsx is inside `src/ui/`, use relative paths `../../rulepacks/fema-individual-assistance.json` and `../../rulepacks/rd4u-a3-1.json`.
  - Validate both on import using `validateRulePack`; throw if either is invalid (a startup invariant, not a runtime error).
  - State: `claimFile: ClaimFile` (initially `{ claimType: 'fema', evidence: [] }`), `selectedPackId: string` (initially `'fema-individual-assistance-v1'`).
  - Derive `activePack` from `selectedPackId`.
  - Derive `result` by calling `evaluate(claimFile, activePack, new Date().toISOString().slice(0, 10))` on every render.
  - **Header**: app title from i18n, a `<select>` for rule pack selection (switching shows `window.confirm(i18n[lang].rulePackSelector.resetConfirm)` and resets `claimFile` on confirmation), and the language toggle button.
  - **Three-panel layout**: `<DocumentsPanel>` left, `<GhostView>` centre, `<ReadinessPanel>` right. Use a CSS grid with `grid-template-columns: 1fr 2fr 1fr` and a media query at `768px` to switch to a single-column stack. Put the grid styles in `src/ui/App.module.css`.
  - Wrap everything in `<LangProvider>`.

  `src/main.tsx`:
  ```tsx
  import React from 'react';
  import ReactDOM from 'react-dom/client';
  import App from './ui/App.js';

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
  ```

  Create `index.html` at repo root:
  ```html
  <!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Evidence Ghost</title>
    </head>
    <body>
      <div id="root"></div>
      <script type="module" src="/src/main.tsx"></script>
    </body>
  </html>
  ```

  Files: `src/ui/App.tsx`, `src/ui/App.module.css`, `src/main.tsx`, `index.html`

  Verify: `npx tsc --noEmit` exits 0. `npm test` — all previously passing tests still pass.

- [ ] 14. **Write UI tests: `GhostView.test.tsx`, `ReadinessPanel.test.tsx`, `LangContext.test.tsx`.**

  All files in `src/ui/__tests__/`.

  **`GhostView.test.tsx`** — two tests:
  1. Render `<GhostView>` inside `<LangProvider>` with a `result` where `gaps=[]`, `staleItems=[]`, `contradictions=[]` (all rules matched) and the FEMA rule pack. Assert that every rule card is present in the DOM and none has the "Missing" label.
  2. Render with one gap in `result.gaps` (the `proof_of_occupancy` rule absent). Assert that at least one element with the text matching `i18n.en.ghostView.missingLabel` ("Missing") is in the document.

  **`ReadinessPanel.test.tsx`** — two tests:
  1. Render `<ReadinessPanel>` with `ready={true}` and empty `conditions`. Assert the ready confirmation message text is in the document.
  2. Render with `ready={false}` and one `condition: { en: 'Provide proof of occupancy', uk: '...' }`. Assert that "Provide proof of occupancy" appears in the document.

  **`LangContext.test.tsx`** — one test:
  - Render a component that reads `lang` from `useLang()` and renders it as text, plus a toggle button that calls `toggle()`. Assert initial text is `"en"`. Click the button. Assert text changes to `"uk"`.

  Construct minimal `EvaluationResult` fixtures inline — do not import from engine tests.

  Files: `src/ui/__tests__/GhostView.test.tsx`, `src/ui/__tests__/ReadinessPanel.test.tsx`, `src/ui/__tests__/LangContext.test.tsx`

  Verify: `npm test` — all tests pass, including the 5 new UI tests. Total test count ≥ 59. `npx tsc --noEmit` exits 0.

---

## Digest

### Files touched and blocks changed

| File | Block / signature | Test covering it |
|---|---|---|
| `src/schemas/rulePack.schema.json` | `properties` (top-level, adds `sourceUrl`, `disclaimer`); `$defs.RulePackRule.properties` (adds `sourceUrl`) | `rulepacks.test.ts` items 1-2 — `validateRulePack` called on both new packs |
| `src/engine/types.ts` | `RulePackRule` interface (line ~20, adds `sourceUrl?: string`); `RulePack` interface (line ~27, adds `sourceUrl?: string`, `disclaimer?: LocalizedString`) | `rulepacks.test.ts`; `validate.test.ts` (unchanged, still passes) |
| `src/rulepacks/fema-individual-assistance.json` | New file | `rulepacks.test.ts` test 1 |
| `src/rulepacks/rd4u-a3-1.json` | New file | `rulepacks.test.ts` test 2 |
| `src/engine/__tests__/rulepacks.test.ts` | New file — 2 tests | itself |
| `tsconfig.json` | `lib` array (add `"DOM"`), new `"jsx": "react-jsx"`, `include` array (add `"src/**/*.tsx"`) | `npx tsc --noEmit` |
| `vite.config.ts` | Add `react()` plugin; add `test.environment: 'jsdom'`, `test.setupFiles` | `npm test` |
| `src/ui/__tests__/setup.ts` | New file — imports `@testing-library/jest-dom` | Vitest setup |
| `src/intake/extract.ts` | `extractText(file: File): Promise<string>` | Indirectly via UI integration |
| `src/intake/classify.ts` | `classifyText(text: string, rulePack: RulePack): ClassificationResult`; `KEYWORDS` map | `classify.test.ts` |
| `src/intake/__tests__/classify.test.ts` | New file — 5 tests | itself |
| `src/ui/context/LangContext.tsx` | `LangProvider`, `useLang`, `LangContext` | `LangContext.test.tsx` |
| `src/ui/i18n/en.ts` | All English UI strings | `GhostView.test.tsx`, `ReadinessPanel.test.tsx` |
| `src/ui/i18n/uk.ts` | All Ukrainian UI strings | `LangContext.test.tsx` toggle test |
| `src/ui/components/ReadinessPanel.tsx` | `ReadinessPanel({ conditions, disclaimer, ready })` | `ReadinessPanel.test.tsx` |
| `src/ui/components/ReadinessPanel.module.css` | New file | visual only |
| `src/ui/components/GhostView.tsx` | `GhostView({ result, rulePack })` | `GhostView.test.tsx` |
| `src/ui/components/GhostView.module.css` | New file — card states, transitions, reduced-motion | visual only |
| `src/ui/components/DocumentsPanel.tsx` | `DocumentsPanel({ claimFile, onChange, rulePack })` | `npm test` (compile only) |
| `src/ui/components/DocumentsPanel.module.css` | New file | visual only |
| `src/ui/App.tsx` | `App()` — layout, state, rule pack selector | `npm test` (compile only) |
| `src/ui/App.module.css` | Grid layout, responsive breakpoint | visual only |
| `src/main.tsx` | ReactDOM entry point | `npx tsc --noEmit` |
| `index.html` | Vite HTML entry at repo root | `npx tsc --noEmit` (not compiled but required by Vite) |
| `src/ui/__tests__/GhostView.test.tsx` | 2 tests | itself |
| `src/ui/__tests__/ReadinessPanel.test.tsx` | 2 tests | itself |
| `src/ui/__tests__/LangContext.test.tsx` | 1 test | itself |

### Verified today (baseline)
- Build command: `npx tsc --noEmit` — exits 0
- Test command: `npm test` (= `vitest run`) — 8 test files, 46 tests, all pass
