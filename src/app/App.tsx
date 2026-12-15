import { useEffect, useState, type ComponentType } from 'react';
import { createHashRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router';
import { useSettings } from './settings';
import { db } from '../core/store/db';
import { useApplyTheme } from './useTheme';
import { ensureStarterLibrary } from '../core/store/seed';
import { requestPersistence } from '../core/store/persist';
import { Shell } from './Shell';
import { TodayPage } from '../features/today/TodayPage';
import { LibraryPage } from '../features/library/LibraryPage';
import { WordsPage } from '../features/words/WordsPage';
import { UpdateBanner } from './UpdateBanner';
import { ToastHost } from '../ui/toast';

function Gate() {
  const onboarded = useSettings((s) => s.onboarded);
  const loc = useLocation();
  if (!onboarded && loc.pathname !== '/welcome') return <Navigate to="/welcome" replace />;
  return <Outlet />;
}

/** Screens other than the three tabs load when first opened, which keeps the first load small. */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return async () => ({ Component: (await load())[name] });
}

const routes: Parameters<typeof createHashRouter>[0] = [
  {
    element: <Gate />,
    hydrateFallbackElement: <div className="boot" aria-busy="true" />,
    children: [
      { path: '/welcome', lazy: page(() => import('../features/onboarding/WelcomePage'), 'WelcomePage') },
      {
        element: <Shell />,
        children: [
          { path: '/', element: <TodayPage /> },
          { path: '/library', element: <LibraryPage /> },
          { path: '/words', element: <WordsPage /> }
        ]
      },
      { path: '/book/:bookId', lazy: page(() => import('../features/library/BookPage'), 'BookPage') },
      { path: '/read/:bookId', lazy: page(() => import('../features/reader/ReaderPage'), 'ReaderPage') },
      { path: '/listen/:bookId', lazy: page(() => import('../features/player/PlayerPage'), 'PlayerPage') },
      { path: '/review', lazy: page(() => import('../features/words/ReviewPage'), 'ReviewPage') },
      { path: '/practise', lazy: page(() => import('../features/words/PractisePage'), 'PractisePage') },
      { path: '/settings', lazy: page(() => import('../features/settings/SettingsPage'), 'SettingsPage') },
      { path: '/settings/sources', lazy: page(() => import('../features/settings/SourcesPage'), 'SourcesPage') },
      { path: '/settings/storage', lazy: page(() => import('../features/settings/StoragePage'), 'StoragePage') },
      { path: '/import', lazy: page(() => import('../features/import/ImportPage'), 'ImportPage') },
      { path: '/voices', lazy: page(() => import('../features/voice-studio/VoiceStudioPage'), 'VoiceStudioPage') },
      { path: '/progress', lazy: page(() => import('../features/progress/ProgressPage'), 'ProgressPage') },
      { path: '/frasario', lazy: page(() => import('../features/learn/FrasarioPage'), 'FrasarioPage') },
      { path: '/ponte', lazy: page(() => import('../features/learn/PontePage'), 'PontePage') },
      { path: '/session/:bookId', lazy: page(() => import('../features/learn/SessionPage'), 'SessionPage') },
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
];

// Made once the app has started, so a start-up choice of where to open is read by the router.
let router: ReturnType<typeof createHashRouter> | undefined;
const getRouter = () => (router ??= createHashRouter(routes));

/** "When Leggo opens": go to the last book or the last listening instead of Today, on a fresh start only. */
async function openWhereChosen(): Promise<void> {
  const { openTo, onboarded } = useSettings.getState();
  if (openTo === 'today' || !onboarded) return;
  if (window.location.hash && window.location.hash !== '#/' && window.location.hash !== '#') return;
  const mode = openTo === 'listen' ? 'listen' : 'read';
  const rows = (await db.positions.toArray()).filter((p) => p.mode === mode).sort((a, b) => b.at.localeCompare(a.at));
  const last = rows[0];
  if (!last || !(await db.books.get(last.bookId))) return;
  // Today stays underneath, so Back returns to it.
  window.history.replaceState(null, '', '#/');
  window.history.pushState(null, '', `#/${mode === 'listen' ? 'listen' : 'read'}/${encodeURIComponent(last.bookId)}`);
}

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
        await openWhereChosen();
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
      <RouterProvider router={getRouter()} />
      <UpdateBanner />
      <ToastHost />
    </>
  );
}
