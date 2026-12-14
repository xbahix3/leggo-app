import { useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { dueCards } from '../../core/memory/cards';
import { deleteItem } from '../../core/memory/items';
import { getDictionary } from '../../core/lang/load';
import { Icon } from '../../ui/Icon';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { usePlayer } from '../player/playerStore';
import { parseSentenceId } from '../../core/doc/model';

export function WordsPage() {
  const t = useT();
  const navigate = useNavigate();
  const lang = useSettings((s) => s.uiLang);
  const hasMini = usePlayer((s) => Boolean(s.bookId));
  const items = useLiveQuery(() => db.items.orderBy('createdAt').reverse().filter((i) => !i.deletedAt).toArray(), []);
  const due = useLiveQuery(async () => (await dueCards(new Date(), 500)).length, []);
  const dict = getDictionary();
  const words = (items ?? []).filter((i) => i.type === 'word');
  const sentences = (items ?? []).filter((i) => i.type !== 'word');

  return (
    <main className={`page with-tabs${hasMini ? ' with-mini' : ''}`}>
      <h1 className="page-title">{t('words')}</h1>
      <div className="card review-banner">
        <div>
          <b>{due ?? 0}</b>
          <p className="caption">{due ? t('dueCount') : t('nothingDue')}</p>
        </div>
        <button className="btn btn-primary" disabled={!due} onClick={() => void navigate('/review')}>
          {t('reviewNow')}
        </button>
      </div>

      {items && items.length === 0 ? (
        <div className="empty">
          <Icon name="words" size={36} />
          <p>{t('emptyWords')}</p>
          <button className="btn" onClick={() => void navigate('/library')}>{t('library')}</button>
        </div>
      ) : null}

      {words.length ? (
        <section className="section">
          <div className="section-head"><h2>{t('savedWords')}</h2><span className="caption">{words.length}</span></div>
          <div className="list">
            {words.map((w) => {
              const lemma = w.lemmaId ? dict.lemmas.get(w.lemmaId) : undefined;
              return (
                <div key={w.id} className="list-row word-row">
                  <button className="grow" style={{ textAlign: 'start' }} onClick={() => {
                    const { bookId, chapter } = parseSentenceId(w.sentenceId);
                    void navigate(`/read/${bookId}?c=${chapter}&s=${encodeURIComponent(w.sentenceId)}`);
                  }}>
                    <div className="lemma" lang="it">{w.text}</div>
                    <div className="gloss" lang={lang}>{lemma?.[lang] ?? ''}</div>
                  </button>
                  <button className="icon-btn" aria-label={`${t('delete')} ${w.text}`} onClick={() => void deleteItem(w.id)}>
                    <Icon name="trash" size={20} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {sentences.length ? (
        <section className="section">
          <div className="section-head"><h2>{t('savedSentences')}</h2><span className="caption">{sentences.length}</span></div>
          <div className="list">
            {sentences.map((s) => (
              <div key={s.id} className="list-row">
                <p className="grow it" lang="it">{s.text}</p>
                <button className="icon-btn" aria-label={t('delete')} onClick={() => void deleteItem(s.id)}>
                  <Icon name="trash" size={20} />
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
