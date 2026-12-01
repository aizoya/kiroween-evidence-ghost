#!/usr/bin/env node
/**
 * Scores the rows written by smoke run 8 (real public documents, phone-like variants).
 *
 *   node scripts/real-docs-score.mjs <results.json> [<other.json> ...]    prints totals per file
 *
 * Per field (type, date, subject) every image lands in exactly one bucket:
 *   right          the read value equals the truth (for a truth of "none": nothing was read)
 *   wrongFlagged   a value was read and it is wrong, and the field carried "Needs your eye"
 *   wrongUnflagged a value was read and it is wrong, and nothing flagged it  (the worst case)
 *   notRead        the truth has a value and nothing was read
 * The type is only scored where the truth has a type (not "none"). A page with no result (the app
 * failed) counts as "no result" and is reported apart.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const FIELDS = ['type', 'date', 'subject'];
const norm = s => (s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The bucket for one field of one row, or null when the field is not scored for this page. */
export function bucket(row, field) {
  const truth = row.truth[field];
  if (field === 'type' && truth === 'none') return null;
  const read = row[field] ?? '';
  const flagged = !!row[`${field}Flag`];
  if (field === 'type') {
    if (read === truth) return 'right';
    return flagged ? 'wrongFlagged' : 'wrongUnflagged';
  }
  const same = field === 'subject' ? norm(read) === norm(truth === 'none' ? '' : truth) : read === (truth === 'none' ? '' : truth);
  if (same) return 'right';
  if (read === '') return 'notRead';
  return flagged ? 'wrongFlagged' : 'wrongUnflagged';
}

const empty = () => ({ right: 0, wrongFlagged: 0, wrongUnflagged: 0, notRead: 0 });

/** Totals per field, per variant group, per page and overall. Rows with no result are listed in `noResult`. */
export function score(rows) {
  const read = rows.filter(r => r.status === 'read');
  const perField = Object.fromEntries(FIELDS.map(f => [f, empty()]));
  const perGroup = new Map();
  const perPage = new Map();
  const perVariant = new Map();
  const overall = empty();
  const add = (map, key, b) => {
    if (!map.has(key)) map.set(key, empty());
    map.get(key)[b]++;
  };
  for (const row of read) {
    for (const f of FIELDS) {
      const b = bucket(row, f);
      if (b === null) continue;
      perField[f][b]++;
      overall[b]++;
      add(perGroup, row.group, b);
      add(perPage, row.page, b);
      add(perVariant, row.variant, b);
    }
  }
  const scored = o => o.right + o.wrongFlagged + o.wrongUnflagged + o.notRead;
  return {
    images: rows.length,
    noResult: rows.filter(r => r.status !== 'read').map(r => `${r.page}__${r.variant}`),
    overall,
    scored: scored(overall),
    perField,
    perGroup,
    perPage,
    perVariant,
    totalOf: scored,
    incompleteNotes: read.filter(r => r.incomplete).length,
    lowNotes: read.filter(r => r.lowNote).length,
  };
}

const pct = (n, d) => (d === 0 ? '-' : `${Math.round((100 * n) / d)}%`);
export function summaryLine(label, s) {
  const o = s.overall;
  return `${label.padEnd(34)} ${String(o.right).padStart(4)} / ${s.scored} right (${pct(o.right, s.scored)})  wrong flagged ${o.wrongFlagged}  wrong UNFLAGGED ${o.wrongUnflagged}  not read ${o.notRead}  no result ${s.noResult.length}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const file of process.argv.slice(2)) {
    const s = score(JSON.parse(readFileSync(resolve(file), 'utf8')));
    console.log(summaryLine(file.split('/').pop(), s));
    for (const f of FIELDS) {
      const o = s.perField[f];
      console.log(`    ${f.padEnd(8)} right ${o.right} / ${s.totalOf(o)}  wrongFlagged ${o.wrongFlagged}  wrongUnflagged ${o.wrongUnflagged}  notRead ${o.notRead}`);
    }
  }
}
