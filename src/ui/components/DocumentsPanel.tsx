import React, { useRef, useState, useCallback } from 'react';
import type { ClaimFile, EvidenceItem, RulePack } from '../../engine/types.js';
import { extractText } from '../../intake/extract.js';
import { classifyText } from '../../intake/classify.js';
import { useLang } from '../context/LangContext.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import styles from './DocumentsPanel.module.css';

const i18n = { en, uk };

interface PendingItem {
  file: File;
  suggestedType: string;
  date: string;
  subject: string;
  isGuidance: boolean;
}

interface Props {
  claimFile: ClaimFile;
  onChange: (cf: ClaimFile) => void;
  rulePack: RulePack;
}

export function DocumentsPanel({ claimFile, onChange, rulePack }: Props) {
  const { lang } = useLang();
  const t = i18n[lang].documentsPanel;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingItem | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [extractionError, setExtractionError] = useState<string | null>(null);

  const handleFile = useCallback(
    async (file: File) => {
      setExtractionError(null);
      try {
        const text = await extractText(file);
        const classification = classifyText(text, rulePack);
        setPending({
          file,
          suggestedType: classification.suggestedType,
          date: classification.extractedDate ?? '',
          subject: classification.extractedSubject ?? '',
          isGuidance: classification.isGuidance,
        });
      } catch {
        setExtractionError(t.extractionError);
      }
    },
    [rulePack, t.extractionError],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile],
  );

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
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    // Reset so the same file can be re-selected
    e.target.value = '';
  };

  const handleConfirm = () => {
    if (!pending) return;
    const item: EvidenceItem = {
      type: pending.suggestedType,
      date: pending.date || new Date().toISOString().slice(0, 10),
      source: pending.file.name,
      subject: pending.subject || pending.file.name,
    };
    onChange({
      ...claimFile,
      evidence: [...claimFile.evidence, item],
    });
    setPending(null);
  };

  const handleDelete = (index: number) => {
    const updated = claimFile.evidence.filter((_, i) => i !== index);
    onChange({ ...claimFile, evidence: updated });
  };

  const dropZoneClass = isDragOver
    ? `${styles.dropZone} ${styles['dropZone--over']}`
    : styles.dropZone;

  return (
    <div className={styles.panel}>
      <h2 className={styles.heading}>{t.heading}</h2>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt"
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

      {extractionError && (
        <div className={styles.extractionError} role="alert">
          {extractionError}
        </div>
      )}

      {pending && (
        <div className={styles.pendingPanel}>
          {pending.isGuidance && (
            <div className={styles.guidanceNotice} role="status">
              {t.guidanceNotice}
            </div>
          )}
          <label htmlFor="pending-type">{t.typeLabel}</label>
          <select
            id="pending-type"
            value={pending.suggestedType}
            onChange={e => setPending({ ...pending, suggestedType: e.target.value })}
          >
            {rulePack.rules.map(rule => (
              <option key={rule.id} value={rule.requiredType}>
                {rule.requiredType}
              </option>
            ))}
          </select>

          <label htmlFor="pending-date">{t.dateLabel}</label>
          <input
            id="pending-date"
            type="date"
            value={pending.date}
            onChange={e => setPending({ ...pending, date: e.target.value })}
          />

          {pending.subject && (
            <div className={styles.pendingSubject}>
              <span>{t.subjectLabel}: </span>
              <span>{pending.subject}</span>
            </div>
          )}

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
              <div className={styles.evidenceDate}>{item.date}</div>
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
