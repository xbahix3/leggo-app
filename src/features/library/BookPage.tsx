import { Link, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { Cover } from '../../ui/Cover';
import { Icon } from '../../ui/Icon';
import { TopBar } from '../../ui/TopBar';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { parseSentenceId } from '../../core/doc/model';

export function BookPage() {
  const { bookId = '' } = useParams();
  const t = useT();
  const navigate = useNavigate();
  const lang = useSettings((s) => s.uiLang);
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

  return (
    <>
      <TopBar fallback="/library" />
      <main className="page" style={{ paddingTop: 0 }}>
        <div className="book-hero">
          <Cover book={book} size="lg" />
          <h1 lang="it">{book.title}</h1>
          <p className="caption"><span className="level-pill">{book.level}</span> · {book.wordCount} {t('words_count')} · {book.author}</p>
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
    </>
  );
}
