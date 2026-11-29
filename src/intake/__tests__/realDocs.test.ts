/**
 * Real-document integration test — no mocks.
 *
 * Reads the two FEMA sample PDFs from docs/samples/ using pdfjs-dist (legacy
 * build, no worker), runs classifyText against the FEMA Individual Assistance
 * rule pack, then runs the engine and logs the full result.
 *
 * The only hard assertion is that extraction returns > 200 characters for
 * each file. Everything else is logged for honest inspection.
 *
 * @vitest-environment node
 */

import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, it, expect } from 'vitest';

// pdfjs-dist legacy build — works in Node; point workerSrc at the bundled worker
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { resolve as pathResolve } from 'path';

import { classifyText } from '../classify.js';
import { evaluate, validateRulePack } from '../../engine/index.js';
import type { ClaimFile, EvaluationResult, ValidationError } from '../../engine/types.js';
import rawPack from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };

// Absolute path to the legacy worker — avoids import.meta.url resolution quirks
const workerSrc = pathResolve(
  '/Users/franklynrosario/kiroween-evidence-ghost/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'
);
(pdfjsLib as any).GlobalWorkerOptions.workerSrc = workerSrc;

const REPO_ROOT = resolve(__dirname, '../../../');
const SAMPLES_DIR = resolve(REPO_ROOT, 'docs/samples');

const PDF_FILES = [
  {
    name: 'fema_ia_decision_appeal_scenario.pdf',
    path: resolve(SAMPLES_DIR, 'fema_ia_decision_appeal_scenario.pdf'),
    expectedType: null as string | null,
    expectedDate: undefined as string | null | undefined,
  },
  {
    name: 'fema_8_tips_appealing_decision.pdf',
    path: resolve(SAMPLES_DIR, 'fema_8_tips_appealing_decision.pdf'),
    expectedType: 'appeal_support',
    // "Release Date: Jul 23, 2024" is a publication date and the footer date
    // follows "Page printed at", so no document date is suggested.
    expectedDate: null as string | null | undefined,
  },
];

async function extractTextFromBuffer(buffer: Buffer): Promise<string> {
  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({ data: uint8, useWorkerFetch: false, useSystemFonts: true });
  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item: any) => ('str' in item ? item.str : ''))
      .join(' ');
    pageTexts.push(pageText);
  }
  return pageTexts.join('\n');
}

describe('Real FEMA document extraction + classification + evaluation', () => {
  // Validate the rule pack once up front
  const packOrError = validateRulePack(rawPack);
  if ('code' in packOrError) {
    throw new Error(`Rule pack failed validation: ${(packOrError as ValidationError).message}`);
  }
  const rulePack = packOrError;

  for (const { name, path, expectedType, expectedDate } of PDF_FILES) {
    it(`${name}`, async () => {
      // --- 1. Extract text ---
      const buffer = readFileSync(path);
      const text = await extractTextFromBuffer(buffer);

      console.log(`\n${'='.repeat(60)}`);
      console.log(`FILE: ${name}`);
      console.log(`Extracted text length: ${text.length} chars`);
      console.log(`First 400 chars:\n${text.slice(0, 400)}`);

      // Hard assertion: must extract meaningful text
      expect(text.length).toBeGreaterThan(200);

      // --- 2. Classify ---
      const classification = classifyText(text, rulePack);      console.log('\n--- Classification result ---');
      console.log(`  suggestedType : ${classification.suggestedType}`);
      console.log(`  confidence    : ${classification.confidence}`);
      console.log(`  extractedDate : ${classification.extractedDate ?? '(none)'}`);
      console.log(`  extractedSubject: ${classification.extractedSubject ?? '(none)'}`);

      // Log how every type scored (for honest inspection)
      const lower = text.toLowerCase();
      const KEYWORDS: Record<string, string[]> = {
        proof_of_occupancy:       ["utility bill", "electric bill", "gas bill", "lease", "driver's license", "driver license", "primary residence"],
        proof_of_ownership:       ["deed", "title", "registry", "mortgage", "tax receipt"],
        insurance_document:       ["insurance", "policy", "settlement", "coverage", "insurer"],
        proof_of_identity:        ["passport", "identity", "identification", "national id", "birth certificate"],
        third_party_authorization:["authorization", "authorizes", "power of attorney", "on behalf"],
        appeal_support:           ["appeal", "repair bid", "condemnation", "fema decision"],
        ownership_document:       ["ownership", "title document", "registry entry", "inheritance", "sale-purchase", "deed of gift"],
        damage_evidence:          ["damage", "destruction", "police report", "court decision", "emergency service", "shelling", "explosion"],
        repair_evidence:          ["repair contract", "completion certificate", "repair receipt", "self-repair", "restoration"],
        registration_attempt:     ["registration denied", "registration refused", "unregistered", "registration attempt", "denial of registration"],
      };
      console.log('\n--- Title (first 300 chars lowercased) ---');
      console.log(lower.slice(0, 300));
      console.log('\n--- Title keyword hits per type ---');
      const titleLowerDbg = lower.slice(0, 300);
      for (const [type, kws] of Object.entries(KEYWORDS)) {
        const hits = kws.filter(kw => titleLowerDbg.includes(kw));
        if (hits.length) console.log(`  ${type.padEnd(30)} ${hits.length} hit(s): ${hits.join(', ')}`);
      }

      console.log('\n--- Body keyword hits per type ---');
      for (const [type, kws] of Object.entries(KEYWORDS)) {
        const hits = kws.filter(kw => lower.includes(kw));
        console.log(`  ${type.padEnd(30)} ${hits.length} hit(s): ${hits.join(', ') || '—'}`);
      }

      // Per-file hard assertions
      if (expectedType !== null) {
        expect(classification.suggestedType).toBe(expectedType);
      }
      if (expectedDate !== undefined) {
        expect(classification.extractedDate).toBe(expectedDate);
      }

      // --- 3. Build a minimal claim file from the single classification ---
      const claimFile: ClaimFile = {
        claimType: 'fema-individual-assistance',
        evidence: [
          {
            type: classification.suggestedType,
            date: classification.extractedDate ?? '2024-01-01',
            source: name,
            subject: classification.extractedSubject ?? 'unknown',
          },
        ],
      };

      // --- 4. Evaluate against the rule pack ---
      const evalDate = '2024-06-01'; // fixed for determinism
      const result = evaluate(claimFile, rulePack, evalDate);

      console.log('\n--- Engine evaluation result ---');
      if ('code' in result) {
        console.log(`  ValidationError: ${(result as ValidationError).message}`);
      } else {
        const r = result as EvaluationResult;
        console.log(`  ready          : ${r.ready}`);
        console.log(`  gaps (${r.gaps.length})       : ${r.gaps.map(g => g.missingType).join(', ') || '—'}`);
        console.log(`  stale (${r.staleItems.length})     : ${r.staleItems.map(s => `${s.type} exp ${s.expiryDate}`).join(', ') || '—'}`);
        console.log(`  contradictions : ${r.contradictions.map(c => `${c.typeA}↔${c.typeB}`).join(', ') || '—'}`);
        console.log(`  conditions (${r.readinessConditions.length}):`);
        for (const cond of r.readinessConditions) {
          console.log(`    EN: ${cond.en}`);
          console.log(`    UK: ${cond.uk}`);
        }
      }
    }, 30_000); // 30s timeout — PDF parsing can be slow
  }
});
