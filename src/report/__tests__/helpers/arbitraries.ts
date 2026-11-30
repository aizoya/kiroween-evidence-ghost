/** fast-check generators shared by the export, import and storage property tests. */
import fc from 'fast-check';
import type { AppState } from '../../transfer.js';
import type { EvidenceItem, RulePack } from '../../../engine/types.js';
import { validateRulePack, isValidationError } from '../../../engine/validate.js';
import femaRaw from '../../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { allRequired } from './allRequired.js';

export const fema: RulePack = (() => {
  const r = validateRulePack(allRequired(femaRaw));
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();

export const SAVED = '2026-11-27';
const pad = (n: number) => String(n).padStart(2, '0');

export const dateArb = fc
  .tuple(fc.integer({ min: 1990, max: 2090 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
  .map(([y, m, d]) => `${y}-${pad(m)}-${pad(d)}`);

/** Any characters at all, including quotes, newlines, emoji and lone surrogates. */
export const text = (max = 40) => fc.string({ unit: 'binary', minLength: 1, maxLength: max });

const types = [...fema.rules.map(r => r.requiredType), 'holiday_photo'];

export const evidenceItemArb: fc.Arbitrary<EvidenceItem> = fc
  .record({
    type: fc.oneof(fc.constantFrom(...types), text(20)),
    date: dateArb,
    source: text(),
    subject: text(),
    pageCount: fc.option(fc.integer({ min: 1, max: 500 }), { nil: undefined }),
    pageNames: fc.option(fc.array(text(20), { minLength: 2, maxLength: 5 }), { nil: undefined }),
    guidance: fc.option(fc.boolean(), { nil: undefined }),
    unverified: fc.option(fc.subarray(['date', 'subject'] as const), { nil: undefined }),
  })
  .map(r => {
    const out: EvidenceItem = { type: r.type, date: r.date, source: r.source, subject: r.subject };
    if (r.pageCount !== undefined) out.pageCount = r.pageCount;
    if (r.pageNames !== undefined) out.pageNames = r.pageNames;
    if (r.guidance !== undefined) out.guidance = r.guidance;
    if (r.unverified !== undefined && r.unverified.length > 0) out.unverified = [...r.unverified];
    return out;
  });

export const stateArb: fc.Arbitrary<AppState> = fc.record({
  rulePackId: fc.constant(fema.id),
  rulePackVersion: fc.constant(fema.version),
  claimFile: fc.record({
    claimType: fc.constant('fema-individual-assistance'),
    evidence: fc.array(evidenceItemArb, { maxLength: 8 }),
  }),
  appeal: fc.record({
    applicationNumber: fc.string({ maxLength: 60 }),
    disasterNumber: fc.string({ maxLength: 60 }),
    decisionLetterDate: fc.oneof(fc.constant(''), dateArb),
    pages: fc.oneof(fc.constant(null), fc.integer({ min: 1, max: 200 })),
  }),
});
