/**
 * The report model: a derived, sorted view of a claim file, a rule pack and an
 * evaluation. Pure. Nothing here is stored; it is rebuilt from the inputs each time,
 * so status can never drift from the evidence.
 */
import type {
  ClaimFile,
  EvaluationResult,
  EvidenceItem,
  LocalizedString,
  RulePack,
} from '../engine/types.js';
import { hasSample } from '../sample/marker.js';
import { necessityOf } from '../engine/types.js';

export type RequirementStatus = 'present' | 'missing' | 'stale' | 'conflict';

export interface DocumentRef {
  source: string;
  type: string;
  date: string;
  subject: string;
  pageCount: number | null;
  pageNames: string[];
  guidance: boolean;
  unverified: Array<'date' | 'subject' | 'type'>;
  /** This document is past its window, which ended on this date. */
  windowEnds?: string;
  /** No date was read or typed; `date` is only the day the item was added and is not shown. */
  dateNotRead?: true;
  /** The scan could not be read well. Shown as "Could not read this scan", never as missing. */
  unreadable?: true;
}

export interface RequirementReport {
  ruleId: string;
  requiredType: string;
  description: LocalizedString;
  sourceUrl?: string;
  status: RequirementStatus;
  /**
   * There is a document, and every document that meets this requirement has a date or subject
   * that was read from a scan or photo and not checked by the person. Found, but NOT confirmed.
   * This holds whatever the status is (present, stale or conflict); a missing item has no document.
   */
  needsEye: boolean;
  /** When someone last read this rule's source. Absent when not known; never made up. */
  lastVerified?: string;
  /** Latest end date among this requirement's documents that are past their window. */
  windowEnds?: string;
  /** Other evidence types this requirement conflicts with. */
  conflictsWith: string[];
  documents: DocumentRef[];
}

/** An item from a "recommended" or "conditional" rule. It never changes whether the file is ready. */
export interface NotRequiredReport {
  ruleId: string;
  requiredType: string;
  necessity: 'recommended' | 'conditional';
  description: LocalizedString;
  appliesWhen?: LocalizedString;
  sourceUrl?: string;
  lastVerified?: string;
  /** A document of this type was added. */
  found: boolean;
  /** Same meaning as on a requirement: there is a document and every one has an unchecked value. */
  needsEye: boolean;
  documents: DocumentRef[];
}

export interface ReportModel {
  pack: {
    id: string;
    version: string;
    label: LocalizedString;
    disclaimer?: LocalizedString;
    sourceUrl?: string;
    /** When the pack's sources were last read. Absent when not known. */
    lastVerified?: string;
    /** What this pack does not check. Absent or empty when the pack lists nothing. */
    notChecked?: LocalizedString[];
  };
  evaluatedOn: string;
  claimType: string;
  /** The file holds the invented sample story. */
  sample: boolean;
  ready: boolean;
  /**
   * present + presentUnchecked + missing + stale + conflict = total.
   * `present` means found AND every date and subject checked. A requirement that is found but
   * rests only on unchecked values is `presentUnchecked`, never `present`.
   */
  summary: {
    total: number;
    present: number;
    presentUnchecked: number;
    missing: number;
    stale: number;
    conflict: number;
  };
  /** How many requirements have a document but rest only on unchecked values. Never shown as confirmed. */
  needsEyeCount: number;
  /** Documents whose scan could not be read well. A missing item may be on one of them. */
  unreadableCount: number;
  /** Required items only. Their statuses decide `ready` and make up `summary`. */
  requirements: RequirementReport[];
  /** Helpful or conditional items, listed apart from the requirements. */
  notRequired: NotRequiredReport[];
  missing: Array<{ ruleId: string; description: LocalizedString }>;
  conditions: LocalizedString[];
  otherDocuments: DocumentRef[];
  sources: Array<{ url: string; ruleIds: string[] }>;
}

/** Plain code-unit comparison: the same order on every device and locale. */
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function documentRef(item: EvidenceItem, result: EvaluationResult): DocumentRef {
  const stale = result.staleItems.find(s => s.type === item.type && s.itemDate === item.date);
  const ref: DocumentRef = {
    source: item.source,
    type: item.type,
    date: item.date,
    subject: item.subject,
    pageCount: item.pageCount ?? null,
    pageNames: item.pageNames ? [...item.pageNames] : [],
    guidance: item.guidance === true,
    unverified: item.unverified ? [...item.unverified].sort() : [],
  };
  if (stale) ref.windowEnds = stale.expiryDate;
  // Only set when true, so documents without them keep the shape older tests expect.
  if (item.dateNotRead) ref.dateNotRead = true;
  if (item.unreadable) ref.unreadable = true;
  return ref;
}

/**
 * A total order over every field of a DocumentRef, so two documents that differ in any way
 * always sort the same, whatever order they were added in. (windowEnds is derived from
 * type and date, so it needs no place here.)
 */
const byDocument = (a: DocumentRef, b: DocumentRef) =>
  compare(a.date, b.date) ||
  compare(a.source, b.source) ||
  compare(a.subject, b.subject) ||
  compare(a.type, b.type) ||
  (a.pageCount ?? -1) - (b.pageCount ?? -1) ||
  compare(a.pageNames.join('\n'), b.pageNames.join('\n')) ||
  Number(a.guidance) - Number(b.guidance) ||
  compare(a.unverified.join(','), b.unverified.join(','));

export function buildReport(claim: ClaimFile, pack: RulePack, result: EvaluationResult): ReportModel {
  const ruleTypes = new Set(pack.rules.map(r => r.requiredType));

  const requirements: RequirementReport[] = pack.rules.filter(rule => necessityOf(rule) === 'required').map(rule => {
    const documents = claim.evidence
      .filter(e => e.type === rule.requiredType)
      .map(e => documentRef(e, result))
      .sort(byDocument);

    const conflictsWith = [
      ...new Set(
        result.contradictions
          .filter(c => c.typeA === rule.requiredType || c.typeB === rule.requiredType)
          .map(c => (c.typeA === rule.requiredType ? c.typeB : c.typeA)),
      ),
    ].sort(compare);

    const staleEnds = documents.map(d => d.windowEnds).filter((d): d is string => d !== undefined).sort(compare);
    const isMissing = result.gaps.some(g => g.ruleId === rule.id);

    // Same precedence as the ghost view: conflict, then stale, then missing, then present.
    const status: RequirementStatus =
      conflictsWith.length > 0 ? 'conflict' : staleEnds.length > 0 ? 'stale' : isMissing ? 'missing' : 'present';

    const requirement: RequirementReport = {
      ruleId: rule.id,
      requiredType: rule.requiredType,
      description: rule.description,
      status,
      needsEye: status !== 'missing' && documents.length > 0 && documents.every(d => d.unverified.length > 0),
      conflictsWith,
      documents,
    };
    const url = rule.sourceUrl ?? pack.sourceUrl;
    if (url) requirement.sourceUrl = url;
    if (rule.lastVerified) requirement.lastVerified = rule.lastVerified;
    if (staleEnds.length > 0) requirement.windowEnds = staleEnds[staleEnds.length - 1];
    return requirement;
  });

  const notRequired: NotRequiredReport[] = pack.rules
    .filter(rule => necessityOf(rule) !== 'required')
    .map(rule => {
      const documents = claim.evidence
        .filter(e => e.type === rule.requiredType)
        .map(e => documentRef(e, result))
        .sort(byDocument);
      const item: NotRequiredReport = {
        ruleId: rule.id,
        requiredType: rule.requiredType,
        necessity: necessityOf(rule) as 'recommended' | 'conditional',
        description: rule.description,
        found: documents.length > 0,
        needsEye: documents.length > 0 && documents.every(d => d.unverified.length > 0),
        documents,
      };
      if (rule.appliesWhen) item.appliesWhen = rule.appliesWhen;
      const url = rule.sourceUrl ?? pack.sourceUrl;
      if (url) item.sourceUrl = url;
      if (rule.lastVerified) item.lastVerified = rule.lastVerified;
      return item;
    });
  const otherDocuments = claim.evidence
    .filter(e => !ruleTypes.has(e.type))
    .map(e => documentRef(e, result))
    .sort(byDocument);

  const sourceMap = new Map<string, string[]>();
  for (const req of [...requirements, ...notRequired]) {
    if (req.sourceUrl) sourceMap.set(req.sourceUrl, [...(sourceMap.get(req.sourceUrl) ?? []), req.ruleId]);
  }
  if (pack.sourceUrl && !sourceMap.has(pack.sourceUrl)) sourceMap.set(pack.sourceUrl, []);
  const sources = [...sourceMap.entries()]
    .map(([url, ruleIds]) => ({ url, ruleIds }))
    .sort((a, b) => compare(a.url, b.url));

  const count = (s: RequirementStatus) => requirements.filter(r => r.status === s).length;

  return {
    pack: {
      id: pack.id,
      version: pack.version,
      label: pack.label,
      ...(pack.disclaimer ? { disclaimer: pack.disclaimer } : {}),
      ...(pack.sourceUrl ? { sourceUrl: pack.sourceUrl } : {}),
      ...(pack.lastVerified ? { lastVerified: pack.lastVerified } : {}),
      ...(pack.notChecked && pack.notChecked.length > 0 ? { notChecked: pack.notChecked } : {}),
    },
    evaluatedOn: result.evaluatedAt,
    claimType: claim.claimType,
    sample: hasSample(claim),
    ready: result.ready,
    summary: {
      total: requirements.length,
      present: requirements.filter(r => r.status === 'present' && !r.needsEye).length,
      presentUnchecked: requirements.filter(r => r.status === 'present' && r.needsEye).length,
      missing: count('missing'),
      stale: count('stale'),
      conflict: count('conflict'),
    },
    needsEyeCount: requirements.filter(r => r.needsEye).length,
    unreadableCount: claim.evidence.filter(e => e.unreadable).length,
    requirements,
    notRequired,
    missing: requirements
      .filter(r => r.status === 'missing')
      .map(r => ({ ruleId: r.ruleId, description: r.description })),
    conditions: result.readinessConditions,
    otherDocuments,
    sources,
  };
}
