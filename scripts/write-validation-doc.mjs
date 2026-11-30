#!/usr/bin/env node
/**
 * Writes docs/VALIDATION.md from .ocr-cache/validation-results.json (made by smoke run 6:
 * SMOKE_RUNS=6 node scripts/browser-smoke.mjs). Numbers in the file come from that run only.
 *
 *   node scripts/write-validation-doc.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rows = JSON.parse(readFileSync(resolve(root, '.ocr-cache/validation-results.json'), 'utf8'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const sha = git('rev-parse', 'HEAD');
const subject = git('log', '-1', '--format=%s');
const dirty = git('status', '--porcelain', '--', '.', ':!docs/VALIDATION.md', ':!Claude outputs')
  .split('\n').filter(Boolean);
const chrome = process.env.CHROME_VERSION ?? 'Google Chrome (headless), as installed on the test Mac';

const cell = s => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const list = a => (a.length ? a.join(', ') : 'none');
const wrongText = r =>
  r.wrong.length
    ? r.wrong.map(w => (w.read === '(empty)' ? `${w.field}: not read` : `${w.field}: read as "${w.read}"`)).join('; ')
    : 'none';

const total = rows.reduce((n, r) => n + r.right.length + r.wrong.length, 0);
const right = rows.reduce((n, r) => n + r.right.length, 0);
const notRead = rows.reduce((n, r) => n + r.wrong.filter(w => w.read === '(empty)').length, 0);
const readWrong = rows.reduce((n, r) => n + r.wrong.filter(w => w.read !== '(empty)').length, 0);
const wrongFlagged = rows.reduce((n, r) => n + r.wrong.filter(w => r.flagged.includes(w.field)).length, 0);
const wrongSilent = rows.reduce((n, r) => n + r.wrong.filter(w => !r.flagged.includes(w.field)).length, 0);
const readWrongSilent = rows.reduce((n, r) => n + r.wrong.filter(w => w.read !== '(empty)' && !r.flagged.includes(w.field)).length, 0);
const wrongImages = rows.filter(r => r.wrong.length > 0);
const silentImages = rows.filter(r => r.wrong.some(w => !r.flagged.includes(w.field)));
const rightFlagged = rows.reduce((n, r) => n + r.right.filter(f => r.flagged.includes(f)).length, 0);

const lines = [];
lines.push('# Validation: reading degraded scans');
lines.push('');
lines.push('This file reports what happened when the app read **synthetic, degraded images** of invented letters. It is a measurement of one narrow thing, with the failures left in.');
lines.push('');
lines.push('## What this is, and is not');
lines.push('');
lines.push('- **Synthetic images.** Each image is drawn by `scripts/make-validation-images.mjs` from two invented letters in `scripts/validation-letters.mjs` ("Sample Applicant", no real person, no real case), then degraded by code: rotation, blur, low contrast, noise, a shadow, low resolution. Fixed random seed.');
lines.push('- **Desktop headless Chrome on one Mac,** driven by `SMOKE_RUNS=6 node scripts/browser-smoke.mjs`. Each image goes through the app\'s own path: choose the file, "Read text from pages" (tesseract.js with the small, fast models in `public/tessdata`), "Use this text", then the type, date and subject the app proposes are read from the screen.');
lines.push('- **Not real phones, not real cameras, not real claimant documents.** A phone photo has glare, folds, fingers, perspective and compression that these images do not. Real documents have stamps, tables, handwriting and small print that these letters do not. These numbers say nothing about how the app does on those.');
lines.push('- **Two letters, 16 images.** That is a probe, not a sample. Do not turn the counts below into a percentage you quote elsewhere.');
lines.push('');
lines.push('## How to read the table');
lines.push('');
lines.push('- **Fields:** the document type, the date and the subject (the Ukrainian letter is measured on date and subject only, see the limits below).');
lines.push('- **Right** means the field equals what a person reads in the letter. **Wrong** means it differs, either **not read** (left empty, so the person has to fill it in) or **read as** a different value.');
lines.push('- **Flagged "needs your eye"** means the app marked the date or subject "unverified" because the scan\'s mean confidence was under 70. In the report that mark shows as "Needs your eye". The type is never flagged.');
lines.push('');
lines.push('## Results');
lines.push('');
lines.push(`Measured at commit \`${sha.slice(0, 12)}\` ("${subject}")${dirty.length ? `, with ${dirty.length} uncommitted file(s) in the working tree` : ', clean working tree'}. ${chrome}.`);
lines.push('');
lines.push('| Image | Degradation | Fields read right | Fields wrong | Flagged "needs your eye" | Low-quality note shown | OCR time |');
lines.push('|---|---|---|---|---|---|---|');
for (const r of rows) {
  lines.push(`| ${cell(r.id)} | ${cell(r.degradation)} | ${cell(list(r.right))} | ${cell(wrongText(r))} | ${cell(list(r.flagged))} | ${r.lowNote ? 'yes' : 'no'} | ${r.ms ?? '-'} ms |`);
}
lines.push('');
lines.push('## Totals');
lines.push('');
lines.push(`- ${rows.length} images, ${total} fields checked: **${right} right**, **${total - right} wrong** (${notRead} not read, ${readWrong} read as something else).`);
lines.push(`- ${wrongImages.length} of ${rows.length} images had at least one wrong field.`);
const readWrongRows = rows.flatMap(r => r.wrong.filter(w => w.read !== '(empty)').map(w => ({ r, w })));
const notReadRows = rows.flatMap(r => r.wrong.filter(w => w.read === '(empty)').map(w => ({ r, w })));
const readWrongFlagged = readWrongRows.filter(({ r, w }) => r.flagged.includes(w.field)).length;
const notReadNoted = notReadRows.filter(({ r }) => r.lowNote).length;
const noWarningImages = rows.filter(r => r.wrong.length > 0 && !r.lowNote && !r.wrong.some(w => r.flagged.includes(w.field)));
lines.push(`- **Fields read as a wrong value (${readWrongRows.length}):** ${readWrongFlagged} carried the "needs your eye" flag, ${readWrongRows.length - readWrongFlagged} did not. (The type is never flagged, so a wrong type is always in the second count.)`);
lines.push(`- **Fields not read (${notReadRows.length}):** a field with nothing in it has nothing to mark, so the flag cannot apply to it. On ${notReadNoted} of them the page showed the "Low scan quality: check the date and subject." note; on ${notReadRows.length - notReadNoted} it showed no warning of any kind.`);
lines.push(`- **Images with a wrong field and no warning at all** (no flag on a wrong value and no low-quality note): ${noWarningImages.length ? noWarningImages.map(r => `\`${r.id}\``).join(', ') : 'none'}.`);
lines.push(`- ${rightFlagged} field(s) were read right and flagged anyway (the flag is cautious, not exact).`);
lines.push('');
lines.push('## What the failures show');
lines.push('');
const shadows = rows.filter(r => /shadow$/.test(r.id));
lines.push('- **A shadow makes the scan lose whole lines, and the app does not say so.** In the shadow image(s) the OCR returned only the lines in the lit part of the page, with high confidence, so nothing was flagged and the date and subject came back empty. An empty field is easy to see, but nothing tells the person that text is missing from the scan. ' + (shadows.length ? `Rows: ${shadows.map(r => `\`${r.id}\``).join(', ')}.` : ''));
const lowNoted = rows.filter(r => r.lowNote);
lines.push(`- **Blur and noise garble the text, and then the low-quality warning appears.** The note "Low scan quality: check the date and subject." was shown on ${lowNoted.length} of ${rows.length} images (${lowNoted.map(r => `\`${r.id}\``).join(', ')}), and any date that was read carried the "unverified" mark. A field that was **not read** has nothing to mark, so only the note warns about it. The note was not shown on any image where every field came out right.`);
lines.push('- **When the type is wrong, nothing flags it.** On badly read English letters the app proposed `proof_of_occupancy` instead of `decision_letter`. The type is a dropdown the person confirms; it has no "unverified" mark.');
lines.push('- **Mild rotation, low contrast and low resolution were read right** on this font and size. That is a statement about these images only.');
lines.push('');
lines.push('## Known limits of this measurement');
lines.push('');
lines.push('- The Ukrainian letter is measured on date and subject only. The FEMA pack\'s classification keywords are English, so the app suggests `proof_of_occupancy` for a Ukrainian decision letter even on a perfect image. That is a limit of the app, not of the scan.');
lines.push('- The text is drawn in one clean sans-serif font. Real print, fax and handwriting are harder.');
lines.push('- Dates are written as "February 24, 2026" and "24 лютого 2026", the forms the date reader supports.');
lines.push('- OCR times are for headless Chrome on one desktop Mac, not a phone.');
lines.push('- Results can change if the OCR models, the date reader or the classifier change. Run it again to refresh this file:');
lines.push('');
lines.push('```');
lines.push('npm run build');
lines.push('SMOKE_RUNS=6 node scripts/browser-smoke.mjs');
lines.push('node scripts/write-validation-doc.mjs');
lines.push('```');
lines.push('');
lines.push('## Still not verified');
lines.push('');
lines.push('- A real phone camera, real lighting, real paper.');
lines.push('- Native Ukrainian readers checking the Ukrainian text and OCR.');
lines.push('- Real users, and whether the "Needs your eye" wording gets them to check.');
lines.push('');

writeFileSync(resolve(root, 'docs/VALIDATION.md'), lines.join('\n'));
console.log(`wrote docs/VALIDATION.md for ${rows.length} images at ${sha.slice(0, 12)}${dirty.length ? ' (dirty)' : ''}`);
