// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { LETTERS } from '../../../scripts/validation-letters.mjs';
import { classifyText } from '../../intake/classify.js';
import { validateRulePack, isValidationError } from '../../engine/validate.js';
import type { RulePack } from '../../engine/types.js';
import femaRaw from '../../rulepacks/fema-individual-assistance.json' with { type: 'json' };

const fema = (() => {
  const r = validateRulePack(femaRaw);
  if (isValidationError(r)) throw new Error(r.message);
  return r as RulePack;
})();

describe('the invented validation letters', () => {
  for (const key of ['en', 'uk'] as const) {
    it(`${key}: the app reads the exact text the way the harness expects`, () => {
      const letter = LETTERS[key];
      const c = classifyText(letter.lines.join('\n'), fema);
      if (letter.expected.type !== null) expect(c.suggestedType).toBe(letter.expected.type);
      else expect(c.suggestedType).not.toBe('decision_letter'); // the known limit, stated in docs/VALIDATION.md
      expect(c.extractedDate).toBe(letter.expected.date);
      expect(c.extractedSubject).toBe(letter.expected.subject);
    });

    it(`${key}: is marked invented and names no real person`, () => {
      const text = LETTERS[key].lines.join('\n');
      expect(text).toMatch(/SAMPLE|ЗРАЗОК/);
      expect(text).toMatch(/Sample Applicant|Зразок Заявник/);
      expect(text).not.toMatch(/@|\d{3}-\d{2}-\d{4}/);
    });
  }
});
