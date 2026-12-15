import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useT } from '../../app/i18n';
import { formatBytes } from '../../core/store/persist';
import { installTranslator, isTranslatorInstalled, removeTranslator, translatorBytes, TRANSLATOR } from '../../core/translate/translator';
import { useToast } from '../../ui/toastStore';

/** Settings › Translation on this phone: an opt-in download, shown with its size before anything is fetched. */
export function TranslationSetting() {
  const t = useT();
  const toast = useToast((s) => s.show);
  const [version, setVersion] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);

  const status = useLiveQuery(async () => {
    const on = await isTranslatorInstalled();
    return { on, bytes: on ? await translatorBytes() : 0 };
  }, [version]);
  const installed = status ? status.on : null;
  const bytes = status?.bytes ?? 0;
  const refresh = () => setVersion((v) => v + 1);
  useEffect(() => () => abort.current?.abort(), []);

  const download = async () => {
    abort.current = new AbortController();
    setProgress(0);
    try {
      await installTranslator((loaded, total) => setProgress(Math.round((loaded / total) * 100)), abort.current.signal);
      toast(t('mtReady'));
    } catch {
      toast(t('mtDownloadFailed'));
    } finally {
      setProgress(null);
      refresh();
    }
  };
  const remove = async () => {
    await removeTranslator();
    refresh();
  };

  return (
    <section className="settings-group" aria-labelledby="mt-h">
      <h2 id="mt-h">{t('mtTitle')}</h2>
      <p className="caption" style={{ margin: '0 4px 10px' }}>{t('mtAbout').replace('{mb}', String(TRANSLATOR.approxMB))}</p>
      <div className="list">
        <div className="list-row">
          <span className="grow">
            {installed ? t('mtInstalled').replace('{size}', formatBytes(bytes)) : progress !== null ? t('downloading').replace('{pct}', String(progress)) : t('mtNotInstalled')}
          </span>
          {installed ? (
            <button className="btn btn-small" onClick={() => void remove()}>{t('remove')}</button>
          ) : (
            <button className="btn btn-small btn-primary" disabled={progress !== null || installed === null} onClick={() => void download()}>
              {t('download')}
            </button>
          )}
        </div>
      </div>
      {progress !== null ? <progress className="voice-progress" max={100} value={progress} aria-label={t('downloading').replace('{pct}', String(progress))} /> : null}
      <p className="caption" style={{ margin: '8px 4px 0' }}>{t('mtArabicLater')}</p>
    </section>
  );
}
