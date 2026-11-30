# Engine Tasks

Tasks are ordered so each one builds on the previous. Complete them in sequence; later tasks assume earlier ones pass their tests.

---

## TASK-1 Project scaffold and types

- Create `src/engine/types.ts` with all interfaces from the design: `LocalizedString`, `EvidenceItem`, `ClaimFile`, `RulePackRule`, `RulePack`, `Gap`, `StaleItem`, `Contradiction`, `EvaluationResult`, `ValidationError`.
- Create `src/engine/index.ts` as a barrel that re-exports the public API (types and `evaluate`).
- Set up TypeScript (`tsconfig.json`) and a test runner (Vitest or Jest) with a working `npm test` command.
- Verify: `npm test` runs and exits with no failures (no tests yet, but the build must succeed).

**Acceptance**: `npx tsc --noEmit` exits 0 with no type errors.

---

## TASK-2 Rule pack JSON Schema and validation

- Create `src/schemas/rulePack.schema.json` covering the shape in the design (required fields, type constraints on `maxAgeDays` and `contradicts`).
- Create `src/engine/validate.ts` with:
  - `validateRulePack(value: unknown): RulePack | ValidationError` using AJV
  - `validateClaimFile(value: unknown): ClaimFile | ValidationError` as a structural type guard
- Unit tests in `src/engine/__tests__/validate.test.ts`:
  - valid rule pack returns the parsed pack
  - missing `id` returns `ValidationError` with `code: "INVALID_RULE_PACK"`
  - `maxAgeDays` of `-1` returns `ValidationError`
  - valid claim file passes
  - claim file missing `claimType` returns `ValidationError`

**Acceptance**: all unit tests pass; AJV errors surface as `ValidationError`, not thrown exceptions.

---

## TASK-3 Gap detection

- Create `src/engine/gaps.ts` with `detectGaps(claimFile, rulePack): Gap[]`.
- Output sorted by `ruleId` ascending.
- Unit tests in `src/engine/__tests__/gaps.test.ts`:
  - all required types present → empty array
  - one missing type → one gap with correct `ruleId` and `missingType`
  - multiple missing types → one gap per missing type
  - duplicate evidence items of the same type still satisfy the rule (no phantom gap)

**Acceptance**: unit tests pass; function is a pure export with no side effects.

---

## TASK-4 Staleness detection

- Create `src/engine/staleness.ts` with `detectStaleness(claimFile, rulePack, evaluationDate): StaleItem[]`.
- Output sorted by `type` then `itemDate` ascending.
- Unit tests in `src/engine/__tests__/staleness.test.ts`:
  - rule has no `maxAgeDays` → no stale items emitted
  - evidence item within window → not stale
  - evidence item on the exact expiry date → not stale (boundary: stale means strictly before)
  - evidence item one day past expiry → stale
  - correct `expiryDate` computed and returned

**Acceptance**: unit tests pass; `evaluationDate` is the only source of "today"; no `Date.now()`.

---

## TASK-5 Contradiction detection

- Create `src/engine/contradictions.ts` with `detectContradictions(claimFile, rulePack): Contradiction[]`.
- Output sorted by `typeA` then `typeB` ascending; each pair emitted at most once.
- Unit tests in `src/engine/__tests__/contradictions.test.ts`:
  - no `contradicts` lists → empty array
  - only one side of a conflicting pair present → no contradiction
  - both sides present → one contradiction with correct `typeA`, `typeB`, `ruleId`
  - same logical pair triggered by two different rules → emitted once (deduplication by sorted pair)

**Acceptance**: unit tests pass.

---

## TASK-6 Readiness condition derivation

- Create `src/engine/readiness.ts` with `deriveReadinessConditions(gaps, staleItems, contradictions, rulePack): LocalizedString[]`.
- Unit tests in `src/engine/__tests__/readiness.test.ts`:
  - all empty inputs → empty array
  - one gap → one condition; `en` and `uk` fields both non-empty strings
  - one stale item → one condition containing the expiry date
  - one contradiction → one condition naming both types
  - conditions for gap + stale + contradiction all present in combined output

**Acceptance**: unit tests pass; no hardcoded display strings in the function body (all text constructed from structured fields).

---

## TASK-7 Top-level evaluate() function

- Create `src/engine/evaluate.ts` with `evaluate(claimFile, rulePack, evaluationDate): EvaluationResult | ValidationError`.
- Compose TASK-2 through TASK-6 in the order specified in the design.
- Unit tests in `src/engine/__tests__/evaluate.test.ts`:
  - invalid claim file → `ValidationError` with `code: "INVALID_CLAIM_FILE"`
  - invalid rule pack → `ValidationError` with `code: "INVALID_RULE_PACK"`
  - ready file (no gaps, staleness, contradictions) → `ready: true`, empty arrays
  - file with one gap → `ready: false`, one gap, `readinessConditions` non-empty
  - `evaluatedAt` in result matches the supplied `evaluationDate`

**Acceptance**: unit tests pass; function never throws for invalid input.

---

## TASK-8 Property-based tests

- Create `src/engine/__tests__/properties.test.ts` using fast-check.
- Implement arbitraries for `ClaimFile` and `RulePack` that generate valid synthetic structures (no real names or ID numbers).
- Write the five properties from REQ-12:
  1. **Determinism**: `evaluate(c, p, d) deepEqual evaluate(c, p, d)` for any `(c, p, d)`
  2. **Order independence (evidence)**: shuffling `c.evidence` does not change the result
  3. **Order independence (rules)**: shuffling `p.rules` does not change the result
  4. **Monotonicity (adding evidence)**: adding an item whose type satisfies a gap never introduces new gaps in the result
  5. **Monotonicity (removing evidence)**: removing an evidence item never removes gaps from the result

**Acceptance**: all five properties pass with at least 100 runs each; `npm test` exits 0.

---

## TASK-9 Synthetic fixtures

- Create `src/engine/__tests__/fixtures/` with at least:
  - `minimal.claim.json` — a claim file with one evidence item
  - `ready.claim.json` — a claim file that satisfies `example.rulepack.json` fully
  - `gaps.claim.json` — a claim file missing at least one required type
  - `stale.claim.json` — a claim file with one expired item
  - `example.rulepack.json` — a rule pack with at least three rules, one with `maxAgeDays`, one with `contradicts`, labels in both `en` and `uk`
- Verify no fixture contains a real-looking personal name paired with an ID or document number.
- Write a fixture-validation test that loads each fixture through `validateClaimFile` or `validateRulePack` and asserts it passes.

**Acceptance**: fixture validation test passes; `git diff --name-only` shows no real personal data pattern matches from a simple regex check on the fixture files.

---

## TASK-10 Final integration check

- Run `npx tsc --noEmit` — must exit 0.
- Run `npm test` — all unit, integration, and property tests must pass.
- Confirm `src/engine/index.ts` exports: `evaluate`, `validateClaimFile`, `validateRulePack`, and all types.
- Confirm no engine module imports from `fs`, `path`, `http`, `https`, `node:fs`, or any I/O package.

**Acceptance**: both commands exit 0; a grep for `require('fs')`, `import.*from 'fs'`, `Date.now()`, and `Math.random()` inside `src/engine/` returns no results.
