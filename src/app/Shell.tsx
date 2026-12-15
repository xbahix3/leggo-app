import { NavLink, Outlet, useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Icon } from '../ui/Icon';
import { Cover } from '../ui/Cover';
import { useT } from './i18n';
import { usePlayer } from '../features/player/playerStore';
import { db } from '../core/store/db';

/** Tabs (Today, Library, Words) with the mini-player slot above them. */
export function Shell() {
  const t = useT();
  const hasMini = usePlayer((s) => Boolean(s.bookId));
  return (
    <>
      <div className={hasMini ? 'shell has-mini' : 'shell'}>
        <Outlet />
      </div>
      <MiniPlayer />
      <nav className="tabbar" aria-label="Leggo">
        <NavLink to="/" end className="tab">
          <Icon name="today" />
          {t('today')}
        </NavLink>
        <NavLink to="/library" className="tab">
          <Icon name="library" />
          {t('library')}
        </NavLink>
        <NavLink to="/words" className="tab">
          <Icon name="words" />
          {t('words')}
        </NavLink>
      </nav>
    </>
  );
}

export function MiniPlayer() {
  const { bookId, sentences, index, playing, toggle } = usePlayer();
  const navigate = useNavigate();
  const t = useT();
  const book = useLiveQuery(() => (bookId ? db.books.get(bookId) : undefined), [bookId]);
  if (!bookId || !book) return null;
  const line = sentences[index]?.text ?? '';
  return (
    <div className="mini" role="region" aria-label={t('listen')}>
      <Cover book={book} size="sm" />
      <button className="mini-text" onClick={() => void navigate(`/listen/${bookId}`)}>
        <div className="t">{book.title}</div>
        <div className="s" lang="it">{line}</div>
      </button>
      <button className="icon-btn" onClick={toggle} aria-label={playing ? t('pause') : t('listen')}>
        <Icon name={playing ? 'pause' : 'play'} filled />
      </button>
    </div>
  );
}
