import React from 'react';
import type { DocumentRef, ReportModel, RequirementStatus } from '../../report/buildReport.js';
import { useLang } from '../context/LangContext.js';
import { fill } from '../i18n/fill.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import { reportSummarySentence } from '../reportSummary.js';
import { scanAccuracyLine } from '../../validation/scanAccuracy.js';
import styles from './Report.module.css';

const i18n = { en, uk };

interface Props {
  model: ReportModel;
  headingRef?: React.Ref<HTMLHeadingElement>;
}

const SYMBOL: Record<RequirementStatus, string> = { present: '✓', missing: '○', stale: '!', conflict: '✕' };
/** A found requirement whose values were not checked gets no tick: a tick would read as confirmed. */
const UNCHECKED_SYMBOL = '?';

/** `text` without `sentence` at its start (and the space after it). Unchanged when it does not start with it. */
export function withoutLeadingSentence(text: string, sentence: string): string {
  const t = text.trim();
  return t.startsWith(sentence) ? t.slice(sentence.length).trim() : t;
}
const STATUS_CLASS: Record<RequirementStatus, string> = {
  present: '',
  missing: styles.statusMissing,
  stale: styles.statusStale,
  conflict: styles.statusConflict,
};

/**
 * The evidence readiness report. It lists documents, dates and the public source of each
 * rule. It does not say whether a claim will succeed. Printing shows only this element
 * (data-print-area).
 */
export function ReportView({ model, headingRef }: Props) {
  const { lang } = useLang();
  const t = i18n[lang].report;

  // The rule packs' disclaimers start with the same sentence as the bold label. Say it once.
  const disclaimerRest = withoutLeadingSentence(model.pack.disclaimer?.[lang] ?? '', t.notOfficial);
  const statusLabel: Record<RequirementStatus, string> = {
    present: t.statusPresent,
    missing: t.statusMissing,
    stale: t.statusStale,
    conflict: t.statusConflict,
  };

  const pagesText = (d: DocumentRef): string[] => {
    const out: string[] = [];
    if (d.pageCount !== null) out.push(d.pageCount === 1 ? t.pageOne : fill(t.pageMany, { n: d.pageCount }));
    if (d.pageNames.length > 1) out.push(fill(t.photos, { names: d.pageNames.join(', ') }));
    return out;
  };

  const tagsText = (d: DocumentRef): string[] => {
    const out: string[] = [];
    if (d.guidance) out.push(t.guidanceTag);
    // "date not read" is in the line itself; saying "date not checked" too would repeat it.
    if (d.unverified.includes('date') && !d.dateNotRead) out.push(t.dateNotChecked);
    if (d.unverified.includes('subject')) out.push(t.subjectNotChecked);
    if (d.unverified.includes('type')) out.push(t.typeNotChecked);
    return out;
  };

  const documentItem = (d: DocumentRef, key: string) => {
    const extra = [...pagesText(d), ...tagsText(d)];
    return (
      <li key={key}>
        {d.dateNotRead
          ? fill(t.documentLineNoDate, { source: d.source, subject: d.subject })
          : fill(t.documentLine, { source: d.source, date: d.date, subject: d.subject })}
        {extra.length > 0 && <span className={styles.tags}> ({extra.join('; ')})</span>}
        {d.unverified.length > 0 && <strong className={styles.needsEye}> {t.needsEye}</strong>}
        {d.unreadable && <strong className={styles.needsEye}> {t.couldNotRead}</strong>}
      </li>
    );
  };

  return (
    <article className={styles.report} data-print-area aria-labelledby="report-title">
      <h2 id="report-title" className={styles.heading} ref={headingRef} tabIndex={-1}>
        {t.heading}
      </h2>
      {model.sample && <p className={styles.sampleBanner}>{t.sampleBanner}</p>}

      <p className={styles.notOfficial}>
        <strong>{t.notOfficial}</strong>
        {disclaimerRest && <> {disclaimerRest}</>}
      </p>
      <p className={styles.note} data-not-advice>
        {t.notAdvice}
      </p>
      <p className={styles.note} data-scan-accuracy>
        {scanAccuracyLine(t.scanAccuracy)}
      </p>

      <dl className={styles.facts}>
        <dt>{t.packLabel}</dt>
        <dd>
          {model.pack.label[lang]} ({fill(t.packVersion, { version: model.pack.version })})
        </dd>
        <dt>{t.evaluatedOn}</dt>
        <dd>{model.evaluatedOn}</dd>
        <dt>{t.claimType}</dt>
        <dd>{model.claimType}</dd>
      </dl>

      <p className={styles.summary}>
        {reportSummarySentence(t, model.summary)}
      </p>
      {model.needsEyeCount > 0 && (
        <p className={`${styles.summary} ${styles.needsEye}`}>{fill(t.summaryNeedsEye, { n: model.needsEyeCount })}</p>
      )}

      <h3 className={styles.section}>{t.requirementsHeading}</h3>
      <ol className={styles.requirements}>
        {model.requirements.map(r => (
          <li key={r.ruleId} className={styles.requirement}>
            <div className={styles.requirementHead}>
              <strong>{r.description[lang]}</strong>
              <span className={`${styles.status} ${STATUS_CLASS[r.status]}`}>
                <span aria-hidden="true">{r.status === 'present' && r.needsEye ? UNCHECKED_SYMBOL : SYMBOL[r.status]} </span>
                {statusLabel[r.status]}
                {r.needsEye && <strong className={styles.needsEye}>, {t.needsEye}</strong>}
              </span>
            </div>
            {r.windowEnds && <p className={styles.note}>{fill(t.windowEnded, { date: r.windowEnds })}</p>}
            {r.conflictsWith.length > 0 && (
              <p className={styles.note}>{fill(t.conflictsWith, { types: r.conflictsWith.join(', ') })}</p>
            )}
            {r.documents.length > 0 ? (
              <ul className={styles.documents}>
                {r.documents.map((d, i) => documentItem(d, `${r.ruleId}-${i}`))}
              </ul>
            ) : (
              <p className={styles.note}>{t.noDocument}</p>
            )}
            {r.sourceUrl && (
              <p className={styles.source}>
                {t.publicSource}:{' '}
                <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {r.sourceUrl}
                </a>
                {r.lastVerified && <> ({fill(t.lastVerified, { date: r.lastVerified })})</>}
              </p>
            )}
          </li>
        ))}
      </ol>

      <h3 className={styles.section}>{t.missingHeading}</h3>
      {model.unreadableCount > 0 && model.missing.length > 0 && (
        <p className={`${styles.note} ${styles.needsEye}`}>{fill(t.unreadableNote, { n: model.unreadableCount })}</p>
      )}
      {model.missing.length > 0 ? (
        <ul className={styles.list}>
          {model.missing.map(m => (
            <li key={m.ruleId}>{m.description[lang]}</li>
          ))}
        </ul>
      ) : (
        <p>{t.missingNone}</p>
      )}

      <h3 className={styles.section}>{t.readyHeading}</h3>
      {model.conditions.length > 0 ? (
        <ul className={styles.list}>
          {model.conditions.map((c, i) => (
            <li key={i}>{c[lang]}</li>
          ))}
        </ul>
      ) : (
        <p>{t.readyNone}</p>
      )}

      {model.otherDocuments.length > 0 && (
        <>
          <h3 className={styles.section}>{t.otherHeading}</h3>
          <ul className={styles.list}>{model.otherDocuments.map((d, i) => documentItem(d, `other-${i}`))}</ul>
        </>
      )}

      {(['recommended', 'conditional'] as const).map(kind => {
        const items = model.notRequired.filter(n => n.necessity === kind);
        if (items.length === 0) return null;
        return (
          <React.Fragment key={kind}>
            <h3 className={styles.section}>{kind === 'recommended' ? t.helpfulHeading : t.conditionalHeading}</h3>
            <p className={styles.note}>{t.notRequiredIntro}</p>
            <ul className={styles.list}>
              {items.map(n => (
                <li key={n.ruleId}>
                  <strong>{n.description[lang]}</strong>
                  {n.appliesWhen && <p className={styles.note}>{fill(t.appliesWhen, { when: n.appliesWhen[lang] })}</p>}
                  {n.found ? (
                    <ul className={styles.documents}>{n.documents.map((d, i) => documentItem(d, `${n.ruleId}-${i}`))}</ul>
                  ) : (
                    <p className={styles.note}>{t.notAdded}</p>
                  )}
                  {n.sourceUrl && (
                    <p className={styles.source}>
                      {t.publicSource}:{' '}
                      <a href={n.sourceUrl} target="_blank" rel="noopener noreferrer">
                        {n.sourceUrl}
                      </a>
                      {n.lastVerified && <> ({fill(t.lastVerified, { date: n.lastVerified })})</>}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </React.Fragment>
        );
      })}
      {model.sources.length > 0 && (
        <>
          <h3 className={styles.section}>{t.sourcesHeading}</h3>
          <ul className={styles.list}>
            {model.sources.map(s => (
              <li key={s.url} className={styles.source}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.url}
                </a>
                {s.ruleIds.length > 0 && <> ({fill(t.usedBy, { rules: s.ruleIds.join(', ') })})</>}
              </li>
            ))}
          </ul>
        </>
      )}

      {model.pack.notChecked && model.pack.notChecked.length > 0 && (
        <>
          <h3 className={styles.section}>{t.notCheckedHeading}</h3>
          <ul className={styles.list}>
            {model.pack.notChecked.map((n, i) => (
              <li key={i}>{n[lang]}</li>
            ))}
          </ul>
        </>
      )}
      {model.pack.lastVerified && <p className={styles.note}>{fill(t.packLastVerified, { date: model.pack.lastVerified })}</p>}
      <p className={styles.granularity}>{t.granularity}</p>
      <p className={styles.footer}>{fill(t.footer, { date: model.evaluatedOn })}</p>
    </article>
  );
}
