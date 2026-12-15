import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { Cover } from '../../ui/Cover';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { TopBar } from '../../ui/TopBar';
import { fill, useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { useToast } from '../../ui/toastStore';
import { parseSentenceId } from '../../core/doc/model';
import { createCollection, deleteBook, setArchived, setInCollection } from '../../core/library/library';
import { bookWeather, weatherBand } from '../../core/memory/chapters';
import { getDictionary } from '../../core/lang/load';
import '../import/import.css';
import './weather.css';

export function BookPage() {
  const { bookId = '' } = useParams();
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const lang = useSettings((s) => s.uiLang);
  const level = useSettings((s) => s.level);
  const [sheet, setSheet] = useState<'collections' | 'delete' | null>(null);
  const weather = useLiveQuery(() => bookWeather(bookId, getDictionary(), level), [bookId, level]);
  const data = useLiveQuery(async () => {
    const book = await db.books.get(bookId);
    const chapters = await db.chapters.where('bookId').equals(bookId).sortBy('idx');
    const pos = await db.positions.get([bookId, 'read']);
    const otherId = book?.easierId ?? book?.versionOf;
    const other = otherId ? await db.books.get(otherId) : undefined;
    return { book, chapters, pos, other };
  }, [bookId]);
  if (!data) return null;
  const { book, chapters, pos, other } = data;
  if (!book) return <main className="page"><TopBar fallback="/library" /><p className="empty">This book is no longer on this device.</p></main>;
  const currentChapter = pos ? parseSentenceId(pos.sentenceId).chapter : -1;
  const imported = book.source !== 'starter';

  const toggleArchive = async () => {
    await setArchived(book.id, !book.archived);
    toast(book.archived ? t('unarchive') : t('archivedToast'));
  };
  const remove = async () => {
    setSheet(null);
    await deleteBook(book.id);
    toast(t('bookDeleted'));
    void navigate('/library', { replace: true });
  };

  return (
    <>
      <TopBar fallback="/library" />
      <main className="page" style={{ paddingTop: 0 }}>
        <div className="book-hero">
          <Cover book={book} size="lg" />
          <h1 lang="it">{book.title}</h1>
          <p className="caption">
            <span className="level-pill">{book.level}</span>
            {book.levelEstimated ? ` ${t('estimated')}` : ''} · {book.wordCount} {t('words_count')}
            {book.author ? <> · <span lang="it">{book.author}</span></> : null}
          </p>
          {book.blurb ? <p className="blurb" lang={lang}>{book.blurb[lang]}</p> : null}
        </div>
        {other ? (
          <div className="version-pick">
            <div className="segmented" role="radiogroup" aria-label={t('storyVersion')}>
              {[book.versionOf ? other : book, book.versionOf ? book : other].map((b) => (
                <button
                  key={b.id}
                  role="radio"
                  aria-checked={b.id === book.id}
                  onClick={() => (b.id === book.id ? undefined : void navigate(`/book/${b.id}`, { replace: true }))}
                >
                  {b.versionOf ? t('easierVersion') : t('originalVersion')} · {b.level}
                </button>
              ))}
            </div>
            <p className="caption">{t(book.versionOf ? 'easierVersionNote' : 'originalVersionNote')}</p>
          </div>
        ) : null}
        <div className="book-actions">
          <button className="btn btn-primary" onClick={() => void navigate(`/read/${book.id}`)}>
            <Icon name="text" size={18} /> {pos ? t('continueReading') : t('startReading')}
          </button>
          <button className="btn" onClick={() => void navigate(`/listen/${book.id}`)}>
            <Icon name="speaker" size={18} /> {t('listen')}
          </button>
        </div>
        <div className="book-tools">
          <button className="btn btn-small" onClick={() => setSheet('collections')}>
            <Icon name="library" size={18} /> {t('collections')}
          </button>
          <button className="btn btn-small" onClick={() => void toggleArchive()}>
            <Icon name="download" size={18} /> {book.archived ? t('unarchive') : t('archive')}
          </button>
          <button className="btn btn-small" onClick={() => void navigate(`/session/${book.id}?c=${Math.max(0, currentChapter)}`)}>
            <Icon name="replay" size={18} /> {t('alr')}
          </button>
          {imported ? (
            <button className="btn btn-small btn-danger" onClick={() => setSheet('delete')}>
              <Icon name="trash" size={18} /> {t('deleteBook')}
            </button>
          ) : null}
        </div>
        {weather && weather.length > 1 ? (
          <section className="section weather" aria-labelledby="weather-h">
            <div className="section-head"><h2 id="weather-h">{t('weatherTitle')}</h2></div>
            <div className="weather-strip" role="list">
              {weather.map((w) => (
                <Link
                  key={w.chapter}
                  role="listitem"
                  to={`/read/${book.id}?c=${w.chapter}`}
                  className={`wx band-${weatherBand(w.ratio)}${w.chapter === currentChapter ? ' here' : ''}`}
                  aria-label={fill(t('chapterFamiliar'), { n: w.chapter + 1, p: Math.round(w.ratio * 100) })}
                  title={fill(t('chapterFamiliar'), { n: w.chapter + 1, p: Math.round(w.ratio * 100) })}
                />
              ))}
            </div>
            <div className="weather-legend caption" aria-hidden="true">
              <span><i className="wx band-0" /> {t('weatherEasy')}</span>
              <span>{t('weatherHard')} <i className="wx band-4" /></span>
            </div>
            <p className="caption" style={{ marginTop: 6 }}>{t('weatherNote')}</p>
          </section>
        ) : null}
        <section className="section">
          <div className="section-head"><h2>{t('chapters')}</h2></div>
          <div className="list">
            {chapters.map((c) => (
              <Link key={c.idx} to={`/read/${book.id}?c=${c.idx}`} className="list-row">
                <span className="caption" style={{ width: 22 }}>{c.idx + 1}</span>
                <span className="grow it" lang="it">{c.title}</span>
                {c.idx === currentChapter ? <span className="caption">{t('readingPosition')}</span> : null}
                {weather?.[c.idx] ? <span className={`wx wx-dot band-${weatherBand(weather[c.idx]!.ratio)}`} aria-label={`${Math.round(weather[c.idx]!.ratio * 100)}%`} /> : null}
                <span className="chev flip-rtl"><Icon name="forward" size={18} /></span>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <Sheet open={sheet === 'collections'} onClose={() => setSheet(null)} label={t('collections')}>
        <CollectionsPicker bookId={book.id} inIds={book.collectionIds ?? []} />
      </Sheet>
      <Sheet open={sheet === 'delete'} onClose={() => setSheet(null)} label={t('deleteBook')}>
        <h2>{t('deleteBook')}</h2>
        <p style={{ margin: '8px 0 16px' }}>{t('deleteBookConfirm').replace('{title}', book.title)}</p>
        <div className="row-actions">
          <button className="btn" onClick={() => setSheet(null)}>{t('cancel')}</button>
          <button className="btn btn-primary" onClick={() => void remove()}>{t('delete')}</button>
        </div>
      </Sheet>
    </>
  );
}

function CollectionsPicker({ bookId, inIds }: { bookId: string; inIds: string[] }) {
  const t = useT();
  const [name, setName] = useState('');
  const collections = useLiveQuery(() => db.collections.orderBy('name').toArray(), []);
  const add = async () => {
    const n = name.trim();
    if (!n) return;
    const c = await createCollection(n);
    await setInCollection(bookId, c.id, true);
    setName('');
  };
  return (
    <>
      <h2>{t('collections')}</h2>
      <div role="group" aria-label={t('collections')} style={{ marginTop: 8 }}>
        {(collections ?? []).map((c) => {
          const on = inIds.includes(c.id);
          return (
            <button key={c.id} className="check-row" role="checkbox" aria-checked={on} onClick={() => void setInCollection(bookId, c.id, !on)}>
              <span className="check-box" aria-hidden="true">{on ? <Icon name="check" size={16} /> : null}</span>
              <span className="grow">{c.name}</span>
            </button>
          );
        })}
      </div>
      <form
        className="new-collection"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('collectionName')} aria-label={t('collectionName')} maxLength={40} />
        <button className="btn btn-small" type="submit" disabled={!name.trim()}>{t('add')}</button>
      </form>
    </>
  );
}
