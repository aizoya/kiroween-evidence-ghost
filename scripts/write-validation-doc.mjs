#!/usr/bin/env node
/**
 * Writes docs/VALIDATION.md. Three measurements, all from smoke run 6 on the same 16 images:
 *   docs/validation-data/task05-baseline.json        the app before Task 08 (origin/main bd914e3)
 *   docs/validation-data/task08-no-preprocessing.json Task 08 with PREPROCESS_BEFORE_OCR = false
 *   .ocr-cache/validation-results.json                Task 08 as shipped (copied to docs/validation-data/task08-final.json)
 * Numbers in the file come from those runs only. Refresh the last one with:
 *   npm run build && SMOKE_RUNS=6 node scripts/browser-smoke.mjs && node scripts/write-validation-doc.mjs
 */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { realDocsSection } from './real-docs-section.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const load = p => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
const baseline = load('docs/validation-data/task05-baseline.json');
const noPrep = load('docs/validation-data/task08-no-preprocessing.json');
// The Task 08 tables are a fixed record of Task 08 as shipped. Later runs of the letters go in the
// Task 09 section (docs/validation-data/task09-letters.json), so this part does not change under them.
const rows = load('docs/validation-data/task08-final.json');
void copyFileSync;

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const sha = git('rev-parse', 'HEAD');
const subject = git('log', '-1', '--format=%s');
const dirty = git('status', '--porcelain', '--', '.', ':!docs/VALIDATION.md', ':!docs/validation-data', ':!Claude outputs')
  .split('\n').filter(Boolean);
const chrome = process.env.CHROME_VERSION ?? 'Google Chrome (headless), as installed on the test Mac';

const cell = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const list = a => (a.length ? a.join(', ') : 'none');
const wrongText = r =>
  r.wrong.length
    ? r.wrong.map(w => (w.read === '(empty)' ? `${w.field}: not read` : `${w.field}: read as "${w.read}"`)).join('; ')
    : 'none';
const sum = (rs, f) => rs.reduce((n, r) => n + f(r), 0);
const fields = rs => sum(rs, r => r.right.length + r.wrong.length);
const rightOf = rs => sum(rs, r => r.right.length);
const notReadOf = rs => sum(rs, r => r.wrong.filter(w => w.read === '(empty)').length);
const readWrongOf = rs => sum(rs, r => r.wrong.filter(w => w.read !== '(empty)').length);
const byId = rs => Object.fromEntries(rs.map(r => [r.id, r]));
const base = byId(baseline);
const nop = byId(noPrep);
const total = fields(rows);
const right = rightOf(rows);
// A person gets some kind of warning when a value is flagged, or the low-quality or incomplete note shows.
const anyWarning = r => r.flagged.length > 0 || r.lowNote || r.incomplete;
const wrongRows = rows.filter(r => r.wrong.length > 0);
const readWrong = rows.flatMap(r => r.wrong.filter(w => w.read !== '(empty)').map(w => ({ r, w })));
const readWrongFlagged = readWrong.filter(({ r, w }) => r.flagged.includes(w.field)).length;
const notRead = rows.flatMap(r => r.wrong.filter(w => w.read === '(empty)').map(w => ({ r, w })));
const notReadWarned = notRead.filter(({ r }) => r.lowNote || r.incomplete).length;
const noWarning = rows.filter(r => r.wrong.length > 0 && !anyWarning(r));
const rightFlagged = sum(rows, r => r.right.filter(f => r.flagged.includes(f)).length);
const regressions = rows.filter(r => r.right.length < (base[r.id]?.right.length ?? 0));
const improved = rows.filter(r => r.right.length > (base[r.id]?.right.length ?? 0));
const cleanOk = rows.filter(r => /-clean$/.test(r.id)).every(r => r.right.length >= base[r.id].right.length);
const incompleteNoPrep = noPrep.filter(r => r.incomplete);

const L = [];
L.push('# Validation: reading degraded scans');
L.push('');
L.push('This file reports what happened when the app read **synthetic, degraded images** of invented letters, before and after Task 08. It is a measurement of one narrow thing, with the failures left in.');
L.push('');
L.push('## What this is, and is not');
L.push('');
L.push('- **Synthetic images.** Each image is drawn by `scripts/make-validation-images.mjs` from two invented letters in `scripts/validation-letters.mjs` ("Sample Applicant", no real person, no real case), then degraded by code: rotation, blur, low contrast, noise, a shadow, low resolution. Fixed random seed.');
L.push('- **Desktop headless Chrome on one Mac,** driven by `SMOKE_RUNS=6 node scripts/browser-smoke.mjs`. Each image goes through the app\'s own path: choose the file, "Read text from pages" (tesseract.js with the small, fast models in `public/tessdata`), "Use this text", then the type, date and subject the app proposes are read from the screen.');
L.push('- **Not real phones, not real cameras, not real claimant documents.** A phone photo has glare, folds, fingers, perspective and compression that these images do not. Real documents have stamps, tables, handwriting and small print that these letters do not. These numbers say nothing about how the app does on those.');
L.push('- **Two letters, 16 images.** That is a probe, not a sample. Do not turn the counts below into a percentage you quote elsewhere. The preprocessing setting below was chosen with these same images, so its gain may not carry over to other images.');
L.push('');
L.push('## What changed in Task 08');
L.push('');
L.push('1. **Everything read from a scan is flagged "Needs your eye"** (type, date and subject), at any OCR confidence, until the person edits it or presses "Mark as checked". Before, only the date and subject were flagged, and only when OCR confidence was under 70; the type was never flagged. Text-layer PDFs and typed text files are not flagged.');
L.push('2. **A "scan may be incomplete" note** appears when a page returns fewer than 100 letters and digits. The threshold comes from the Task 05 run: complete reads gave 188 to 252, the pages that lost lines gave 27 to 65.');
L.push('3. **Preprocessing before OCR** (`src/capture/preprocess.ts`): grayscale, then a Bradley adaptive threshold (window one eighth of the width, 15% darker than the local mean). Applied to tray pages (photos) only, not to PDF pages.');
L.push('');
L.push('## How to read the tables');
L.push('');
L.push('- **Fields:** the document type, the date and the subject (the Ukrainian letter is measured on date and subject only, see the limits below).');
L.push('- **Right** means the field equals what a person reads in the letter. **Wrong** means it differs, either **not read** (left empty, so the person has to fill it in) or **read as** a different value.');
L.push('- **Flagged "Needs your eye"** means the field carries that tag in the pending item. In the report it shows as "Needs your eye".');
L.push('- **Low-quality note** is "Low scan quality: check the date and subject." (OCR confidence under 70). **Incomplete note** is "This scan may have missed part of the page."');
L.push('');
L.push('## Results (Task 08 as shipped)');
L.push('');
L.push(`Measured during Task 08 at commit \`8bb60236b935\` (PR #8), clean working tree. ${chrome}. Raw rows: \`docs/validation-data/task08-final.json\`. This file was last written at \`${sha.slice(0, 12)}\` ("${subject}")${dirty.length ? `, with ${dirty.length} uncommitted file(s)` : ''}.`);
L.push('');
L.push('| Image | Degradation | Fields read right | Fields wrong | Flagged "Needs your eye" | Low-quality note | Incomplete note | OCR time |');
L.push('|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  L.push(`| ${cell(r.id)} | ${cell(r.degradation)} | ${cell(list(r.right))} | ${cell(wrongText(r))} | ${cell(list(r.flagged))} | ${r.lowNote ? 'yes' : 'no'} | ${r.incomplete ? 'yes' : 'no'} | ${r.ms ?? '-'} ms |`);
}
L.push('');
L.push('## Before and after');
L.push('');
L.push('Fields read right, out of 3 per English image and 2 per Ukrainian image. Three runs of the same harness on the same images:');
L.push('');
L.push('- **Task 05 baseline:** the app before Task 08 (origin/main `bd914e3`). Raw rows: `docs/validation-data/task05-baseline.json`.');
L.push('- **Task 08, no preprocessing:** the flags and the incomplete note, with `PREPROCESS_BEFORE_OCR = false` in `src/capture/browserRaster.ts`. Raw rows: `docs/validation-data/task08-no-preprocessing.json`.');
L.push('- **Task 08 as shipped:** flags, note and preprocessing.');
L.push('');
L.push('| Image | Task 05 baseline | Task 08, no preprocessing | Task 08 as shipped | Incomplete note without preprocessing |');
L.push('|---|---|---|---|---|');
for (const r of rows) {
  const n = r.right.length + r.wrong.length;
  L.push(`| ${r.id} | ${base[r.id].right.length} of ${n} | ${nop[r.id].right.length} of ${n} | ${r.right.length} of ${n} | ${nop[r.id].incomplete ? 'yes' : 'no'} |`);
}
L.push(`| **Total** | **${rightOf(baseline)} of ${fields(baseline)}** | **${rightOf(noPrep)} of ${fields(noPrep)}** | **${right} of ${total}** | ${incompleteNoPrep.length} images |`);
L.push('');
L.push('## Totals (Task 08 as shipped)');
L.push('');
L.push(`- ${rows.length} images, ${total} fields checked: **${right} right**, **${total - right} wrong** (${notReadOf(rows)} not read, ${readWrongOf(rows)} read as something else). Before Task 08: ${rightOf(baseline)} right, ${fields(baseline) - rightOf(baseline)} wrong (${notReadOf(baseline)} not read, ${readWrongOf(baseline)} read as something else).`);
L.push(`- ${wrongRows.length} of ${rows.length} images had at least one wrong field (before: ${baseline.filter(r => r.wrong.length > 0).length}).`);
L.push(`- **Fields read as a wrong value (${readWrong.length}):** ${readWrongFlagged} carried the "Needs your eye" flag, ${readWrong.length - readWrongFlagged} did not. Before Task 08: ${readWrongOf(baseline)} wrong values and ${baseline.reduce((n, r) => n + r.wrong.filter(w => w.read !== '(empty)' && !r.flagged.includes(w.field)).length, 0)} of them unflagged.`);
L.push(`- **Fields not read (${notRead.length}):** a field with nothing in it has nothing to mark. On ${notReadWarned} of them the page showed the low-quality or the incomplete note; on ${notRead.length - notReadWarned} it showed neither (the other values read on that page were still flagged).`);
L.push(`- **Images with a wrong field and no warning at all** (no flag on any value, no note): ${noWarning.length ? noWarning.map(r => `\`${r.id}\``).join(', ') : 'none'}. Before Task 08: ${baseline.filter(r => r.wrong.length > 0 && r.flagged.length === 0 && !r.lowNote).map(r => `\`${r.id}\``).join(', ') || 'none'}.`);
L.push(`- ${rightFlagged} field(s) were read right and flagged anyway. That is by design now: a flag means "checked by nobody yet", not "wrong".`);
L.push(`- Improved vs the baseline: ${improved.length ? improved.map(r => `\`${r.id}\` (${base[r.id].right.length} to ${r.right.length})`).join(', ') : 'none'}. **Got worse:** ${regressions.length ? regressions.map(r => `\`${r.id}\` (${base[r.id].right.length} to ${r.right.length})`).join(', ') : 'none'}. The clean baselines ${cleanOk ? 'did not get worse' : 'GOT WORSE'}.`);
L.push('');
L.push('## What the measurements show');
L.push('');
L.push(`- **The shadow problem is fixed by preprocessing, and caught by the note when preprocessing is off.** Without preprocessing the shadowed pages returned 51 and 65 letters and digits (the rest of the letter was lost with high confidence) and the incomplete note appeared on ${incompleteNoPrep.map(r => `\`${r.id}\``).join(', ')}. With preprocessing the shadowed pages were read in full (${rows.filter(r => /shadow$/.test(r.id)).map(r => `\`${r.id}\`: ${r.right.length} of ${r.right.length + r.wrong.length} right`).join(', ')}).`);
L.push(`- **Blur and noise still garble the text.** The low-quality note appears, the values are flagged, and some are read wrong or not at all. Preprocessing does not help blurred text. It made ${regressions.length} image(s) worse than the baseline (${regressions.map(r => `\`${r.id}\``).join(', ') || 'none'}), so its net gain (${rightOf(rows) - rightOf(baseline)} fields) is the shadow images (${improved.map(r => `\`${r.id}\``).join(', ') || 'none'}) minus those losses.`);
L.push(`- **In this run every wrong value was flagged (${readWrongFlagged} of ${readWrong.length}), the type included.** That is a count from 16 images, not a guarantee. The design rule is that nothing read from a scan counts as checked until the person edits it or presses "Mark as checked".`);
L.push('- **A wrong value can still look plausible.** On the blurred English image the date was read as a date that exists but is wrong. The flag is the only protection; there is no way for the app to know.');
L.push('');
L.push('## Known limits of this measurement');
L.push('');
L.push('- The Ukrainian letter is measured on date and subject only. The FEMA pack\'s classification keywords are English, so the app suggests `proof_of_occupancy` for a Ukrainian decision letter even on a perfect image. That is a limit of the app, not of the scan.');
L.push('- The text is drawn in one clean sans-serif font. Real print, fax and handwriting are harder.');
L.push('- Dates are written as "February 24, 2026" and "24 лютого 2026", the forms the date reader supports.');
L.push('- OCR times are for headless Chrome on one desktop Mac under load, not a phone.');
L.push('- Preprocessing is applied to photos from the tray only. Scanned PDF pages are not thresholded, and were not measured here.');
L.push('- The preprocessing setting (the usual Bradley values, 1/8 window and 15%) was not tuned beyond one measurement, but it was kept because of these 16 images. On other images it could be neutral or worse.');
L.push('- The 100-letter threshold for the incomplete note will also fire on a real page that simply has little text (a receipt, a small card). The note says "may".');
L.push('- Results can change if the OCR models, the date reader or the classifier change. To refresh the last column group:');
L.push('');
L.push('```');
L.push('npm run build');
L.push('SMOKE_RUNS=6 node scripts/browser-smoke.mjs');
L.push('node scripts/write-validation-doc.mjs');
L.push('```');
L.push('');
L.push(...realDocsSection());
L.push('## Still not verified');
L.push('');
L.push('- A real phone camera, real lighting, real paper. The real-document numbers above are synthetic damage applied to real pages; `docs/MANUAL_TEST.md` has the real-phone checklist (tests R1 to R8), and its table is empty.');
L.push('- Native Ukrainian readers checking the Ukrainian text and OCR.');
L.push('- Real users, and whether "Needs your eye" gets them to check.');
L.push('');

writeFileSync(resolve(root, 'docs/VALIDATION.md'), L.join('\n'));
console.log(`wrote docs/VALIDATION.md for ${rows.length} images at ${sha.slice(0, 12)}${dirty.length ? ' (dirty)' : ''}`);
