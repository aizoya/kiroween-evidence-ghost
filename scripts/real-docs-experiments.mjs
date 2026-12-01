#!/usr/bin/env node
/**
 * Builds docs/validation-data/real-docs-experiments.json from the run-8 result files in .ocr-cache
 * (every idea tried in Task 09, kept or dropped) and copies the chosen baseline and final rows into
 * docs/validation-data. Numbers come from the files; the decision and the reason for each idea are
 * written here by hand, after reading those numbers.
 *
 *   node scripts/real-docs-experiments.mjs
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS, bucket, score } from './real-docs-score.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cache = f => resolve(root, '.ocr-cache', f);
const load = f => JSON.parse(readFileSync(cache(f), 'utf8'));
const key = r => `${r.page}__${r.variant}`;
const rightOf = r => (r.status === 'read' ? FIELDS.filter(f => bucket(r, f) === 'right').length : 0);

function compare(beforeRows, afterRows) {
  const before = new Map(beforeRows.map(r => [key(r), r]));
  let better = 0;
  let worse = 0;
  for (const r of afterRows) {
    const b = before.get(key(r));
    if (!b) continue;
    const d = rightOf(r) - rightOf(b);
    if (d > 0) better++;
    if (d < 0) worse++;
  }
  return { better, worse };
}

export const MANIFEST = JSON.parse(readFileSync(resolve(root, 'scripts/real-docs-experiments.json'), 'utf8'));

const control = load(MANIFEST.subset.controlFile);
const subsetScore = score(control);
const out = {
  subset: {
    pages: MANIFEST.subset.pages,
    variants: MANIFEST.subset.variants,
    images: control.length,
    scored: subsetScore.scored,
  },
  runs: [],
  full: [],
  findings: MANIFEST.findings,
};
for (const e of MANIFEST.runs) {
  if (!existsSync(cache(e.file))) continue;
  const rows = load(e.file);
  const s = score(rows);
  out.runs.push({ idea: e.idea, setting: e.setting, right: s.overall.right, wrongFlagged: s.overall.wrongFlagged, wrongUnflagged: s.overall.wrongUnflagged, ...compare(control, rows), decision: e.decision, reason: e.reason });
}
const fullBase = load(MANIFEST.fullBaselineFile);
for (const e of MANIFEST.full) {
  if (!existsSync(cache(e.file))) continue;
  const rows = load(e.file);
  const s = score(rows);
  out.full.push({ setting: e.setting, right: s.overall.right, scored: s.scored, wrongFlagged: s.overall.wrongFlagged, wrongUnflagged: s.overall.wrongUnflagged, notRead: s.overall.notRead, images: rows.length, ...compare(fullBase, rows), decision: e.decision });
}
writeFileSync(resolve(root, 'docs/validation-data/real-docs-experiments.json'), JSON.stringify(out, null, 1));
copyFileSync(cache(MANIFEST.fullBaselineFile), resolve(root, 'docs/validation-data/real-docs-baseline.json'));
copyFileSync(cache(MANIFEST.fullFinalFile), resolve(root, 'docs/validation-data/real-docs-final.json'));
console.log(`experiments: ${out.runs.length} subset runs, ${out.full.length} full runs; baseline ${MANIFEST.fullBaselineFile}, final ${MANIFEST.fullFinalFile}`);
