import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet, SourceChip } from '../../ui/Sheet';
import { Icon } from '../../ui/Icon';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { db, type Highlight } from '../../core/store/db';
import type { Sentence, Token } from '../../core/doc/model';
import { getDictionary } from '../../core/lang/load';
import { analyse } from '../../core/lang/lemmatize';
import { POS_LABEL, type Lemma } from '../../core/lang/dictionary';
import { formLabel } from '../../core/lang/formLabel';
import { usePack } from '../../core/lang/pack';
import { speak, hasSystemVoice } from '../../core/audio/speech';
import { saveSentence, saveWord } from '../../core/memory/items';
import { recordEncounter } from '../../core/memory/encounters';
import { saveNote, setHighlight, toggleBookmark } from '../../core/memory/annotations';
import { useToast } from '../../ui/toastStore';
import { ponteFor } from '../../core/lang/ponte';
import { PonteNoteView } from '../learn/PonteNote';
import { correctSentence } from '../../core/library/library';
import { Structure } from './Structure';
import { GrammarNotes } from './GrammarNotes';
import { MachineTranslation } from './MachineTranslation';

const COLOURS: Highlight['colour'][] = ['yellow', 'green', 'blue', 'pink'];

/**
 * The word sheet and sentence sheet in one. With a token it opens on the word; without one it
 * opens on the sentence. Everything shown here comes from on-device data, with a source label.
 */
export function LookupSheet({ sentence, token, onClose }: { sentence: Sentence | null; token: Token | null; onClose: () => void }) {
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const other = lang === 'en' ? 'ar' : 'en';
  const toast = useToast((s) => s.show);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [showStructure, setShowStructure] = useState(false);

  const packStatus = usePack((s) => s.status);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run once the dictionary pack has been added
  const analysis = useMemo(() => (token ? analyse(getDictionary(), token.text) : null), [token, packStatus]);
  const senses = useMemo(() => {
    const out: { lemma: Lemma; tags: string[] }[] = [];
    for (const c of analysis?.candidates ?? []) {
      const found = out.find((o) => o.lemma.id === c.lemma.id);
      if (found) {
        if (!found.tags.includes(c.tag)) found.tags.push(c.tag);
      } else out.push({ lemma: c.lemma, tags: [c.tag] });
    }
    return out;
  }, [analysis]);

  const sid = sentence?.id ?? '';
  const extra = useLiveQuery(async () => {
    if (!sid) return null;
    const [note, leggoNote, highlight, bookmark, savedSentence, savedLemmas, book] = await Promise.all([
      db.notes.where('sentenceId').equals(sid).first(),
      db.leggoNotes.get(sid),
      db.highlights.where('sentenceId').equals(sid).first(),
      db.bookmarks.where('sentenceId').equals(sid).first(),
      db.items.where('sentenceId').equals(sid).filter((i) => i.type === 'sentence' && !i.deletedAt).first(),
      db.items.filter((i) => i.type === 'word' && !i.deletedAt).toArray(),
      db.books.get(sentence?.bookId ?? '')
    ]);
    return { note, leggoNote, highlight, bookmark, savedSentence, saved: new Set(savedLemmas.map((i) => i.lemmaId)), imported: book?.source === 'import' };
  }, [sid]);

  useEffect(() => {
    if (!sentence || !token) return;
    const first = senses[0];
    void recordEncounter({ sentenceId: sentence.id, bookId: sentence.bookId, kind: 'lookup', mode: 'read', ...(first ? { lemmaId: first.lemma.id } : {}) });
  }, [sentence, token, senses]);

  if (!sentence) return null;
  const voice = hasSystemVoice();
  const translation = lang === 'ar' ? sentence.ar : sentence.en;

  const marked = token ? (
    <>
      {sentence.text.slice(0, token.start)}
      <mark>{sentence.text.slice(token.start, token.end)}</mark>
      {sentence.text.slice(token.end)}
    </>
  ) : (
    sentence.text
  );

  return (
    <Sheet open onClose={onClose} label={token ? token.text : t('inContext')}>
      {token && analysis ? (
        <section aria-label={token.text}>
          <div className="lk-head">
            <h2 className="lk-word" lang="it">{token.text}</h2>
            {voice ? (
              <button className="icon-btn" aria-label={t('playSentence')} onClick={() => void speak(analysis.key, { rate: 0.9 }).catch(() => toast(t('noVoice')))}>
                <Icon name="speaker" />
              </button>
            ) : null}
          </div>
          {analysis.parts.length > 1 ? <p className="lk-parts" lang="it">= {analysis.parts.join(' + ')}</p> : null}

          {senses.length === 0 ? (
            <p className="muted" style={{ padding: '12px 0' }}>{t('notInDictionary')}</p>
          ) : (
            senses.slice(0, 3).map(({ lemma, tags }) => {
              const saved = extra?.saved.has(lemma.id) ?? false;
              return (
                <div className="lk-sense" key={lemma.id}>
                  <div className="lk-lemma">
                    <b lang="it">{lemma.lemma}</b>
                    <span className="caption">
                      {POS_LABEL[lemma.pos][lang]}
                      {lemma.gender ? ` · ${lemma.gender === 'm' ? (lang === 'ar' ? 'مذكّر' : 'masculine') : lang === 'ar' ? 'مؤنّث' : 'feminine'}` : ''}
                    </span>
                    <SourceChip kind="dictionary" label={lemma.source === 'wiktionary' ? 'Wiktionary' : t('source_dictionary')} />
                  </div>
                  {lemma[lang] ? (
                    <>
                      <p className="lk-gloss" lang={lang}>{lemma[lang]}</p>
                      {lemma[other] ? <p className="lk-other" lang={other}>{lemma[other]}</p> : null}
                    </>
                  ) : (
                    <>
                      <p className="lk-gloss" lang={other} dir="ltr">{lemma[other]}</p>
                      <p className="caption">{t('noArabicYet')}</p>
                    </>
                  )}
                  <p className="caption" style={{ marginTop: 4 }}>{tags.map((tg) => formLabel(tg, lang)).join(' · ')}</p>
                  {ponteFor(lemma).map((n, i) => <PonteNoteView key={i} note={n} />)}
                  <div className="lk-actions">
                    <button
                      className={saved ? 'btn btn-small' : 'btn btn-small btn-primary'}
                      disabled={saved}
                      onClick={() => void saveWord(lemma.id, lemma.lemma, sentence.id).then(() => toast(`${lemma.lemma}: ${t('saved')}`))}
                    >
                      <Icon name={saved ? 'check' : 'plus'} size={18} /> {saved ? t('saved') : t('save')}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      ) : null}

      <section className={token ? 'lk-sentence' : ''} aria-label={t('inContext')}>
        <div className="lk-label">
          <span className="eyebrow">{t('inContext')}</span>
        </div>
        <p className="it" lang="it" dir="ltr">{marked}</p>
        {translation ? (
          <div className="lk-tr">
            <p lang={lang}>{translation}</p>
            <div style={{ marginTop: 6 }}><SourceChip kind="checked" label={t('translation')} /></div>
          </div>
        ) : (
          <MachineTranslation key={sentence.id} text={sentence.text} />
        )}
        <button className="btn btn-small" style={{ marginTop: 10 }} aria-expanded={showStructure} onClick={() => setShowStructure((v) => !v)}>
          {t('structure')}
        </button>
        {showStructure ? <Structure sentence={sentence} lang={lang} /> : null}
        <GrammarNotes sentence={sentence} lang={lang} />
        {extra?.leggoNote ? (
          <div className="lk-note">
            <div className="lk-label"><Icon name="lightbulb" size={16} /><SourceChip kind="leggo" label={t('source_leggo')} /></div>
            <p lang={lang}>{extra.leggoNote[lang]}</p>
          </div>
        ) : null}

        <div className="lk-actions">
          {voice ? (
            <>
              <button className="btn btn-small" onClick={() => void speak(sentence.text).catch(() => toast(t('noVoice')))}>
                <Icon name="play" size={16} filled /> {t('playSentence')}
              </button>
              <button className="btn btn-small" onClick={() => void speak(sentence.text, { rate: 0.7 }).catch(() => toast(t('noVoice')))}>
                {t('slower')}
              </button>
            </>
          ) : null}
          <button
            className="btn btn-small"
            disabled={Boolean(extra?.savedSentence)}
            onClick={() => void saveSentence(sentence).then(() => toast(t('savedSentence')))}
          >
            <Icon name={extra?.savedSentence ? 'check' : 'plus'} size={16} /> {extra?.savedSentence ? t('saved') : t('saveSentence')}
          </button>
          <button className="btn btn-small" aria-pressed={Boolean(extra?.bookmark)} onClick={() => void toggleBookmark(sentence.bookId, sentence.id)}>
            <Icon name="bookmark" size={16} filled={Boolean(extra?.bookmark)} /> {t('bookmark')}
          </button>
        </div>

        <div className="lk-label" style={{ marginTop: 10 }}>
          <span className="caption">{t('highlight')}</span>
        </div>
        <div className="colours" role="group" aria-label={t('highlight')}>
          {COLOURS.map((c) => (
            <button
              key={c}
              className={`colour ${c}`}
              aria-label={c}
              aria-pressed={extra?.highlight?.colour === c}
              onClick={() => void setHighlight(sentence.bookId, sentence.id, extra?.highlight?.colour === c ? null : c)}
            />
          ))}
        </div>

        <div style={{ marginTop: 14 }}>
          {editingNote ? (
            <>
              <label className="caption" htmlFor="note-input">{t('note')}</label>
              <textarea id="note-input" className="note-input" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} autoFocus />
              <div className="lk-actions">
                <button className="btn btn-small btn-primary" onClick={() => void saveNote(sentence.bookId, sentence.id, noteDraft).then(() => setEditingNote(false))}>
                  {t('save')}
                </button>
              </div>
            </>
          ) : extra?.note ? (
            <button className="lk-note" style={{ width: '100%', textAlign: 'start' }} onClick={() => {
                setNoteDraft(extra.note?.text ?? '');
                setEditingNote(true);
              }}>
              <div className="lk-label"><Icon name="note" size={16} /><span className="caption">{t('note')}</span></div>
              <p>{extra.note.text}</p>
            </button>
          ) : (
            <button className="btn btn-small" onClick={() => {
              setNoteDraft('');
              setEditingNote(true);
            }}>
              <Icon name="note" size={16} /> {t('addNote')}
            </button>
          )}
        </div>
        {extra?.imported ? <CorrectText key={sentence.id} sentence={sentence} /> : null}
      </section>
    </Sheet>
  );
}

/** For imported books: fix a recognition or typing mistake in place, with the original photos to compare. */
function CorrectText({ sentence }: { sentence: Sentence }) {
  const t = useT();
  const toast = useToast((s) => s.show);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(sentence.text);
  const [showPages, setShowPages] = useState(false);
  const pages = useLiveQuery(async () => (await db.sourceFiles.get(sentence.bookId))?.pages ?? [], [sentence.bookId]);
  const urls = useMemo(() => (showPages ? (pages ?? []).map((b) => URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))) : []), [pages, showPages]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  if (!editing) {
    return (
      <div className="lk-actions" style={{ marginTop: 12 }}>
        <button className="btn btn-small" onClick={() => setEditing(true)}>
          <Icon name="text" size={16} /> {t('correctText')}
        </button>
      </div>
    );
  }
  return (
    <div style={{ marginTop: 12 }}>
      <label className="caption" htmlFor="correct-input">{t('correctHint')}</label>
      <textarea id="correct-input" className="note-input" lang="it" dir="ltr" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <div className="lk-actions">
        <button
          className="btn btn-small btn-primary"
          disabled={!draft.trim() || draft.trim() === sentence.text}
          onClick={() => void correctSentence(sentence.id, draft).then(() => {
            setEditing(false);
            toast(t('corrected'));
          })}
        >
          {t('save')}
        </button>
        <button className="btn btn-small" onClick={() => setEditing(false)}>{t('cancel')}</button>
        {pages?.length ? (
          <button className="btn btn-small" aria-expanded={showPages} onClick={() => setShowPages((v) => !v)}>{t('showOriginal')}</button>
        ) : null}
      </div>
      {showPages ? (
        <div className="original-pages">
          {urls.map((u, i) => <img key={u} src={u} alt={t('photoN').replace('{n}', String(i + 1))} />)}
        </div>
      ) : null}
    </div>
  );
}
