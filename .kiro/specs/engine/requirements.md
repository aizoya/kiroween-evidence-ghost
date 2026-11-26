# Engine Requirements

## Overview

The engine is the pure-function core of Evidence Ghost. It accepts a claim file and a rule pack, then produces a structured evaluation result describing gaps, stale items, contradictions, and the conditions that would make the file ready. It performs no I/O, holds no state, and never asserts eligibility or approval.

---

## Requirements

### REQ-1 Claim file ingestion

**MUST** accept a claim file as a plain TypeScript value conforming to the `ClaimFile` type. A claim file contains:
- a claim type identifier (string)
- zero or more evidence items, each with: type (string), date (ISO 8601 string), source (string), subject (string)

**MUST** reject claim files that fail type validation and return a typed error rather than throwing.

**MUST NOT** read from disk, make network calls, or write to any external sink.

---

### REQ-2 Rule pack ingestion

**MUST** accept a rule pack as a plain TypeScript value conforming to the `RulePack` type. A rule pack contains:
- a pack identifier and version
- a human-readable label in English and Ukrainian
- one or more rules, each specifying: a required evidence type, optionally a maximum age in days (staleness threshold), optionally a list of evidence types that contradict it, and a human-readable description in English and Ukrainian

**MUST** validate the rule pack against a JSON Schema before evaluation begins, returning a typed `ValidationError` if the pack is malformed.

**MUST NOT** load rule packs from disk or network; callers supply the parsed value.

---

### REQ-3 Gap detection

**MUST** identify every rule whose required evidence type has no matching item in the claim file.

A gap **MUST** list: the rule identifier, the missing evidence type, and the human-readable rule description.

---

### REQ-4 Staleness detection

**MUST** identify every evidence item whose `date` falls outside the maximum age window defined by its matching rule, relative to the evaluation date supplied by the caller.

A stale item **MUST** list: the evidence type, the item's date, the rule's maximum age in days, and the computed expiry date.

**MUST** accept the evaluation date as an explicit parameter (not `Date.now()`), so evaluations are deterministic given the same inputs.

---

### REQ-5 Contradiction detection

**MUST** identify every pair of evidence items where one item's type appears in the other rule's contradiction list.

A contradiction **MUST** list: the two evidence types involved and the rule that defines the conflict.

---

### REQ-6 Readiness conditions

**MUST** produce a list of human-readable conditions (English and Ukrainian) that, if satisfied, would make the claim file ready.

A claim file is ready when: there are no gaps, no stale items, and no contradictions.

Readiness conditions **MUST** be derived only from active gaps, stale items, and contradictions in the current evaluation; they **MUST NOT** be stored or cached between calls.

---

### REQ-7 Evaluation result shape

The evaluation result **MUST** be a plain TypeScript value (no classes) with these fields:
- `ready: boolean` — true only when gaps, staleItems, and contradictions are all empty
- `gaps: Gap[]`
- `staleItems: StaleItem[]`
- `contradictions: Contradiction[]`
- `readinessConditions: LocalizedString[]`
- `evaluatedAt: string` — ISO 8601 of the evaluation date supplied by the caller

**MUST NOT** include any derived status flag that is set by logic outside this result (status is always recomputed, never stored).

---

### REQ-8 Localization

All human-facing strings in the result **MUST** be returned as `LocalizedString` objects with both `en` and `uk` fields populated.

The engine **MUST NOT** embed hardcoded display strings; all labels come from the rule pack.

---

### REQ-9 Determinism and purity

Given identical inputs (claim file, rule pack, evaluation date), the engine **MUST** return an identical result every time.

The result **MUST NOT** depend on evaluation order of evidence items or rules.

The engine **MUST** be a set of pure exported functions with no module-level mutable state.

---

### REQ-10 No eligibility or legal statements

The engine **MUST NOT** produce any output string that asserts, implies, or suggests eligibility, approval, or legal standing.

Rule pack descriptions loaded verbatim from a pack are the responsibility of the pack author; the engine applies them as-is without augmenting them with eligibility language.

---

### REQ-11 Synthetic data constraint

No test fixture, example claim file, or example rule pack in the repository **MUST** contain real-looking personal names paired with ID numbers or document numbers.

---

### REQ-12 Property-based test coverage

The engine implementation **MUST** be accompanied by property-based tests (fast-check) verifying:
- **Determinism**: same inputs always produce the same result
- **Order independence**: shuffling evidence items or rules does not change the result
- **Idempotence**: evaluating twice with the same inputs returns equal results
- **Monotonicity (adding evidence)**: adding a valid evidence item never introduces new gaps
- **Monotonicity (removing evidence)**: removing an evidence item never removes existing gaps
