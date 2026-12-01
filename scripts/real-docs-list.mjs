#!/usr/bin/env node
/**
 * Prints each page of each real public PDF in docs/samples: the start of its text layer, so a person
 * can write or check docs/validation-data/real-docs-truth.json. Read-only.
 *
 *   node scripts/real-docs-list.mjs [maxChars]
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const max = Number(process.argv[2] ?? 420);
const dir = resolve(root, 'docs/samples');
for (const file of readdirSync(dir).filter(f => f.endsWith('.pdf')).sort()) {
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(readFileSync(resolve(dir, file))),
    standardFontDataUrl: resolve(root, 'node_modules/pdfjs-dist/standard_fonts') + '/',
  }).promise;
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const text = content.items.map(i => i.str ?? '').join(' ').replace(/\s+/g, ' ').trim();
    console.log(`\n=== ${file} page ${n}/${doc.numPages} (${text.length} chars)\n${text.slice(0, max)}`);
  }
}
