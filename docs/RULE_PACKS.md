# Rule packs

A rule pack is one JSON file that lists the documents a claim file is checked against. The engine reads only the pack; no rule lives in code. Every pack in this repo is labelled "not official" and points each rule at the public page it was read from.

The schema is `src/schemas/rulePack.schema.json`. The app validates every pack against it at start-up (`validateRulePack` in `src/engine/validate.ts`) and refuses to load a pack that fails.

## Pack fields

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Stable identifier, for example `fema-individual-assistance-v1`. Goes into the readiness summary. |
| `version` | yes | Version string of the pack. Goes into the readiness summary. |
| `label` | yes | Display name, `{ "en": "...", "uk": "..." }`. |
| `rules` | yes | One or more rules (below). |
| `sourceUrl` | no | The public page the pack as a whole was read from. |
| `disclaimer` | no | `{ en, uk }` text shown with the report. Say "not official" here. |
| `lastVerified` | no | `YYYY-MM-DD`: the day someone last read the source and checked the pack against it. Leave it out rather than guess. |
| `notChecked` | no | List of `{ en, uk }` items the pack does not check, shown so nobody mistakes silence for "fine". |

No other fields are allowed (`additionalProperties: false`).

## Rule fields

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique within the pack. |
| `requiredType` | yes | The evidence type that satisfies the rule, for example `proof_of_occupancy`. |
| `description` | yes | `{ en, uk }` text shown on the rule row. |
| `maxAgeDays` | no | Whole days. A required item dated more than this many days before the evaluation date is listed as stale. An item whose date was not read is never counted as stale or fresh. |
| `contradicts` | no | Evidence types that conflict with `requiredType`. If both are present, the report lists a contradiction. |
| `sourceUrl` | no | The public page this rule was read from. Shown on the rule row. |
| `lastVerified` | no | `YYYY-MM-DD`, as for the pack. Shown on the rule row. |
| `necessity` | no | `required` (the default), `recommended` or `conditional`. Only `required` rules can make a file not ready. |
| `appliesWhen` | no | `{ en, uk }` text for a `conditional` rule saying when it applies. The app does not decide that; the person does. |
| `anchorsDeadline` | no | `true` on at most one rule that also has `maxAgeDays`. The report counts the deadline from that document's date (`src/report/deadline.ts`). |

## Evidence types

`requiredType` and `contradicts` use evidence type ids. Local intake assigns a type to each document by keyword match; the keyword lists are in `KEYWORDS` in `src/intake/classify.ts`. The type choices offered to the person when they fix a document come from the active pack's rules, shown with each rule's `description`. A new pack can reuse existing types. A new type with no keyword list still works, but documents of that type are only assigned by hand.

## Example pack

`docs/rule-pack-example/example-generic-checklist.json` is a made-up pack that shows every optional field once. **It belongs to no real program and is not loaded by the app.** `src/engine/__tests__/examplePack.test.ts` checks that it passes the schema and that the engine evaluates it.

## Adding a pack

1. Read the public source and write down, per rule, the line you took it from. Put that note in `docs/rulepack-sources/<pack>.md` with the URL and the date you read it.
2. Write the JSON in `src/rulepacks/`. Fill `lastVerified` only with a date you actually read the source.
3. Import it in `src/ui/App.tsx`, pass it through `validateOrThrow`, and add it to the `PACKS` list.
4. Run `npx vitest run src/ui/__tests__/strings.test.ts` (forbidden wording, English and Ukrainian) and the full test suite.
5. If the source names no document types (as with the Register of Damage for Ukraine), say so in `notChecked` and in the source note instead of inventing them.

## Limits

- A pack is someone's reading of a public page. It can be wrong or go out of date; the dates on each row are there so the reader can judge.
- The engine checks presence, age and declared conflicts only. It does not decide eligibility or the result of any claim.
