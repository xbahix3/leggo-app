import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { TopBar } from '../../ui/TopBar';
import { LayoutControl } from '../reader/LayoutControl';
import { Toggle } from '../../ui/Toggle';
import { Icon } from '../../ui/Icon';
import { useT } from '../../app/i18n';
import { useSettings, type ThemeName, type UiLang, type Settings } from '../../app/settings';
import { exportBackup, restoreBackup, downloadBytes, BackupError } from '../../core/store/backup';
import { storageStatus, formatBytes } from '../../core/store/persist';
import { useToast } from '../../ui/toastStore';
import { TranslationSetting } from './TranslationSetting';

const THEMES: { id: ThemeName; name: string }[] = [
  { id: 'carta', name: 'Carta' },
  { id: 'piazza', name: 'Piazza' },
  { id: 'notturno', name: 'Notturno' }
];

export function SettingsPage() {
  const t = useT();
  const s = useSettings();
  const toast = useToast((x) => x.show);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const storage = useLiveQuery(() => storageStatus(), []);

  const onExport = async () => {
    setBusy(true);
    try {
      const bytes = await exportBackup();
      const day = new Date().toISOString().slice(0, 10);
      downloadBytes(bytes, `leggo-backup-${day}.zip`, 'application/zip');
      toast(t('exportDone'));
    } finally {
      setBusy(false);
    }
  };
  const onRestore = async (file: File) => {
    setBusy(true);
    try {
      await restoreBackup(new Uint8Array(await file.arrayBuffer()));
      await s.load();
      toast(t('restoreDone'));
    } catch (e) {
      toast(e instanceof BackupError ? e.message : t('restoreFailed'));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <>
      <TopBar title={t('settings')} />
      <main className="page" style={{ paddingTop: 4 }}>
        <section className="settings-group">
          <h2>{t('language')}</h2>
          <div className="segmented" role="radiogroup" aria-label={t('language')}>
            {(['en', 'ar'] as UiLang[]).map((l) => (
              <button key={l} role="radio" aria-checked={s.uiLang === l} onClick={() => s.set('uiLang', l)} lang={l}>
                {l === 'en' ? 'English' : 'العربيّة'}
              </button>
            ))}
          </div>
        </section>

        <section className="settings-group">
          <h2>{t('theme')}</h2>
          <div className="theme-tiles" role="radiogroup" aria-label={t('theme')}>
            {THEMES.map((th) => (
              <button key={th.id} className="theme-tile" role="radio" aria-checked={s.theme === th.id} onClick={() => s.set('theme', th.id)}>
                <span className={`swatch swatch-${th.id}`} aria-hidden="true">Aa</span>
                {th.name}
              </button>
            ))}
          </div>
          <div className="list" style={{ marginTop: 10 }}>
            <div className="list-row">
              <span className="grow">{t('followDark')}</span>
              <Toggle checked={s.autoDark} onChange={(v) => s.set('autoDark', v)} label={t('followDark')} />
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h2>{t('readerText')}</h2>
          <div className="list">
            <p className="preview-text" lang="it">Marco beve il caffè in piedi, al banco.</p>
            <label className="slider-row">
              <span className="caption" style={{ width: 92 }}>{t('textSize')}</span>
              <input type="range" min={15} max={30} step={1} value={s.readerSize} onChange={(e) => s.set('readerSize', Number(e.target.value))} />
            </label>
            <label className="slider-row">
              <span className="caption" style={{ width: 92 }}>{t('lineSpacing')}</span>
              <input type="range" min={1.3} max={2.1} step={0.1} value={s.readerLeading} onChange={(e) => s.set('readerLeading', Number(e.target.value))} />
            </label>
            <LayoutControl />
            <div className="list-row">
              <span className="grow">{t('showTranslation')}</span>
              <Toggle checked={s.showTranslationsByDefault} onChange={(v) => s.set('showTranslationsByDefault', v)} label={t('showTranslation')} />
            </div>
            <div className="list-row">
              <span className="grow">{t('ponteLayer')}</span>
              <Toggle checked={s.ponteLayer} onChange={(v) => s.set('ponteLayer', v)} label={t('ponteLayer')} />
            </div>
            <div className="list-row">
              <span className="grow">{t('nebbia')}</span>
              <Toggle checked={s.nebbia} onChange={(v) => s.set('nebbia', v)} label={t('nebbia')} />
            </div>
          </div>
        </section>

        <section className="settings-group">
          <h2>{t('openTo')}</h2>
          <div className="segmented" role="radiogroup" aria-label={t('openTo')}>
            {([['today', 'openToday'], ['book', 'openBook'], ['listen', 'openListen']] as const).map(([v, label]) => (
              <button key={v} role="radio" aria-checked={s.openTo === v} onClick={() => s.set('openTo', v)}>{t(label)}</button>
            ))}
          </div>
        </section>

        <section className="settings-group">
          <h2>{t('level')}</h2>
          <div className="segmented" role="radiogroup" aria-label={t('level')}>
            {(['A1', 'A2', 'B1', 'B2'] as Settings['level'][]).map((l) => (
              <button key={l} role="radio" aria-checked={s.level === l} onClick={() => s.set('level', l)}>{l}</button>
            ))}
          </div>
        </section>

        <TranslationSetting />

        <section className="settings-group">
          <h2>{t('backup')}</h2>
          <div className="list">
            <button className="list-row" onClick={() => void onExport()} disabled={busy}>
              <Icon name="download" />
              <span className="grow">{t('exportBackup')}</span>
            </button>
            <button className="list-row" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Icon name="upload" />
              <span className="grow">{t('restoreBackup')}</span>
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onRestore(f);
            }}
          />
          <div className="list" style={{ marginTop: 12 }}>
            <Link to="/settings/storage" className="list-row">
              <span className="grow">{t('storageBooks')}</span>
              <span className="chev flip-rtl"><Icon name="forward" size={18} /></span>
            </Link>
          </div>
          <p className="caption" style={{ margin: '8px 4px 0' }}>
            {t('storage')}: {storage?.usage !== undefined ? formatBytes(storage.usage) : '…'} · {storage?.persisted ? t('persistent') : t('notPersistent')}
          </p>
        </section>

        <section className="settings-group">
          <h2>{t('about')}</h2>
          <div className="list">
            <Link to="/voices" className="list-row">
              <span className="grow">{t('voiceStudio')}</span>
              <span className="chev flip-rtl"><Icon name="forward" size={18} /></span>
            </Link>
            <Link to="/settings/sources" className="list-row">
              <span className="grow">{t('sources')}</span>
              <span className="chev flip-rtl"><Icon name="forward" size={18} /></span>
            </Link>
            <div className="list-row">
              <span className="grow caption">{t('privacy')}</span>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
