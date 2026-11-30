/**
 * Export and import of a claim file. Everything stays on the device: the file is made and
 * read in the browser. An imported file is untrusted input: it is checked against a strict
 * JSON Schema (AJV) and a calendar check, and the results block it may carry is ignored.
 * Status is recomputed by evaluate() after import, never read from the file.
 */
import Ajv from 'ajv';
import type { ClaimFile, EvaluationResult } from '../engine/types.js';
import { validateClaimFile, isValidationError } from '../engine/validate.js';
import exportSchema from '../schemas/exportFile.schema.json' with { type: 'json' };
import { isCalendarDate } from './dates.js';
import { hasSample } from '../sample/marker.js';

export const FORMAT_NAME = 'evidence-ghost-export';
export const FORMAT_VERSION = 1;
export const MAX_IMPORT_BYTES = 1_000_000;

export interface AppealInfo {
  applicationNumber: string;
  disasterNumber: string;
  /** YYYY-MM-DD, or '' when not entered. */
  decisionLetterDate: string;
  /** Pages in the appeal; null means "use the total of the documents". */
  pages: number | null;
}

export const EMPTY_APPEAL: AppealInfo = {
  applicationNumber: '',
  disasterNumber: '',
  decisionLetterDate: '',
  pages: null,
};

/** What is exported, saved and restored. No status, no images. */
export interface AppState {
  rulePackId: string;
  rulePackVersion: string;
  claimFile: ClaimFile;
  appeal: AppealInfo;
}

export interface SerializeOptions {
  /** Today's date, YYYY-MM-DD. Passed in so the function is pure. */
  savedAt: string;
  /** The as-of date of `results`. Defaults to `savedAt`. */
  evaluatedOn?: string;
  /** A snapshot for people who read the file. Not used on import. */
  results?: EvaluationResult;
}

export function serializeState(state: AppState, options: SerializeOptions): string {
  const file: Record<string, unknown> = {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    savedAt: options.savedAt,
    rulePackId: state.rulePackId,
    rulePackVersion: state.rulePackVersion,
    evaluatedOn: options.evaluatedOn ?? options.savedAt,
    claimFile: state.claimFile,
    appeal: state.appeal,
  };
  if (hasSample(state.claimFile)) file.sample = true;
  if (options.results) file.results = options.results;
  return JSON.stringify(file, null, 2);
}

export type ImportFailureCode =
  | 'too_large'
  | 'not_json'
  | 'not_ours'
  | 'newer_version'
  | 'unknown_pack'
  | 'bad_file';

export type ImportResult =
  | {
      ok: true;
      state: AppState;
      savedAt: string;
      /** The file was made with another version of the same rule pack. */
      packVersionDiffers: boolean;
    }
  | {
      ok: false;
      code: ImportFailureCode;
      /** The first field that is wrong, for example claimFile.evidence[2].date. */
      where?: string;
    };

// allErrors is off on purpose: stop at the first problem, which is cheap and gives one clear message.
const ajv = new Ajv({ allErrors: false });
const validateExport = ajv.compile(exportSchema);

/** "/claimFile/evidence/2/date" -> "claimFile.evidence[2].date" */
function readablePath(instancePath: string, extra?: string): string {
  const parts = instancePath.split('/').filter(Boolean);
  if (extra) parts.push(extra);
  return parts.reduce((out, part) => (/^\d+$/.test(part) ? `${out}[${part}]` : out ? `${out}.${part}` : part), '');
}

function firstSchemaProblem(): string {
  const e = validateExport.errors?.[0];
  if (!e) return '';
  const missing = (e.params as { missingProperty?: string }).missingProperty;
  const extra = (e.params as { additionalProperty?: string }).additionalProperty;
  return readablePath(e.instancePath, missing ?? extra);
}

/** The first date in the file that is not a real calendar date, as a path, or null. */
function firstImpossibleDate(file: any): string | null {
  const dates: Array<[string, unknown]> = [
    ['savedAt', file.savedAt],
    ['evaluatedOn', file.evaluatedOn],
  ];
  file.claimFile.evidence.forEach((e: any, i: number) => dates.push([`claimFile.evidence[${i}].date`, e.date]));
  if (file.appeal && file.appeal.decisionLetterDate !== '') {
    dates.push(['appeal.decisionLetterDate', file.appeal.decisionLetterDate]);
  }
  if (file.results) {
    dates.push(['results.evaluatedAt', file.results.evaluatedAt]);
    file.results.staleItems.forEach((s: any, i: number) => {
      dates.push([`results.staleItems[${i}].itemDate`, s.itemDate]);
      dates.push([`results.staleItems[${i}].expiryDate`, s.expiryDate]);
    });
  }
  for (const [path, value] of dates) {
    if (typeof value !== 'string' || !isCalendarDate(value)) return path;
  }
  return null;
}

/**
 * Read an exported or saved file. Never throws. `packs` are the rule packs this app has.
 * On success the claim file and appeal fields are returned; any `results` in the file
 * are dropped so the caller has to evaluate again.
 */
export function parseImport(text: string, packs: ReadonlyArray<{ id: string; version: string }>): ImportResult {
  if (typeof text !== 'string') return { ok: false, code: 'not_json' };
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES) return { ok: false, code: 'too_large' };

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, code: 'not_json' };
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data) || (data as any).format !== FORMAT_NAME) {
    return { ok: false, code: 'not_ours' };
  }
  const version = (data as any).version;
  if (typeof version === 'number' && Number.isInteger(version) && version > FORMAT_VERSION) {
    return { ok: false, code: 'newer_version' };
  }

  if (!validateExport(data)) return { ok: false, code: 'bad_file', where: firstSchemaProblem() };
  const file = data as any;

  const badDate = firstImpossibleDate(file);
  if (badDate) return { ok: false, code: 'bad_file', where: badDate };

  const claim = validateClaimFile(file.claimFile);
  if (isValidationError(claim)) return { ok: false, code: 'bad_file', where: 'claimFile' };

  const pack = packs.find(p => p.id === file.rulePackId);
  if (!pack) return { ok: false, code: 'unknown_pack', where: file.rulePackId };

  return {
    ok: true,
    savedAt: file.savedAt,
    packVersionDiffers: pack.version !== file.rulePackVersion,
    state: {
      rulePackId: file.rulePackId,
      rulePackVersion: file.rulePackVersion,
      claimFile: claim,
      appeal: file.appeal ? { ...file.appeal } : { ...EMPTY_APPEAL },
    },
  };
}
