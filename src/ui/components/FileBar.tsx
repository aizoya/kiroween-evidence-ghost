import React, { useEffect, useRef, useState } from 'react';
import { MAX_IMPORT_BYTES, type ImportResult } from '../../report/transfer.js';
import { useLang } from '../context/LangContext.js';
import { fill } from '../i18n/fill.js';
import { en } from '../i18n/en.js';
import { uk } from '../i18n/uk.js';
import styles from './Shell.module.css';

const i18n = { en, uk };

type OkImport = Extract<ImportResult, { ok: true }>;

interface Props {
  saveOn: boolean;
  onSaveOnChange: (on: boolean) => void;
  /** Whether the last save worked. Only meaningful while saving is on. */
  saveBlocked: boolean;
  /** Saved work was restored when the app opened and has not been changed since. */
  restored: boolean;
  /** Saved work was found but could not be read. */
  savedInvalid: boolean;
  /** There is something on screen that an import would replace. */
  hasWork: boolean;
  /** The invented sample story is on screen. It is never saved. */
  sample?: boolean;
  onExport: () => void;
  parseFile: (text: string) => ImportResult;
  onImported: (result: OkImport) => void;
  onDeleteAll: () => void;
}

type Message = { kind: 'ok' | 'error'; text: string };

async function readText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export function FileBar(props: Props) {
  const { saveOn, onSaveOnChange, saveBlocked, restored, savedInvalid, hasWork } = props;
  const { lang } = useLang();
  const t = i18n[lang].fileBar;

  const importInputRef = useRef<HTMLInputElement>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const keepButtonRef = useRef<HTMLButtonElement>(null);
  const keepImportRef = useRef<HTMLButtonElement>(null);
  const importButtonRef = useRef<HTMLButtonElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ name: string; result: OkImport } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  // Move focus into a confirm step when it opens, onto the safe choice.
  useEffect(() => {
    if (confirmDelete) keepButtonRef.current?.focus();
  }, [confirmDelete]);
  useEffect(() => {
    if (pendingImport) keepImportRef.current?.focus();
  }, [pendingImport]);

  const saveLine = props.sample ? t.sampleNotSaved : !saveOn ? t.notSavedOff : saveBlocked ? t.notSavedBlocked : t.savedLine;

  const importError = (result: Exclude<ImportResult, { ok: true }>): string => {
    switch (result.code) {
      case 'too_large': return t.importTooLarge;
      case 'not_json': return t.importNotJson;
      case 'not_ours': return t.importNotOurs;
      case 'newer_version': return t.importNewer;
      case 'unknown_pack': return fill(t.importUnknownPack, { where: result.where ?? '' });
      case 'bad_file': return result.where ? fill(t.importBad, { where: result.where }) : t.importBadAnywhere;
    }
  };

  const finishImport = (result: OkImport) => {
    props.onImported(result);
    setPendingImport(null);
    setMessage({
      kind: 'ok',
      text: result.packVersionDiffers ? `${t.imported} ${t.importedOldPack}` : t.imported,
    });
  };

  const handleFile = async (file: File) => {
    setMessage(null);
    setPendingImport(null);
    if (file.size > MAX_IMPORT_BYTES) {
      setMessage({ kind: 'error', text: t.importTooLarge });
      return;
    }
    let text: string;
    try {
      text = await readText(file);
    } catch {
      setMessage({ kind: 'error', text: t.importNotJson });
      return;
    }
    const result = props.parseFile(text);
    if (!result.ok) {
      setMessage({ kind: 'error', text: importError(result) });
      return;
    }
    if (hasWork) setPendingImport({ name: file.name, result });
    else finishImport(result);
  };

  const confirmDeleteAll = () => {
    props.onDeleteAll();
    setConfirmDelete(false);
    setMessage({ kind: 'ok', text: t.deleted });
    deleteButtonRef.current?.focus();
  };

  const cancelImport = () => {
    setPendingImport(null);
    importButtonRef.current?.focus();
  };
  const keepWork = () => {
    setConfirmDelete(false);
    deleteButtonRef.current?.focus();
  };

  return (
    <section className={styles.fileBar} aria-label={t.region} data-screen-only>
      <p className={styles.saveLine} aria-live="polite">
        {saveLine}
      </p>
      {restored && saveOn && <p className={styles.note}>{t.restoredLine}</p>}
      {savedInvalid && <p className={`${styles.message} ${styles.messageError}`}>{t.invalidSaved}</p>}

      <div className={styles.fileActions}>
        <label className={styles.checkbox}>
          <input type="checkbox" checked={saveOn} onChange={e => onSaveOnChange(e.target.checked)} />
          {t.saveToggle}
        </label>
        <button type="button" className={styles.button} onClick={props.onExport}>
          {t.exportButton}
        </button>
        <button ref={importButtonRef} type="button" className={styles.button} onClick={() => importInputRef.current?.click()}>
          {t.importButton}
        </button>
        <input
          ref={importInputRef}
          type="file"
          accept=".json,application/json"
          aria-label={t.importInput}
          aria-hidden="true"
          tabIndex={-1}
          style={{ display: 'none' }}
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleFile(file);
          }}
        />
        <button
          ref={deleteButtonRef}
          type="button"
          className={`${styles.button} ${styles.danger}`}
          onClick={() => setConfirmDelete(true)}
        >
          {t.deleteButton}
        </button>
      </div>

      {pendingImport && (
        <div
          className={styles.confirm}
          role="group"
          aria-label={fill(t.importReplace, { name: pendingImport.name })}
          onKeyDown={e => {
            if (e.key === 'Escape') cancelImport();
          }}
        >
          <p>{fill(t.importReplace, { name: pendingImport.name })}</p>
          <div className={styles.confirmActions}>
            <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => finishImport(pendingImport.result)}>
              {t.importReplaceYes}
            </button>
            <button ref={keepImportRef} type="button" className={styles.button} onClick={cancelImport}>
              {t.importKeep}
            </button>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div
          className={styles.confirm}
          role="group"
          aria-label={t.deleteButton}
          onKeyDown={e => {
            if (e.key === 'Escape') keepWork();
          }}
        >
          <p>{t.deleteConfirm}</p>
          <div className={styles.confirmActions}>
            <button type="button" className={`${styles.button} ${styles.danger}`} onClick={confirmDeleteAll}>
              {t.deleteYes}
            </button>
            <button ref={keepButtonRef} type="button" className={styles.button} onClick={keepWork}>
              {t.deleteKeep}
            </button>
          </div>
        </div>
      )}

      {message && (
        <p
          className={`${styles.message} ${message.kind === 'ok' ? styles.messageOk : styles.messageError}`}
          role={message.kind === 'ok' ? 'status' : 'alert'}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
