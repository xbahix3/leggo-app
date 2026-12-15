import { Link, useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { lastPosition } from '../../core/memory/position';
import { weekStats } from '../../core/memory/stats';
import { useEffect } from 'react';
import { sessionCount } from '../../core/memory/queue';
import { refreshDeck } from '../../core/memory/deck';
import { chapterCoverage } from '../../core/memory/coverage';
import { getDictionary } from '../../core/lang/load';
import { Cover } from '../../ui/Cover';
import { Icon } from '../../ui/Icon';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { usePlayer } from '../player/playerStore';

const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function TodayPage() {
  const t = useT();
  const navigate = useNavigate();
  const level = useSettings((s) => s.level);
  const lang = useSettings((s) => s.uiLang);
  const hasMini = usePlayer((s) => Boolean(s.bookId));
  const resume = useLiveQuery(async () => {
    const p = await lastPosition();
    if (!p) return null;
    const book = await db.books.get(p.bookId);
    const sentence = await db.sentences.get(p.sentenceId);
    return book ? { ...p, book, line: sentence?.text ?? '' } : null;
  }, []);
  const suggestion = useLiveQuery(async () => {
    const books = (await db.books.toArray()).filter((b) => !b.archived);
    const started = new Set((await db.positions.toArray()).map((p) => p.bookId));
    const target = LEVEL_ORDER.indexOf(level);
    const fresh = books.filter((b) => !started.has(b.id));
    fresh.sort((a, b) => Math.abs(LEVEL_ORDER.indexOf(a.level) - target) - Math.abs(LEVEL_ORDER.indexOf(b.level) - target) || a.title.localeCompare(b.title));
    return fresh[0] ?? null;
  }, [level]);
  const stats = useLiveQuery(() => weekStats(), []);
  useEffect(() => {
    void refreshDeck(getDictionary());
  }, []);
  const due = useLiveQuery(() => sessionCount(new Date()), []);
  const next = useLiveQuery(async () => {
    const p = await lastPosition();
    if (!p) return null;
    const chapter = Number(p.sentenceId.split(':')[1] ?? 0);
    const isNext = Boolean(await db.chapters.get([p.bookId, chapter + 1]));
    return { isNext, ...(await chapterCoverage(p.bookId, isNext ? chapter + 1 : chapter, getDictionary(), level)) };
  }, [level]);

  const hour = new Date().getHours();
  const greeting = hour >= 17 || hour < 4 ? t('buonasera') : t('goodMorning');

  return (
    <main className={`page with-tabs${hasMini ? ' with-mini' : ''}`}>
      <div className="hello">
        <h1 lang="it">{greeting}</h1>
        <Link to="/settings" className="icon-btn" aria-label={t('settings')}>
          <Icon name="settings" />
        </Link>
      </div>

      {resume ? (
        <section className="card" aria-labelledby="resume-h">
          <p className="eyebrow" id="resume-h">{t('pickUp')}</p>
          <Link to={`/read/${resume.book.id}`} className="resume" style={{ marginTop: 10 }}>
            <Cover book={resume.book} size="sm" />
            <div>
              <h2 style={{ fontFamily: 'var(--font-read)', fontSize: 20 }} lang="it">{resume.book.title}</h2>
              <p className="line" lang="it">{resume.line}</p>
              {next && next.words ? (
                <p className="caption familiar">
                  {next.isNext ? t('familiarBefore') : t('familiarThis')} {Math.round(next.ratio * 100)}% {t('familiarAfter')}
                  {' · '}
                  {newWords(next.newLemmas, lang)}
                </p>
              ) : null}
              <div className="progress" aria-label={`${Math.round(resume.progress * 100)}%`}>
                <span style={{ width: `${Math.max(3, resume.progress * 100)}%` }} />
              </div>
            </div>
          </Link>
          <div className="resume-actions">
            <button className="btn btn-primary" onClick={() => void navigate(`/read/${resume.book.id}`)}>
              <Icon name="text" size={18} /> {t('read')}
            </button>
            <button className="btn" onClick={() => void navigate(`/listen/${resume.book.id}`)}>
              <Icon name="speaker" size={18} /> {t('listen')}
            </button>
          </div>
        </section>
      ) : null}

      {suggestion ? (
        <section className="section" aria-labelledby="sugg-h">
          <div className="section-head">
            <h2 id="sugg-h">{t('suggested')}</h2>
          </div>
          <Link to={`/book/${suggestion.id}`} className="book-row card" style={{ padding: 14 }}>
            <Cover book={suggestion} size="sm" />
            <div>
              <h3 lang="it">{suggestion.title}</h3>
              <p className="muted" style={{ marginTop: 4 }} lang={lang}>{suggestion.blurb?.[lang]}</p>
              <p className="caption" style={{ marginTop: 6 }}>
                <span className="level-pill">{suggestion.level}</span> · {Math.max(1, Math.round(suggestion.wordCount / 120))} {t('minutes')}
              </p>
            </div>
          </Link>
        </section>
      ) : null}

      <section className="section" aria-labelledby="rev-h">
        <div className="card review-banner">
          <div>
            <h2 id="rev-h" style={{ fontSize: 16 }}>{t('review')}</h2>
            <p className="caption">{due ? `${due} ${t('dueCount')}` : t('nothingDue')}</p>
          </div>
          <button className="btn btn-small" disabled={!due} onClick={() => void navigate('/review')}>
            {t('reviewNow')}
          </button>
        </div>
      </section>

      <section className="section" aria-labelledby="week-h">
        <div className="section-head">
          <h2 id="week-h">{t('yourWeek')}</h2>
        </div>
        <div className="stats">
          <div className="stat"><b>{stats?.sentencesRead ?? 0}</b><span>{t('sentencesRead')}</span></div>
          <div className="stat"><b>{stats?.wordsLookedUp ?? 0}</b><span>{t('wordsLookedUp')}</span></div>
          <div className="stat"><b>{stats?.wordsSaved ?? 0}</b><span>{t('wordsSaved')}</span></div>
        </div>
      </section>
    </main>
  );
}

/** "23 new words", with Arabic number agreement. */
function newWords(n: number, lang: 'en' | 'ar'): string {
  if (lang === 'en') return `${n} new word${n === 1 ? '' : 's'}`;
  if (n === 1) return 'كلمة جديدة واحدة';
  if (n === 2) return 'كلمتان جديدتان';
  if (n >= 3 && n <= 10) return `${n} كلمات جديدة`;
  return `${n} كلمة جديدة`;
}
