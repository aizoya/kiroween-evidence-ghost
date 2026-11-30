// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  serializeState,
  parseImport,
  EMPTY_APPEAL,
  FORMAT_VERSION,
  MAX_IMPORT_BYTES,
  type AppState,
} from '../transfer.js';
import { evaluate } from '../../engine/evaluate.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { EvaluationResult } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import rd4uRaw from '../../rulepacks/rd4u-a3-1.json' with { type: 'json' };

const asPack = (raw: unknown) => {
  const r = validateRulePack(raw);
  if (isValidationError(r)) throw new Error(r.message);
  return r;
};
const fema = asPack(femaRaw);
const rd4u = asPack(rd4uRaw);
const packs = [fema, rd4u].map(p => ({ id: p.id, version: p.version }));

// TEST INPUT, not real numbers or documents: obviously fake identifiers.
const state: AppState = {
  rulePackId: fema.id,
  rulePackVersion: fema.version,
  claimFile: {
    claimType: 'fema-individual-assistance',
    evidence: [
      { type: 'proof_of_identity', date: '2026-05-01', source: 'id-front.jpg', subject: 'id-front.jpg', pageCount: 2, pageNames: ['id-front.jpg', 'id-back.jpg'], unverified: ['date'] },
      { type: 'appeal_support', date: '2026-11-02', source: 'guide.pdf', subject: 'guide.pdf', guidance: true },
    ],
  },
  appeal: { applicationNumber: 'TEST-APP-0001', disasterNumber: 'TEST-DR-0001', decisionLetterDate: '2026-11-01', pages: 5 },
};

const fileFor = (patch: (f: any) => void) => {
  const f = JSON.parse(serializeState(state, { savedAt: '2026-11-27' }));
  patch(f);
  return JSON.stringify(f);
};

describe('serializeState', () => {
  it('writes a versioned, readable file with a fixed key order', () => {
    const text = serializeState(state, { savedAt: '2026-11-27' });
    const file = JSON.parse(text);
    expect(Object.keys(file)).toEqual([
      'format', 'version', 'savedAt', 'rulePackId', 'rulePackVersion', 'evaluatedOn', 'claimFile', 'appeal',
    ]);
    expect(file.format).toBe('evidence-ghost-export');
    expect(file.version).toBe(FORMAT_VERSION);
    expect(text).toBe(serializeState(state, { savedAt: '2026-11-27' })); // deterministic
  });

  it('includes a results snapshot only when asked', () => {
    const results = evaluate(state.claimFile, fema, '2026-11-27') as EvaluationResult;
    expect(JSON.parse(serializeState(state, { savedAt: '2026-11-27' })).results).toBeUndefined();
    expect(JSON.parse(serializeState(state, { savedAt: '2026-11-27', results })).results.evaluatedAt).toBe('2026-11-27');
  });
});

describe('parseImport: good files', () => {
  it('reads back what was written', () => {
    const r = parseImport(serializeState(state, { savedAt: '2026-11-27' }), packs);
    expect(r).toMatchObject({ ok: true, savedAt: '2026-11-27', packVersionDiffers: false });
    if (r.ok) {
      expect(r.state).toEqual(state);
    }
  });

  it('uses empty appeal fields when the file has none', () => {
    const r = parseImport(fileFor(f => delete f.appeal), packs);
    expect(r.ok && r.state.appeal).toEqual(EMPTY_APPEAL);
  });

  it('notes when the file was made with another version of the same pack', () => {
    const r = parseImport(fileFor(f => (f.rulePackVersion = '0.9.0')), packs);
    expect(r).toMatchObject({ ok: true, packVersionDiffers: true });
  });

  it('never returns the results block: status is recomputed by the caller', () => {
    const results = evaluate(state.claimFile, fema, '2026-11-27') as EvaluationResult;
    const r = parseImport(serializeState(state, { savedAt: '2026-11-27', results }), packs);
    expect(r.ok).toBe(true);
    expect(JSON.stringify(r)).not.toContain('readinessConditions');
    expect(r.ok && 'results' in r.state).toBe(false);
  });

  it('a lying results block changes nothing', () => {
    const honest = parseImport(serializeState(state, { savedAt: '2026-11-27' }), packs);
    const lying = parseImport(
      fileFor(f => {
        f.results = { ready: true, gaps: [], staleItems: [], contradictions: [], readinessConditions: [], evaluatedAt: '2026-11-27' };
      }),
      packs,
    );
    expect(lying).toEqual(honest);
  });

  it('accepts a file with no evidence', () => {
    expect(parseImport(fileFor(f => (f.claimFile.evidence = [])), packs).ok).toBe(true);
  });
});

describe('parseImport: refused files', () => {
  const fails = (text: string) => {
    const r = parseImport(text, packs);
    if (r.ok) throw new Error('expected the file to be refused');
    return r;
  };

  it('too large', () => {
    expect(fails('x'.repeat(MAX_IMPORT_BYTES + 1))).toEqual({ ok: false, code: 'too_large' });
  });

  it('counts bytes, not characters', () => {
    expect(fails('é'.repeat(MAX_IMPORT_BYTES / 2 + 1)).code).toBe('too_large');
  });

  it('not JSON', () => {
    for (const text of ['', '{nope', 'hello', '{"a":1,}']) expect(fails(text).code).toBe('not_json');
  });

  it('not an Evidence Ghost file', () => {
    for (const text of ['[]', '{}', 'null', '42', '"text"', '{"format":"something-else","version":1}']) {
      expect(fails(text).code).toBe('not_ours');
    }
  });

  it('a newer version', () => {
    expect(fails(fileFor(f => (f.version = FORMAT_VERSION + 1))).code).toBe('newer_version');
  });

  it('a rule pack this app does not have', () => {
    expect(fails(fileFor(f => (f.rulePackId = 'some-other-pack')))).toEqual({
      ok: false, code: 'unknown_pack', where: 'some-other-pack',
    });
  });

  it('an impossible date, with the field named', () => {
    expect(fails(fileFor(f => (f.claimFile.evidence[0].date = '2024-02-30')))).toEqual({
      ok: false, code: 'bad_file', where: 'claimFile.evidence[0].date',
    });
    expect(fails(fileFor(f => (f.appeal.decisionLetterDate = '2026-13-01'))).where).toBe('appeal.decisionLetterDate');
    expect(fails(fileFor(f => (f.savedAt = '2026-00-10'))).where).toBe('savedAt');
  });

  it('a field of the wrong type, with the field named', () => {
    expect(fails(fileFor(f => (f.claimFile.evidence[1].type = 5)))).toEqual({
      ok: false, code: 'bad_file', where: 'claimFile.evidence[1].type',
    });
  });

  it('a missing required field, with the field named', () => {
    expect(fails(fileFor(f => delete f.claimFile))).toEqual({ ok: false, code: 'bad_file', where: 'claimFile' });
    expect(fails(fileFor(f => delete f.claimFile.evidence[0].source)).where).toBe('claimFile.evidence[0].source');
  });

  it('an extra field', () => {
    expect(fails(fileFor(f => (f.hacked = true))).where).toBe('hacked');
    expect(fails(fileFor(f => (f.claimFile.evidence[0].extra = 1))).where).toBe('claimFile.evidence[0].extra');
  });

  it('limits: pages, photo names, duplicate flags and item count', () => {
    expect(fails(fileFor(f => (f.appeal.pages = 0))).where).toBe('appeal.pages');
    expect(fails(fileFor(f => (f.appeal.pages = 201))).where).toBe('appeal.pages');
    expect(fails(fileFor(f => (f.claimFile.evidence[0].pageNames = Array.from({ length: 31 }, (_, i) => `p${i}.jpg`)))).where)
      .toBe('claimFile.evidence[0].pageNames');
    expect(fails(fileFor(f => (f.claimFile.evidence[0].unverified = ['date', 'date']))).where)
      .toBe('claimFile.evidence[0].unverified');
    const item = state.claimFile.evidence[1];
    expect(fails(fileFor(f => (f.claimFile.evidence = Array.from({ length: 501 }, () => item)))).where).toBe('claimFile.evidence');
  });

  it('a results block with the wrong shape is refused too, even though it is never used', () => {
    expect(fails(fileFor(f => (f.results = { ready: 'yes' }))).code).toBe('bad_file');
  });

  it('a prototype-pollution key is just an extra field', () => {
    const text = serializeState(state, { savedAt: '2026-11-27' }).replace('"format"', '"__proto__": {"polluted": true}, "format"');
    expect(fails(text).code).toBe('bad_file');
    expect(({} as any).polluted).toBeUndefined();
  });

  it('never throws on a non-string', () => {
    expect(parseImport(undefined as unknown as string, packs)).toEqual({ ok: false, code: 'not_json' });
  });
});
