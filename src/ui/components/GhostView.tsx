import React from 'react';
import { necessityOf } from '../../engine/types.js';
import type { ClaimFile, EvaluationResult, RulePack } from '../../engine/types.js';
import { useLang } from '../context/LangContext.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import { GhostGlyph } from './GhostGlyph.js';
import styles from './GhostView.module.css';

const i18n = { en, uk };

interface Props {
  result: EvaluationResult | null;
  rulePack: RulePack;
  /**
   * The documents, when the view should also show which found items still need the person's
   * eye. Without it no lantern is shown.
   */
  claim?: ClaimFile;
}

/**
 * One card per rule. A missing, past-window or conflicting item is a ghost: a dashed, softly
 * glowing outline with a small ghost glyph. The words are the signal; the outline and the glyph
 * only repeat them. When the proof is added the card turns solid (a short fade). A found item
 * whose date or subject was not checked carries a steady lantern mark with the words.
 */
export function GhostView({ result, rulePack, claim }: Props) {
  const { lang } = useLang();
  const t = i18n[lang].ghostView;

  if (result === null) {
    return <div className={styles.container} />;
  }

  return (
    <div className={styles.container}>
      <h2 className={styles.heading}>{t.heading}</h2>
      <div className={styles.cardGrid}>
        {rulePack.rules.map(rule => {
          const necessity = necessityOf(rule);
          const notRequiredMissing = (result.notRequired ?? []).some(n => n.ruleId === rule.id);
          const isContradiction = result.contradictions.some(
            c => c.typeA === rule.requiredType || c.typeB === rule.requiredType,
          );
          const isStale = result.staleItems.some(s => s.type === rule.requiredType);
          const isGap = result.gaps.some(g => g.missingType === rule.requiredType);
          const docs = (claim?.evidence ?? []).filter(e => e.type === rule.requiredType);
          const needsEye = docs.length > 0 && docs.every(d => (d.unverified ?? []).length > 0);

          let cardClass = styles.card;
          let label: string | null = null;
          let expiryDate: string | null = null;
          let ghost = false;

          if (necessity !== 'required' && notRequiredMissing) {
            // Not required: shown, but never as a missing ghost card.
            cardClass = `${styles.card} ${styles['card--optional']}`;
            label = necessity === 'recommended' ? t.helpfulLabel : t.conditionalLabel;
          } else if (isContradiction) {
            cardClass = `${styles.card} ${styles['card--contradiction']}`;
            const contradiction = result.contradictions.find(
              c => c.typeA === rule.requiredType || c.typeB === rule.requiredType,
            );
            label = contradiction?.description[lang] ?? null;
            ghost = true;
          } else if (isStale) {
            cardClass = `${styles.card} ${styles['card--stale']}`;
            label = t.staleLabel;
            const staleItem = result.staleItems.find(s => s.type === rule.requiredType);
            expiryDate = staleItem?.expiryDate ?? null;
            ghost = true;
          } else if (isGap) {
            cardClass = `${styles.card} ${styles['card--ghost']}`;
            label = t.missingLabel;
            ghost = true;
          } else {
            cardClass = `${styles.card} ${styles['card--matched']}`;
          }

          return (
            <article
              key={rule.id}
              className={cardClass}
              role="region"
              aria-label={rule.description[lang]}
              data-ghost={ghost ? 'true' : 'false'}
            >
              {(label || ghost) && (
                <div className={styles.cardLabelRow}>
                  {ghost && (
                    <span className={styles.glyph}>
                      <GhostGlyph size={18} />
                    </span>
                  )}
                  {label && <div className={styles.cardLabel}>{label}</div>}
                </div>
              )}
              <div className={styles.cardTitle}>{rule.description[lang]}</div>
              {expiryDate && (
                <div className={styles.expiryDate}>{t.expiryDateLabel} {expiryDate}</div>
              )}
              {needsEye && (
                <div className={styles.lantern} data-lantern>
                  <span className={styles.lanternMark} aria-hidden="true">◐</span> {t.needsEyeLabel}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
