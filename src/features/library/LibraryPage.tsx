import { useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { Cover } from '../../ui/Cover';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { usePlayer } from '../player/playerStore';
import type { Level } from '../../core/doc/model';

const LEVELS: Level[] = ['A1', 'A2', 'B1'];

export function LibraryPage() {
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const hasMini = usePlayer((s) => Boolean(s.bookId));
  const [level, setLevel] = useState<Level | 'all'>('all');
  const books = useLiveQuery(() => db.books.orderBy('title').filter((b) => !b.archived).toArray(), []);
  const order = (l: Level) => ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].indexOf(l);
  const list = (books ?? []).filter((b) => level === 'all' || b.level === level).sort((a, b) => order(a.level) - order(b.level));
  const starter = list.filter((b) => b.source === 'starter');
  const mine = list.filter((b) => b.source !== 'starter');

  return (
    <main className={`page with-tabs${hasMini ? ' with-mini' : ''}`}>
      <h1 className="page-title">{t('library')}</h1>
      <div className="filter-row" role="group" aria-label={t('level')}>
        <button className="chip" aria-pressed={level === 'all'} onClick={() => setLevel('all')}>{t('allLevels')}</button>
        {LEVELS.map((l) => (
          <button key={l} className="chip" aria-pressed={level === l} onClick={() => setLevel(l)}>{l}</button>
        ))}
      </div>

      {mine.length ? (
        <section className="section">
          <div className="section-head"><h2>{t('yourBooks')}</h2></div>
          {mine.map((b) => <BookRow key={b.id} id={b.id} />)}
        </section>
      ) : null}

      <section className="section" aria-labelledby="starter-h">
        <div className="section-head"><h2 id="starter-h">{t('starterShelf')}</h2></div>
        <div>
          {starter.map((b) => (
            <Link key={b.id} to={`/book/${b.id}`} className="book-row">
              <Cover book={b} size="sm" />
              <div>
                <h3 lang="it">{b.title}</h3>
                <p className="muted" style={{ marginTop: 2 }} lang={lang}>{b.blurb?.[lang]}</p>
                <p className="caption" style={{ marginTop: 6 }}>
                  <span className="level-pill">{b.level}</span> · {b.chapterCount} {t('chapters').toLowerCase()} · {Math.max(1, Math.round(b.wordCount / 120))} {t('minutes')}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

function BookRow({ id }: { id: string }) {
  const book = useLiveQuery(() => db.books.get(id), [id]);
  if (!book) return null;
  return (
    <Link to={`/book/${book.id}`} className="book-row">
      <Cover book={book} size="sm" />
      <div>
        <h3 lang="it">{book.title}</h3>
        <p className="caption"><span className="level-pill">{book.level}</span></p>
      </div>
    </Link>
  );
}
