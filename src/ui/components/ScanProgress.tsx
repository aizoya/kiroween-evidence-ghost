import React from 'react';
import type { OcrProgress } from '../../ocr/ocr.js';
import { fill } from '../i18n/fill.js';
import styles from './Capture.module.css';

interface Props {
  /** Null until the first progress report (the OCR engine is still loading). */
  progress: OcrProgress | null;
  labels: { progressLabel: string; progressLoading: string; progressAria: string; cancel: string };
  onCancel: () => void;
}

export function ScanProgress({ progress, labels, onCancel }: Props) {
  const percent = progress ? Math.round(progress.overall * 100) : 0;
  const text = progress
    ? `${fill(labels.progressLabel, { n: progress.page, total: progress.pageCount })} (${percent}%)`
    : labels.progressLoading;

  return (
    <div className={styles.progress}>
      <div
        className={styles.progressTrack}
        role="progressbar"
        aria-label={labels.progressAria}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={text}
      >
        <div className={styles.progressFill} style={{ width: `${percent}%` }} />
      </div>
      <p className={styles.progressText} aria-live="polite">
        {text}
      </p>
      <button type="button" className={styles.button} onClick={onCancel}>
        {labels.cancel}
      </button>
    </div>
  );
}
