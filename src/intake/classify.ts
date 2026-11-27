import type { RulePack } from '../engine/types.js';

export interface ClassificationResult {
  suggestedType: string;
  confidence: 'high' | 'low';
  extractedDate: string | null;
  extractedSubject: string | null;
}

const KEYWORDS: Record<string, string[]> = {
  proof_of_occupancy: ["utility bill", "electric bill", "gas bill", "\\blease\\b", "driver's license", "driver license", "primary residence"],
  proof_of_ownership: ["\\bdeed\\b", "\\btitle\\b", "\\bregistry\\b", "\\bmortgage\\b", "tax receipt"],
  insurance_document: ["\\binsurance\\b", "\\bpolicy\\b", "\\bsettlement\\b", "\\bcoverage\\b", "\\binsurer\\b"],
  proof_of_identity: ["\\bpassport\\b", "\\bidentity\\b", "\\bidentification\\b", "national id", "birth certificate"],
  third_party_authorization: ["\\bauthorization\\b", "\\bauthorizes\\b", "power of attorney", "on behalf"],
  decision_letter: ["decision letter", "determination letter", "\\bdetermination\\b"],
  appeal_support: ["\\bappeal", "repair bid", "\\bcondemnation\\b", "fema decision"],
  ownership_document: ["\\bownership\\b", "title document", "registry entry", "\\binheritance\\b", "sale-purchase", "deed of gift"],
  damage_evidence: ["\\bdamage\\b", "\\bdestruction\\b", "police report", "court decision", "emergency service", "\\bshelling\\b", "\\bexplosion\\b"],
  repair_evidence: ["repair contract", "completion certificate", "repair receipt", "self-repair", "\\brestoration\\b"],
  registration_attempt: ["registration denied", "registration refused", "\\bunregistered\\b", "registration attempt", "denial of registration"],
};

/** Test a keyword against lowercased text. Keywords that start/end with \b use regex; others use plain includes. */
function kwMatch(text: string, kw: string): boolean {
  if (kw.includes('\\b')) {
    return new RegExp(kw).test(text);
  }
  return text.includes(kw);
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTH_TO_NUMBER: Record<string, string> = {
  january: '01', february: '02', march: '03', april: '04',
  may: '05', june: '06', july: '07', august: '08',
  september: '09', october: '10', november: '11', december: '12',
  // 3-letter abbreviations
  jan: '01', feb: '02', mar: '03', apr: '04',
  jun: '06', jul: '07', aug: '08',
  sep: '09', oct: '10', nov: '11', dec: '12',
};

function extractDate(text: string): string | null {
  // Written-month pattern (full or 3-letter abbrev): "July 23, 2024" or "Jul 23, 2024"
  // Checked first because it reliably reflects printed document dates,
  // while MM/DD/YYYY and YYYY-MM-DD can appear in PDF metadata or footers.
  const writtenMonthRe = /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2}),?\s+(\d{4})\b/i;
  const writtenMatch = text.match(writtenMonthRe);
  if (writtenMatch) {
    const month = MONTH_TO_NUMBER[writtenMatch[1].toLowerCase().slice(0, 3)];
    const day = writtenMatch[2].padStart(2, '0');
    return `${writtenMatch[3]}-${month}-${day}`;
  }

  // MM/DD/YYYY
  const mdyMatch = text.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  if (mdyMatch) {
    return `${mdyMatch[3]}-${mdyMatch[1]}-${mdyMatch[2]}`;
  }

  // YYYY-MM-DD (lowest priority — also matches metadata dates)
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  return null;
}

function extractSubject(text: string): string | null {
  const stopList = new Set(MONTH_NAMES);
  const lines = text.split('\n');
  const titleCasePattern = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\b/;

  for (const line of lines) {
    const match = line.match(titleCasePattern);
    if (match) {
      const candidate = match[1].trim();
      // Check if the match is just a stop-listed month word
      const words = candidate.split(/\s+/);
      const allStop = words.every(w => stopList.has(w));
      if (!allStop) {
        return candidate;
      }
    }
  }

  return null;
}

export function classifyText(text: string, rulePack: RulePack): ClassificationResult {
  const lower = text.toLowerCase();

  // Title signal: if the first 300 chars contain keywords for exactly one rule
  // type, that type wins outright (confidence: high) regardless of body scores.
  const titleLower = lower.slice(0, 300);
  const titleMatches: string[] = [];
  for (const rule of rulePack.rules) {
    const keywords = KEYWORDS[rule.requiredType] ?? [];
    const hasHit = keywords.some(kw => kwMatch(titleLower, kw));
    if (hasHit) {
      titleMatches.push(rule.requiredType);
    }
  }
  if (titleMatches.length === 1) {
    return {
      suggestedType: titleMatches[0],
      confidence: 'high',
      extractedDate: extractDate(text),
      extractedSubject: extractSubject(text),
    };
  }

  // Body scoring: pick the type with the most keyword hits.
  // A guidance document mentions keywords from every category: the top score
  // ties with or barely leads the runner-up, making the result ambiguous.
  // Require a margin of at least 2 over the second-best to reach high confidence.
  let bestType = rulePack.rules[0].requiredType;
  let bestCount = 0;
  let secondBestCount = 0;

  for (const rule of rulePack.rules) {
    const keywords = KEYWORDS[rule.requiredType] ?? [];
    let count = 0;
    for (const kw of keywords) {
      if (kwMatch(lower, kw)) {
        count++;
      }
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
  const confidence: 'high' | 'low' = bestCount >= 2 && !isAmbiguous ? 'high' : 'low';

  return {
    suggestedType: bestType,
    confidence,
    extractedDate: extractDate(text),
    extractedSubject: extractSubject(text),
  };
}
