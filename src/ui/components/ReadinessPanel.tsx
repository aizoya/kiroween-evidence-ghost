import React from 'react';
import type { LocalizedString } from '../../engine/types.js';
import { useLang } from '../context/LangContext.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import styles from './ReadinessPanel.module.css';

const i18n = { en, uk };

interface Props {
  conditions: LocalizedString[];
  disclaimer: LocalizedString | undefined;
  ready: boolean;
}

export function ReadinessPanel({ conditions, disclaimer, ready }: Props) {
  const { lang } = useLang();
  const t = i18n[lang].readinessPanel;

  return (
    <div className={styles.panel}>
      <h2 className={styles.heading}>{t.heading}</h2>
      {ready ? (
        <p className={styles.readyMessage}>{t.readyMessage}</p>
      ) : (
        <ul className={styles.conditionsList}>
          {conditions.map((condition, index) => (
            <li key={index}>{condition[lang]}</li>
          ))}
        </ul>
      )}
      {disclaimer && (
        <p className={styles.disclaimer}>{disclaimer[lang]}</p>
      )}
    </div>
  );
}
