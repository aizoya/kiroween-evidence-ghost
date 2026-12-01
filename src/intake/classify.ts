import type { RulePack } from '../engine/types.js';
import { extractDate, extractSubject, looksLikeGuidance } from './fields.js';

export interface ClassificationResult {
  suggestedType: string;
  confidence: 'high' | 'low';
  extractedDate: string | null;
  extractedSubject: string | null;
  /** True when the text looks like public guidance, not a document from the user's case. */
  isGuidance: boolean;
}

const KEYWORDS: Record<string, string[]> = {
  proof_of_occupancy: ["utility bill", "electric bill", "gas bill", "\\blease\\b", "driver's license", "driver license", "primary residence"],
  proof_of_ownership: ["\\bdeed\\b", "\\btitle\\b", "\\bregistry\\b", "\\bmortgage\\b", "tax receipt"],
  insurance_document: ["\\binsurance\\b", "\\bpolicy\\b", "\\bsettlement\\b", "\\bcoverage\\b", "\\binsurer\\b"],
  proof_of_identity: ["\\bpassport\\b", "\\bidentity\\b", "\\bidentification\\b", "national id", "birth certificate"],
  third_party_authorization: ["\\bauthorization\\b", "\\bauthorizes\\b", "power of attorney", "on behalf"],
  decision_letter: ["decision letter", "determination letter", "\\bdetermination\\b"],
  appeal_support: ["\\bappeal", "how to appeal", "appeal request form", "repair bid", "\\bcondemnation\\b", "fema decision"],
  ownership_document: ["\\bownership\\b", "title document", "registry entry", "\\binheritance\\b", "sale-purchase", "deed of gift", "право власності", "витяг з державного реєстру", "речових прав", "свідоцтво про спадщину", "договір купівлі-продажу", "договір дарування", "технічний паспорт", "правовстановлюючий"],
  damage_evidence: ["\\bdamage\\b", "\\bdestruction\\b", "police report", "court decision", "emergency service", "\\bshelling\\b", "\\bexplosion\\b", "пошкодження", "руйнування", "знищення", "акт обстеження", "обстріл", "вибух", "рішення суду", "дснс", "заява до поліції", "кримінальне провадження"],
  repair_evidence: ["repair contract", "completion certificate", "repair receipt", "self-repair", "\\brestoration\\b", "договір підряду", "акт виконаних робіт", "акт приймання", "ремонтні роботи", "відновлення", "чек на матеріали"],
  registration_attempt: ["registration denied", "registration refused", "\\bunregistered\\b", "registration attempt", "denial of registration", "відмова в державній реєстрації", "відмова в реєстрації", "відмова у реєстрації", "відмову в реєстрації", "незареєстрован", "заява про державну реєстрацію"],
};

/**
 * Test a keyword against lowercased text. Keywords containing \b use a regex; others use
 * plain substring matching. Cyrillic keywords must not use \b (JavaScript \b is ASCII-only),
 * so they are plain substrings and Ukrainian inflection is covered by stems.
 */
function kwMatch(text: string, kw: string): boolean {
  if (kw.includes('\\b')) {
    return new RegExp(kw).test(text);
  }
  return text.includes(kw);
}

/**
 * Where in `text` the first keyword for `type` is written (offsets), or null. Used to show the
 * person which words made the app suggest a type. A type chosen only because nothing else
 * matched has no keyword, and gets null.
 */
export function locateTypeKeyword(text: string, type: string): { start: number; end: number } | null {
  const lower = text.toLowerCase();
  let best: { start: number; end: number } | null = null;
  for (const kw of KEYWORDS[type] ?? []) {
    const re = kw.includes('\\b') ? new RegExp(kw) : new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const m = re.exec(lower);
    if (m && (best === null || m.index < best.start)) best = { start: m.index, end: m.index + m[0].length };
  }
  return best;
}

/** Phrases that introduce what a guidance document is about. */
const HEADING_RE = /\b(?:how to|tips for|guide to|what to know about)\b[^.:\n]{0,40}/giu;
const HEADING_SCAN_CHARS = 600;
const TITLE_AREA_CHARS = 300;

/** Values of labelled Re / Subject / Тема fields near the top of the text. */
function labelledSubjectLines(text: string): string {
  const head = text.slice(0, 800);
  const re = /(?:^|\n|\s{2,})(?:re|subject|тема)\s*:[ \t]*([^\n]{1,100})/giu;
  return [...head.matchAll(re)].map(m => m[1]).join(' | ');
}

export function classifyText(text: string, rulePack: RulePack): ClassificationResult {
  const lower = text.toLowerCase();
  const isGuidance = looksLikeGuidance(text);

  const typesMatching = (area: string): string[] =>
    rulePack.rules
      .map(rule => rule.requiredType)
      .filter(type => (KEYWORDS[type] ?? []).some(kw => kwMatch(area, kw)));

  const result = (type: string, confidence: 'high' | 'low'): ClassificationResult => ({
    suggestedType: type,
    confidence,
    extractedDate: extractDate(text, { allowUnlabelled: !isGuidance }),
    extractedSubject: extractSubject(text),
    isGuidance,
  });

  // 1. Guidance: what the document says it is about ("How to appeal ...").
  if (isGuidance) {
    const headings = [...lower.slice(0, HEADING_SCAN_CHARS).matchAll(HEADING_RE)]
      .map(m => m[0])
      .join(' | ');
    const fromHeading = typesMatching(headings);
    if (fromHeading.length === 1) return result(fromHeading[0], 'low');
  }

  // 2. Title area and labelled Re / Subject values: one clear type wins.
  const titleArea = `${lower.slice(0, TITLE_AREA_CHARS)} | ${labelledSubjectLines(text).toLowerCase()}`;
  const fromTitle = typesMatching(titleArea);
  if (fromTitle.length === 1) return result(fromTitle[0], isGuidance ? 'low' : 'high');

  // 3. Body scoring: unique keywords per type. High confidence needs a lead of
  // at least 2 over the runner-up, and the text must not be guidance.
  let bestType = rulePack.rules[0].requiredType;
  let bestCount = 0;
  let secondBestCount = 0;

  for (const rule of rulePack.rules) {
    const keywords = KEYWORDS[rule.requiredType] ?? [];
    let count = 0;
    for (const kw of keywords) {
      if (kwMatch(lower, kw)) count++;
    }
    if (count > bestCount) {
      secondBestCount = bestCount;
      bestCount = count;
      bestType = rule.requiredType;
    } else if (count > secondBestCount) {
      secondBestCount = count;
    }
  }

  const isAmbiguous = bestCount > 0 && bestCount - secondBestCount < 2;
  const confident = bestCount >= 2 && !isAmbiguous && !isGuidance;
  return result(bestType, confident ? 'high' : 'low');
}
