import type { RulePack } from '../engine/types.js';

export interface ClassificationResult {
  suggestedType: string;
  confidence: 'high' | 'low';
  extractedDate: string | null;
  extractedSubject: string | null;
}

const KEYWORDS: Record<string, string[]> = {
  proof_of_occupancy: ["utility bill", "electric bill", "gas bill", "lease", "driver's license", "driver license", "primary residence"],
  proof_of_ownership: ["deed", "title", "registry", "mortgage", "tax receipt"],
  insurance_document: ["insurance", "policy", "settlement", "coverage", "insurer"],
  proof_of_identity: ["passport", "identity", "identification", "national id", "birth certificate"],
  third_party_authorization: ["authorization", "authorizes", "power of attorney", "on behalf"],
  appeal_support: ["appeal", "repair bid", "condemnation", "fema decision"],
  ownership_document: ["ownership", "title document", "registry entry", "inheritance", "sale-purchase", "deed of gift"],
  damage_evidence: ["damage", "destruction", "police report", "court decision", "emergency service", "shelling", "explosion"],
  repair_evidence: ["repair contract", "completion certificate", "repair receipt", "self-repair", "restoration"],
  registration_attempt: ["registration denied", "registration refused", "unregistered", "registration attempt", "denial of registration"],
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTH_TO_NUMBER: Record<string, string> = {
  january: '01', february: '02', march: '03', april: '04',
  may: '05', june: '06', july: '07', august: '08',
  september: '09', october: '10', november: '11', december: '12',
};

function extractDate(text: string): string | null {
  // Priority 1: MM/DD/YYYY
  const mdyMatch = text.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  if (mdyMatch) {
    return `${mdyMatch[3]}-${mdyMatch[1]}-${mdyMatch[2]}`;
  }

  // Priority 2: YYYY-MM-DD
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // Priority 3: Written month "January 3, 2024"
  const writtenMonthRe = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i;
  const writtenMatch = text.match(writtenMonthRe);
  if (writtenMatch) {
    const month = MONTH_TO_NUMBER[writtenMatch[1].toLowerCase()];
    const day = writtenMatch[2].padStart(2, '0');
    return `${writtenMatch[3]}-${month}-${day}`;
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

  // Score each rule type from the pack
  let bestType = rulePack.rules[0].requiredType;
  let bestCount = 0;

  for (const rule of rulePack.rules) {
    const keywords = KEYWORDS[rule.requiredType] ?? [];
    let count = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) {
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      bestType = rule.requiredType;
    }
  }

  const confidence: 'high' | 'low' = bestCount >= 2 ? 'high' : 'low';

  return {
    suggestedType: bestType,
    confidence,
    extractedDate: extractDate(text),
    extractedSubject: extractSubject(text),
  };
}
