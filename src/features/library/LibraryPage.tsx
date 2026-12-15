import { useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { Cover } from '../../ui/Cover';
import { Icon } from '../../ui/Icon';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { usePlayer } from '../player/playerStore';
import { matchesQuery } from '../../core/library/library';
import type { Book, Level } from '../../core/doc/model';
import '../import/import.css';

const LEVELS: Level[] = ['A1', 'A2', 'B1'];
type Shelf = 'all' | 'archived' | string;

export function LibraryPage() {
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const hasMini = usePlayer((s) => Boolean(s.bookId));
  const [level, setLevel] = useState<Level | 'all'>('all');
  const [shelf, setShelf] = useState<Shelf>('all');
  const [query, setQuery] = useState('');
  const books = useLiveQuery(() => db.books.orderBy('title').toArray(), []);
  const collections = useLiveQuery(() => db.collections.orderBy('name').toArray(), []);
  const order = (l: Level) => ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].indexOf(l);

  const visible = (books ?? []).filter((b) => {
    if (b.versionOf) return false;
    if (shelf === 'archived') {
      if (!b.archived) return false;
    } else {
      if (b.archived) return false;
      if (shelf !== 'all' && !(b.collectionIds ?? []).includes(shelf)) return false;
    }
    if (level !== 'all' && b.level !== level) return false;
    return matchesQuery(b, query);
  });
  const list = [...visible].sort((a, b) => order(a.level) - order(b.level));
  const starter = list.filter((b) => b.source === 'starter');
  const mine = list.filter((b) => b.source !== 'starter');
  const filtering = query.trim() !== '' || level !== 'all' || shelf !== 'all';

  return (
    <main className={`page with-tabs${hasMini ? ' with-mini' : ''}`}>
      <div className="lib-head">
        <h1 className="page-title">{t('library')}</h1>
        <Link to="/import" className="btn btn-small btn-primary">
          <Icon name="plus" size={18} /> {t('importBook')}
        </Link>
      </div>

      <input
        className="lib-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('searchBooks')}
        aria-label={t('searchBooks')}
      />

      <div className="filter-row" role="group" aria-label={t('collections')}>
        <button className="chip" aria-pressed={shelf === 'all'} onClick={() => setShelf('all')}>{t('allBooks')}</button>
        {(collections ?? []).map((c) => (
          <button key={c.id} className="chip" aria-pressed={shelf === c.id} onClick={() => setShelf(c.id)}>{c.name}</button>
        ))}
        <button className="chip" aria-pressed={shelf === 'archived'} onClick={() => setShelf('archived')}>{t('archivedShelf')}</button>
      </div>
      <div className="filter-row" role="group" aria-label={t('level')}>
        <button className="chip" aria-pressed={level === 'all'} onClick={() => setLevel('all')}>{t('allLevels')}</button>
        {LEVELS.map((l) => (
          <button key={l} className="chip" aria-pressed={level === l} onClick={() => setLevel(l)}>{l}</button>
        ))}
      </div>

      {books && list.length === 0 ? (
        <p className="empty">{shelf === 'archived' && !query.trim() ? t('emptyArchive') : t('noBooksFound')}</p>
      ) : null}

      {mine.length ? (
        <section className="section" aria-labelledby="mine-h">
          <div className="section-head"><h2 id="mine-h">{t('yourBooks')}</h2></div>
          {mine.map((b) => <BookRow key={b.id} book={b} />)}
        </section>
      ) : !filtering && books ? (
        <section className="section" aria-labelledby="mine-h">
          <div className="section-head"><h2 id="mine-h">{t('yourBooks')}</h2></div>
          <Link to="/import" className="card list-row import-option">
            <Icon name="upload" size={22} />
            <span className="grow">
              <strong>{t('importBook')}</strong>
              <span className="muted">{t('importPrivacy')}</span>
            </span>
          </Link>
        </section>
      ) : null}

      {starter.length ? (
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
      ) : null}
    </main>
  );
}

function BookRow({ book }: { book: Book }) {
  const t = useT();
  return (
    <Link to={`/book/${book.id}`} className="book-row">
      <Cover book={book} size="sm" />
      <div>
        <h3 lang="it">{book.title}</h3>
        {book.author ? <p className="muted" style={{ marginTop: 2 }} lang="it">{book.author}</p> : null}
        <p className="caption" style={{ marginTop: 6 }}>
          <span className="level-pill">{book.level}</span>
          {book.levelEstimated ? ` ${t('estimated')}` : ''} · {book.chapterCount} {t('chapters').toLowerCase()} · {Math.max(1, Math.round(book.wordCount / 120))} {t('minutes')}
        </p>
      </div>
    </Link>
  );
}
