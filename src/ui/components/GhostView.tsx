import React from 'react';
import { necessityOf } from '../../engine/types.js';
import type { EvaluationResult, RulePack } from '../../engine/types.js';
import { useLang } from '../context/LangContext.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import styles from './GhostView.module.css';

const i18n = { en, uk };

interface Props {
  result: EvaluationResult | null;
  rulePack: RulePack;
}

export function GhostView({ result, rulePack }: Props) {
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

          let cardClass = styles.card;
          let label: string | null = null;
          let expiryDate: string | null = null;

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
          } else if (isStale) {
            cardClass = `${styles.card} ${styles['card--stale']}`;
            label = t.staleLabel;
            const staleItem = result.staleItems.find(s => s.type === rule.requiredType);
            expiryDate = staleItem?.expiryDate ?? null;
          } else if (isGap) {
            cardClass = `${styles.card} ${styles['card--ghost']}`;
            label = t.missingLabel;
          } else {
            cardClass = `${styles.card} ${styles['card--matched']}`;
          }

          return (
            <article
              key={rule.id}
              className={cardClass}
              role="region"
              aria-label={rule.description[lang]}
            >
              {label && <div className={styles.cardLabel}>{label}</div>}
              <div className={styles.cardTitle}>{rule.description[lang]}</div>
              {expiryDate && (
                <div className={styles.expiryDate}>{t.expiryDateLabel} {expiryDate}</div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
