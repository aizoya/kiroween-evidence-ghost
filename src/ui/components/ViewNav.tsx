import React from 'react';
import { useLang } from '../context/LangContext.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import styles from './Shell.module.css';

const i18n = { en, uk };

export type View = 'work' | 'report' | 'appeal';

interface Props {
  view: View;
  onChange: (view: View) => void;
}

export function ViewNav({ view, onChange }: Props) {
  const { lang } = useLang();
  const t = i18n[lang].nav;
  const items: Array<[View, string]> = [
    ['work', t.work],
    ['report', t.report],
    ['appeal', t.appeal],
  ];
  return (
    <nav className={styles.nav} aria-label={t.label} data-screen-only>
      {items.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={styles.navButton}
          aria-current={view === key ? 'page' : undefined}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
