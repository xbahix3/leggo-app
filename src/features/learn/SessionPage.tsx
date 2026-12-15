import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { TopBar } from '../../ui/TopBar';
import { Icon } from '../../ui/Icon';
import { fill, useT } from '../../app/i18n';
import { usePlayer } from '../player/playerStore';
import './learn.css';

interface SessionState {
  step: 0 | 1 | 2 | 3;
  first: number;
  second: number;
}

const keyOf = (bookId: string, chapter: number) => `leggo-alr:${bookId}:${chapter}`;

function load(key: string): SessionState {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) return JSON.parse(raw) as SessionState;
  } catch {
    // Private browsing can refuse storage; start afresh.
  }
  return { step: 0, first: 0, second: 0 };
}

/**
 * Ascolta-leggi-riascolta (F-DF-06): listen to a chapter without the text, read it with lookups,
 * then listen again, and compare how often you asked "What?" in the two listens.
 */
export function SessionPage() {
  const { bookId = '' } = useParams();
  const [params] = useSearchParams();
  const chapter = Number(params.get('c') ?? 0);
  const navigate = useNavigate();
  const t = useT();
  const key = keyOf(bookId, chapter);
  const [state, setState] = useState<SessionState>(() => load(key));
  const info = useLiveQuery(async () => ({ book: await db.books.get(bookId), ch: await db.chapters.get([bookId, chapter]) }), [bookId, chapter]);
  const player = usePlayer();
  const listening = state.step === 0 || state.step === 2;

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Not saved between pages; the session still works on this screen.
    }
  }, [key, state]);

  useEffect(() => {
    if (listening && (player.bookId !== bookId || player.chapter !== chapter)) void player.open(bookId, chapter);
    // Open once per step; the player's own state changes shouldn't reopen it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, bookId, chapter]);

  const what = () => {
    player.cosa();
    setState((s) => (s.step === 0 ? { ...s, first: s.first + 1 } : { ...s, second: s.second + 1 }));
  };
  const advance = () => {
    player.pause();
    setState((s) => ({ ...s, step: Math.min(3, s.step + 1) as SessionState['step'] }));
  };
  const restart = () => {
    player.pause();
    void player.open(bookId, chapter);
    setState({ step: 0, first: 0, second: 0 });
  };

  if (!info) return null;
  const steps = [t('alrStep1'), t('alrStep2'), t('alrStep3')];
  const hints = [t('alrStep1Hint'), t('alrStep2Hint'), t('alrStep3Hint')];

  return (
    <>
      <TopBar fallback={`/book/${bookId}`} title={t('alr')} />
      <main className="page">
        <p className="eyebrow" lang="it">{info.book?.title}</p>
        <h1 style={{ fontFamily: 'var(--font-read)', fontSize: 22 }} lang="it">{info.ch?.title}</h1>
        {state.step === 0 && state.first === 0 && !player.playing ? <p className="caption" style={{ marginTop: 6 }}>{t('alrIntro')}</p> : null}
        <ol className="alr-steps" aria-label={t('alr')}>
          {steps.map((label, i) => (
            <li key={label} className={`alr-step${i < state.step ? ' done' : ''}`} aria-current={i === state.step ? 'step' : undefined}>
              {label}
            </li>
          ))}
        </ol>

        {state.step < 3 ? <p>{hints[state.step]}</p> : null}

        {listening ? (
          <div className="list" style={{ marginTop: 12 }}>
            <button className="btn btn-primary btn-block" onClick={() => player.toggle()}>
              <Icon name={player.playing ? 'pause' : 'play'} size={18} filled /> {player.playing ? t('pause') : t('play')}
            </button>
            <button className="btn alr-what" onClick={what}>
              {t('what')}
            </button>
            <p className="caption" aria-live="polite">
              {t('whatCount')}: {state.step === 0 ? state.first : state.second}
            </p>
          </div>
        ) : null}

        {state.step === 1 ? (
          <button className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={() => void navigate(`/read/${bookId}?c=${chapter}`)}>
            <Icon name="text" size={18} /> {t('read')}
          </button>
        ) : null}

        {state.step === 3 ? (
          <section className="card" style={{ marginTop: 12 }} aria-live="polite">
            <p className="alr-result">{fill(t('alrDone'), { a: state.first, b: state.second })}</p>
            <p className="muted" style={{ marginTop: 6 }}>{state.second < state.first ? t('alrBetter') : t('alrSame')}</p>
            <button className="btn" style={{ marginTop: 12 }} onClick={restart}>
              <Icon name="replay" size={18} /> {t('startSession')}
            </button>
          </section>
        ) : (
          <button className="btn btn-block" style={{ marginTop: 16 }} onClick={advance}>
            {state.step === 2 ? t('finish') : t('nextStep')} <span className="flip-rtl"><Icon name="forward" size={18} /></span>
          </button>
        )}
      </main>
    </>
  );
}
