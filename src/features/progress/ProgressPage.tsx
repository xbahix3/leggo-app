import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { progress } from '../../core/memory/insights';
import { getDictionary } from '../../core/lang/load';
import { TopBar } from '../../ui/TopBar';
import { fill, useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import './progress.css';

/** Honest insights (F-TD-02): counts of what happened on this phone, and nothing invented. */
export function ProgressPage() {
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const p = useLiveQuery(() => progress(), []);
  const dict = getDictionary();
  if (!p) return null;

  const maxWeek = Math.max(1, ...p.weeks.map((w) => w.read + w.listen));
  const maxKnown = Math.max(1, ...p.knownByWeek.map((w) => w.count));
  const weekLabel = (iso: string) => new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar' : 'en-GB', { day: 'numeric', month: 'short' });
  const word = (id: string) => dict.lemmas.get(id);

  return (
    <>
      <TopBar fallback="/words" title={t('progress')} />
      <main className="page progress-page">
        <p className="caption">{t('progressNote')}</p>

        <section className="section" aria-labelledby="pw-h">
          <div className="section-head"><h2 id="pw-h">{t('yourWeek')}</h2></div>
          <div className="stats">
            <div className="stat"><b>{p.week.readMinutes}</b><span>{t('readMinutes')}</span></div>
            <div className="stat"><b>{p.week.listenMinutes}</b><span>{t('listenMinutes')}</span></div>
            <div className="stat"><b>{p.week.sentencesRead}</b><span>{t('sentencesRead')}</span></div>
          </div>
        </section>

        <section className="section card" aria-labelledby="p8-h">
          <h2 id="p8-h" style={{ fontSize: 16 }}>{t('last8Weeks')}</h2>
          <p className="caption">{t('minutesPerWeek')}</p>
          <div className="bars" role="table" aria-label={t('minutesPerWeek')}>
            {p.weeks.map((w) => (
              <div className="bar-col" role="row" key={w.start}>
                <div className="bar-stack" aria-hidden="true">
                  <span className="bar bar-read" style={{ height: `${(w.read / maxWeek) * 100}%` }} />
                  <span className="bar bar-listen" style={{ height: `${(w.listen / maxWeek) * 100}%` }} />
                </div>
                <span className="caption bar-label" role="cell">{weekLabel(w.start)}</span>
                <span className="sr-only" role="cell">{t('reading')} {Math.round(w.read)}, {t('listening')} {Math.round(w.listen)}</span>
              </div>
            ))}
          </div>
          <p className="legend caption">
            <span className="key key-read" aria-hidden="true" /> {t('reading')}
            <span className="key key-listen" aria-hidden="true" /> {t('listening')}
          </p>
        </section>

        <section className="section card" aria-labelledby="pk-h">
          <h2 id="pk-h" style={{ fontSize: 16 }}>{t('words')}</h2>
          <div className="stats" style={{ marginTop: 8 }}>
            <div className="stat"><b>{p.wordsKnown}</b><span>{t('wordsKnown')}</span></div>
            <div className="stat"><b>{p.wordsLearning}</b><span>{t('wordsLearning')}</span></div>
            <div className="stat"><b>{p.chaptersFinished}</b><span>{t('chaptersFinished')}</span></div>
          </div>
          <p className="caption" style={{ marginTop: 12 }}>{t('newKnownPerWeek')}</p>
          <div className="bars bars-small" role="table" aria-label={t('newKnownPerWeek')}>
            {p.knownByWeek.map((w) => (
              <div className="bar-col" role="row" key={w.start}>
                <div className="bar-stack" aria-hidden="true">
                  <span className="bar bar-known" style={{ height: `${(w.count / maxKnown) * 100}%` }} />
                </div>
                <span className="caption bar-label" role="cell">{w.count}</span>
              </div>
            ))}
          </div>
          <p style={{ marginTop: 12 }}>
            {p.recall ? fill(t('recallLine'), { p: Math.round(p.recall.share * 100), n: p.recall.answers }) : t('recallNone')}
          </p>
        </section>

        <section className="section" aria-labelledby="pc-h">
          <div className="section-head"><h2 id="pc-h">{t('conqueredTitle')}</h2></div>
          {p.conquered.length ? (
            <div className="card list">
              {p.conquered.map((w) => (
                <div className="list-row" key={w.lemmaId}>
                  <b className="grow" lang="it">{word(w.lemmaId)?.lemma ?? w.lemmaId}</b>
                  <span className="muted" lang={lang}>{word(w.lemmaId)?.[lang] || word(w.lemmaId)?.en}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">{t('nothingYet')}</p>
          )}
        </section>

        {p.struggling.length ? (
          <section className="section" aria-labelledby="ps-h">
            <div className="section-head"><h2 id="ps-h">{t('keepLookingUp')}</h2></div>
            <div className="card list">
              {p.struggling.map((w) => (
                <div className="list-row" key={w.lemmaId}>
                  <b className="grow" lang="it">{word(w.lemmaId)?.lemma ?? w.lemmaId}</b>
                  <span className="muted" lang={lang}>{word(w.lemmaId)?.[lang] || word(w.lemmaId)?.en}</span>
                  <span className="caption">{fill(t('lookupsTimes'), { n: w.lookups })}</span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {p.booksFinished.length ? (
          <section className="section" aria-labelledby="pb-h">
            <div className="section-head"><h2 id="pb-h">{t('booksFinished')}</h2></div>
            <div className="card list">
              {p.booksFinished.map((b) => (
                <Link className="list-row" key={b.id} to={`/book/${b.id}`} lang="it">{b.title}</Link>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </>
  );
}
