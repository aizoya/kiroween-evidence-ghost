import React, { useState } from 'react';
import { evaluate, validateRulePack, isValidationError } from '../engine/index.js';
import type { ClaimFile, RulePack } from '../engine/types.js';
import { LangProvider, useLang } from './context/LangContext.js';
import { en } from './i18n/en.js';
import { uk } from './i18n/uk.js';
import { DocumentsPanel } from './components/DocumentsPanel.js';
import { GhostView } from './components/GhostView.js';
import { ReadinessPanel } from './components/ReadinessPanel.js';
import styles from './App.module.css';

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

const EMPTY_CLAIM: ClaimFile = { claimType: 'fema', evidence: [] };

function AppInner() {
  const { lang, toggle } = useLang();
  const t = i18n[lang];

  const [selectedPackId, setSelectedPackId] = useState<string>(femaPack.id);
  const [claimFile, setClaimFile] = useState<ClaimFile>(EMPTY_CLAIM);

  const activePack = PACKS.find(p => p.id === selectedPackId) ?? femaPack;

  const today = new Date().toISOString().slice(0, 10);
  const evalResult = evaluate(claimFile, activePack, today);
  const result = isValidationError(evalResult) ? null : evalResult;

  const handlePackChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newId = e.target.value;
    if (newId === selectedPackId) return;
    const confirmed = window.confirm(t.rulePackSelector.resetConfirm);
    if (confirmed) {
      setSelectedPackId(newId);
      setClaimFile(EMPTY_CLAIM);
    }
  };

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <h1 className={styles.appTitle}>{t.appTitle}</h1>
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
        </div>
      </header>

      <main className={styles.layout}>
        <DocumentsPanel
          claimFile={claimFile}
          onChange={setClaimFile}
          rulePack={activePack}
        />
        <GhostView result={result} rulePack={activePack} />
        <ReadinessPanel
          conditions={result?.readinessConditions ?? []}
          disclaimer={activePack.disclaimer}
          ready={result?.ready ?? false}
        />
      </main>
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
