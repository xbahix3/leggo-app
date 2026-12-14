import { useEffect, useState } from 'react';
import { useT } from './i18n';

/** Shows a quiet banner when a new version has been downloaded; the update applies only when you tap. */
export function UpdateBanner() {
  const t = useT();
  const [update, setUpdate] = useState<null | (() => void)>(null);
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' && !navigator.onLine);

  useEffect(() => {
    const on = () => setOffline(!navigator.onLine);
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      void import('virtual:pwa-register').then(({ registerSW }) => {
        const updateSW = registerSW({
          onNeedRefresh: () => setUpdate(() => () => void updateSW(true))
        });
      });
    }
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', on);
    };
  }, []);

  if (update) {
    return (
      <div className="toast" role="status">
        <span>{t('updateReady')}</span>
        <button className="toast-action" onClick={update}>{t('reload')}</button>
      </div>
    );
  }
  if (offline) {
    return <div className="toast toast-quiet" role="status">{t('offline')}</div>;
  }
  return null;
}
