import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../core/store/db';
import { sessionCount } from '../../core/memory/queue';
import { newFromReading, refreshDeck } from '../../core/memory/deck';
import { exportAnki } from '../../core/memory/anki';
import { downloadBytes } from '../../core/store/download';
import { useToast } from '../../ui/toastStore';
import './practise.css';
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
  const toast = useToast((s) => s.show);
  const dict = getDictionary();
  useEffect(() => {
    void refreshDeck(dict);
  }, [dict]);
  const items = useLiveQuery(() => db.items.orderBy('createdAt').reverse().filter((i) => !i.deletedAt).toArray(), []);
  const fresh = useLiveQuery(() => newFromReading(), []);
  const due = useLiveQuery(() => sessionCount(new Date()), []);
  const freshIds = new Set((fresh ?? []).map((i) => i.id));
  const words = (items ?? []).filter((i) => i.type === 'word' && !freshIds.has(i.id));
  const sentences = (items ?? []).filter((i) => i.type !== 'word' && !freshIds.has(i.id));
  const exportForAnki = async () => {
    const { csv } = await exportAnki(dict);
    downloadBytes(new TextEncoder().encode(csv), `leggo-anki-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv');
    toast(t('exportedAnki'));
  };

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

      {items && items.length ? (
        <div className="words-actions">
          <button className="btn" onClick={() => void navigate('/practise')}>
            <Icon name="wave" size={18} /> {t('practise')}
          </button>
          <button className="btn" onClick={() => void exportForAnki()}>
            <Icon name="download" size={18} /> {t('exportAnki')}
          </button>
        </div>
      ) : null}

      <nav className="section" aria-labelledby="learn-h">
        <div className="section-head"><h2 id="learn-h">{t('learnTools')}</h2></div>
        <div className="list learn-links">
          <Link to="/progress" className="list-row">
            <Icon name="chart" size={20} />
            <span className="grow">{t('progress')}</span>
            <span className="chev flip-rtl"><Icon name="forward" size={18} /></span>
          </Link>
          <Link to="/frasario" className="list-row">
            <Icon name="words" size={20} />
            <span className="grow">{t('frasario')}</span>
            <span className="chev flip-rtl"><Icon name="forward" size={18} /></span>
          </Link>
          <Link to="/ponte" className="list-row">
            <Icon name="bridge" size={20} />
            <span className="grow">Ponte</span>
            <span className="chev flip-rtl"><Icon name="forward" size={18} /></span>
          </Link>
        </div>
      </nav>

      {fresh?.length ? (
        <section className="section" aria-labelledby="fresh-h">
          <div className="section-head"><h2 id="fresh-h">{t('newFromReading')}</h2><span className="caption">{fresh.length}</span></div>
          <p className="caption" style={{ marginBottom: 8 }}>{t('newFromReadingHint')}</p>
          <div className="list">
            {fresh.map((w) => {
              const lemma = w.lemmaId ? dict.lemmas.get(w.lemmaId) : undefined;
              const why = w.origin === 'segna' ? t('originMarked') : w.type === 'word' ? t('originAuto') : t('originSlowed');
              return (
                <div key={w.id} className="list-row word-row deck-row">
                  <div className="grow">
                    <div className={w.type === 'word' ? 'lemma' : 'it'} lang="it" dir="ltr">{w.text}</div>
                    {lemma ? <div className="gloss" lang={lang}>{lemma[lang]}</div> : null}
                    <div className="origin">{why}</div>
                  </div>
                  <button className="icon-btn" aria-label={`${t('delete')} ${w.text}`} onClick={() => void deleteItem(w.id)}>
                    <Icon name="trash" size={20} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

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
