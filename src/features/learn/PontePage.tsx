import { useState } from 'react';
import { listedPonte, type PonteKind } from '../../core/lang/ponte';
import { getDictionary } from '../../core/lang/load';
import { TopBar } from '../../ui/TopBar';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { PonteBadge } from './PonteNote';
import './learn.css';

/** Ponte (F-DF-03): words from Arabic and English false friends, from Leggo's list. */
export function PontePage() {
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const [kind, setKind] = useState<PonteKind>(lang === 'ar' ? 'arabic' : 'false');
  const dict = getDictionary();
  const rows = listedPonte().flatMap(({ lemma, notes }) => notes.filter((n) => n.kind === kind).map((n) => ({ lemma, note: n })));

  return (
    <>
      <TopBar fallback="/words" title="Ponte" />
      <main className="page">
        <p className="caption">{t('ponteListIntro')}</p>
        <div className="segmented" role="group" aria-label="Ponte" style={{ marginTop: 12 }}>
          {(['arabic', 'false'] as const).map((k) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {t(`ponte_${k}`)}
            </button>
          ))}
        </div>
        <div className="list" style={{ marginTop: 12 }}>
          {rows.map(({ lemma, note }) => (
            <div key={lemma + note.kind} className="list-row ponte-row">
              <div className="grow">
                <div className="lemma" lang="it">
                  {lemma} {dict.lemmas.get(lemma) ? <span className="caption" lang={lang}>· {dict.lemmas.get(lemma)?.[lang] || dict.lemmas.get(lemma)?.en}</span> : null}
                </div>
                <p lang={lang} className="muted">
                  {!note.sure ? <em>{t('possibly')}: </em> : null}
                  {lang === 'ar' && note.ar ? note.ar : note.en}
                </p>
              </div>
              <PonteBadge kind={note.kind} />
            </div>
          ))}
        </div>
        <p className="caption" style={{ marginTop: 12 }}>{t('ponteSourceList')}</p>
      </main>
    </>
  );
}
