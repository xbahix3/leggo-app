import { useMemo, useState } from 'react';
import type { Sentence } from '../../core/doc/model';
import { getDictionary } from '../../core/lang/load';
import { usePack } from '../../core/lang/pack';
import { grammarOf } from '../../core/grammar';
import { SourceChip } from '../../ui/Sheet';
import { useT } from '../../app/i18n';
import type { UiLang } from '../../app/settings';

const FIRST = 3;

/**
 * The grammar points of a sentence, explained in the interface language. Found on the device by
 * Leggo's own rules over the dictionary, so a point can be missed; each shows the words it covers.
 */
export function GrammarNotes({ sentence, lang }: { sentence: Sentence; lang: UiLang }) {
  const t = useT();
  const packStatus = usePack((s) => s.status);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- read again once the dictionary pack has been added
  const hits = useMemo(() => grammarOf(getDictionary(), sentence.text), [sentence.text, packStatus]);
  const [all, setAll] = useState(false);
  if (!hits.length) return null;
  const shown = all ? hits : hits.slice(0, FIRST);
  return (
    <div className="grammar" aria-label={t('grammar')}>
      <div className="lk-label">
        <span className="eyebrow">{t('grammar')}</span>
        <SourceChip kind="rule" label={t('grammarSource')} />
      </div>
      <ul>
        {shown.map((h) => (
          <li key={`${h.pattern.id}:${h.starts.join(',')}`}>
            <div className="g-head">
              <b lang={lang}>{h.pattern[lang][0]}</b>
              <span className="g-it caption" lang="it" dir="ltr">{h.pattern.it} · {h.pattern.level}</span>
            </div>
            <p className="g-words" lang="it" dir="ltr">{h.words.join(' ')}</p>
            <p className="g-body" lang={lang}>{h.pattern[lang][1]}</p>
          </li>
        ))}
      </ul>
      {hits.length > FIRST ? (
        <button className="btn btn-small" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? t('grammarFewer') : t('grammarMore').replace('{n}', String(hits.length - FIRST))}
        </button>
      ) : null}
    </div>
  );
}
