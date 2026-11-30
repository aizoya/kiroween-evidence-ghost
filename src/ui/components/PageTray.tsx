import React from 'react';
import type { PageItem } from '../../capture/pageTray.js';
import { fill } from '../i18n/fill.js';
import styles from './Capture.module.css';

export interface TrayLabels {
  heading: string;
  hint: string;
  pageAlt: string;
  rotateLeft: string;
  rotateRight: string;
  moveEarlier: string;
  moveLater: string;
  deletePage: string;
}

interface Props {
  pages: readonly PageItem[];
  urls: Record<string, string>;
  labels: TrayLabels;
  headingRef?: React.Ref<HTMLHeadingElement>;
  onRotate: (id: string, dir: 'left' | 'right') => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onDelete: (id: string) => void;
  /** The browser could not decode this page's image. */
  onBroken: (id: string) => void;
}

/** The pages that make up one document, in reading order. */
export function PageTray({ pages, urls, labels, headingRef, onRotate, onMove, onDelete, onBroken }: Props) {
  return (
    <section className={styles.tray} aria-labelledby="tray-heading">
      <h3 id="tray-heading" className={styles.trayHeading} ref={headingRef} tabIndex={-1}>
        {labels.heading} ({pages.length})
      </h3>
      <p className={styles.hint}>{labels.hint}</p>
      <ol className={styles.pageList}>
        {pages.map((page, index) => {
          const n = index + 1;
          return (
            <li key={page.id} className={styles.pageCard}>
              <div className={styles.thumb}>
                {urls[page.id] && (
                  <img
                    src={urls[page.id]}
                    alt={fill(labels.pageAlt, { n })}
                    style={{ transform: `rotate(${page.rotation}deg)` }}
                    onError={() => onBroken(page.id)}
                  />
                )}
              </div>
              <div className={styles.pageInfo}>
                <span className={styles.pageName}>
                  {n}. {page.name}
                </span>
                <div className={styles.pageButtons}>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={fill(labels.rotateLeft, { n })}
                    title={fill(labels.rotateLeft, { n })}
                    onClick={() => onRotate(page.id, 'left')}
                  >
                    <span aria-hidden="true">↺</span>
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={fill(labels.rotateRight, { n })}
                    title={fill(labels.rotateRight, { n })}
                    onClick={() => onRotate(page.id, 'right')}
                  >
                    <span aria-hidden="true">↻</span>
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={fill(labels.moveEarlier, { n })}
                    title={fill(labels.moveEarlier, { n })}
                    disabled={index === 0}
                    onClick={() => onMove(page.id, -1)}
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={fill(labels.moveLater, { n })}
                    title={fill(labels.moveLater, { n })}
                    disabled={index === pages.length - 1}
                    onClick={() => onMove(page.id, 1)}
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.iconButton} ${styles.danger}`}
                    aria-label={fill(labels.deletePage, { n })}
                    title={fill(labels.deletePage, { n })}
                    onClick={() => onDelete(page.id)}
                  >
                    <span aria-hidden="true">✕</span>
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
