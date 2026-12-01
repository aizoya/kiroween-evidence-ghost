#!/usr/bin/env node
/**
 * Writes docs/validation-data/summary.json, the small file the app reads to show the measured scan
 * accuracy line in the report. Computed from the shipped real-document rows
 * (docs/validation-data/real-docs-final.json, smoke run 8) with the same scoring as docs/VALIDATION.md.
 * src/validation/__tests__/summary.test.ts fails if the two drift apart.
 *
 *   node scripts/write-validation-summary.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { score } from './real-docs-score.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export function summarize(rows) {
  const s = score(rows);
  return {
    source: 'docs/validation-data/real-docs-final.json',
    method: 'synthetic phone-like damage applied to real public pages, read in desktop headless Chrome (smoke run 8)',
    images: s.images,
    pages: new Set(rows.map(r => r.page)).size,
    fieldsScored: s.scored,
    fieldsRight: s.overall.right,
    wrongUnflagged: s.overall.wrongUnflagged,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = JSON.parse(readFileSync(resolve(root, 'docs/validation-data/real-docs-final.json'), 'utf8'));
  writeFileSync(resolve(root, 'docs/validation-data/summary.json'), `${JSON.stringify(summarize(rows), null, 1)}\n`);
  console.log('wrote docs/validation-data/summary.json');
}
