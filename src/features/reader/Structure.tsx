import { useMemo } from 'react';
import type { Sentence } from '../../core/doc/model';
import { tokenize } from '../../core/doc/segment';
import { getDictionary } from '../../core/lang/load';
import { analyse } from '../../core/lang/lemmatize';
import { POS_LABEL } from '../../core/lang/dictionary';
import { formLabel } from '../../core/lang/formLabel';
import type { UiLang } from '../../app/settings';

/**
 * Word-by-word structure of a sentence: each word with its dictionary form, part of speech,
 * grammar and meaning. Everything comes from the on-device dictionary; the most likely reading
 * is shown first and other readings are counted.
 */
export function Structure({ sentence, lang }: { sentence: Sentence; lang: UiLang }) {
  const rows = useMemo(() => {
    const dict = getDictionary();
    return tokenize(sentence.text)
      .filter((tk) => tk.isWord)
      .map((tk) => {
        const a = analyse(dict, tk.text);
        const first = a.candidates[0];
        const others = new Set(a.candidates.map((c) => c.lemma.id));
        return { word: tk.text, parts: a.parts, first, more: Math.max(0, others.size - 1) };
      });
  }, [sentence.text]);
  const other: UiLang = lang === 'en' ? 'ar' : 'en';

  return (
    <ol className="structure">
      {rows.map((r, i) => (
        <li key={i}>
          <span className="st-word" lang="it" dir="ltr">
            {r.word}
            {r.parts.length > 1 ? <span className="caption"> = {r.parts.join(' + ')}</span> : null}
          </span>
          {r.first ? (
            <span className="st-info">
              <span className="caption">
                <b lang="it" dir="ltr">{r.first.lemma.lemma}</b> · {POS_LABEL[r.first.lemma.pos][lang]}
                {r.first.tag !== 'base form' && r.first.tag !== 'listed form' ? ` · ${formLabel(r.first.tag, lang)}` : ''}
                {r.more ? ` · +${r.more}` : ''}
              </span>
              <span lang={r.first.lemma[lang] ? lang : other} dir={r.first.lemma[lang] || other === 'en' ? undefined : 'ltr'}>
                {r.first.lemma[lang] || r.first.lemma[other]}
              </span>
            </span>
          ) : (
            <span className="st-info caption">—</span>
          )}
        </li>
      ))}
    </ol>
  );
}
