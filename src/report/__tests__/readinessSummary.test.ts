// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createHash } from 'node:crypto';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import { readinessSummary, rulePackHash } from '../readinessSummary.js';
import { canonicalJson, sha256Hex } from '../sha256.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };

const fema: RulePack = (() => {
  const r = validateRulePack(femaRaw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();
const TODAY = '2026-12-01';
const item = (type: string, source: string, date = '2026-11-20', extra: Partial<EvidenceItem> = {}): EvidenceItem => ({ type, date, source, subject: `Subject of ${source}`, ...extra });
const make = (evidence: EvidenceItem[], pack = fema, day = TODAY) => {
  const claim: ClaimFile = { claimType: 'fema-individual-assistance', evidence };
  return readinessSummary(claim, pack, evaluate(claim, pack, day) as EvaluationResult);
};
const SAMPLE = [
  item('proof_of_occupancy', 'SECRET-lease-Olena.pdf'),
  item('proof_of_ownership', 'deed-of-Ivan.jpg', '2025-01-02', { unverified: ['date'] }),
  item('insurance_document', 'policy.pdf'),
  item('decision_letter', 'letter.pdf', '2026-11-01'),
];

describe('sha256Hex and canonicalJson', () => {
  it('match known SHA-256 values and Node crypto', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    fc.assert(fc.property(fc.string({ maxLength: 300 }), fc.string({ maxLength: 100, unit: 'grapheme' }), (a, b) => {
      const s = a + b;
      expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
    }), { numRuns: 150 });
  });
  it('sorts keys at every level and drops undefined', () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 2 }], c: undefined } })).toBe('{"a":{"d":[2,{"y":2,"z":1}]},"b":1}');
  });
});

describe('readiness summary', () => {
  it('the same input gives the same bytes', () => {
    expect(make(SAMPLE)).toBe(make(SAMPLE));
  });

  it('property: the order the documents were added in does not change a byte', () => {
    fc.assert(fc.property(fc.shuffledSubarray(SAMPLE, { minLength: SAMPLE.length, maxLength: SAMPLE.length }), shuffled => {
      expect(make(shuffled)).toBe(make(SAMPLE));
    }), { numRuns: 50 });
  });

  it('holds no document text or personal values: no file names, subjects or document dates', () => {
    const text = make(SAMPLE);
    for (const s of ['SECRET', 'Olena', 'Ivan', 'Subject of', '2026-11-20', '2025-01-02', '2026-11-01', '.pdf', '.jpg']) expect(text).not.toContain(s);
    expect(JSON.parse(text).personalValuesIncluded).toBe(false);
  });

  it('carries the pack id, version and a content hash that changes when the rules change', () => {
    const s = JSON.parse(make(SAMPLE));
    expect(s.rulePack).toEqual({ id: fema.id, version: fema.version, sha256: rulePackHash(fema) });
    const edited = { ...fema, rules: fema.rules.map(r => (r.id === 'fema-07' ? { ...r, maxAgeDays: 61 } : r)) };
    expect(rulePackHash(edited)).not.toBe(rulePackHash(fema));
    expect(rulePackHash(fema)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('per-item status, with counts that add up', () => {
    const s = JSON.parse(make(SAMPLE));
    expect(s.requirements.map((r: { ruleId: string; status: string }) => [r.ruleId, r.status])).toEqual([
      ['fema-01', 'present'],
      ['fema-02', 'present'],
      ['fema-07', 'present'],
    ]);
    expect(s.requirements.find((r: { ruleId: string }) => r.ruleId === 'fema-02').needsEye).toBe(true);
    expect(s.notRequired.find((r: { ruleId: string }) => r.ruleId === 'fema-03').supplied).toBe(true);
    const c = s.counts;
    expect(c.present + c.presentUnchecked + c.missing + c.stale + c.conflict).toBe(c.total);
    expect(s.notice).toMatch(/not official/);
  });

  it('a different evaluation date can change the result (the window), and the date is in the file', () => {
    const later = JSON.parse(make(SAMPLE, fema, '2027-03-01'));
    expect(later.evaluatedOn).toBe('2027-03-01');
    expect(later.requirements.find((r: { ruleId: string }) => r.ruleId === 'fema-07').status).toBe('stale');
  });
});
