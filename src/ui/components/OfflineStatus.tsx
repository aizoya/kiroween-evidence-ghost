import React, { useSyncExternalStore } from 'react';
import { getOfflineState, subscribeOffline } from '../../pwa/offlineStatus.js';
import { useLang } from '../context/LangContext.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import styles from './Shell.module.css';
const i18n = { en, uk };

/** Says "Ready to work offline" only when the service worker has reported every file cached. */
export function OfflineStatus() {
  const { lang } = useLang();
  const t = i18n[lang].offline;
  const state = useSyncExternalStore(subscribeOffline, getOfflineState, getOfflineState);
  return (
    <div className={styles.offline} data-screen-only>
      <p className={styles.offlineLine} aria-live="polite" data-offline-state={state}>
        {state === 'ready' ? t.ready : t.notReady}
      </p>
      {state === 'preparing' && <p className={styles.note}>{t.notReadyHint}</p>}
      {state === 'unavailable' && <p className={styles.note}>{t.unsupportedHint}</p>}
    </div>
  );
}
