import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { parseSentenceId } from '../../core/doc/model';
import { hasSystemVoice } from '../../core/audio/speech';
import { TopBar } from '../../ui/TopBar';
import { Cover } from '../../ui/Cover';
import { Icon } from '../../ui/Icon';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { useToast } from '../../ui/toastStore';
import { usePlayer } from './playerStore';
import { useRenderQueue } from '../../core/voice/deviceVoice';
import './player.css';

const SPEEDS = [0.75, 0.9, 1, 1.15];

/**
 * Full-screen player. Books with prepared narration play from files (locked listening); others
 * are read by the system voice, sentence by sentence, while the app is open.
 */
export function PlayerPage() {
  const { bookId = '' } = useParams();
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const toast = useToast((s) => s.show);
  const navigate = useNavigate();
  const p = usePlayer();
  const queue = useRenderQueue((q) => q.current);
  const making = queue && queue.bookId === p.bookId && queue.chapter === p.chapter ? queue : undefined;
  const [sleepAt, setSleepAt] = useState<number | null>(null);
  const [sleepMin, setSleepMin] = useState<number | null>(null);

  const data = useLiveQuery(async () => {
    const book = await db.books.get(bookId);
    const listen = await db.positions.get([bookId, 'listen']);
    const read = await db.positions.get([bookId, 'read']);
    const start = listen ?? read;
    const chapter = start ? parseSentenceId(start.sentenceId).chapter : 0;
    const ch = await db.chapters.get([bookId, chapter]);
    return { book, chapter, start: start?.sentenceId, title: ch?.title ?? '' };
  }, [bookId]);

  useEffect(() => {
    if (!data?.book) return;
    if (p.bookId === bookId) return;
    void p.open(bookId, data.chapter, data.start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.book, bookId]);

  useEffect(() => {
    if (p.error === 'noVoice') toast(t('noVoice'));
    if (p.error === 'audio') toast(t('audioError'));
  }, [p.error, toast, t]);

  useEffect(() => {
    if (!sleepAt) return;
    const id = setInterval(() => {
      if (Date.now() >= sleepAt) {
        usePlayer.getState().pause();
        setSleepAt(null);
        setSleepMin(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [sleepAt]);

  if (!data) return null;
  if (!data.book) return <main className="page"><TopBar fallback="/library" /></main>;
  const s = p.sentences[p.index];
  const prevS = p.sentences[p.index - 1];
  const nextS = p.sentences[p.index + 1];
  const tr = s ? (lang === 'ar' ? s.ar : s.en) : '';

  return (
    <>
      <TopBar fallback={`/book/${bookId}`} title={<span lang="it">{data.title}</span>} />
      <main className="player">
        <div className="player-cover"><Cover book={data.book} size="lg" /></div>
        <h1 className="player-title" lang="it">{data.book.title}</h1>
        <div className="player-lines" aria-live="polite">
          {prevS ? <p className="pl-dim" lang="it">{prevS.text}</p> : <p className="pl-dim" />}
          <p className="pl-now" lang="it">{s?.text}</p>
          {tr ? <p className="pl-tr" lang={lang}>{tr}</p> : null}
          {nextS ? <p className="pl-dim" lang="it">{nextS.text}</p> : null}
        </div>
        <div className="progress" style={{ margin: '14px 0 4px' }}>
          <span style={{ width: `${p.sentences.length ? ((p.index + 1) / p.sentences.length) * 100 : 0}%` }} />
        </div>
        <p className="caption" style={{ textAlign: 'center' }}>{p.index + 1} / {p.sentences.length}</p>

        <div className="player-controls">
          <button className="icon-btn big flip-rtl" aria-label={t('prevSentence')} onClick={p.prev}><Icon name="prev" filled size={26} /></button>
          <button className="play-btn" aria-label={p.playing ? t('pause') : t('listen')} onClick={() => (p.engine === 'file' || hasSystemVoice() ? p.toggle() : toast(t('noVoice')))}>
            <Icon name={p.playing ? 'pause' : 'play'} filled size={34} />
          </button>
          <button className="icon-btn big flip-rtl" aria-label={t('nextSentence')} onClick={p.next}><Icon name="next" filled size={26} /></button>
        </div>

        <div className="player-actions">
          <button className="btn" onClick={p.cosa}><Icon name="replay" size={18} /> Cosa?</button>
          <button className="btn" onClick={() => void p.segna().then(() => toast(t('savedSentence')))}><Icon name="mark" size={18} /> Segna</button>
        </div>

        <div className="player-row" role="group" aria-label={t('speed')}>
          {SPEEDS.map((v) => (
            <button key={v} className="chip" aria-pressed={p.rate === v} onClick={() => p.setRate(v)}>{v}×</button>
          ))}
        </div>
        <div className="player-row" role="group" aria-label={t('sleepTimer')}>
          <Icon name="timer" size={18} />
          {[10, 20, 30].map((m) => (
            <button key={m} className="chip" aria-pressed={sleepMin === m} onClick={() => {
              setSleepAt(Date.now() + m * 60000);
              setSleepMin(m);
            }}>
              {m} {t('minutes')}
            </button>
          ))}
          {sleepAt ? <button className="chip" onClick={() => {
            setSleepAt(null);
            setSleepMin(null);
          }}>{t('off')}</button> : null}
        </div>
        <button className="btn read-here" onClick={() => s && void navigate(`/read/${bookId}?c=${p.chapter}&s=${encodeURIComponent(s.id)}`)}>
          <Icon name="library" size={18} /> {t('readFromHere')}
        </button>
        <p className={`caption player-note${p.engine === 'file' && p.ready === 'ready' ? ' ok' : ''}`} role="status">
          {making && making.total > 0
            ? t('preparingChapter').replace('{done}', String(making.done)).replace('{total}', String(making.total))
            : p.engine === 'voice'
              ? t('lockNote')
              : p.source === 'device'
                ? t('lockDeviceReady')
                : p.ready === 'ready'
                  ? t('lockReady')
                  : p.ready === 'preparing'
                    ? t('lockPreparing')
                    : t('lockOnline')}
        </p>
        {p.engine === 'voice' && !p.deviceVoice ? (
          <Link to="/voices" className="btn get-paola">
            <Icon name="download" size={18} /> {t('getPaola')}
          </Link>
        ) : null}
      </main>
    </>
  );
}
