import React, { useState } from 'react';
import type { ClaimFile, EvaluationResult, RulePack } from '../../engine/types.js';
import {
  buildAppealSheet,
  checkId,
  decisionLetterFromClaim,
  MAX_APPEAL_PAGES,
  MIN_APPEAL_PAGES,
  defaultAppealPages,
} from '../../report/appeal.js';
import { anchorRule } from '../../report/deadline.js';
import { hasSample } from '../../sample/marker.js';
import type { AppealInfo } from '../../report/transfer.js';
import { useLang } from '../context/LangContext.js';
import { fill } from '../i18n/fill.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import styles from './Appeal.module.css';

const i18n = { en, uk };

interface Props {
  claim: ClaimFile;
  pack: RulePack;
  result: EvaluationResult;
  appeal: AppealInfo;
  onAppealChange: (appeal: AppealInfo) => void;
  /** Today's date on this device, YYYY-MM-DD. */
  today: string;
  headingRef?: React.Ref<HTMLHeadingElement>;
}

/**
 * The appeal page-ID helper. A helper, not an official form. The stamp text is English
 * (FEMA reads it); in Ukrainian mode a Ukrainian line is added under each stamp.
 */
export function AppealHelper({ claim, pack, result, appeal, onAppealChange, today, headingRef }: Props) {
  const { lang } = useLang();
  const t = i18n[lang].appeal;
  const sheet = buildAppealSheet(claim, pack, result, appeal);
  const hasDeadlineRule = anchorRule(pack) !== null;
  const letter = decisionLetterFromClaim(claim, pack);
  const [pagesText, setPagesText] = useState(appeal.pages === null ? '' : String(appeal.pages));

  const update = (patch: Partial<AppealInfo>) => onAppealChange({ ...appeal, ...patch });

  const onPages = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 3);
    setPagesText(digits);
    update({ pages: digits === '' ? null : Math.min(MAX_APPEAL_PAGES, Math.max(MIN_APPEAL_PAGES, parseInt(digits, 10))) });
  };

  const application = sheet.application.value || t.blank;
  const disaster = sheet.disaster.value || t.blank;
  const stampValues = { application, disaster };

  const letterLine = appeal.decisionLetterDate
    ? fill(t.letterLine, { date: appeal.decisionLetterDate })
    : t.letterNone;
  const windowLine = sheet.window
    ? fill(t.windowLine, { days: sheet.window.days, date: sheet.window.lastDay })
    : null;

  return (
    <div className={styles.page}>
      <div data-screen-only>
        <h2 id="appeal-title" className={styles.heading} ref={headingRef} tabIndex={-1}>
          {t.heading}
        </h2>
        <p>{t.intro}</p>

        <h3 className={styles.section}>{t.numbersHeading}</h3>
        <div className={styles.field}>
          <label htmlFor="appeal-application">{t.applicationLabel}</label>
          <input
            id="appeal-application"
            type="text"
            autoComplete="off"
            value={appeal.applicationNumber}
            aria-describedby={`appeal-id-hint${sheet.application.state === 'unusual' ? ' appeal-application-warning' : ''}`}
            onChange={e => update({ applicationNumber: e.target.value })}
          />
          {sheet.application.state === 'unusual' && (
            <p id="appeal-application-warning" className={styles.warning} role="alert">
              {t.idUnusual}
            </p>
          )}
        </div>
        <div className={styles.field}>
          <label htmlFor="appeal-disaster">{t.disasterLabel}</label>
          <input
            id="appeal-disaster"
            type="text"
            autoComplete="off"
            value={appeal.disasterNumber}
            aria-describedby={`appeal-id-hint${sheet.disaster.state === 'unusual' ? ' appeal-disaster-warning' : ''}`}
            onChange={e => update({ disasterNumber: e.target.value })}
          />
          {sheet.disaster.state === 'unusual' && (
            <p id="appeal-disaster-warning" className={styles.warning} role="alert">
              {t.idUnusual}
            </p>
          )}
        </div>
        <p id="appeal-id-hint" className={styles.hint}>
          {t.idHint}
        </p>

        {hasDeadlineRule && (
          <>
            <h3 className={styles.section}>{t.windowHeading}</h3>
            <div className={styles.field}>
              <label htmlFor="appeal-letter-date">{t.letterDateLabel}</label>
              <input
                id="appeal-letter-date"
                type="date"
                value={appeal.decisionLetterDate}
                onChange={e => update({ decisionLetterDate: e.target.value })}
              />
              {letter && letter.date !== appeal.decisionLetterDate && (
                <button type="button" className={styles.button} onClick={() => update({ decisionLetterDate: letter.date })}>
                  {fill(t.letterDateUse, { date: letter.date })}
                </button>
              )}
            </div>
            <div className={styles.windowBox}>
              {windowLine ? (
                <>
                  <p>{windowLine}</p>
                  {sheet.window?.sourceUrl && (
                    <p className={styles.hint}>
                      {t.windowSource}: {sheet.window.sourceUrl}
                    </p>
                  )}
                  {sheet.window && today > sheet.window.lastDay && <p>{t.windowPast}</p>}
                </>
              ) : (
                <p>{t.windowNeedsDate}</p>
              )}
            </div>
          </>
        )}

        <div className={styles.field}>
          <label htmlFor="appeal-pages">{t.pagesLabel}</label>
          <input
            id="appeal-pages"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder={String(defaultAppealPages(claim))}
            value={pagesText}
            aria-describedby="appeal-pages-hint"
            onChange={e => onPages(e.target.value)}
          />
          <p id="appeal-pages-hint" className={styles.hint}>
            {t.pagesHint}
          </p>
        </div>

        <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => window.print()}>
          {t.printButton}
        </button>
      </div>

      <section className={styles.sheet} data-print-area aria-labelledby="appeal-sheet-title">
        <h3 id="appeal-sheet-title" className={styles.sheetTitle}>
          {t.sheetHeading}
        </h3>
        <p className={styles.helperNote}>{t.helperNote}</p>
        {hasSample(claim) && <p className={styles.sampleBanner}>{t.sampleBanner}</p>}
        <p className={styles.bigNumbers}>{fill(t.coverNumbers, stampValues)}</p>
        {hasDeadlineRule && <p>{letterLine}</p>}
        {windowLine && <p>{windowLine}</p>}

        <h4>{t.checklistHeading}</h4>
        <ul className={styles.checklist}>
          {sheet.checklist.map(line => (
            <li key={line.ruleId}>
              <span className={styles.box} aria-hidden="true">
                {line.state === 'found' && !line.needsEye ? '☑' : '☐'}
              </span>
              <span>
                <strong>{line.state === 'found' ? t.found : t.notFound}:</strong> {line.description[lang]}
                {line.documents.length > 0 && <> ({line.documents.join(', ')})</>}
                {line.needsEye && <strong className={styles.needsEye}> {t.needsEye}</strong>}
              </span>
            </li>
          ))}
        </ul>

        {sheet.attached.length > 0 && (
          <>
            <h4>{t.attachedHeading}</h4>
            <ul className={styles.checklist}>
              {sheet.attached.map(line => (
                <li key={line.ruleId}>
                  <span className={styles.box} aria-hidden="true">
                    {line.needsEye ? '☐' : '☑'}
                  </span>
                  <span>
                    <strong>{t.attached}:</strong> {line.description[lang]}
                    {line.documents.length > 0 && <> ({line.documents.join(', ')})</>}
                    {line.needsEye && <strong className={styles.needsEye}> {t.needsEye}</strong>}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className={styles.pageBreak}>
          <h3 className={styles.section}>{t.stampsHeading}</h3>
          <p>{t.stampsHint}</p>
          <ol className={styles.stamps}>
            {sheet.stamps.map(s => (
              <li key={s.n} className={styles.stamp}>
                <span className={styles.stampEn}>
                  {fill(en.appeal.stamp, { ...stampValues, n: s.n, total: s.total })}
                </span>
                {lang === 'uk' && (
                  <span className={styles.stampUk}>
                    {fill(uk.appeal.stamp, { ...stampValues, n: s.n, total: s.total })}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>
    </div>
  );
}
