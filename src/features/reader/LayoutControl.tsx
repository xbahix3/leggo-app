import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';

/** Scroll or pages: the reader layout switch, used in the reader's text sheet and in Settings. */
export function LayoutControl() {
  const t = useT();
  const mode = useSettings((s) => s.readerMode);
  const set = useSettings((s) => s.set);
  return (
    <div className="slider-row">
      <span className="caption" style={{ width: 92 }}>{t('layout')}</span>
      <div className="segmented grow" role="radiogroup" aria-label={t('layout')}>
        {(['scroll', 'paged'] as const).map((m) => (
          <button key={m} role="radio" aria-checked={mode === m} onClick={() => set('readerMode', m)}>
            {m === 'scroll' ? t('layoutScroll') : t('layoutPages')}
          </button>
        ))}
      </div>
    </div>
  );
}
