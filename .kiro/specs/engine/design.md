# Engine Design

## Scope

This document covers the pure-function engine only. UI, persistence, and rule-pack authoring tools are out of scope.

---

## Type model

```
LocalizedString
  en: string
  uk: string

EvidenceItem
  type: string          // e.g. "birth_certificate"
  date: string          // ISO 8601
  source: string
  subject: string

ClaimFile
  claimType: string
  evidence: EvidenceItem[]

RulePackRule
  id: string
  requiredType: string
  maxAgeDays?: number   // staleness window; absent means no staleness check
  contradicts?: string[] // evidence types that conflict with this rule's required type
  description: LocalizedString

RulePack
  id: string
  version: string
  label: LocalizedString
  rules: RulePackRule[]

Gap
  ruleId: string
  missingType: string
  description: LocalizedString

StaleItem
  type: string
  itemDate: string      // ISO 8601
  maxAgeDays: number
  expiryDate: string    // ISO 8601

Contradiction
  typeA: string
  typeB: string
  ruleId: string
  description: LocalizedString

EvaluationResult
  ready: boolean
  gaps: Gap[]
  staleItems: StaleItem[]
  contradictions: Contradiction[]
  readinessConditions: LocalizedString[]
  evaluatedAt: string   // ISO 8601 — the caller-supplied date echoed back

ValidationError
  code: "INVALID_CLAIM_FILE" | "INVALID_RULE_PACK"
  message: string
```

All types are defined as TypeScript interfaces in `src/engine/types.ts`. No classes. All values are plain objects.

---

## Module layout

```
src/
  engine/
    types.ts          — all shared types
    validate.ts       — JSON Schema validation for rule packs; claim file type guard
    gaps.ts           — gap detection
    staleness.ts      — staleness detection
    contradictions.ts — contradiction detection
    readiness.ts      — readiness condition derivation
    evaluate.ts       — top-level `evaluate()` function; composes the above
    index.ts          — public re-exports
  schemas/
    rulePack.schema.json  — AJV-compatible JSON Schema for RulePack
```

Tests mirror this layout under `src/engine/__tests__/`.

---

## evaluate() function

Signature:

```ts
function evaluate(
  claimFile: ClaimFile,
  rulePack: RulePack,
  evaluationDate: string   // ISO 8601
): EvaluationResult | ValidationError
```

Execution order inside `evaluate()`:

1. Validate `claimFile` with the type guard in `validate.ts`; return `ValidationError` on failure.
2. Validate `rulePack` against the JSON Schema; return `ValidationError` on failure.
3. Call `detectGaps(claimFile, rulePack)`.
4. Call `detectStaleness(claimFile, rulePack, evaluationDate)`.
5. Call `detectContradictions(claimFile, rulePack)`.
6. Call `deriveReadinessConditions(gaps, staleItems, contradictions, rulePack)`.
7. Assemble and return `EvaluationResult`.

No step mutates shared state. Each detector function takes only its needed inputs and returns only its output slice.

---

## Gap detection (`gaps.ts`)

```ts
function detectGaps(claimFile: ClaimFile, rulePack: RulePack): Gap[]
```

For each rule in `rulePack.rules`, check whether `claimFile.evidence` contains at least one item whose `type` exactly matches the rule's `requiredType`. If not, emit a `Gap`. The check is a simple set-membership test on `type`; no fuzzy matching.

---

## Staleness detection (`staleness.ts`)

```ts
function detectStaleness(
  claimFile: ClaimFile,
  rulePack: RulePack,
  evaluationDate: string
): StaleItem[]
```

For each rule that has `maxAgeDays` defined, find all evidence items whose `type` matches `requiredType`. For each such item, compute `expiryDate = itemDate + maxAgeDays days`. If `expiryDate < evaluationDate`, emit a `StaleItem`.

Date arithmetic uses only the calendar-day portion of the ISO 8601 strings (compare `YYYY-MM-DD` strings lexicographically after adding days). No time-zone conversion; all dates are treated as calendar days.

---

## Contradiction detection (`contradictions.ts`)

```ts
function detectContradictions(claimFile: ClaimFile, rulePack: RulePack): Contradiction[]
```

For each rule that has a non-empty `contradicts` list, check whether the claim file contains at least one item whose `type` appears in that list **and** at least one item whose `type` matches the rule's `requiredType`. If both are present, emit a `Contradiction`.

Emit each logical pair at most once (deduplicate by sorted `[typeA, typeB]` pair). The rule whose `contradicts` list triggered the finding is recorded as `ruleId`.

---

## Readiness condition derivation (`readiness.ts`)

```ts
function deriveReadinessConditions(
  gaps: Gap[],
  staleItems: StaleItem[],
  contradictions: Contradiction[],
  rulePack: RulePack
): LocalizedString[]
```

One condition per gap: "Provide [description]" (phrasing comes from the rule pack's `description` field, not from the engine).
One condition per stale item: "Renew [type] (expired [expiryDate])" — constructed from structured fields, not free text.
One condition per contradiction: "Resolve conflict between [typeA] and [typeB]" — same approach.

If all three input arrays are empty, return an empty array (the file is ready).

---

## Validation (`validate.ts`)

Rule packs are validated with AJV against `rulePack.schema.json` at the entry point of `evaluate()`. The schema enforces:
- required fields (`id`, `version`, `label`, `rules`)
- `rules` is a non-empty array
- each rule has `id`, `requiredType`, `description` with `en` and `uk`
- `maxAgeDays`, if present, is a positive integer
- `contradicts`, if present, is an array of strings

The claim file is validated with a TypeScript type guard (structural check, no schema file needed).

---

## Error handling

`evaluate()` returns a discriminated union: `EvaluationResult | ValidationError`. Callers distinguish them by checking `'code' in result`. The engine never throws for invalid input; it only throws for programming errors (unreachable branches).

---

## Determinism guarantees

- All detector functions sort their output arrays by a stable key before returning (gap by `ruleId`, stale item by `type` then `itemDate`, contradiction by `typeA` then `typeB`).
- No `Date.now()`, `Math.random()`, or any other non-deterministic call inside the engine.
- No module-level mutable variables.

---

## Dependencies

| Package | Purpose |
|---|---|
| `ajv` | JSON Schema validation of rule packs |
| `fast-check` | Property-based tests (dev dependency) |

No ORM, no HTTP client, no file-system access in the engine modules.

---

## What is explicitly out of scope for the engine

- Reading or writing files
- Rendering or formatting output for display
- Storing evaluation history
- Fetching rule packs from a server
- Any UI component
