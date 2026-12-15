import { useLiveQuery } from 'dexie-react-hooks';
import { TopBar } from '../../ui/TopBar';
import { useT } from '../../app/i18n';
import { useToast } from '../../ui/toastStore';
import { formatBytes, storageStatus } from '../../core/store/persist';
import { removeAudio, removeOriginal, storageByBook } from '../../core/library/library';
import '../import/import.css';

/** What each book takes up on this device, with ways to free space that keep the book itself. */
export function StoragePage() {
  const t = useT();
  const toast = useToast((s) => s.show);
  const rows = useLiveQuery(() => storageByBook(), []);
  const status = useLiveQuery(() => storageStatus(), [rows]);

  return (
    <>
      <TopBar title={t('storageBooks')} fallback="/settings" />
      <main className="page">
        <p className="caption" style={{ margin: '0 4px 12px' }}>
          {t('storageUsed').replace('{used}', status?.usage !== undefined ? formatBytes(status.usage) : '…')}
        </p>
        <div className="list">
          {(rows ?? []).map((r) => {
            const total = r.text + r.audio + r.original + r.cover;
            const parts = [
              `${t('textPart')} ${formatBytes(r.text)}`,
              r.audio ? `${t('audioPart')} ${formatBytes(r.audio)}` : null,
              r.original ? `${t('originalPart')} ${formatBytes(r.original)}` : null,
              r.cover ? `${t('coverPart')} ${formatBytes(r.cover)}` : null
            ].filter(Boolean);
            return (
              <div key={r.bookId} className="list-row storage-row">
                <div className="grow">
                  <div className="storage-title">
                    <span lang="it">{r.title}</span>
                    <span className="storage-total">{formatBytes(total)}</span>
                  </div>
                  <p className="caption">{parts.join(' · ')}</p>
                  {r.audio || r.original ? (
                    <div className="book-tools">
                      {r.audio ? (
                        <button className="btn btn-small" onClick={() => void removeAudio(r.bookId).then(() => toast(t('audioRemoved')))}>
                          {t('removeAudio')}
                        </button>
                      ) : null}
                      {r.original ? (
                        <button className="btn btn-small" onClick={() => void removeOriginal(r.bookId).then(() => toast(t('originalRemoved')))}>
                          {t('removeOriginal')}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        <p className="caption" style={{ margin: '12px 4px 0' }}>{t('storageNote')}</p>
      </main>
    </>
  );
}
