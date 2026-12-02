import React, { useEffect, useRef, useState } from 'react';
import { evaluate, validateRulePack, isValidationError } from '../engine/index.js';
import type { ClaimFile, EvidenceItem, RulePack } from '../engine/types.js';
import { LangProvider, useLang } from './context/LangContext.js';
import { en } from './i18n/en.js';
import { uk } from './i18n/uk.js';
import { DocumentsPanel } from './components/DocumentsPanel.js';
import { GhostView } from './components/GhostView.js';
import { ReadinessPanel } from './components/ReadinessPanel.js';
import { ViewNav, type View } from './components/ViewNav.js';
import { FileBar } from './components/FileBar.js';
import { OfflineStatus } from './components/OfflineStatus.js';
import { ReportView } from './components/ReportView.js';
import { Announcer } from './components/Announcer.js';
import { SampleStory } from './components/SampleStory.js';
import { GhostGlyph } from './components/GhostGlyph.js';
import { hasSample } from '../sample/marker.js';
import { fill } from './i18n/fill.js';
import { reportSummarySentence } from './reportSummary.js';
import { readinessSummary } from '../report/readinessSummary.js';
import { AppealHelper } from './components/AppealHelper.js';
import { buildReport } from '../report/buildReport.js';
import { localToday } from '../report/dates.js';
import { EMPTY_APPEAL, parseImport, serializeState, type AppealInfo } from '../report/transfer.js';
import {
  clearAll,
  defaultStorage,
  deleteSavedState,
  loadPrefs,
  loadState,
  savePrefs,
  saveState,
  type LoadOutcome,
  type StorageLike,
} from '../persist/storage.js';
import { downloadText } from './download.js';
import styles from './App.module.css';
import shell from './components/Shell.module.css';
import femaPackRaw from '../rulepacks/fema-individual-assistance.json' with { type: 'json' };
import rd4uPackRaw from '../rulepacks/rd4u-a3-1.json' with { type: 'json' };

const i18n = { en, uk };

function validateOrThrow(raw: unknown, name: string): RulePack {
  const result = validateRulePack(raw);
  if (isValidationError(result)) {
    throw new Error(`${name} failed schema validation: ${result.message}`);
  }
  return result;
}

const femaPack = validateOrThrow(femaPackRaw, 'fema-individual-assistance.json');
const rd4uPack = validateOrThrow(rd4uPackRaw, 'rd4u-a3-1.json');
const PACKS: RulePack[] = [femaPack, rd4uPack];
const PACK_REFS = PACKS.map(p => ({ id: p.id, version: p.version }));

const EMPTY_CLAIM: ClaimFile = { claimType: 'fema', evidence: [] };

const isEmptyAppeal = (a: AppealInfo) =>
  a.applicationNumber === '' && a.disasterNumber === '' && a.decisionLetterDate === '' && a.pages === null;

interface Boot {
  saveOn: boolean;
  restored: Extract<LoadOutcome, { status: 'ok' }> | null;
  invalid: boolean;
}

/** What was saved on this device, read once when the app opens. */
function readBoot(storage: StorageLike | null): Boot {
  const prefs = loadPrefs(storage);
  if (!prefs.save) return { saveOn: false, restored: null, invalid: false };
  const loaded = loadState(storage, PACK_REFS);
  return {
    saveOn: true,
    restored: loaded.status === 'ok' ? loaded : null,
    invalid: loaded.status === 'invalid',
  };
}

function AppInner() {
  const { lang, toggle } = useLang();
  const t = i18n[lang];

  const [storage] = useState(defaultStorage);
  const [boot] = useState(() => readBoot(storage));

  const [selectedPackId, setSelectedPackId] = useState<string>(boot.restored?.state.rulePackId ?? femaPack.id);
  const [claimFile, setClaimFile] = useState<ClaimFile>(boot.restored?.state.claimFile ?? EMPTY_CLAIM);
  const [appeal, setAppeal] = useState<AppealInfo>(boot.restored?.state.appeal ?? { ...EMPTY_APPEAL });
  const [view, setView] = useState<View>('work');
  const [saveOn, setSaveOn] = useState(boot.saveOn);
  const [saveBlocked, setSaveBlocked] = useState(false);
  const [restored, setRestored] = useState(boot.restored !== null);
  const [savedInvalid, setSavedInvalid] = useState(boot.invalid);
  const [resetKey, setResetKey] = useState(0);

  const activePack = PACKS.find(p => p.id === selectedPackId) ?? femaPack;
  const today = localToday();
  const evalResult = evaluate(claimFile, activePack, today);
  const result = isValidationError(evalResult) ? null : evalResult;

  // The page follows the interface language, for screen readers and spell checkers.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // --- save on this device -------------------------------------------------

  const wroteBefore = useRef(boot.restored !== null);
  const lastSaved = useRef({ claimFile, appeal, selectedPackId });
  useEffect(() => {
    const changed =
      lastSaved.current.claimFile !== claimFile ||
      lastSaved.current.appeal !== appeal ||
      lastSaved.current.selectedPackId !== selectedPackId;
    lastSaved.current = { claimFile, appeal, selectedPackId };
    if (changed) setRestored(false);
    // The invented sample story is never written to the device, so it cannot replace real saved work.
    if (!saveOn || hasSample(claimFile)) return;
    // Do not write an empty file on a first visit; write it once there has been something.
    const blank = claimFile.evidence.length === 0 && isEmptyAppeal(appeal) && selectedPackId === femaPack.id;
    if (blank && !wroteBefore.current) return;
    const outcome = saveState(
      storage,
      { rulePackId: activePack.id, rulePackVersion: activePack.version, claimFile, appeal },
      today,
    );
    if (outcome === 'saved') wroteBefore.current = true;
    setSaveBlocked(outcome === 'unavailable');
  }, [claimFile, appeal, selectedPackId, saveOn]);

  const changeSaveOn = (on: boolean) => {
    setSaveOn(on);
    setSaveBlocked(false);
    savePrefs(storage, { save: on });
    if (!on) {
      deleteSavedState(storage);
      wroteBefore.current = false;
      setRestored(false);
    }
  };

  const deleteEverything = () => {
    clearAll(storage);
    beforeSample.current = null;
    wroteBefore.current = false;
    setSelectedPackId(femaPack.id);
    setClaimFile(EMPTY_CLAIM);
    setAppeal({ ...EMPTY_APPEAL });
    setSaveOn(true);
    setSaveBlocked(false);
    setRestored(false);
    setSavedInvalid(false);
    setView('work');
    // A new key remounts the documents panel, which drops the photo tray, any scanned text
    // and any pending item from memory.
    setResetKey(k => k + 1);
  };

  // --- export and import ---------------------------------------------------

  const exportFile = () => {
    const text = serializeState(
      { rulePackId: activePack.id, rulePackVersion: activePack.version, claimFile, appeal },
      { savedAt: today, evaluatedOn: today, results: result ?? undefined },
    );
    downloadText(`evidence-ghost-${hasSample(claimFile) ? 'sample-' : ''}${today}.json`, text);
  };

  /** The readiness summary: statuses only, no document text or personal values (Task 11 C7). */
  const exportSummary = () => {
    if (!result) return;
    downloadText(`evidence-ghost-readiness-${today}.json`, readinessSummary(claimFile, activePack, result));
  };

  // --- views and focus -----------------------------------------------------

  const workRef = useRef<HTMLElement>(null);
  const reportHeadingRef = useRef<HTMLHeadingElement>(null);
  const appealHeadingRef = useRef<HTMLHeadingElement>(null);
  const shownView = useRef<View>(view);
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    const target = view === 'report' ? reportHeadingRef.current : view === 'appeal' ? appealHeadingRef.current : workRef.current;
    target?.focus();
  }, [view]);

  const handlePackChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newId = e.target.value;
    if (newId === selectedPackId) return;
    const confirmed = window.confirm(t.rulePackSelector.resetConfirm);
    if (confirmed) {
      setSelectedPackId(newId);
      setClaimFile(EMPTY_CLAIM);
    }
  };

  const hasWork = claimFile.evidence.length > 0 || !isEmptyAppeal(appeal);
  // Photos, scans and items in the Documents panel that are not in the claim file yet. They are never saved.
  const [docsPending, setDocsPending] = useState(false);
  const sampleOn = hasSample(claimFile);
  // Work that was on screen when the sample started. It comes back when the sample is removed.
  const beforeSample = useRef<{ packId: string; claimFile: ClaimFile; appeal: AppealInfo } | null>(null);
  const loadSample = (items: EvidenceItem[], sampleAppeal: AppealInfo) => {
    if (!hasSample(claimFile)) beforeSample.current = { packId: selectedPackId, claimFile, appeal };
    setSelectedPackId(femaPack.id);
    setClaimFile({ claimType: EMPTY_CLAIM.claimType, evidence: items });
    setAppeal(sampleAppeal);
    setView('work');
    setResetKey(k => k + 1);
  };
  const removeSample = () => {
    const before = beforeSample.current;
    beforeSample.current = null;
    setSelectedPackId(before?.packId ?? femaPack.id);
    setClaimFile(before?.claimFile ?? EMPTY_CLAIM);
    setAppeal(before?.appeal ?? { ...EMPTY_APPEAL });
    setView('work');
    setResetKey(k => k + 1);
  };
  const reportModel = view === 'report' && result ? buildReport(claimFile, activePack, result) : null;
  const reportSummaryText = reportModel
    ? [
        reportSummarySentence(t.report, reportModel.summary),
        reportModel.needsEyeCount > 0 ? fill(t.report.summaryNeedsEye, { n: reportModel.needsEyeCount }) : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  return (
    <div className={styles.app}>
      <header className={styles.header} data-screen-only>
        <h1 className={styles.appTitle}>
          <span className={styles.headerGhost}>
            <GhostGlyph size={28} />
          </span>
          {t.appTitle}
        </h1>
        <div className={styles.headerControls}>
          <label htmlFor="pack-selector">{t.rulePackSelector.label}</label>
          <select id="pack-selector" value={selectedPackId} onChange={handlePackChange}>
            {PACKS.map(pack => (
              <option key={pack.id} value={pack.id}>
                {pack.label[lang]}
              </option>
            ))}
          </select>
          <button className={styles.langButton} onClick={toggle}>
            {t.langToggleLabel}
          </button>
          <a
            className={styles.homeLink}
            href="/"
            onClick={e => {
              const workIsSaved = saveOn && !saveBlocked && !hasSample(claimFile);
              const question = hasWork && !workIsSaved ? t.homeLeaveConfirm : docsPending ? t.homeLeavePendingConfirm : null;
              if (question && !window.confirm(question)) e.preventDefault();
            }}
          >
            <span aria-hidden="true">←</span>
            {t.homeLink}
          </a>
        </div>
      </header>

      <ViewNav view={view} onChange={setView} />

      <FileBar
        saveOn={saveOn}
        onSaveOnChange={changeSaveOn}
        saveBlocked={saveBlocked}
        restored={restored}
        savedInvalid={savedInvalid}
        hasWork={hasWork}
        sample={sampleOn}
        onExport={exportFile}
        parseFile={text => parseImport(text, PACK_REFS)}
        onImported={imported => {
          setSelectedPackId(imported.state.rulePackId);
          setClaimFile(imported.state.claimFile);
          setAppeal(imported.state.appeal);
          setView('work');
        }}
        onDeleteAll={deleteEverything}
      />
      <OfflineStatus />
      <SampleStory
        active={sampleOn}
        sampleCount={claimFile.evidence.filter(i => hasSample({ evidence: [i] })).length}
        hasWork={hasWork}
        pack={femaPack}
        today={today}
        onLoad={loadSample}
        onOpen={next => {
          // Already there: move the reader to it, since the view will not change.
          if (next === view) workRef.current?.focus();
          else setView(next);
        }}
        onExport={exportFile}
        onRemove={removeSample}
      />

      {view === 'work' && (
        <main ref={workRef} tabIndex={-1} aria-label={t.nav.work} className={styles.layout} data-screen-only>
          <DocumentsPanel
            key={resetKey}
            claimFile={claimFile}
            onChange={setClaimFile}
            rulePack={activePack}
            onPendingWorkChange={setDocsPending}
          />
          <GhostView result={result} rulePack={activePack} claim={claimFile} />
          <ReadinessPanel
            conditions={result?.readinessConditions ?? []}
            disclaimer={activePack.disclaimer}
            ready={result?.ready ?? false}
          />
        </main>
      )}

      {view === 'report' && result && reportModel && (
        <main className={shell.view} aria-label={t.nav.report}>
          <div className={shell.toolbar} data-screen-only>
            <button type="button" className={shell.button} onClick={() => setView('work')}>
              {t.report.back}
            </button>
            <button type="button" className={`${shell.button} ${shell.primary}`} onClick={() => window.print()}>
              {t.report.print}
            </button>
            <button type="button" className={shell.button} onClick={exportSummary}>
              {t.report.exportSummary}
            </button>
            <p className={shell.hint}>{t.report.printHint}</p>
            <p className={shell.hint}>{t.report.exportSummaryHint}</p>
          </div>
          <Announcer message={reportSummaryText} />
          <ReportView model={reportModel} headingRef={reportHeadingRef} />
        </main>
      )}

      {view === 'appeal' && result && (
        <main className={shell.view} aria-label={t.nav.appeal}>
          <AppealHelper
            claim={claimFile}
            pack={activePack}
            result={result}
            appeal={appeal}
            onAppealChange={setAppeal}
            today={today}
            headingRef={appealHeadingRef}
          />
        </main>
      )}
    </div>
  );
}

export default function App() {
  return (
    <LangProvider>
      <AppInner />
    </LangProvider>
  );
}
