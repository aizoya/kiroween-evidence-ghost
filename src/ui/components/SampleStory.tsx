import React, { useRef, useState } from 'react';
import type { EvidenceItem } from '../../engine/types.js';
import type { AppealInfo } from '../../report/transfer.js';
import { loadSampleStory } from '../../sample/loadSample.js';
import type { RulePack } from '../../engine/types.js';
import { useLang } from '../context/LangContext.js';
import { fill } from '../i18n/fill.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import type { View } from './ViewNav.js';
import styles from './Shell.module.css';
const i18n = { en, uk };

interface Props {
  /** The sample is loaded now. */
  active: boolean;
  sampleCount: number;
  /** There is something on screen that the sample would replace. */
  hasWork: boolean;
  pack: RulePack;
  today: string;
  onLoad: (items: EvidenceItem[], appeal: AppealInfo) => void;
  onOpen: (view: View) => void;
  onExport: () => void;
  onRemove: () => void;
}

/** The guided sample story: upload, check, report, appeal sheet, export. Invented data only. */
export function SampleStory(props: Props) {
  const { active, sampleCount, hasWork, pack, today } = props;
  const { lang } = useLang();
  const t = i18n[lang].story;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);

  const start = async () => {
    if (hasWork && !active && !window.confirm(t.replaceConfirm)) return;
    setBusy(true);
    setMessage(null);
    try {
      const { items, appeal } = await loadSampleStory(today, pack);
      props.onLoad(items, appeal);
    } catch {
      setMessage({ kind: 'error', text: t.loadFailed });
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    props.onRemove();
    setMessage({ kind: 'ok', text: t.removed });
  };

  return (
    <section className={styles.story} aria-labelledby="story-heading" data-screen-only>
      {!active ? (
        <>
          <h2 id="story-heading" className={styles.storyHeading}>{t.heading}</h2>
          <p className={styles.storyHaunt}>{t.hauntedLine}</p>
          <p className={styles.note}>{t.intro}</p>
          <button ref={startRef} type="button" className={`${styles.button} ${styles.primary}`} onClick={start} disabled={busy}>
            {busy ? t.loading : t.start}
          </button>
        </>
      ) : (
        <>
          <h2 id="story-heading" className={styles.storyHeading}>{t.stepsHeading}</h2>
          <p className={styles.storyHaunt}>{t.hauntedLine}</p>
          <p className={styles.storyBanner}>{t.banner}</p>
          <ol className={styles.storySteps} aria-label={t.stepsLabel}>
            <li>{fill(t.stepUpload, { n: sampleCount })}</li>
            <li>
              <span>{t.stepCheck}</span>{' '}
              <button type="button" className={styles.button} onClick={() => props.onOpen('work')}>{t.stepCheckButton}</button>
            </li>
            <li>
              <span>{t.stepReport}</span>{' '}
              <button type="button" className={styles.button} onClick={() => props.onOpen('report')}>{t.stepReportButton}</button>
            </li>
            <li>
              <span>{t.stepAppeal}</span>{' '}
              <button type="button" className={styles.button} onClick={() => props.onOpen('appeal')}>{t.stepAppealButton}</button>
            </li>
            <li>
              <span>{t.stepExport}</span>{' '}
              <button type="button" className={styles.button} onClick={props.onExport}>{t.stepExportButton}</button>
            </li>
          </ol>
          <button type="button" className={styles.button} onClick={remove}>{t.remove}</button>
        </>
      )}
      {message && (
        <p className={`${styles.message} ${message.kind === 'ok' ? styles.messageOk : styles.messageError}`} role={message.kind === 'ok' ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}
    </section>
  );
}
