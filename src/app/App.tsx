import { useEffect, useState } from 'react';
import { createHashRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router';
import { useSettings } from './settings';
import { useApplyTheme } from './useTheme';
import { ensureStarterLibrary } from '../core/store/seed';
import { requestPersistence } from '../core/store/persist';
import { Shell } from './Shell';
import { TodayPage } from '../features/today/TodayPage';
import { LibraryPage } from '../features/library/LibraryPage';
import { BookPage } from '../features/library/BookPage';
import { ReaderPage } from '../features/reader/ReaderPage';
import { WordsPage } from '../features/words/WordsPage';
import { PractisePage } from '../features/words/PractisePage';
import { ReviewPage } from '../features/words/ReviewPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { SourcesPage } from '../features/settings/SourcesPage';
import { StoragePage } from '../features/settings/StoragePage';
import { ImportPage } from '../features/import/ImportPage';
import { VoiceStudioPage } from '../features/voice-studio/VoiceStudioPage';
import { WelcomePage } from '../features/onboarding/WelcomePage';
import { PlayerPage } from '../features/player/PlayerPage';
import { UpdateBanner } from './UpdateBanner';
import { ToastHost } from '../ui/toast';

function Gate() {
  const onboarded = useSettings((s) => s.onboarded);
  const loc = useLocation();
  if (!onboarded && loc.pathname !== '/welcome') return <Navigate to="/welcome" replace />;
  return <Outlet />;
}

const router = createHashRouter([
  {
    element: <Gate />,
    children: [
      { path: '/welcome', element: <WelcomePage /> },
      {
        element: <Shell />,
        children: [
          { path: '/', element: <TodayPage /> },
          { path: '/library', element: <LibraryPage /> },
          { path: '/words', element: <WordsPage /> }
        ]
      },
      { path: '/book/:bookId', element: <BookPage /> },
      { path: '/read/:bookId', element: <ReaderPage /> },
      { path: '/listen/:bookId', element: <PlayerPage /> },
      { path: '/review', element: <ReviewPage /> },
      { path: '/practise', element: <PractisePage /> },
      { path: '/settings', element: <SettingsPage /> },
      { path: '/settings/sources', element: <SourcesPage /> },
      { path: '/settings/storage', element: <StoragePage /> },
      { path: '/import', element: <ImportPage /> },
      { path: '/voices', element: <VoiceStudioPage /> },
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
]);

export function App() {
  const load = useSettings((s) => s.load);
  const loaded = useSettings((s) => s.loaded);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useApplyTheme();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await load();
        await ensureStarterLibrary();
        void requestPersistence();
        if (alive) setReady(true);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  if (error) {
    return (
      <main className="boot-error" role="alert">
        <h1>Leggo couldn’t open its storage</h1>
        <p>{error}</p>
        <p>Private browsing can block storage. Try a normal Safari window, or add Leggo to your Home Screen.</p>
      </main>
    );
  }
  if (!ready || !loaded) return <div className="boot" aria-busy="true" />;
  return (
    <>
      <RouterProvider router={router} />
      <UpdateBanner />
      <ToastHost />
    </>
  );
}
