// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildReport } from '../buildReport.js';
import { makeEvidenceItem } from '../evidenceItem.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { ClaimFile, EvaluationResult, EvidenceItem, RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import { allRequired } from './helpers/allRequired.js';

const fema = (() => {
  const r = validateRulePack(allRequired(femaRaw));
  if (isValidationError(r)) throw new Error(r.message);
  return r;
})();

const EVAL = '2026-11-27';
const claimOf = (evidence: EvidenceItem[]): ClaimFile => ({ claimType: 'fema-individual-assistance', evidence });
const item = (type: string, date = '2026-11-01', source = `${type}.pdf`, extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  type, date, source, subject: source, ...extra,
});
const report = (evidence: EvidenceItem[], pack: RulePack = fema) => {
  const claim = claimOf(evidence);
  const result = evaluate(claim, pack, EVAL) as EvaluationResult;
  return buildReport(claim, pack, result);
};
const req = (r: ReturnType<typeof report>, ruleId: string) => r.requirements.find(x => x.ruleId === ruleId)!;

describe('buildReport', () => {
  it('an empty claim: every requirement is missing, in pack order, with its source', () => {
    const r = report([]);
    expect(r.requirements.map(x => x.ruleId)).toEqual(fema.rules.map(x => x.id));
    expect(r.requirements.every(x => x.status === 'missing' && x.documents.length === 0)).toBe(true);
    expect(r.summary).toEqual({ total: 7, present: 0, presentUnchecked: 0, missing: 7, stale: 0, conflict: 0 });
    expect(r.missing.map(m => m.ruleId)).toEqual(fema.rules.map(x => x.id));
    expect(r.ready).toBe(false);
    expect(r.evaluatedOn).toBe(EVAL);
    expect(r.conditions).toHaveLength(7);
    expect(r.otherDocuments).toEqual([]);
  });

  it('carries the pack name, version, disclaimer and the evaluation date', () => {
    const r = report([]);
    expect(r.pack.label.en).toBe('FEMA Individual Assistance');
    expect(r.pack.version).toBe('1.0.0');
    expect(r.pack.disclaimer?.en).toContain('not official');
  });

  it('a matching document makes its requirement present and lists the document', () => {
    const r = report([item('proof_of_identity', '2025-05-01', 'id.jpg', { pageCount: 1 })]);
    expect(req(r, 'fema-04').status).toBe('present');
    expect(req(r, 'fema-04').documents).toEqual([
      { source: 'id.jpg', type: 'proof_of_identity', date: '2025-05-01', subject: 'id.jpg', pageCount: 1, pageNames: [], guidance: false, unverified: [] },
    ]);
    expect(r.summary.present).toBe(1);
    expect(r.missing.map(m => m.ruleId)).not.toContain('fema-04');
  });

  it('a decision letter past 60 days is stale, with the end of its window', () => {
    const r = report([item('decision_letter', '2026-01-01', 'letter.pdf')]);
    const q = req(r, 'fema-07');
    expect(q.status).toBe('stale');
    expect(q.windowEnds).toBe('2026-03-02');
    expect(q.documents[0].windowEnds).toBe('2026-03-02');
    expect(r.summary.stale).toBe(1);
  });

  it('a decision letter inside the window is present', () => {
    expect(req(report([item('decision_letter', '2026-11-01')]), 'fema-07').status).toBe('present');
  });

  it('two documents the pack says conflict make both requirements conflict', () => {
    const r = report([item('proof_of_ownership'), item('proof_of_occupancy')]);
    expect(req(r, 'fema-02')).toMatchObject({ status: 'conflict', conflictsWith: ['proof_of_occupancy'] });
    expect(req(r, 'fema-01')).toMatchObject({ status: 'conflict', conflictsWith: ['proof_of_ownership'] });
    expect(r.summary.conflict).toBe(2);
  });

  it('conflict wins over stale, as in the ghost view', () => {
    // Not reachable with the FEMA pack, so build a small pack where both apply.
    const pack: RulePack = {
      id: 'p', version: '1', label: { en: 'p', uk: 'p' },
      rules: [
        { id: 'a', requiredType: 'ta', maxAgeDays: 10, contradicts: ['tb'], description: { en: 'a', uk: 'a' } },
        { id: 'b', requiredType: 'tb', description: { en: 'b', uk: 'b' } },
      ],
    };
    const r = report([item('ta', '2020-01-01'), item('tb')], pack);
    expect(req(r, 'a').status).toBe('conflict');
    expect(req(r, 'a').windowEnds).toBe('2020-01-11');
  });

  it('documents that match no rule are listed as other documents', () => {
    const r = report([item('holiday_photo', '2026-02-02', 'beach.jpg')]);
    expect(r.otherDocuments.map(d => d.source)).toEqual(['beach.jpg']);
    expect(r.requirements.flatMap(x => x.documents)).toHaveLength(0);
  });

  it('passes through guidance, unverified, page count and photo names', () => {
    const r = report([
      item('appeal_support', '2026-11-02', 'guide.pdf', { guidance: true, pageCount: 3 }),
      item('insurance_document', '2026-11-03', 'p1.jpg', { pageNames: ['p1.jpg', 'p2.jpg'], pageCount: 2, unverified: ['subject', 'date'] }),
    ]);
    expect(req(r, 'fema-06').documents[0]).toMatchObject({ guidance: true, pageCount: 3 });
    expect(req(r, 'fema-03').documents[0]).toMatchObject({
      pageNames: ['p1.jpg', 'p2.jpg'],
      pageCount: 2,
      unverified: ['date', 'subject'],
    });
  });

  it('sorts documents by date, then source', () => {
    const r = report([
      item('proof_of_identity', '2026-05-02', 'b.jpg'),
      item('proof_of_identity', '2026-05-01', 'z.jpg'),
      item('proof_of_identity', '2026-05-02', 'a.jpg'),
    ]);
    expect(req(r, 'fema-04').documents.map(d => d.source)).toEqual(['z.jpg', 'a.jpg', 'b.jpg']);
  });

  it('documents that differ only in a flag, a page count or photo names sort the same in either order', () => {
    // Found by the order-independence property: the sort once ignored these fields.
    const base = { type: 'proof_of_identity', date: '2026-05-01', source: 'a.pdf', subject: 'S' };
    const variants: EvidenceItem[][] = [
      [{ ...base, guidance: true }, { ...base }],
      [{ ...base, unverified: ['date'] }, { ...base }],
      [{ ...base, pageCount: 2 }, { ...base }],
      [{ ...base, pageNames: ['a.jpg', 'b.jpg'] }, { ...base, pageNames: ['a.jpg', 'c.jpg'] }],
      [{ ...base, unverified: ['date'] }, { ...base, unverified: ['subject'] }],
    ];
    for (const pair of variants) {
      expect(report([pair[0], pair[1]])).toEqual(report([pair[1], pair[0]]));
    }
  });

  it('lists each public source once, with the rules that use it', () => {
    const r = report([]);
    expect(r.sources).toEqual([
      { url: 'https://www.fema.gov/fact-sheet/8-tips-appealing-femas-decision', ruleIds: ['fema-01', 'fema-02', 'fema-03', 'fema-04', 'fema-05', 'fema-06'] },
      { url: 'https://www.fema.gov/print/pdf/node/696902', ruleIds: ['fema-07'] },
    ]);
    expect(req(r, 'fema-07').sourceUrl).toBe('https://www.fema.gov/print/pdf/node/696902');
  });

  it('falls back to the pack source for a rule without one, and keeps an unused pack source', () => {
    const pack: RulePack = {
      id: 'p', version: '1', label: { en: 'p', uk: 'p' }, sourceUrl: 'https://example.invalid/pack',
      rules: [{ id: 'a', requiredType: 'ta', description: { en: 'a', uk: 'a' } }],
    };
    const r = report([], pack);
    expect(req(r, 'a').sourceUrl).toBe('https://example.invalid/pack');
    expect(r.sources).toEqual([{ url: 'https://example.invalid/pack', ruleIds: ['a'] }]);

    const noRuleUsesIt: RulePack = { ...pack, rules: [{ id: 'a', requiredType: 'ta', sourceUrl: 'https://example.invalid/rule', description: { en: 'a', uk: 'a' } }] };
    expect(report([], noRuleUsesIt).sources.map(s => s.url)).toEqual(['https://example.invalid/pack', 'https://example.invalid/rule']);
  });

  it('a pack with no source has an empty source list', () => {
    const pack: RulePack = { id: 'p', version: '1', label: { en: 'p', uk: 'p' }, rules: [{ id: 'a', requiredType: 'ta', description: { en: 'a', uk: 'a' } }] };
    expect(report([], pack).sources).toEqual([]);
    expect(req(report([], pack), 'a').sourceUrl).toBeUndefined();
  });
});

describe('makeEvidenceItem', () => {
  const base = { sourceName: 'scan.pdf', type: 'proof_of_identity', today: '2026-11-27' };

  it('uses today and the file name when the date and subject are empty, and records that the date was not checked and not read', () => {
    // Task 10 E2 adds dateNotRead: the stored date is only the day the item was added, never the
    // document's date. (This used to expect the same object without that field.)
    expect(makeEvidenceItem({ ...base, date: '', subject: '' })).toEqual({
      type: 'proof_of_identity', date: '2026-11-27', source: 'scan.pdf', subject: 'scan.pdf', unverified: ['date'], dateNotRead: true,
    });
  });

  it('does not flag a date that was found or entered', () => {
    expect(makeEvidenceItem({ ...base, date: '2025-01-02', subject: '' }).unverified).toBeUndefined();
  });

  it('does not list the date twice when it is both missing and from a low-quality scan', () => {
    expect(makeEvidenceItem({ ...base, date: '', subject: '', dateUnverified: true, subjectUnverified: true }).unverified).toEqual(['date', 'subject']);
  });

  it('adds optional fields only when they are known', () => {
    const bare = makeEvidenceItem({ ...base, date: '2025-01-02', subject: 'X', pageCount: undefined });
    expect(Object.keys(bare).sort()).toEqual(['date', 'source', 'subject', 'type']);

    const full = makeEvidenceItem({
      ...base, date: '2025-01-02', subject: 'X', pageCount: 3, pageNames: ['a.jpg', 'b.jpg', 'c.jpg'],
      guidance: true, dateUnverified: true, subjectUnverified: true,
    });
    expect(full).toMatchObject({ pageCount: 3, pageNames: ['a.jpg', 'b.jpg', 'c.jpg'], guidance: true, unverified: ['date', 'subject'] });
  });

  it('does not list a single photo name or a zero page count', () => {
    const one = makeEvidenceItem({ ...base, date: '', subject: '', pageNames: ['a.jpg'], pageCount: 0 });
    expect(one.pageNames).toBeUndefined();
    expect(one.pageCount).toBeUndefined();
  });
});

describe('report properties', () => {
  const types = [...fema.rules.map(r => r.requiredType), 'holiday_photo'];
  const pad = (n: number) => String(n).padStart(2, '0');
  const evidenceArb = fc.array(
    fc.record({
      type: fc.constantFrom(...types),
      y: fc.integer({ min: 2024, max: 2026 }),
      m: fc.integer({ min: 1, max: 11 }),
      d: fc.integer({ min: 1, max: 28 }),
      source: fc.constantFrom('a.pdf', 'b.jpg', 'c.txt', 'd.png'),
      subject: fc.constantFrom('S1', 'S2'),
      guidance: fc.boolean(),
    }),
    { maxLength: 10 },
  ).map(rows =>
    rows.map((r): EvidenceItem => ({
      type: r.type, date: `${r.y}-${pad(r.m)}-${pad(r.d)}`, source: r.source, subject: r.subject,
      ...(r.guidance ? { guidance: true } : {}),
    })),
  );

  it('does not depend on the order the evidence was added', () => {
    fc.assert(
      fc.property(evidenceArb, fc.infiniteStream(fc.nat()), (evidence, rnd) => {
        const shuffled = [...evidence];
        const it = rnd[Symbol.iterator]();
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = (it.next().value as number) % (i + 1);
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        expect(report(shuffled)).toEqual(report(evidence));
      }),
      { numRuns: 200 },
    );
  });

  it('every document appears exactly once, and every rule appears once in pack order', () => {
    fc.assert(
      fc.property(evidenceArb, evidence => {
        const r = report(evidence);
        expect(r.requirements.map(x => x.ruleId)).toEqual(fema.rules.map(x => x.id));
        const shown = r.requirements.reduce((n, x) => n + x.documents.length, 0) + r.otherDocuments.length;
        expect(shown).toBe(evidence.length);
        expect(
          r.summary.present + r.summary.presentUnchecked + r.summary.missing + r.summary.stale + r.summary.conflict,
        ).toBe(r.summary.total);
      }),
      { numRuns: 200 },
    );
  });

  it('a requirement is missing exactly when the engine reports its gap, and the missing list matches', () => {
    fc.assert(
      fc.property(evidenceArb, evidence => {
        const claim = claimOf(evidence);
        const result = evaluate(claim, fema, EVAL) as EvaluationResult;
        const r = buildReport(claim, fema, result);
        for (const q of r.requirements) {
          const gap = result.gaps.some(g => g.ruleId === q.ruleId);
          if (q.status === 'missing') expect(gap).toBe(true);
          if (gap) expect(q.documents).toHaveLength(0);
        }
        expect(r.missing.map(m => m.ruleId)).toEqual(r.requirements.filter(q => q.status === 'missing').map(q => q.ruleId));
        expect(r.ready).toBe(result.ready);
      }),
      { numRuns: 200 },
    );
  });

  it('adding a matching document never leaves its requirement missing', () => {
    fc.assert(
      fc.property(evidenceArb, fc.constantFrom(...fema.rules), (evidence, rule) => {
        const withDoc = [...evidence, item(rule.requiredType, EVAL, 'new.pdf')];
        const q = req(report(withDoc), rule.id);
        expect(q.status).not.toBe('missing');
        expect(q.documents.some(d => d.source === 'new.pdf')).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
