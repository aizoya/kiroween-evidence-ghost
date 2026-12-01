/**
 * The "Real public documents" section of docs/VALIDATION.md, written from the rows of smoke run 8:
 *   docs/validation-data/real-docs-baseline.json     the app as it was at the start of Task 09
 *   docs/validation-data/real-docs-final.json        the app as shipped (Task 11 build, variants remade after the Codex fix)
 *   docs/validation-data/real-docs-experiments.json  every idea tried on a subset, kept or dropped
 *   docs/validation-data/real-docs-truth.json        the expected values per page
 * Returns an array of markdown lines, or [] when the baseline is missing.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELDS, bucket, score } from './real-docs-score.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const maybe = p => (existsSync(resolve(root, p)) ? JSON.parse(readFileSync(resolve(root, p), 'utf8')) : null);
const pct = (n, d) => (d === 0 ? '-' : `${Math.round((100 * n) / d)}%`);
const cell = s => String(s).replace(/\|/g, '\\|');

export function realDocsSection() {
  const baseRows = maybe('docs/validation-data/real-docs-baseline.json');
  const finalRows = maybe('docs/validation-data/real-docs-final.json');
  const experiments = maybe('docs/validation-data/real-docs-experiments.json');
  const truth = maybe('docs/validation-data/real-docs-truth.json');
  if (!baseRows || !finalRows || !truth) return [];
  const b = score(baseRows);
  const f = score(finalRows);
  const L = [];
  const pages = [...new Set(finalRows.map(r => r.page))];
  const docs = new Set(truth.pages.map(p => p.pdf));
  const variants = [...new Set(finalRows.map(r => r.variant))];
  const shownOf = o => `${o.right} of ${f.totalOf(o)}`;

  L.push('## Real public documents (Task 09)');
  L.push('');
  L.push(`The invented letters above are easy: one font, one layout. This section uses ${pages.length} pages of ${docs.size} real public documents (FEMA fact sheets and pages, the FEMA training scenario, the Register of Damage A3.1 claim form in English and in Ukrainian, and the Register's Ukrainian FAQ page printed to PDF; sources in \`docs/samples/README.md\`). Each page was rasterized at 150 and 200 DPI and made into ${variants.length} phone-like variants by code (rotation 2 and 5 degrees, perspective skew, blur, uneven shadow, low light plus noise, JPEG quality 40, downscale to 1280 px, and one combined "bad phone photo"), ${finalRows.length} images in all. Every image went through the app's own scan path in headless Chrome (smoke run 8: \`SMOKE_RUNS=8 node scripts/browser-smoke.mjs\`).`);
  L.push('');
  L.push('**These are synthetic degradations of real pages, on a desktop, not photos from a phone.** The expected values are in `docs/validation-data/real-docs-truth.json`, written by reading each page. Most real pages have **no** document date and **no** subject (fact sheets carry release dates, which the app ignores on purpose), so for them the right answer is "not read", and any value the app reads there is a wrong value. The document type is scored only for the FEMA pages (the RD4U pages are not FEMA case documents). Raw rows: `docs/validation-data/real-docs-baseline.json` and `real-docs-final.json`.');
  L.push('');
  L.push('Buckets, per field: **right** (the read value equals the truth; for a truth of "none" nothing was read), **wrong, flagged** (a wrong value that carries "Needs your eye"), **wrong, unflagged** (a wrong value with no flag: the worst case), **not read** (the truth has a value and nothing was read).');
  L.push('');
  L.push('### Totals');
  L.push('');
  L.push('"Start" is the app at the start of Task 09, measured on the faulty variants (see the correction under "What these real pages show"). "Shipped" is the Task 11 build on the remade variants. The two columns differ in the images as well as the app.');
  L.push('');
  L.push('| | App at the start of Task 09 (faulty variants) | App as shipped (Task 11 build, remade variants) |');
  L.push('|---|---|---|');
  const line = (label, g) => L.push(`| ${label} | ${g(b)} | ${g(f)} |`);
  line('Images run', s => `${s.images}`);
  line('Fields scored', s => `${s.scored}`);
  line('Right', s => `${s.overall.right} (${pct(s.overall.right, s.scored)})`);
  line('Wrong, flagged "Needs your eye"', s => `${s.overall.wrongFlagged}`);
  line('**Wrong, not flagged (worst case)**', s => `**${s.overall.wrongUnflagged}**`);
  line('Not read', s => `${s.overall.notRead}`);
  line('Images with no result (the app failed)', s => `${s.noResult.length}`);
  line('Images that showed the "may be incomplete" note', s => `${s.incompleteNotes}`);
  line('Images that showed the low-quality note', s => `${s.lowNotes}`);
  L.push('');
  L.push('### By field');
  L.push('');
  L.push('| Field | Start: right | Start: wrong flagged | Start: wrong unflagged | Start: not read | Shipped: right | Shipped: wrong flagged | Shipped: wrong unflagged | Shipped: not read |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const fld of FIELDS) {
    const x = b.perField[fld];
    const y = f.perField[fld];
    L.push(`| ${fld} | ${x.right} of ${b.totalOf(x)} | ${x.wrongFlagged} | ${x.wrongUnflagged} | ${x.notRead} | ${y.right} of ${f.totalOf(y)} | ${y.wrongFlagged} | ${y.wrongUnflagged} | ${y.notRead} |`);
  }
  L.push('');
  L.push('### By degradation');
  L.push('');
  L.push('| Variant | Start: right | Shipped: right |');
  L.push('|---|---|---|');
  for (const v of variants) {
    const x = b.perVariant.get(v) ?? { right: 0, wrongFlagged: 0, wrongUnflagged: 0, notRead: 0 };
    const y = f.perVariant.get(v);
    L.push(`| ${v} | ${x.right} of ${b.totalOf(x)} (${pct(x.right, b.totalOf(x))}) | ${y.right} of ${f.totalOf(y)} (${pct(y.right, f.totalOf(y))}) |`);
  }
  L.push('');
  L.push('### By page');
  L.push('');
  L.push('| Page | Start: right | Shipped: right | Wrong on the clean text layer already? |');
  L.push('|---|---|---|---|');
  for (const p of pages) {
    const x = b.perPage.get(p);
    const y = f.perPage.get(p);
    const t = truth.pages.find(e => e.id === p);
    const tlWrong = t.textLayerReading.date !== t.truth.date || (t.truth.type !== 'none' && t.textLayerReading.type !== t.truth.type);
    L.push(`| ${p} | ${x ? `${x.right} of ${b.totalOf(x)}` : '-'} | ${y ? `${y.right} of ${f.totalOf(y)}` : '-'} | ${tlWrong ? 'yes' : 'no'} |`);
  }
  L.push('');
  const unflagged = finalRows.filter(r => r.status === 'read' && FIELDS.some(fl => bucket(r, fl) === 'wrongUnflagged'));
  L.push('### Wrong without a flag');
  L.push('');
  L.push(unflagged.length === 0
    ? `None in this run: ${f.overall.wrongFlagged} wrong values were read and every one carried "Needs your eye". That is by construction, not a measurement of the reader: since Task 08 the app flags every value read from a scan, so a wrong value cannot be unflagged unless the person marks it as checked, which the harness never does. What this count cannot tell you is whether a person who sees "Needs your eye" on every field still looks at each one.`
    : `${unflagged.length} image(s): ${unflagged.slice(0, 12).map(r => `\`${r.page}__${r.variant}\``).join(', ')}.`);
  L.push('');
  if (experiments) {
    L.push('### Ideas tried');
    L.push('');
    L.push(`Each idea was run on a subset (${experiments.subset.pages.length} pages x ${experiments.subset.variants.length} variants = ${experiments.subset.images} images, ${experiments.subset.scored} fields scored) and compared with the unchanged app on the same images. A difference of one or two fields on a subset this small is within the noise of OCR, so only a large or consistent gain was taken to the full set. Kept means it is in the shipped app.`);
    L.push('');
    L.push('| Idea | Setting | Right of ' + experiments.subset.scored + ' | Wrong flagged | Wrong unflagged | Images better / worse | Decision | Why |');
    L.push('|---|---|---|---|---|---|---|---|');
    for (const e of experiments.runs) {
      L.push(`| ${cell(e.idea)} | \`${cell(e.setting)}\` | ${e.right} | ${e.wrongFlagged} | ${e.wrongUnflagged} | ${e.better} / ${e.worse} | ${cell(e.decision)} | ${cell(e.reason)} |`);
    }
    L.push('');
    if (experiments.full?.length) {
      L.push('Full set (all ' + finalRows.length + ' images):');
      L.push('');
      L.push('| Setting | Right | Wrong flagged | Wrong unflagged | Not read | Images better / worse than the start | Decision |');
      L.push('|---|---|---|---|---|---|---|');
      for (const e of experiments.full) {
        L.push(`| \`${cell(e.setting)}\` | ${e.right} of ${e.scored} (${pct(e.right, e.scored)}) | ${e.wrongFlagged} | ${e.wrongUnflagged} | ${e.notRead} | ${e.better} / ${e.worse} | ${cell(e.decision)} |`);
      }
      L.push('');
    }
  }
  const letters = maybe('docs/validation-data/task09-letters.json');
  if (letters) {
    const right = letters.reduce((n, r) => n + r.right.length, 0);
    const total = letters.reduce((n, r) => n + r.right.length + r.wrong.length, 0);
    L.push(`**Task 09 letters line:** the 16 invented-letter images from Task 08, re-run on the final Task 09 build in the release gate: ${right} of ${total} fields right (Task 08: 28 of 42). Raw rows: \`docs/validation-data/task09-letters.json\`.`);
    L.push('');
  }
  L.push('### What these real pages show');
  L.push('');
  L.push(...(experiments?.findings ?? []).map(s => `- ${s}`));
  L.push('');
  return L;
}
