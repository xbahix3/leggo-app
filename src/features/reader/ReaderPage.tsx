import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, nowIso } from '../../core/store/db';
import type { Sentence, Token } from '../../core/doc/model';
import { parseSentenceId } from '../../core/doc/model';
import { tokenize } from '../../core/doc/segment';
import { getDictionary } from '../../core/lang/load';
import { analyse } from '../../core/lang/lemmatize';
import { recordEncounter } from '../../core/memory/encounters';
import { TopBar } from '../../ui/TopBar';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { Toggle } from '../../ui/Toggle';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { LookupSheet } from './LookupSheet';
import { SearchSheet } from './SearchSheet';
import './reader.css';

interface Selection {
  sentence: Sentence;
  token: Token | null;
}

export function ReaderPage() {
  const { bookId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const t = useT();
  const lang = useSettings((s) => s.uiLang);
  const showTr = useSettings((s) => s.showTranslationsByDefault);
  const setSetting = useSettings((s) => s.set);
  const readerSize = useSettings((s) => s.readerSize);
  const readerLeading = useSettings((s) => s.readerLeading);

  const saved = useLiveQuery(() => db.positions.get([bookId, 'read']), [bookId]);
  const paramChapter = params.get('c');
  const paramSentence = params.get('s');
  const chapterIdx = paramChapter !== null ? Number(paramChapter) : saved ? parseSentenceId(saved.sentenceId).chapter : saved === undefined ? 0 : 0;

  const data = useLiveQuery(async () => {
    const [book, chapter, sentences, chapterCount] = await Promise.all([
      db.books.get(bookId),
      db.chapters.get([bookId, chapterIdx]),
      db.sentences.where('[bookId+chapter]').equals([bookId, chapterIdx]).toArray(),
      db.chapters.where('bookId').equals(bookId).count()
    ]);
    return { book, chapter, sentences: new Map(sentences.map((s) => [s.id, s])), chapterCount };
  }, [bookId, chapterIdx]);

  const marks = useLiveQuery(async () => {
    const [hl, bm, notes, words] = await Promise.all([
      db.highlights.where('bookId').equals(bookId).toArray(),
      db.bookmarks.where('bookId').equals(bookId).toArray(),
      db.notes.where('bookId').equals(bookId).toArray(),
      db.items.filter((i) => i.type === 'word' && !i.deletedAt).toArray()
    ]);
    return {
      hl: new Map(hl.map((h) => [h.sentenceId, h.colour])),
      bm: new Set(bm.map((b) => b.sentenceId)),
      notes: new Set(notes.map((n) => n.sentenceId)),
      savedLemmas: new Set(words.map((w) => w.lemmaId))
    };
  }, [bookId]);

  const firstVisit = useLiveQuery(async () => (await db.encounters.where('kind').equals('lookup').count()) === 0, []);
  const [sel, setSel] = useState<Selection | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const articleRef = useRef<HTMLElement>(null);
  const seen = useRef(new Set<string>());
  const restored = useRef('');

  // Restore the position once per chapter.
  useEffect(() => {
    if (!data?.chapter || saved === undefined) return;
    const key = `${bookId}:${chapterIdx}`;
    if (restored.current === key) return;
    restored.current = key;
    const target = paramSentence ?? (saved && parseSentenceId(saved.sentenceId).chapter === chapterIdx ? saved.sentenceId : null);
    requestAnimationFrame(() => {
      const el = target ? document.querySelector<HTMLElement>(`[data-sid="${CSS.escape(target)}"]`) : null;
      if (el) {
        el.scrollIntoView({ block: 'center' });
        if (paramSentence) {
          el.classList.add('active');
          setTimeout(() => el.classList.remove('active'), 1600);
        }
      } else window.scrollTo(0, 0);
    });
  }, [data?.chapter, saved, bookId, chapterIdx, paramSentence]);

  // Track the reading position and the sentences you have seen.
  useEffect(() => {
    const root = articleRef.current;
    if (!root || !data?.chapter) return;
    let pending: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const id = (e.target as HTMLElement).dataset.sid;
          if (!id) continue;
          if (!seen.current.has(id)) {
            seen.current.add(id);
            void recordEncounter({ sentenceId: id, bookId, kind: 'seen', mode: 'read' });
          }
        }
        const visible = [...root.querySelectorAll<HTMLElement>('[data-sid]')].find((el) => el.getBoundingClientRect().bottom > 70);
        pending = visible?.dataset.sid ?? null;
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (pending) void db.positions.put({ bookId, mode: 'read', sentenceId: pending, at: nowIso() });
        }, 400);
      },
      { rootMargin: '-60px 0px -30% 0px' }
    );
    root.querySelectorAll('[data-sid]').forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      clearTimeout(timer);
    };
  }, [data?.chapter, bookId]);

  const onTap = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      const sentEl = target.closest<HTMLElement>('[data-sid]');
      if (!sentEl || !data) return;
      const sentence = data.sentences.get(sentEl.dataset.sid ?? '');
      if (!sentence) return;
      const wEl = target.closest<HTMLElement>('[data-w]');
      const token = wEl ? (tokenize(sentence.text)[Number(wEl.dataset.w)] ?? null) : null;
      setSel({ sentence, token });
    },
    [data]
  );

  const onKey = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const sentEl = (e.target as HTMLElement).closest<HTMLElement>('[data-sid]');
      const sentence = sentEl ? data?.sentences.get(sentEl.dataset.sid ?? '') : undefined;
      if (sentence) {
        e.preventDefault();
        setSel({ sentence, token: null });
      }
    },
    [data]
  );

  // Keep the tapped line visible above the sheet.
  useEffect(() => {
    if (!sel) return;
    const el = document.querySelector<HTMLElement>(`[data-sid="${CSS.escape(sel.sentence.id)}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const sheetTop = window.innerHeight * 0.38;
    if (r.bottom > sheetTop) window.scrollBy({ top: r.bottom - sheetTop + 24, behavior: 'smooth' });
  }, [sel]);

  const dict = useMemo(() => getDictionary(), []);

  if (!data) return null;
  const { book, chapter, sentences, chapterCount } = data;
  if (!book || !chapter) {
    return (
      <main className="page">
        <TopBar fallback="/library" />
        <p className="empty">This chapter isn’t on this device.</p>
      </main>
    );
  }
  const goChapter = (c: number) => {
    restored.current = '';
    void navigate(`/read/${bookId}?c=${c}`, { replace: true });
    window.scrollTo(0, 0);
  };

  return (
    <>
      <TopBar
        fallback={`/book/${bookId}`}
        title={<span lang="it">{book.title}</span>}
        right={
          <>
            <button className="icon-btn" aria-label={t('searchInBook')} onClick={() => setSearchOpen(true)}>
              <Icon name="search" />
            </button>
            <button className="icon-btn" aria-label={t('readerText')} onClick={() => setTextOpen(true)}>
              <Icon name="text" />
            </button>
            <button className="icon-btn" aria-label={t('listen')} onClick={() => void navigate(`/listen/${bookId}`)}>
              <Icon name="speaker" />
            </button>
          </>
        }
      />
      <div className="reader-wrap">
        <header className="chapter-head">
          <p className="eyebrow">{t('chapter')} {chapter.idx + 1}</p>
          <h1 lang="it" dir="ltr">{chapter.title}</h1>
        </header>
        {firstVisit ? <p className="hint-bubble">{t('tryTapping')}</p> : null}
        <article className="reading" lang="it" dir="ltr" ref={articleRef} onClick={onTap} onKeyDown={onKey}>
          {chapter.blocks.map((block, bi) => {
            const ss = block.sentenceIds.map((id) => sentences.get(id)).filter((s): s is Sentence => Boolean(s));
            return (
              <div key={bi}>
                <p>
                  {ss.map((s, si) => (
                    <span key={s.id}>
                      <SentenceView s={s} colour={marks?.hl.get(s.id)} saved={marks?.savedLemmas} dict={dict} selected={sel?.sentence.id === s.id ? sel.token : undefined} />
                      {marks?.bm.has(s.id) || marks?.notes.has(s.id) ? <span className="marker" aria-hidden="true" /> : null}
                      {si < ss.length - 1 ? ' ' : ''}
                    </span>
                  ))}
                </p>
                {showTr ? (
                  <p className="para-tr" lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                    {ss.map((s) => (lang === 'ar' ? s.ar : s.en)).filter(Boolean).join(' ')}
                  </p>
                ) : null}
              </div>
            );
          })}
        </article>
        <div className="chapter-end">
          {chapter.idx + 1 < chapterCount ? (
            <button className="btn btn-primary" onClick={() => goChapter(chapter.idx + 1)}>
              {t('nextChapter')} <span className="flip-rtl"><Icon name="forward" size={18} /></span>
            </button>
          ) : (
            <>
              <p className="muted">{t('endOfBook')}</p>
              <button className="btn" onClick={() => void navigate('/library')}>{t('library')}</button>
            </>
          )}
          {chapter.idx > 0 ? (
            <button className="btn btn-small" onClick={() => goChapter(chapter.idx - 1)}>{t('prevChapter')}</button>
          ) : null}
        </div>
      </div>

      <LookupSheet key={sel ? `${sel.sentence.id}:${sel.token?.start ?? 's'}` : 'none'} sentence={sel?.sentence ?? null} token={sel?.token ?? null} onClose={() => setSel(null)} />
      <SearchSheet open={searchOpen} bookId={bookId} onClose={() => setSearchOpen(false)} />
      <Sheet open={textOpen} onClose={() => setTextOpen(false)} label={t('readerText')}>
        <h2 style={{ fontSize: 18, marginBottom: 12 }}>{t('readerText')}</h2>
        <div className="list">
          <p className="preview-text" lang="it">Il caffè è caldo e forte.</p>
          <label className="slider-row">
            <span className="caption" style={{ width: 92 }}>{t('textSize')}</span>
            <input type="range" min={15} max={30} step={1} value={readerSize} onChange={(e) => setSetting('readerSize', Number(e.target.value))} />
          </label>
          <label className="slider-row">
            <span className="caption" style={{ width: 92 }}>{t('lineSpacing')}</span>
            <input type="range" min={1.3} max={2.1} step={0.1} value={readerLeading} onChange={(e) => setSetting('readerLeading', Number(e.target.value))} />
          </label>
          <div className="list-row">
            <span className="grow">{t('showTranslation')}</span>
            <Toggle checked={showTr} onChange={(v) => setSetting('showTranslationsByDefault', v)} label={t('showTranslation')} />
          </div>
        </div>
      </Sheet>
    </>
  );
}

function SentenceView({
  s,
  colour,
  saved,
  dict,
  selected
}: {
  s: Sentence;
  colour: string | undefined;
  saved: Set<string | undefined> | undefined;
  dict: ReturnType<typeof getDictionary>;
  selected: Token | null | undefined;
}) {
  const tokens = useMemo(() => tokenize(s.text), [s.text]);
  const savedWords = useMemo(() => {
    if (!saved?.size) return new Set<number>();
    const out = new Set<number>();
    tokens.forEach((tk, i) => {
      if (tk.isWord && analyse(dict, tk.text).candidates.some((c) => saved.has(c.lemma.id))) out.add(i);
    });
    return out;
  }, [tokens, saved, dict]);
  const cls = ['sent', colour ? `hl-${colour}` : '', selected !== undefined ? 'active' : ''].filter(Boolean).join(' ');
  return (
    <span className={cls} data-sid={s.id} tabIndex={0}>
      {tokens.map((tk, i) =>
        tk.isWord ? (
          <span
            key={i}
            data-w={i}
            className={['w', savedWords.has(i) ? 'saved' : '', selected && selected.start === tk.start ? 'on' : ''].filter(Boolean).join(' ')}
          >
            {tk.text}
          </span>
        ) : (
          <span key={i}>{tk.text}</span>
        )
      )}
    </span>
  );
}
