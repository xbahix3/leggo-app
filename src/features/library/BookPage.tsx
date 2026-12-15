import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { Cover } from '../../ui/Cover';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { TopBar } from '../../ui/TopBar';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { useToast } from '../../ui/toastStore';
import { parseSentenceId } from '../../core/doc/model';
import { createCollection, deleteBook, setArchived, setInCollection } from '../../core/library/library';
import '../import/import.css';

export function BookPage() {
  const { bookId = '' } = useParams();
  const t = useT();
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const lang = useSettings((s) => s.uiLang);
  const [sheet, setSheet] = useState<'collections' | 'delete' | null>(null);
  const data = useLiveQuery(async () => {
    const book = await db.books.get(bookId);
    const chapters = await db.chapters.where('bookId').equals(bookId).sortBy('idx');
    const pos = await db.positions.get([bookId, 'read']);
    return { book, chapters, pos };
  }, [bookId]);
  if (!data) return null;
  const { book, chapters, pos } = data;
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
          {imported ? (
            <button className="btn btn-small btn-danger" onClick={() => setSheet('delete')}>
              <Icon name="trash" size={18} /> {t('deleteBook')}
            </button>
          ) : null}
        </div>
        <section className="section">
          <div className="section-head"><h2>{t('chapters')}</h2></div>
          <div className="list">
            {chapters.map((c) => (
              <Link key={c.idx} to={`/read/${book.id}?c=${c.idx}`} className="list-row">
                <span className="caption" style={{ width: 22 }}>{c.idx + 1}</span>
                <span className="grow it" lang="it">{c.title}</span>
                {c.idx === currentChapter ? <span className="caption">{t('readingPosition')}</span> : null}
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
