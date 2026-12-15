import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useT } from '../../app/i18n';
import { SourceChip } from '../../ui/Sheet';
import { isTranslatorInstalled, translateOnDevice } from '../../core/translate/translator';

/**
 * For a sentence with no checked translation: translate it on the phone, only when asked, and say
 * plainly that it is a machine's translation. Keyed by sentence, so each sentence starts fresh.
 */
export function MachineTranslation({ text }: { text: string }) {
  const t = useT();
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'working' } | { kind: 'done'; text: string } | { kind: 'failed' }>({ kind: 'idle' });

  useEffect(() => {
    let live = true;
    void isTranslatorInstalled().then((on) => live && setInstalled(on));
    return () => {
      live = false;
    };
  }, []);
  if (installed === null) return null;
  if (!installed) {
    return (
      <p className="caption" style={{ marginTop: 8 }}>
        <Link to="/settings">{t('mtSetUp')}</Link>
      </p>
    );
  }
  if (state.kind === 'done') {
    return (
      <div className="lk-tr lk-mt">
        <p lang="en" dir="ltr">{state.text}</p>
        <div style={{ marginTop: 6 }}><SourceChip kind="mt" label={t('source_mt')} /></div>
        <p className="caption" style={{ marginTop: 4 }}>{t('mtWarning')}</p>
      </div>
    );
  }
  return (
    <>
      <button
        className="btn btn-small"
        style={{ marginTop: 10, marginInlineEnd: 8 }}
        disabled={state.kind === 'working'}
        onClick={() => {
          setState({ kind: 'working' });
          translateOnDevice(text).then(
            (r) => setState({ kind: 'done', text: r.text }),
            () => setState({ kind: 'failed' })
          );
        }}
      >
        {state.kind === 'working' ? t('mtWorking') : t('mtTranslate')}
      </button>
      {state.kind === 'failed' ? <p className="caption" role="status">{t('mtFailed')}</p> : null}
    </>
  );
}
