import React, { useEffect, useRef } from 'react';
import styles from './Capture.module.css';

export interface ReviewLabels {
  heading: string;
  warning: string;
  label: string;
  lowConfidence: string;
  incomplete: string;
  /** The measured scan accuracy, from docs/validation-data/summary.json. */
  accuracy?: string;
  empty: string;
  useText: string;
  discard: string;
}

interface Props {
  text: string;
  /** Mean OCR confidence 0..100, shown as a note when low. */
  lowConfidence: boolean;
  /** Very little text came back for a page: part of it may have been missed. */
  incomplete?: boolean;
  labels: ReviewLabels;
  onChange: (text: string) => void;
  onUse: () => void;
  onDiscard: () => void;
}

/** The scanned text, editable, shown before any rule runs. */
export function OcrReview({ text, lowConfidence, incomplete = false, labels, onChange, onUse, onDiscard }: Props) {
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Move focus to the text so keyboard and screen reader users land on it.
  useEffect(() => {
    areaRef.current?.focus();
  }, []);

  return (
    <section className={styles.review} aria-labelledby="review-heading">
      <h3 id="review-heading" className={styles.trayHeading}>
        {labels.heading}
      </h3>
      <p className={styles.warning}>{labels.warning}</p>
      {labels.accuracy && (
        <p className={styles.hint} data-scan-accuracy>
          {labels.accuracy}
        </p>
      )}
      {lowConfidence && (
        <p className={styles.lowNote} role="note">
          {labels.lowConfidence}
        </p>
      )}
      {incomplete && (
        <p className={styles.lowNote} role="note" data-scan-incomplete>
          {labels.incomplete}
        </p>
      )}
      {text.trim() === '' && <p className={styles.hint}>{labels.empty}</p>}
      <label htmlFor="review-text" className={styles.fieldLabel}>
        {labels.label}
      </label>
      <textarea
        id="review-text"
        ref={areaRef}
        className={styles.reviewText}
        value={text}
        rows={10}
        onChange={e => onChange(e.target.value)}
      />
      <div className={styles.actions}>
        <button type="button" className={`${styles.button} ${styles.primary}`} onClick={onUse}>
          {labels.useText}
        </button>
        <button type="button" className={styles.button} onClick={onDiscard}>
          {labels.discard}
        </button>
      </div>
    </section>
  );
}
