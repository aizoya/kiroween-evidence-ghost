import React, { useEffect, useRef, useState } from 'react';
import type { ClaimFile, EvidenceItem, RulePack } from '../../engine/types.js';
import { extractText } from '../../intake/extract.js';
import { classifyText } from '../../intake/classify.js';
import { extractWithOcrFallback, isPdfFile } from '../../capture/scan.js';
import { countPdfPages } from '../../capture/pdfInfo.js';
import { makeEvidenceItem } from '../../report/evidenceItem.js';
import { localToday } from '../../report/dates.js';
import { validateFile, readBytes, isImageKind, type FileError } from '../../capture/files.js';
import { readExif, stripJpegMetadata, orientationToRotation, type Rotation } from '../../capture/exif.js';
import {
  addPage,
  removePage,
  movePage,
  rotatePage,
  firstExifDate,
  MAX_PAGES,
  type PageItem,
} from '../../capture/pageTray.js';
import { applyOcrQuality, LOW_OCR_CONFIDENCE } from '../../capture/ocrQuality.js';
import { ocrConfig } from '../../capture/ocrConfig.js';
import { scanMayBeIncomplete } from '../../capture/scanCompleteness.js';
import { valueSources, valueSpans, type SourceLine, type ValueSources } from '../../capture/sourceLine.js';
import { pageAddedFeedback, unlockFeedbackSound } from '../../capture/feedback.js';
import { scanAccuracyLine } from '../../validation/scanAccuracy.js';
import { scanQuality, scorePercent, valueConfidence, weakestFirst, isWeakValue, nonSpaceOffset } from '../../capture/scanConfidence.js';
import type { CameraFailure } from '../../capture/camera.js';
// Types only: tesseract.js and the page renderer are loaded on first use (see loadOcr, loadRaster).
import type { OcrImageSource, OcrLang, OcrProgress, OcrResult, OcrWord } from '../../ocr/ocr.js';
import { useLang } from '../context/LangContext.js';
import { useObjectUrls } from '../hooks/useObjectUrls.js';
import { fill } from '../i18n/fill.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import { CameraCapture } from './CameraCapture.js';
import { PageTray } from './PageTray.js';
import { ScanProgress } from './ScanProgress.js';
import { OcrReview, type QualityRow } from './OcrReview.js';
import styles from './DocumentsPanel.module.css';
import capture from './Capture.module.css';

const i18n = { en, uk };

const loadOcr = () => import('../../ocr/ocr.js');
const loadRaster = () => import('../../capture/browserRaster.js');

type MessageKey =
  | 'extractionError'
  | 'errTooLarge'
  | 'errEmpty'
  | 'errUnsupported'
  | 'errCorrupt'
  | 'errHeic'
  | 'trayFull'
  | 'scanFailed'
  | 'scanCancelled';

interface Message {
  key: MessageKey;
  name?: string;
  kind: 'error' | 'info';
}

const FILE_ERROR_KEY: Record<FileError, MessageKey> = {
  empty: 'errEmpty',
  too_large: 'errTooLarge',
  heic: 'errHeic',
  unsupported: 'errUnsupported',
  corrupt: 'errCorrupt',
};

interface PendingItem {
  sourceName: string;
  suggestedType: string;
  date: string;
  subject: string;
  isGuidance: boolean;
  /** Read from a scan: the type, date and subject stay "needs your eye" until edited or marked checked. */
  typeUnverified: boolean;
  dateUnverified: boolean;
  subjectUnverified: boolean;
  ocrLow: boolean;
  /** The scan returned very little text for a page: part of the page may have been missed. */
  scanIncomplete: boolean;
  /** The text came from OCR (a photo or a scanned PDF), not from a text layer or a typed file. */
  fromOcr: boolean;
  /** Where in the scanned text each value was read, for OCR only (null: not located). */
  sources: ValueSources | null;
  /** The lowest word score behind each scanned value (null: not a scan, or not found among the words). */
  scores: FieldScores;
  /** Two readings gave these different dates; until the person chooses, the date stays empty. */
  dateChoices?: string[];
  /** Where the type and the date came from, shown next to each value. */
  typeOrigin: ValueOrigin;
  dateOrigin: ValueOrigin;
  /** Date from photo data (EXIF), offered to the user, never applied on its own. */
  exifDate: string | null;
  dateFromPhoto: boolean;
  /** The text came from pages in the tray; they are cleared when the item is added. */
  fromPages: boolean;
  /** Pages in the document and the photo names, for the report and the appeal sheet. */
  pageCount?: number;
  pageNames?: string[];
}

type Field = 'type' | 'date' | 'subject';
type FieldScores = Record<Field, number | null>;
const NO_SCORES: FieldScores = { type: null, date: null, subject: null };

/** Where a value came from: read from a scan or a photo, read from a file's text, set by the person, or the photo's own data. */
type ValueOrigin = 'scan' | 'file' | 'typed' | 'photo';

function Origin({ field, text }: { field: string; text: string }) {
  return (
    <p className={capture.origin} data-origin={field}>
      {text}
    </p>
  );
}

/** The two dates when two readings of a scan disagree (both found, not equal), otherwise undefined. */
export function disagreeingDates(first: string | null, second: string | null): string[] | undefined {
  return first && second && first !== second ? [first, second] : undefined;
}

/**
 * The two-readings choice still applies only while the reviewed text gives the first reading's
 * date (choices[0]) or no date. If the person edited the text to a different date, that date is
 * their correction and is kept, instead of being blanked for a choice it no longer matches.
 */
export function reconcileDateChoices(choices: string[] | undefined, textDate: string | null): string[] | undefined {
  if (!choices) return undefined;
  return textDate === null || textDate === choices[0] ? choices : undefined;
}

/** The scanned words a value was read from, or "Source not located". Never a guessed crop. */
function SourceNote({ field, line, from, none }: { field: string; line: SourceLine | null; from: string; none: string }) {
  return (
    <p className={capture.source} data-source={field}>
      {line ? (
        <>
          {from}{' '}
          <q>
            {line.before}
            <mark className={capture.sourceMatch}>{line.match}</mark>
            {line.after}
          </q>
        </>
      ) : (
        none
      )}
    </p>
  );
}

interface Review {
  text: string;
  confidence: number;
  sourceName: string;
  exifDate: string | null;
  fromPages: boolean;
  pageCount?: number;
  pageNames?: string[];
  /** The scan returned very little text for at least one page. */
  incomplete: boolean;
  /** Two readings of the scan gave these different dates: the person chooses. */
  dateChoices?: string[];
  /** Mean word score of each page, in order, for the scan quality badges. */
  pageScores: number[];
  /** Pages that gave no text at all: no score to judge, so no "weak" badge. */
  pageBlank?: boolean[];
  /** The tray page behind each score, when the pages were photos. */
  pageIds?: string[];
  /** Every scanned word with its score, to find which values were read from weak words. */
  words: OcrWord[];
}

interface PageInfo {
  pageCount?: number;
  pageNames?: string[];
  incomplete?: boolean;
  dateChoices?: string[];
  words?: OcrWord[];
}

interface ScanState {
  progress: OcrProgress | null;
  controller: AbortController;
}

interface Props {
  claimFile: ClaimFile;
  onChange: (cf: ClaimFile) => void;
  rulePack: RulePack;
  /**
   * Called with true while the panel holds work that is not in the claim file yet
   * (a file still being read, queued photos, a running scan, a pending item or a scan waiting for review),
   * and with false when it clears or the panel goes away.
   */
  onPendingWorkChange?: (pending: boolean) => void;
}

const isAbort = (error: unknown) => (error as { name?: string } | null)?.name === 'AbortError';

export function DocumentsPanel({ claimFile, onChange, rulePack, onPendingWorkChange }: Props) {
  const { lang } = useLang();
  const t = i18n[lang].documentsPanel;
  const c = i18n[lang].capture;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const trayHeadingRef = useRef<HTMLHeadingElement>(null);
  const pendingTypeRef = useRef<HTMLSelectElement>(null);
  const idCounter = useRef(0);
  const activeScan = useRef<AbortController | null>(null);

  const [pending, setPending] = useState<PendingItem | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [pages, setPages] = useState<PageItem[]>([]);
  const takePhotoRef = useRef<HTMLButtonElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraNote, setCameraNote] = useState<CameraFailure | null>(null);
  const [langChoice, setLangChoice] = useState<OcrLang | null>(null);
  const [scan, setScan] = useState<ScanState | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  // Files still being checked or read (a PDF's text, a photo's date), before any scan starts or a
  // pending item appears. Counted, so two drops at once both have to finish.
  const [intakeRunning, setIntakeRunning] = useState(0);

  // The ref is the source of truth for the tray: every change goes through updatePages, so
  // several files added in one batch always see the current count (the 30-page limit).
  const pagesRef = useRef<PageItem[]>([]);
  const [lastAdded, setLastAdded] = useState<{ id: string; n: number } | null>(null);
  const updatePages = (change: (current: PageItem[]) => PageItem[]) => {
    const next = change(pagesRef.current);
    pagesRef.current = next;
    setPages(next);
  };

  const urls = useObjectUrls(pages);
  const ocrLang: OcrLang = langChoice ?? (lang === 'uk' ? 'ukr' : 'eng');

  // Stop any scan that is still running when the panel goes away.
  useEffect(() => () => activeScan.current?.abort(), []);

  // Tell the app when unadded work is on screen, so leaving can warn first.
  const hasUnaddedWork =
    pages.length > 0 || pending !== null || scan !== null || review !== null || intakeRunning > 0;
  const reportPending = useRef(onPendingWorkChange);
  reportPending.current = onPendingWorkChange;
  useEffect(() => {
    reportPending.current?.(hasUnaddedWork);
  }, [hasUnaddedWork]);
  useEffect(() => () => reportPending.current?.(false), []);

  // After a pending item appears, move focus to its first control.
  const hasPending = pending !== null;
  useEffect(() => {
    if (hasPending) pendingTypeRef.current?.focus();
  }, [hasPending]);

  const addMessage = (message: Message) => setMessages(prev => [...prev, message]);
  const newId = () => `page-${++idCounter.current}`;

  // --- pages ---------------------------------------------------------------

  const addImageFile = async (file: File, kind: 'jpeg' | 'png' | 'webp') => {
    if (pagesRef.current.length >= MAX_PAGES) {
      addMessage({ key: 'trayFull', kind: 'error' });
      return;
    }
    let blob: Blob = file;
    let rotation: Rotation = 0;
    let exifDate: string | null = null;
    if (kind === 'jpeg') {
      // Read the photo date and orientation, then keep only metadata-free bytes (no GPS).
      const bytes = await readBytes(file);
      const info = readExif(bytes);
      exifDate = info.dateTimeOriginal;
      rotation = orientationToRotation(info.orientation);
      blob = new Blob([stripJpegMetadata(bytes) as BlobPart], { type: 'image/jpeg' });
    }
    const page: PageItem = { id: newId(), name: file.name, blob, rotation, exifDate };
    updatePages(current => addPage(current, page));
    pageAdded(page.id);
  };

  const handleCaptured = (photo: Blob) => {
    if (pagesRef.current.length >= MAX_PAGES) {
      addMessage({ key: 'trayFull', kind: 'error' });
      return;
    }
    const id = newId();
    updatePages(current => addPage(current, { id, name: `${id}.jpg`, blob: photo, rotation: 0, exifDate: null }));
    pageAdded(id);
  };

  // Tell the person a page was added, right where they are: a message with the page's thumbnail
  // next to the photo buttons (also read out politely), a click and a short buzz where available.
  const pageAdded = (id: string) => {
    const n = pagesRef.current.findIndex(p => p.id === id) + 1;
    if (n > 0) setLastAdded({ id, n });
    pageAddedFeedback();
  };

  const deletePage = (id: string) => {
    updatePages(current => removePage(current, id));
    trayHeadingRef.current?.focus();
  };

  const brokenPage = (id: string) => {
    const page = pagesRef.current.find(p => p.id === id);
    updatePages(current => removePage(current, id));
    addMessage({ key: 'errCorrupt', name: page?.name ?? '', kind: 'error' });
  };

  // --- scanning ------------------------------------------------------------

  const runScan = async (images: OcrImageSource[], language: OcrLang, controller: AbortController): Promise<OcrResult> => {
    activeScan.current = controller;
    setScan({ progress: null, controller });
    try {
      const { runOcr } = await loadOcr();
      return await runOcr(images, {
        lang: language,
        signal: controller.signal,
        onProgress: progress =>
          setScan(s => (s && s.controller === controller ? { ...s, progress } : s)),
      });
    } finally {
      setScan(s => (s && s.controller === controller ? null : s));
    }
  };

  const cancelScan = () => scan?.controller.abort();

  const readPages = async () => {
    if (pagesRef.current.length === 0 || scan) return;
    const snapshot = pagesRef.current;
    setMessages([]);
    setPending(null);
    setReview(null);
    const controller = new AbortController();
    try {
      const raster = await loadRaster();
      const sources = snapshot.map(page => () => raster.renderPageToBlob(page));
      const result = await runScan(sources, ocrLang, controller);
      // A hard scan (low confidence) is read a second time without thresholding. If the two
      // readings give different dates, the person chooses; neither is picked silently (Task 10 C).
      // A clear scan is read once, so it is not slowed down.
      let dateChoices: string[] | undefined;
      if (ocrConfig().preprocess && result.confidence < LOW_OCR_CONFIDENCE) {
        const plain = snapshot.map(page => () => raster.renderPageToBlob(page, { preprocess: false }));
        const second = await runScan(plain, ocrLang, controller);
        dateChoices = disagreeingDates(
          classifyText(result.text, rulePack).extractedDate,
          classifyText(second.text, rulePack).extractedDate,
        );
      }
      setReview({
        text: result.text,
        confidence: result.confidence,
        sourceName: snapshot[0].name,
        exifDate: firstExifDate(snapshot),
        fromPages: true,
        pageCount: snapshot.length,
        pageNames: snapshot.map(p => p.name),
        incomplete: scanMayBeIncomplete(result.pages.map(p => p.text)),
        dateChoices,
        pageScores: result.pages.map(p => p.confidence),
        pageBlank: result.pages.map(p => p.text.trim() === ''),
        pageIds: snapshot.map(p => p.id),
        words: result.pages.flatMap(p => p.words ?? []),
      });
    } catch (error) {
      addMessage({ key: isAbort(error) ? 'scanCancelled' : 'scanFailed', kind: isAbort(error) ? 'info' : 'error' });
    }
  };

  // --- classification ------------------------------------------------------

  const startPending = (
    sourceName: string,
    text: string,
    ocrConfidence: number | null,
    exifDate: string | null,
    fromPages: boolean,
    pageInfo: PageInfo = {},
  ) => {
    const result = applyOcrQuality(classifyText(text, rulePack), ocrConfidence);
    const dateChoices = reconcileDateChoices(pageInfo.dateChoices, result.extractedDate);
    const read = {
      type: result.suggestedType,
      date: dateChoices ? '' : result.extractedDate ?? '',
      subject: result.extractedSubject ?? '',
    };
    const sources = ocrConfidence !== null ? valueSources(text, read) : null;
    // Score each value by the scanned words at the place it was read from (its marked words).
    const words = pageInfo.words ?? [];
    const spans = ocrConfidence !== null ? valueSpans(text, read) : null;
    const scoreOf = (line: SourceLine | null, span: { start: number } | null) =>
      line ? valueConfidence(words, line.match, span ? nonSpaceOffset(text, span.start) : undefined) : null;
    const scores: FieldScores =
      sources && spans
        ? {
            type: scoreOf(sources.type, spans.type),
            date: scoreOf(sources.date, spans.date),
            subject: scoreOf(sources.subject, spans.subject),
          }
        : NO_SCORES;
    setPending({
      sourceName,
      suggestedType: result.suggestedType,
      date: dateChoices ? '' : result.extractedDate ?? '',
      ...(dateChoices ? { dateChoices } : {}),
      subject: result.extractedSubject ?? '',
      isGuidance: result.isGuidance,
      typeUnverified: result.typeUnverified,
      dateUnverified: result.dateUnverified,
      subjectUnverified: result.subjectUnverified,
      ocrLow: result.ocrLowConfidence,
      scanIncomplete: pageInfo.incomplete ?? false,
      fromOcr: ocrConfidence !== null,
      typeOrigin: ocrConfidence !== null ? 'scan' : 'file',
      dateOrigin: ocrConfidence !== null ? 'scan' : 'file',
      sources,
      scores,
      exifDate,
      dateFromPhoto: false,
      fromPages,
      pageCount: pageInfo.pageCount,
      pageNames: pageInfo.pageNames,
    });
  };

  const processDocument = async (file: File) => {
    setPending(null);
    setReview(null);
    const controller = new AbortController();
    let scanned = false;
    try {
      const result = await extractWithOcrFallback(file, ocrLang, {
        extractText,
        rasterize: async f => (await loadRaster()).rasterizePdfFile(f),
        ocr: (images, language) => {
          scanned = true;
          return runScan(images, language, controller);
        },
      });
      if (result.source === 'text-layer') {
        // A PDF's page count is read for the report; a text file has none.
        const pageCount = isPdfFile(file) ? await countPdfPages(file) : undefined;
        startPending(file.name, result.text, null, null, false, { pageCount });
      } else {
        setReview({
          text: result.text,
          confidence: result.confidence ?? 0,
          sourceName: file.name,
          exifDate: null,
          fromPages: false,
          pageCount: result.pages > 0 ? result.pages : undefined,
          incomplete: scanMayBeIncomplete(result.pageTexts),
          pageScores: result.pageConfidences,
          pageBlank: result.pageTexts.map(text => text.trim() === ''),
          words: result.words,
        });
      }
    } catch (error) {
      if (isAbort(error)) addMessage({ key: 'scanCancelled', kind: 'info' });
      else addMessage({ key: scanned ? 'scanFailed' : 'extractionError', kind: 'error' });
    }
  };

  // --- intake: picker, drop, paste, camera fallback ------------------------

  const intake = async (files: File[]) => {
    setMessages([]);
    setIntakeRunning(n => n + 1);
    try {
      await intakeFiles(files);
    } finally {
      setIntakeRunning(n => n - 1);
    }
  };

  const intakeFiles = async (files: File[]) => {
    let documentTaken = false;
    for (const file of files) {
      const verdict = await validateFile(file);
      if (!verdict.ok) {
        addMessage({ key: FILE_ERROR_KEY[verdict.error], name: file.name, kind: 'error' });
        continue;
      }
      if (isImageKind(verdict.kind)) {
        await addImageFile(file, verdict.kind);
      } else if (!documentTaken) {
        // As before, only the first PDF or text file is read.
        documentTaken = true;
        await processDocument(file);
      }
    }
  };

  const intakeRef = useRef(intake);
  intakeRef.current = intake;

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const images = Array.from(event.clipboardData?.files ?? []).filter(f => f.type.startsWith('image/'));
      if (images.length === 0) return;
      event.preventDefault();
      void intakeRef.current(images);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) void intake(files);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => setIsDragOver(false);

  const handleClick = () => fileInputRef.current?.click();

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInputRef.current?.click();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) void intake(files);
    // Reset so the same file can be re-selected
    e.target.value = '';
  };

  // --- pending item --------------------------------------------------------

  const handleConfirm = () => {
    if (!pending) return;
    const item: EvidenceItem = makeEvidenceItem({
      sourceName: pending.sourceName,
      type: pending.suggestedType,
      date: pending.date,
      subject: pending.subject,
      today: localToday(),
      pageCount: pending.pageCount,
      pageNames: pending.pageNames,
      guidance: pending.isGuidance,
      typeUnverified: pending.typeUnverified,
      unreadable: pending.fromOcr && (pending.scanIncomplete || pending.ocrLow),
      dateUnverified: pending.dateUnverified,
      subjectUnverified: pending.subjectUnverified,
    });
    onChange({
      ...claimFile,
      evidence: [...claimFile.evidence, item],
    });
    if (pending.fromPages) updatePages(() => []);
    setPending(null);
  };

  const handleDelete = (index: number) => {
    const updated = claimFile.evidence.filter((_, i) => i !== index);
    onChange({ ...claimFile, evidence: updated });
  };

  // --- "Needs your eye" card, value origins, retake (Task 11) ---------------

  const originText = (o: ValueOrigin): string =>
    o === 'scan' ? (pending?.ocrLow ? c.originScanLow : c.originScan) : o === 'file' ? c.originFile : o === 'photo' ? c.originPhoto : c.originTyped;

  // A value read from weak words says so, with its score, and moves to the top of the card.
  const scanReason = (field: Field) => {
    const score = pending?.scores[field] ?? null;
    if (isWeakValue(score)) return fill(c.eyeWeakRead, { pct: scorePercent(score as number) });
    return pending?.ocrLow ? c.eyeLowConfidence : c.eyeFromScan;
  };
  const rawEyeRows: Array<{ field: Field; label: string; reason: string; score: number | null }> = [];
  if (pending) {
    const s = pending.scores;
    if (pending.typeUnverified) rawEyeRows.push({ field: 'type', label: t.typeLabel, reason: scanReason('type'), score: s.type });
    if (pending.date === '')
      rawEyeRows.push({ field: 'date', label: t.dateLabel, reason: pending.dateChoices ? c.eyeTwoDates : c.eyeNotRead, score: null });
    else if (pending.dateUnverified)
      rawEyeRows.push({
        field: 'date',
        label: t.dateLabel,
        reason: pending.dateFromPhoto ? c.eyeFromPhotoData : scanReason('date'),
        score: pending.dateFromPhoto ? null : s.date,
      });
    if (pending.subjectUnverified)
      rawEyeRows.push({
        field: 'subject',
        label: t.subjectLabel,
        reason: pending.subject === '' ? c.eyeNotRead : scanReason('subject'),
        score: pending.subject === '' ? null : s.subject,
      });
  }
  const eyeRows = weakestFirst(rawEyeRows);
  /** "Weak read" next to a value that was read from low-scoring words and is not checked yet. */
  const weakTag = (field: Field, unchecked: boolean) =>
    unchecked && isWeakValue(pending?.scores[field]) ? (
      <span className={capture.tagWeak} data-weak-read={field}>
        {c.weakReadTag}
      </span>
    ) : null;

  /** One badge per scanned page or photo: "Clear read" or "Weak scan, retake the photo". */
  const qualityRows: QualityRow[] = review
    ? review.pageScores.map((score, i) => {
        const blank = review.pageBlank?.[i] ?? false;
        const weak = !blank && scanQuality(score) === 'weak';
        const id = review.pageIds?.[i];
        return {
          key: id ?? `page-${i}`,
          label: fill(c.qualityPage, { n: i + 1 }),
          badge: blank ? c.qualityBlank : weak ? (review.fromPages ? c.qualityWeakPhoto : c.qualityWeakFile) : c.qualityClear,
          weak,
          blank,
          score: blank ? '' : fill(c.qualityScore, { pct: scorePercent(score) }),
          thumb: id ? urls[id] : undefined,
        };
      })
    : [];

  /** Move to the control that fixes a field. The date opens the phone's own date picker where it can. */
  const focusField = (field: 'type' | 'date' | 'subject') => {
    if (field === 'type') {
      pendingTypeRef.current?.focus();
      return;
    }
    const el = document.getElementById(field === 'date' ? 'pending-date' : 'pending-subject-check');
    if (!el) return;
    el.focus();
    if (field === 'date') {
      try {
        (el as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
      } catch {
        /* not allowed here; the field has focus, which is enough */
      }
    }
  };

  /** Drop what was read and the pages, and open the camera again. */
  const retake = () => {
    setReview(null);
    setPending(null);
    updatePages(() => []);
    setLastAdded(null);
    setCameraNote(null);
    unlockFeedbackSound();
    setCameraOpen(true);
  };

  const usePhotoDate = () => {
    if (!pending?.exifDate) return;
    setPending({ ...pending, date: pending.exifDate, dateFromPhoto: true, dateUnverified: true });
  };

  const messageText = (m: Message) =>
    m.key === 'extractionError' ? t.extractionError : fill(c[m.key], { name: m.name ?? '' });

  const cameraNoteText =
    cameraNote === 'blocked' ? c.cameraBlocked : cameraNote === 'unavailable' ? c.cameraUnavailable : c.cameraFailed;

  const dropZoneClass = isDragOver
    ? `${styles.dropZone} ${styles['dropZone--over']}`
    : styles.dropZone;

  return (
    <div className={styles.panel}>
      <h2 className={styles.heading}>{t.heading}</h2>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,image/jpeg,image/png,image/webp"
        multiple
        style={{ display: 'none' }}
        onChange={handleInputChange}
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        style={{ display: 'none' }}
        onChange={handleInputChange}
        aria-hidden="true"
        tabIndex={-1}
      />

      <div
        className={dropZoneClass}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        role="button"
        tabIndex={0}
        aria-label={t.dropHint}
      >
        {t.dropHint}
      </div>

      <div className={capture.captureButtons}>
        <button
          type="button"
          className={`${capture.button} ${capture.primary}`}
          ref={takePhotoRef}
          aria-expanded={cameraOpen}
          onClick={() => {
            unlockFeedbackSound();
            setCameraNote(null);
            setCameraOpen(open => !open);
          }}
        >
          {c.takePhoto}
        </button>
        <button type="button" className={capture.button} onClick={handleClick}>
          {c.chooseFile}
        </button>
        {pages.length > 0 && (
          <span className={capture.pageCount} data-page-count>
            {pages.length === 1 ? c.pageCountOne : fill(c.pageCountMany, { n: pages.length })}
          </span>
        )}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {scan && (
          <p className={`${capture.notice} ${capture.info} ${capture.pageAdded}`} data-capture-status="reading">
            {c.readingNow}
          </p>
        )}
        {!scan && review && (review.incomplete || review.confidence < LOW_OCR_CONFIDENCE) && (
          <div className={`${capture.notice} ${capture.error}`} data-capture-status="could-not-read">
            <p className={capture.choicesText}>{c.couldNotRead}</p>
            <button type="button" className={capture.button} onClick={retake}>
              {c.retake}
            </button>
          </div>
        )}
        {!scan && !review && lastAdded && pages.some(p => p.id === lastAdded.id) && (
          <p className={`${capture.notice} ${capture.info} ${capture.pageAdded}`} data-page-added>
            {urls[lastAdded.id] && <img src={urls[lastAdded.id]} alt="" className={capture.pageAddedThumb} />}
            {fill(c.pageAdded, { n: lastAdded.n })}
          </p>
        )}
      </div>

      <div className={capture.langRow}>
        <label htmlFor="scan-lang">{c.scanLanguage}</label>
        <select
          id="scan-lang"
          className={capture.langSelect}
          value={ocrLang}
          onChange={e => setLangChoice(e.target.value as OcrLang)}
        >
          <option value="eng">{c.langEnglish}</option>
          <option value="ukr">{c.langUkrainian}</option>
          <option value="spa">{c.langSpanish}</option>
        </select>
      </div>
      <p className={capture.privacy}>{c.privacyNote}</p>

      {cameraNote && (
        <div className={`${capture.notice} ${capture.info}`}>
          <p>{cameraNoteText}</p>
          <button type="button" className={capture.button} onClick={() => cameraInputRef.current?.click()}>
            {c.cameraFallbackButton}
          </button>
        </div>
      )}

      {cameraOpen && (
        <CameraCapture
          labels={{
            region: c.cameraRegion,
            video: c.cameraVideo,
            capture: c.cameraCapture,
            done: c.cameraDone,
            starting: c.cameraStarting,
          }}
          onCapture={handleCaptured}
          onDone={() => {
            setCameraOpen(false);
            takePhotoRef.current?.focus();
          }}
          onFailure={reason => {
            setCameraOpen(false);
            setCameraNote(reason);
          }}
        />
      )}

      {messages.length > 0 && (
        <ul className={capture.errorList}>
          {messages.map((m, i) => (
            <li
              key={`${m.key}-${i}`}
              className={`${capture.notice} ${m.kind === 'error' ? capture.error : capture.info}`}
              role={m.kind === 'error' ? 'alert' : undefined}
            >
              {messageText(m)}
            </li>
          ))}
        </ul>
      )}

      {pages.length > 0 && (
        <>
          <PageTray
            pages={pages}
            urls={urls}
            headingRef={trayHeadingRef}
            labels={{
              heading: c.trayHeading,
              hint: c.trayHint,
              pageAlt: c.pageAlt,
              rotateLeft: c.rotateLeft,
              rotateRight: c.rotateRight,
              moveEarlier: c.moveEarlier,
              moveLater: c.moveLater,
              deletePage: c.deletePage,
            }}
            onRotate={(id, dir) => updatePages(current => rotatePage(current, id, dir))}
            onMove={(id, delta) => updatePages(current => movePage(current, id, delta))}
            onDelete={deletePage}
            onBroken={brokenPage}
          />
          {!scan && !review && (
            <div className={capture.captureButtons}>
              <button type="button" className={`${capture.button} ${capture.primary}`} onClick={readPages}>
                {c.readText}
              </button>
            </div>
          )}
        </>
      )}

      {scan && (
        <ScanProgress
          progress={scan.progress}
          labels={{
            progressLabel: c.progressLabel,
            progressLoading: c.progressLoading,
            progressAria: c.progressAria,
            cancel: c.cancel,
          }}
          onCancel={cancelScan}
        />
      )}

      {review && (
        <OcrReview
          text={review.text}
          lowConfidence={review.confidence < LOW_OCR_CONFIDENCE}
          incomplete={review.incomplete}
          quality={qualityRows}
          labels={{
            incomplete: c.scanIncompleteNote,
            accuracy: scanAccuracyLine(c.scanAccuracy),
            heading: c.reviewHeading,
            warning: c.reviewWarning,
            label: c.reviewLabel,
            lowConfidence: c.reviewLowConfidence,
            empty: c.reviewEmpty,
            useText: c.useText,
            discard: c.discardText,
            qualityHeading: c.qualityHeading,
            qualityNote: c.qualityNote,
          }}
          onChange={text => setReview({ ...review, text })}
          onUse={() => {
            startPending(review.sourceName, review.text, review.confidence, review.exifDate, review.fromPages, {
              pageCount: review.pageCount,
              pageNames: review.pageNames,
              incomplete: review.incomplete,
              dateChoices: review.dateChoices,
              words: review.words,
            });
            setReview(null);
          }}
          onDiscard={() => setReview(null)}
        />
      )}

      {pending && (
        <div className={styles.pendingPanel}>
          {pending.isGuidance && (
            <div className={styles.guidanceNotice} role="status">
              {t.guidanceNotice}
            </div>
          )}
          {pending.ocrLow && (
            <p className={capture.lowNote} role="note">
              {c.lowScanNote}
            </p>
          )}
          {pending.scanIncomplete && (
            <p className={capture.lowNote} role="note" data-scan-incomplete>
              {c.scanIncompleteNote}
            </p>
          )}
          {pending.fromOcr && (pending.scanIncomplete || pending.ocrLow) && (
            <div className={capture.lowNote} role="note" data-could-not-read>
              <p className={capture.choicesText}>{c.couldNotRead}</p>
              <button type="button" className={capture.button} onClick={retake}>
                {c.retake}
              </button>
            </div>
          )}
          {eyeRows.length > 0 && (
            <section className={capture.eyeCard} aria-labelledby="eye-card-heading" data-eye-card>
              <h4 id="eye-card-heading" className={capture.eyeHeading}>
                {c.eyeCardHeading}
              </h4>
              <ul className={capture.eyeList}>
                {eyeRows.map(row => (
                  <li key={row.field}>
                    <button type="button" className={`${capture.button} ${capture.eyeRow}`} onClick={() => focusField(row.field)}>
                      <strong>{row.label}</strong>: {row.reason}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <label htmlFor="pending-type">{t.typeLabel}</label>
          <select
            id="pending-type"
            ref={pendingTypeRef}
            value={pending.suggestedType}
            onChange={e => setPending({ ...pending, suggestedType: e.target.value, typeUnverified: false, typeOrigin: 'typed' })}
          >
            {rulePack.rules.map(rule => (
              <option key={rule.id} value={rule.requiredType}>
                {rule.requiredType}
              </option>
            ))}
          </select>
          {pending.typeUnverified && (
            <div>
              <span className={capture.tag}>{c.unverified}</span>
              {weakTag('type', pending.typeUnverified)}{' '}
              <button
                type="button"
                className={capture.button}
                onClick={() => setPending({ ...pending, typeUnverified: false })}
              >
                {fill(c.markChecked, { field: t.typeLabel })}
              </button>
            </div>
          )}
          <Origin field="type" text={originText(pending.typeOrigin)} />
          {pending.sources && pending.typeOrigin !== 'typed' && <SourceNote field="type" line={pending.sources.type} from={c.sourceFrom} none={c.sourceNotLocated} />}

          <label htmlFor="pending-date">{t.dateLabel}</label>
          {pending.date === '' && !pending.dateChoices && (
            <p className={styles.pendingSubject} id="pending-date-hint" data-date-not-read>
              {c.dateNotReadHint}
            </p>
          )}
          {pending.date === '' && pending.dateChoices && (
            <div className={capture.lowNote} role="group" aria-labelledby="pending-date-hint" data-date-choices>
              <p id="pending-date-hint" className={capture.choicesText}>{c.datesDisagree}</p>
              {pending.dateChoices.map(d => (
                <button
                  key={d}
                  type="button"
                  className={capture.button}
                  onClick={() => setPending({ ...pending, date: d, dateChoices: undefined })}
                >
                  {fill(c.useDate, { date: d })}
                </button>
              ))}
            </div>
          )}
          <input
            id="pending-date"
            type="date"
            aria-describedby={pending.date === '' ? 'pending-date-hint' : undefined}
            value={pending.date}
            onChange={e =>
              setPending({ ...pending, date: e.target.value, dateFromPhoto: false, dateUnverified: false, dateOrigin: 'typed' })
            }
          />
          {(pending.dateUnverified || pending.dateFromPhoto) && (
            <div>
              {pending.dateUnverified && <span className={capture.tag}>{c.unverified}</span>}
              {!pending.dateFromPhoto && weakTag('date', pending.dateUnverified)}
              {pending.dateFromPhoto && <span className={capture.tag}>{c.photoDateTag}</span>}
              {pending.dateUnverified && (
                <>
                  {' '}
                  <button
                    type="button"
                    className={capture.button}
                    onClick={() => setPending({ ...pending, dateUnverified: false })}
                  >
                    {fill(c.markChecked, { field: t.dateLabel })}
                  </button>
                </>
              )}
            </div>
          )}
          {pending.exifDate && pending.date !== pending.exifDate && (
            <button type="button" className={capture.button} onClick={usePhotoDate}>
              {fill(c.photoDateOffer, { date: pending.exifDate })}
            </button>
          )}
          {pending.date !== '' && <Origin field="date" text={originText(pending.dateFromPhoto ? 'photo' : pending.dateOrigin)} />}
          {pending.sources && pending.dateOrigin !== 'typed' && !pending.dateFromPhoto && <SourceNote field="date" line={pending.sources.date} from={c.sourceFrom} none={c.sourceNotLocated} />}

          {(pending.subject || pending.subjectUnverified) && (
            <div className={styles.pendingSubject}>
              <span>{t.subjectLabel}: </span>
              {/* With no subject read, the file name is what gets recorded, so that is what is shown. */}
              <span>{pending.subject || pending.sourceName}</span>
              {pending.subjectUnverified && (
                <>
                  <span className={capture.tag}>{c.unverified}</span>
                  {weakTag('subject', pending.subject !== '')}{' '}
                  <button
                    type="button"
                    id="pending-subject-check"
                    className={capture.button}
                    onClick={() => setPending({ ...pending, subjectUnverified: false })}
                  >
                    {fill(c.markChecked, { field: t.subjectLabel })}
                  </button>
                </>
              )}
            </div>
          )}
          {pending.subject !== '' && <Origin field="subject" text={originText(pending.fromOcr ? 'scan' : 'file')} />}
          {pending.sources && <SourceNote field="subject" line={pending.sources.subject} from={c.sourceFrom} none={c.sourceNotLocated} />}

          <div className={styles.pendingActions}>
            <button
              className={`${styles.button} ${styles['button--confirm']}`}
              onClick={handleConfirm}
            >
              {t.confirmButton}
            </button>
            <button
              className={`${styles.button} ${styles['button--cancel']}`}
              onClick={() => setPending(null)}
            >
              {t.cancelButton}
            </button>
          </div>
        </div>
      )}

      <div className={styles.evidenceList}>
        {claimFile.evidence.map((item, index) => (
          <div key={index} className={styles.evidenceRow}>
            <div className={styles.evidenceInfo}>
              <div className={styles.evidenceType}>{item.type}</div>
              <div className={styles.evidenceDate}>{item.dateNotRead ? c.dateNotRead : item.date}</div>
              {item.unreadable && <div className={styles.evidenceDate}>{c.couldNotRead}</div>}
              <div className={styles.evidenceSource}>{item.source}</div>
            </div>
            <button
              className={`${styles.button} ${styles['button--delete']}`}
              onClick={() => handleDelete(index)}
              aria-label={`${t.deleteButton} ${item.type}`}
            >
              {t.deleteButton}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
