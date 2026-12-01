#!/usr/bin/env node
/**
 * Compares two run-8 result files image by image and prints the images whose number of right
 * fields changed (and the clean images separately).
 *
 *   node scripts/real-docs-diff.mjs <before.json> <after.json>
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bucket, FIELDS } from './real-docs-score.mjs';

const [beforeFile, afterFile] = process.argv.slice(2);
const load = f => JSON.parse(readFileSync(resolve(f), 'utf8'));
const key = r => `${r.page}__${r.variant}`;
const before = new Map(load(beforeFile).map(r => [key(r), r]));
const rightOf = r => (r.status === 'read' ? FIELDS.filter(f => bucket(r, f) === 'right').length : 0);
const scoredOf = r => FIELDS.filter(f => bucket(r, f) !== null).length;
let better = 0;
let worse = 0;
for (const r of load(afterFile)) {
  const b = before.get(key(r));
  if (!b) continue;
  const d = rightOf(r) - rightOf(b);
  if (d === 0) continue;
  if (d > 0) better++;
  else worse++;
  const what = FIELDS.filter(f => bucket(r, f) !== bucket(b, f)).map(f => `${f}: ${b[f] || '-'} -> ${r[f] || '-'}`).join('; ');
  console.log(`${d > 0 ? '+' : '-'} ${key(r).padEnd(62)} ${rightOf(b)} -> ${rightOf(r)} of ${scoredOf(r)}   ${what}`);
}
console.log(`images better ${better}, worse ${worse}`);
