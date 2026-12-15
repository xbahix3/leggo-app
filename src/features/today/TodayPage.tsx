import { Link, useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../../core/store/db';
import { lastPosition } from '../../core/memory/position';
import { weekStats } from '../../core/memory/stats';
import { timeSince } from '../../core/memory/activity';
import { sessionCount } from '../../core/memory/queue';
import { refreshDeck } from '../../core/memory/deck';
import { chapterCoverage } from '../../core/memory/coverage';
import { rereadSuggestions, wordsThatHelp } from '../../core/memory/chapters';
import { progress } from '../../core/memory/insights';
import { saveWord } from '../../core/memory/items';
import { getDictionary } from '../../core/lang/load';
import { Cover } from '../../ui/Cover';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/toastStore';
import { fill, useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { usePlayer } from '../player/playerStore';
import './today.css';

const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const DAY = 86400000;

/**
 * Today (F-TD-01): what you were doing, what's due, and one or two honest suggestions drawn from
 * your own reading. No streaks and no reminders of what you didn't do.
 */
export function TodayPage() {
  const t = useT();
  const navigate = useNavigate();
  const level = useSettings((s) => s.level);
  const lang = useSettings((s) => s.uiLang);
  const hasMini = usePlayer((s) => Boolean(s.bookId));
  const dict = getDictionary();

  const resume = useLiveQuery(async () => {
    const p = await lastPosition();
    if (!p) return null;
    const book = await db.books.get(p.bookId);
    const sentence = await db.sentences.get(p.sentenceId);
    return book && !book.archived ? { ...p, book, line: sentence?.text ?? '' } : null;
  }, []);
  const suggestion = useLiveQuery(async () => {
    const books = (await db.books.toArray()).filter((b) => !b.archived && !b.versionOf);
    const started = new Set((await db.positions.toArray()).map((p) => p.bookId.replace(/-easier$/, '')));
    const target = LEVEL_ORDER.indexOf(level);
    const fresh = books.filter((b) => !started.has(b.id) && b.source === 'starter');
    fresh.sort((a, b) => Math.abs(LEVEL_ORDER.indexOf(a.level) - target) - Math.abs(LEVEL_ORDER.indexOf(b.level) - target) || a.title.localeCompare(b.title));
    const recent = books
      .filter((b) => b.source === 'import' && !started.has(b.id) && Date.now() - Date.parse(b.createdAt) < 14 * DAY)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 2);
    return { story: fresh[0] ?? null, recent };
  }, [level]);
  const week = useLiveQuery(async () => {
    const [s, time] = await Promise.all([weekStats(), timeSince(new Date(Date.now() - 7 * DAY))]);
    return { ...s, read: Math.round(time.readSeconds / 60), listen: Math.round(time.listenSeconds / 60) };
  }, []);
  useEffect(() => {
    void refreshDeck(getDictionary());
  }, []);
  const due = useLiveQuery(() => sessionCount(new Date()), []);
  const next = useLiveQuery(async () => {
    const p = await lastPosition();
    if (!p) return null;
    const isNext = Boolean(await db.chapters.get([p.bookId, p.chapter + 1]));
    const chapter = isNext ? p.chapter + 1 : p.chapter;
    return { isNext, bookId: p.bookId, chapter, ...(await chapterCoverage(p.bookId, chapter, dict, level)) };
  }, [level]);
  // The slower suggestions load after the first paint, so Today itself opens at once.
  const help = useLiveQuery(async () => (next && next.ratio < 0.98 ? wordsThatHelp(next.bookId, next.chapter, dict, level, 8) : null), [next?.bookId, next?.chapter, next?.ratio, level]);
  const reread = useLiveQuery(() => rereadSuggestions(dict, level), [level]);
  const struggling = useLiveQuery(async () => (await progress()).struggling.slice(0, 3), []);
  const [savingHelp, setSavingHelp] = useState(false);
  const toast = useToast((x) => x.show);

  const hour = new Date().getHours();
  const greeting = hour >= 17 || hour < 4 ? t('buonasera') : t('goodMorning');
  const listenFirst = resume?.mode === 'listen';
  const pct = (r: number) => Math.round(r * 100);

  const saveHelpWords = async () => {
    if (!help) return;
    setSavingHelp(true);
    for (const w of help.words) await saveWord(w.lemmaId, w.lemma, w.sentenceId);
    setSavingHelp(false);
    toast(t('wordsSavedToast'));
  };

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
          <Link to={listenFirst ? `/listen/${resume.book.id}` : `/read/${resume.book.id}`} className="resume" style={{ marginTop: 10 }}>
            <Cover book={resume.book} size="sm" />
            <div>
              <p className="caption">{listenFirst ? t('lastListened') : t('lastRead')}</p>
              <h2 style={{ fontFamily: 'var(--font-read)', fontSize: 20 }} lang="it">{resume.book.title}</h2>
              <p className="line" lang="it">{resume.line}</p>
              {next && next.words ? (
                <p className="caption familiar">
                  {next.isNext ? t('familiarBefore') : t('familiarThis')} {pct(next.ratio)}% {t('familiarAfter')}
                  {' · '}
                  {newWords(next.newLemmas, lang)}
                </p>
              ) : null}
              <div className="progress" aria-label={`${pct(resume.progress)}%`}>
                <span style={{ width: `${Math.max(3, resume.progress * 100)}%` }} />
              </div>
            </div>
          </Link>
          <div className="resume-actions">
            <button className={listenFirst ? 'btn' : 'btn btn-primary'} onClick={() => void navigate(`/read/${resume.book.id}`)}>
              <Icon name="text" size={18} /> {t('read')}
            </button>
            <button className={listenFirst ? 'btn btn-primary' : 'btn'} onClick={() => void navigate(`/listen/${resume.book.id}`)}>
              <Icon name="speaker" size={18} /> {t('listen')}
            </button>
          </div>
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

      {help && help.words.length >= 3 && help.after - help.before >= 0.02 ? (
        <section className="section" aria-labelledby="help-h">
          <div className="card today-help">
            <h2 id="help-h" style={{ fontSize: 16 }}>{t('helpWordsTitle')}</h2>
            <p className="caption" style={{ marginTop: 4 }}>
              {fill(t('helpWordsLine'), { n: help.words.length, a: pct(help.before), b: pct(help.after) })}
            </p>
            <ul className="chips" aria-label={t('helpWordsTitle')}>
              {help.words.map((w) => (
                <li key={w.lemmaId} className="chip" lang="it">
                  {w.lemma} <span className="caption" lang={lang}>{dict.lemmas.get(w.lemmaId)?.[lang] || dict.lemmas.get(w.lemmaId)?.en}</span>
                </li>
              ))}
            </ul>
            <button className="btn btn-small" disabled={savingHelp} onClick={() => void saveHelpWords()}>
              <Icon name="plus" size={16} /> {t('saveTheseWords')}
            </button>
          </div>
        </section>
      ) : null}

      {reread?.[0] ? (
        <section className="section" aria-labelledby="reread-h">
          <div className="card today-reread">
            <p className="eyebrow" id="reread-h">{t('rileggiTitle')}</p>
            <h2 style={{ fontSize: 17, marginTop: 6 }} lang="it">{reread[0].title}</h2>
            <p className="caption" lang="it">{reread[0].bookTitle}</p>
            <p style={{ marginTop: 6 }}>{fill(t('rileggiLine'), { a: pct(reread[0].then), b: pct(reread[0].now) })}</p>
            <button className="btn btn-small" style={{ marginTop: 10 }} onClick={() => void navigate(`/read/${reread[0]!.bookId}?c=${reread[0]!.chapter}`)}>
              <Icon name="text" size={16} /> {t('readAgain')}
            </button>
          </div>
        </section>
      ) : null}

      {suggestion?.recent.length ? (
        <section className="section" aria-labelledby="recent-h">
          <div className="section-head">
            <h2 id="recent-h">{t('newlyImported')}</h2>
          </div>
          <div className="list">
            {suggestion.recent.map((b) => (
              <Link key={b.id} to={`/book/${b.id}`} className="book-row card" style={{ padding: 14 }}>
                <Cover book={b} size="sm" />
                <div>
                  <h3 lang="it">{b.title}</h3>
                  <p className="caption" style={{ marginTop: 6 }}>
                    <span className="level-pill">{b.level}</span> · {Math.max(1, Math.round(b.wordCount / 120))} {t('minutes')}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : suggestion?.story ? (
        <section className="section" aria-labelledby="sugg-h">
          <div className="section-head">
            <h2 id="sugg-h">{t('suggested')}</h2>
          </div>
          <Link to={`/book/${suggestion.story.id}`} className="book-row card" style={{ padding: 14 }}>
            <Cover book={suggestion.story} size="sm" />
            <div>
              <h3 lang="it">{suggestion.story.title}</h3>
              <p className="muted" style={{ marginTop: 4 }} lang={lang}>{suggestion.story.blurb?.[lang]}</p>
              <p className="caption" style={{ marginTop: 6 }}>
                <span className="level-pill">{suggestion.story.level}</span> · {Math.max(1, Math.round(suggestion.story.wordCount / 120))} {t('minutes')}
              </p>
            </div>
          </Link>
        </section>
      ) : null}

      {struggling?.length ? (
        <section className="section" aria-labelledby="struggle-h">
          <div className="section-head">
            <h2 id="struggle-h">{t('keepLookingUp')}</h2>
          </div>
          <div className="card list today-struggle">
            {struggling.map((w) => {
              const lemma = dict.lemmas.get(w.lemmaId);
              return (
                <div className="list-row" key={w.lemmaId}>
                  <b className="grow" lang="it">{lemma?.lemma ?? w.lemmaId}</b>
                  <span className="muted" lang={lang}>{lemma?.[lang] || lemma?.en}</span>
                  <span className="caption">{fill(t('lookupsTimes'), { n: w.lookups })}</span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="section" aria-labelledby="week-h">
        <div className="section-head">
          <h2 id="week-h">{t('yourWeek')}</h2>
          <Link to="/progress" className="caption link">{t('seeProgress')}</Link>
        </div>
        <div className="stats">
          <div className="stat"><b>{week?.read ?? 0}</b><span>{t('readMinutes')}</span></div>
          <div className="stat"><b>{week?.listen ?? 0}</b><span>{t('listenMinutes')}</span></div>
          <div className="stat"><b>{week?.sentencesRead ?? 0}</b><span>{t('sentencesRead')}</span></div>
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
