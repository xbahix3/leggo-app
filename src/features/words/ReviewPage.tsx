import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { Grade } from 'ts-fsrs';
import { db, type CardRow, type Item } from '../../core/store/db';
import { dueCards, gradeCard, GRADES } from '../../core/memory/cards';
import { getDictionary } from '../../core/lang/load';
import { speak } from '../../core/audio/speech';
import { tokenize } from '../../core/doc/segment';
import { analyse } from '../../core/lang/lemmatize';
import { TopBar } from '../../ui/TopBar';
import { Icon } from '../../ui/Icon';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import type { Sentence } from '../../core/doc/model';

interface Due {
  card: CardRow;
  item: Item;
  sentence?: Sentence;
}

/** A short FSRS session with cards made only from your own saved words and sentences. */
export function ReviewPage() {
  const t = useT();
  const navigate = useNavigate();
  const lang = useSettings((s) => s.uiLang);
  const [queue, setQueue] = useState<Due[] | null>(null);
  const [shown, setShown] = useState(false);
  const started = useRef(0);

  useEffect(() => {
    void (async () => {
      const cards = await dueCards(new Date(), 30);
      const out: Due[] = [];
      for (const card of cards) {
        const item = await db.items.get(card.itemId);
        if (!item || item.deletedAt) continue;
        const sentence = await db.sentences.get(item.sentenceId);
        out.push({ card, item, ...(sentence ? { sentence } : {}) });
      }
      setQueue(out);
    })();
  }, []);

  const current = queue?.[0];
  useEffect(() => {
    started.current = Date.now();
    if (current?.card.kind === 'listen' && current.sentence) void speak(current.sentence.text).catch(() => undefined);
  }, [current]);

  const grade = async (g: Grade) => {
    if (!current) return;
    await gradeCard(current.card, g, Date.now() - started.current);
    setShown(false);
    setQueue((q) => (q ? q.slice(1) : q));
  };

  if (!queue) return null;
  const dict = getDictionary();
  const lemma = current?.item.lemmaId ? dict.lemmas.get(current.item.lemmaId) : undefined;

  return (
    <>
      <TopBar fallback="/words" title={t('review')} right={<span className="caption" style={{ paddingInline: 12 }}>{queue.length}</span>} />
      <main className="page" style={{ paddingTop: 8 }}>
        {!current ? (
          <div className="empty">
            <Icon name="check" size={36} />
            <p>{t('reviewDone')}</p>
            <button className="btn" onClick={() => void navigate('/')}>{t('today')}</button>
          </div>
        ) : (
          <>
            <div className="card review-card">
              {current.card.kind === 'meaning' ? (
                <>
                  <p className="front" lang="it">{current.item.text}</p>
                  {current.sentence ? <p className="context" lang="it">{markWord(current.sentence.text, current.item.lemmaId)}</p> : null}
                  {shown ? (
                    <>
                      <p style={{ fontSize: 20 }} lang={lang}>{lemma?.[lang]}</p>
                      <p className="caption" lang={lang === 'en' ? 'ar' : 'en'}>{lemma?.[lang === 'en' ? 'ar' : 'en']}</p>
                    </>
                  ) : null}
                </>
              ) : current.card.kind === 'cloze' ? (
                <>
                  <p className="context" lang="it">{(current.sentence && cloze(current.sentence.text, current.item.lemmaId)) ?? '_____'}</p>
                  <p className="caption" lang={lang}>{lemma?.[lang]}</p>
                  {shown ? <p className="front" lang="it">{current.item.text}</p> : null}
                </>
              ) : (
                <>
                  <button className="btn" onClick={() => current.sentence && void speak(current.sentence.text).catch(() => undefined)}>
                    <Icon name="replay" size={18} /> {t('playSentence')}
                  </button>
                  {shown ? (
                    <>
                      <p className="front" style={{ fontSize: 22 }} lang="it">{current.item.text}</p>
                      <p lang={lang}>{lang === 'ar' ? current.sentence?.ar : current.sentence?.en}</p>
                    </>
                  ) : null}
                </>
              )}
            </div>
            <div style={{ marginTop: 16 }}>
              {shown ? (
                <div className="grades">
                  <button className="btn" onClick={() => void grade(GRADES.again)}>{t('again')}</button>
                  <button className="btn" onClick={() => void grade(GRADES.hard)}>{t('hard')}</button>
                  <button className="btn btn-primary" onClick={() => void grade(GRADES.good)}>{t('good')}</button>
                  <button className="btn" onClick={() => void grade(GRADES.easy)}>{t('easy')}</button>
                </div>
              ) : (
                <button className="btn btn-primary btn-block" onClick={() => setShown(true)}>{t('showAnswer')}</button>
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}

/** Finds the word in the sentence that belongs to the saved lemma, inflected or not. */
function findWord(text: string, lemmaId: string | undefined): [number, number] | null {
  if (!lemmaId) return null;
  const dict = getDictionary();
  const tk = tokenize(text).find((x) => x.isWord && analyse(dict, x.text).candidates.some((c) => c.lemma.id === lemmaId));
  return tk ? [tk.start, tk.end] : null;
}

function markWord(text: string, lemmaId: string | undefined) {
  const r = findWord(text, lemmaId);
  if (!r) return text;
  return (
    <>
      {text.slice(0, r[0])}
      <mark>{text.slice(r[0], r[1])}</mark>
      {text.slice(r[1])}
    </>
  );
}

function cloze(text: string, lemmaId: string | undefined): string | null {
  const r = findWord(text, lemmaId);
  if (!r) return null;
  return `${text.slice(0, r[0])}_____${text.slice(r[1])}`;
}
