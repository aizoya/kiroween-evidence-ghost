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
  /** Heading and note for the per-page scan quality list. */
  qualityHeading?: string;
  qualityNote?: string;
}

/** One scanned page or photo and how clearly it was read. */
export interface QualityRow {
  key: string;
  /** "Page 1", or the file name. */
  label: string;
  /** "Clear read" or "Weak scan, retake the photo". */
  badge: string;
  weak: boolean;
  /** The page gave no text at all ("No text found"), so it has no score. */
  blank?: boolean;
  /** "read score 92%". */
  score: string;
  /** Thumbnail of the photo, when there is one. */
  thumb?: string;
}

interface Props {
  text: string;
  /** Mean OCR confidence 0..100, shown as a note when low. */
  lowConfidence: boolean;
  /** Very little text came back for a page: part of it may have been missed. */
  incomplete?: boolean;
  /** Each page's scan quality badge, in page order. */
  quality?: QualityRow[];
  labels: ReviewLabels;
  onChange: (text: string) => void;
  onUse: () => void;
  onDiscard: () => void;
}

/** The scanned text, editable, shown before any rule runs. */
export function OcrReview({ text, lowConfidence, incomplete = false, quality = [], labels, onChange, onUse, onDiscard }: Props) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  // Focus lands on the text, past the badges, so a weak page is also read out with the text box.
  const weakIds = quality.filter(row => row.weak).map(row => `quality-${row.key}`);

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
      {quality.length > 0 && labels.qualityHeading && (
        <section className={styles.quality} aria-labelledby="quality-heading" data-scan-quality>
          <h4 id="quality-heading" className={styles.qualityHeading}>
            {labels.qualityHeading}
          </h4>
          <ul className={styles.qualityList}>
            {quality.map(row => (
              <li
                key={row.key}
                id={`quality-${row.key}`}
                className={styles.qualityRow}
                data-quality={row.blank ? 'blank' : row.weak ? 'weak' : 'clear'}
              >
                {row.thumb && <img src={row.thumb} alt="" className={styles.qualityThumb} />}
                <span className={styles.qualityLabel}>{row.label}</span>
                <span className={row.blank ? styles.badgeBlank : row.weak ? styles.badgeWeak : styles.badgeClear}>
                  <span aria-hidden="true">{row.blank ? '○ ' : row.weak ? '◐ ' : '● '}</span>
                  {row.badge}
                </span>
                {row.score && <span className={styles.qualityScore}>{row.score}</span>}
              </li>
            ))}
          </ul>
          {labels.qualityNote && <p className={styles.qualityNote}>{labels.qualityNote}</p>}
        </section>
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
        aria-describedby={weakIds.length > 0 ? weakIds.join(' ') : undefined}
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
