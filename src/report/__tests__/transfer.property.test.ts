// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { serializeState, parseImport, type AppState } from '../transfer.js';
import { evaluate } from '../../engine/evaluate.js';
import type { EvaluationResult } from '../../engine/types.js';
import { fema, SAVED, stateArb } from './helpers/arbitraries.js';

const packs = [{ id: fema.id, version: fema.version }];

const resultsFor = (state: AppState) => evaluate(state.claimFile, fema, SAVED) as EvaluationResult;

describe('export then import', () => {
  it('returns the same claim file and appeal fields for any valid state', () => {
    fc.assert(
      fc.property(stateArb, state => {
        const out = parseImport(serializeState(state, { savedAt: SAVED, results: resultsFor(state) }), packs);
        expect(out.ok).toBe(true);
        if (out.ok) expect(out.state).toEqual(state);
      }),
      { numRuns: 300 },
    );
  });

  it('the status computed from an imported file equals the status that was exported', () => {
    fc.assert(
      fc.property(stateArb, state => {
        const exported = resultsFor(state);
        const out = parseImport(serializeState(state, { savedAt: SAVED, results: exported }), packs);
        expect(out.ok).toBe(true);
        if (out.ok) expect(evaluate(out.state.claimFile, fema, SAVED)).toEqual(exported);
      }),
      { numRuns: 300 },
    );
  });

  it('a tampered results block is ignored: status comes from the evidence', () => {
    fc.assert(
      fc.property(stateArb, state => {
        const real = resultsFor(state);
        const file = JSON.parse(serializeState(state, { savedAt: SAVED, results: real }));
        file.results.ready = !real.ready;
        file.results.gaps = [];
        file.results.staleItems = [];
        const out = parseImport(JSON.stringify(file), packs);
        expect(out.ok).toBe(true);
        if (out.ok) {
          expect(Object.keys(out)).not.toContain('results');
          expect(evaluate(out.state.claimFile, fema, SAVED)).toEqual(real);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('serializing twice gives the same text', () => {
    fc.assert(
      fc.property(stateArb, state => {
        expect(serializeState(state, { savedAt: SAVED })).toBe(serializeState(state, { savedAt: SAVED }));
      }),
      { numRuns: 100 },
    );
  });
});

describe('bad files', () => {
  it('arbitrary text and arbitrary JSON are refused without throwing', () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.string(), fc.json(), fc.jsonValue().map(v => JSON.stringify(v))),
        input => {
          let out: ReturnType<typeof parseImport> | undefined;
          expect(() => (out = parseImport(input, packs))).not.toThrow();
          expect(out!.ok).toBe(false);
        },
      ),
      { numRuns: 500 },
    );
  });

  // Each mutation turns a valid file into an invalid one.
  const mutations: Array<(f: any) => void> = [
    f => delete f.format,
    f => (f.format = 'other'),
    f => delete f.claimFile,
    f => delete f.rulePackId,
    f => (f.version = '1'),
    f => (f.version = 0),
    f => (f.savedAt = '2026-02-30'),
    f => (f.evaluatedOn = 'today'),
    f => (f.claimFile = []),
    f => (f.claimFile.evidence = 'none'),
    f => (f.claimFile.evidence[0].date = '2024-13-01'),
    f => (f.claimFile.evidence[0].type = 5),
    f => (f.claimFile.evidence[0].source = ''),
    f => delete f.claimFile.evidence[0].subject,
    f => (f.claimFile.evidence[0].unverified = ['colour']),
    f => (f.claimFile.evidence[0].pageCount = 1.5),
    f => (f.claimFile.evidence[0].guidance = 'yes'),
    f => (f.claimFile.evidence[0].surprise = 1),
    f => (f.appeal.pages = 'all'),
    f => (f.appeal.decisionLetterDate = '2026-1-1'),
    f => (f.surprise = 1),
    f => (f.results = { ready: 'yes' }),
  ];

  it('any single break is refused, never accepted and never thrown', () => {
    fc.assert(
      fc.property(
        stateArb.filter(s => s.claimFile.evidence.length > 0),
        fc.integer({ min: 0, max: mutations.length - 1 }),
        (state, which) => {
          const file = JSON.parse(serializeState(state, { savedAt: SAVED }));
          mutations[which](file);
          let out: ReturnType<typeof parseImport> | undefined;
          expect(() => (out = parseImport(JSON.stringify(file), packs))).not.toThrow();
          expect(out!.ok, `mutation ${which}`).toBe(false);
        },
      ),
      { numRuns: 400 },
    );
  });
});
