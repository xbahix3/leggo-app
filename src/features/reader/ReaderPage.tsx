import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, nowIso, type Knowledge } from '../../core/store/db';
import type { Level, Sentence, Token } from '../../core/doc/model';
import { parseSentenceId } from '../../core/doc/model';
import { tokenize } from '../../core/doc/segment';
import { getDictionary } from '../../core/lang/load';
import { analyse } from '../../core/lang/lemmatize';
import { recordEncounter } from '../../core/memory/encounters';
import { isFamiliar } from '../../core/memory/coverage';
import { noteChapterFinished } from '../../core/memory/chapters';
import { ponteMark } from '../../core/lang/ponte';
import { usePack } from '../../core/lang/pack';
import { LENSES, lensStarts, type LensId } from '../../core/grammar';
import { useReadingTime } from './useReadingTime';
import { TopBar } from '../../ui/TopBar';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { Toggle } from '../../ui/Toggle';
import { useT } from '../../app/i18n';
import { useSettings } from '../../app/settings';
import { LookupSheet } from './LookupSheet';
import { SearchSheet } from './SearchSheet';
import { LayoutControl } from './LayoutControl';
import { usePlayer } from '../player/playerStore';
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
  const paged = useSettings((s) => s.readerMode) === 'paged';
  const settingsLoaded = useSettings((s) => s.loaded);
  const nebbia = useSettings((s) => s.nebbia);
  const ponteLayer = useSettings((s) => s.ponteLayer);
  const level = useSettings((s) => s.level);
  const grammarLens = useSettings((s) => s.grammarLens);
  const packStatus = usePack((s) => s.status);

  const saved = useLiveQuery(() => db.positions.get([bookId, 'read']), [bookId]);
  const paramChapter = params.get('c');
  const paramSentence = params.get('s');
  const chapterIdx = paramChapter !== null ? Number(paramChapter) : saved ? parseSentenceId(saved.sentenceId).chapter : saved === undefined ? 0 : 0;
  // Read-along: the sentence the player is on, when it plays this chapter.
  const listeningSid = usePlayer((s) => (s.bookId === bookId && s.chapter === chapterIdx && s.playing ? s.sentences[s.index]?.id : undefined));
  // Nebbia only while Leggo is reading this chapter aloud.
  const fog = nebbia && listeningSid !== undefined;
  // Sentences cleared of fog, for this chapter only.
  const chapterKey = `${bookId}:${chapterIdx}`;
  const [clearedState, setClearedState] = useState<{ key: string; ids: Set<string> }>({ key: '', ids: new Set() });
  const cleared = clearedState.key === chapterKey ? clearedState.ids : EMPTY;
  const knowledge = useLiveQuery(async () => (nebbia ? new Map((await db.knowledge.toArray()).map((k) => [k.lemmaId, k.status])) : null), [nebbia]);
  useReadingTime(bookId, true);

  const data = useLiveQuery(async () => {
    const [book, chapter, sentences, chapterCount] = await Promise.all([
      db.books.get(bookId),
      db.chapters.get([bookId, chapterIdx]),
      db.sentences.where('[bookId+chapter]').equals([bookId, chapterIdx]).toArray(),
      db.chapters.where('bookId').equals(bookId).count()
    ]);
    return { book, chapter, sentences: new Map(sentences.map((s) => [s.id, s])), chapterCount };
  }, [bookId, chapterIdx]);

  // Grammar lens: how many words it tints in this chapter.
  const lensCount = useMemo(() => {
    if (grammarLens === 'none' || !data) return 0;
    const d = getDictionary();
    let n = 0;
    for (const s of data.sentences.values()) n += lensStarts(d, s.text, grammarLens).size;
    return n;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- count again once the dictionary pack has been added
  }, [grammarLens, data, packStatus]);
  const lensName = LENSES.find((l) => l.id === grammarLens)?.[lang];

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
  const dict = useMemo(() => getDictionary(), []);
  const [sel, setSel] = useState<Selection | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const articleRef = useRef<HTMLElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pagerRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [page, setPage] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const seen = useRef(new Set<string>());
  const restored = useRef('');
  // Pages: the sentence you are reading. The page is worked out from it whenever the layout changes,
  // so late fonts, a new text size or a resize keep your place.
  const anchor = useRef<string | null>(null);
  const userTurned = useRef(false);

  // Switching between scroll and pages keeps your place: restore again in the new layout.
  useEffect(() => {
    restored.current = '';
  }, [paged]);

  // Restore the position once per chapter, once the settings (and so the layout) are known.
  useEffect(() => {
    if (!data?.chapter || saved === undefined || !settingsLoaded) return;
    const key = `${bookId}:${chapterIdx}`;
    if (paged && !box.w) return;
    if (restored.current === key) return;
    restored.current = key;
    const target = paramSentence ?? (saved && parseSentenceId(saved.sentenceId).chapter === chapterIdx ? saved.sentenceId : null);
    requestAnimationFrame(() => {
      const el = target ? document.querySelector<HTMLElement>(`[data-sid="${CSS.escape(target)}"]`) : null;
      if (paged) {
        const pager = pagerRef.current;
        if (pager) setPageCount(countPages(pager, box.w));
        anchor.current = el ? target : null;
        setPage(el ? pageOf(el, pager, box.w) : 0);
        if (el && paramSentence) {
          el.classList.add('active');
          setTimeout(() => el.classList.remove('active'), 1600);
        }
        return;
      }
      if (el) {
        el.scrollIntoView({ block: 'center' });
        if (paramSentence) {
          el.classList.add('active');
          setTimeout(() => el.classList.remove('active'), 1600);
        }
      } else window.scrollTo(0, 0);
    });
  }, [data?.chapter, saved, bookId, chapterIdx, paramSentence, paged, box.w, settingsLoaded]);

  // Track the reading position and the sentences you have seen.
  useEffect(() => {
    const root = articleRef.current;
    if (!root || !data?.chapter || paged) return;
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
  }, [data?.chapter, bookId, paged]);

  // A chapter counts as finished when you reach its end, which keeps the first-read snapshot for Rileggi.
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = endRef.current;
    if (!el || !data?.chapter || paged) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void noteChapterFinished(bookId, chapterIdx, dict, level);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [data?.chapter, bookId, chapterIdx, paged, dict, level]);
  useEffect(() => {
    if (paged && data?.chapter && pageCount > 1 && page === pageCount - 1) void noteChapterFinished(bookId, chapterIdx, dict, level);
  }, [paged, page, pageCount, data?.chapter, bookId, chapterIdx, dict, level]);

  // Pages: measure the reading box, count pages, and keep them in step with text settings.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!paged || !wrap) return;
    const measure = () => setBox({ w: wrap.clientWidth, h: wrap.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
    // The wrap only exists once the chapter has loaded, which can come after the settings on a reload.
  }, [paged, data?.chapter]);

  useEffect(() => {
    const pager = pagerRef.current;
    if (!paged || !pager || !box.w) return;
    const count = () => {
      setPageCount(countPages(pager, box.w));
      const el = anchor.current ? pager.querySelector<HTMLElement>(`[data-sid="${CSS.escape(anchor.current)}"]`) : null;
      if (el) setPage(pageOf(el, pager, box.w));
    };
    count();
    // Columns are laid out after the fonts arrive, and resizing the article box does not always
    // change its size in a multi-column flow, so count again on the next frame and after fonts load.
    const raf = requestAnimationFrame(count);
    void document.fonts?.ready.then(count);
    const ro = new ResizeObserver(count);
    if (articleRef.current) ro.observe(articleRef.current);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [paged, box, data?.chapter, readerSize, readerLeading, showTr]);

  // Pages: show the current page, and save the position and the sentences on it.
  useEffect(() => {
    const pager = pagerRef.current;
    if (!paged || !pager || !box.w || !data?.chapter) return;
    pager.scrollTo({ left: page * box.w, behavior: 'instant' });
    const onPage = [...pager.querySelectorAll<HTMLElement>('[data-sid]')].filter((el) => pageOf(el, pager, box.w) === page);
    for (const el of onPage) {
      const id = el.dataset.sid;
      if (id && !seen.current.has(id)) {
        seen.current.add(id);
        void recordEncounter({ sentenceId: id, bookId, kind: 'seen', mode: 'read' });
      }
    }
    const first = onPage[0]?.dataset.sid;
    if (!first || !userTurned.current) return;
    userTurned.current = false;
    anchor.current = first;
    void db.positions.put({ bookId, mode: 'read', sentenceId: first, at: nowIso() });
  }, [paged, page, box, data?.chapter, bookId]);

  const turn = useCallback(
    (dir: 1 | -1) => {
      userTurned.current = true;
      setPage((p) => Math.min(Math.max(0, p + dir), pageCount - 1));
    },
    [pageCount]
  );

  useEffect(() => {
    if (!paged) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, [role="dialog"]')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') turn(1);
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') turn(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paged, turn]);

  const onTap = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (paged && !target.closest('[data-w]') && pagerRef.current) {
        const r = pagerRef.current.getBoundingClientRect();
        const x = e.clientX - r.left;
        if (x < r.width * 0.2) return turn(-1);
        if (x > r.width * 0.8) return turn(1);
      }
      const sentEl = target.closest<HTMLElement>('[data-sid]');
      if (!sentEl || !data) return;
      const sentence = data.sentences.get(sentEl.dataset.sid ?? '');
      if (!sentence) return;
      if (fog && !cleared.has(sentence.id)) {
        setClearedState((c) => ({ key: chapterKey, ids: new Set(c.key === chapterKey ? c.ids : []).add(sentence.id) }));
        void recordEncounter({ sentenceId: sentence.id, bookId, kind: 'fogClear', mode: 'listen' });
        return;
      }
      const wEl = target.closest<HTMLElement>('[data-w]');
      const token = wEl ? (tokenize(sentence.text)[Number(wEl.dataset.w)] ?? null) : null;
      setSel({ sentence, token });
    },
    [data, paged, turn, fog, cleared, bookId, chapterKey]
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
    if (!sel || paged) return;
    const el = document.querySelector<HTMLElement>(`[data-sid="${CSS.escape(sel.sentence.id)}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const sheetTop = window.innerHeight * 0.38;
    if (r.bottom > sheetTop) window.scrollBy({ top: r.bottom - sheetTop + 24, behavior: 'smooth' });
  }, [sel, paged]);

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
    anchor.current = null;
    setPage(0);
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
      <div
        className={paged ? 'reader-wrap paged' : 'reader-wrap'}
        ref={wrapRef}
        onTouchStart={(e) => {
          const p = e.touches[0];
          touch.current = paged && p ? { x: p.clientX, y: p.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const p = e.changedTouches[0];
          const start = touch.current;
          touch.current = null;
          if (!start || !p) return;
          const dx = p.clientX - start.x;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(p.clientY - start.y)) turn(dx < 0 ? 1 : -1);
        }}
      >
        <div
          className="pager"
          ref={pagerRef}
          dir="ltr"
          onClick={paged ? onTap : undefined}
          style={
            paged && box.w
              ? { width: box.w - 2 * GUTTER, height: box.h, marginInline: GUTTER, columnWidth: box.w - 2 * GUTTER, columnGap: 2 * GUTTER }
              : undefined
          }
        >
        <header className="chapter-head">
          <p className="eyebrow" dir={lang === 'ar' ? 'rtl' : 'ltr'}>{t('chapter')} {chapter.idx + 1}</p>
          <h1 lang="it" dir="ltr">{chapter.title}</h1>
        </header>
        {firstVisit ? <p className="hint-bubble">{t('tryTapping')}</p> : null}
        {fog ? <p className="fog-note" role="status">{t('nebbiaOn')}</p> : null}
        {lensName ? (
          <p className="lens-note" role="status">
            <span className="lens-swatch" aria-hidden="true" />
            <span className="grow">
              <b>{lensName}</b> · {t('lensCount').replace('{n}', String(lensCount))}
            </span>
            <button className="icon-btn" aria-label={t('lensClear')} onClick={() => setSetting('grammarLens', 'none')}>
              <Icon name="close" size={18} />
            </button>
          </p>
        ) : null}
        <article className={fog ? 'reading fog' : 'reading'} lang="it" dir="ltr" ref={articleRef} onClick={paged ? undefined : onTap} onKeyDown={onKey}>
          {chapter.blocks.map((block, bi) => {
            const ss = block.sentenceIds.map((id) => sentences.get(id)).filter((s): s is Sentence => Boolean(s));
            return (
              <div key={bi} className={`block block-${block.kind}`}>
                <p>
                  {ss.map((s, si) => (
                    <span key={s.id}>
                      <SentenceView s={s} colour={marks?.hl.get(s.id)} saved={marks?.savedLemmas} dict={dict} selected={sel?.sentence.id === s.id ? sel.token : undefined} listening={listeningSid === s.id} cleared={cleared.has(s.id)} knowledge={fog ? knowledge : null} level={level} ponte={ponteLayer} lens={grammarLens} packKey={packStatus} />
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
        <div className="chapter-end" ref={endRef}>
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
      </div>
      {paged ? (
        <nav className="page-bar" aria-label={t('layoutPages')}>
          <button className="icon-btn" aria-label={t('prevPage')} disabled={page === 0} onClick={() => turn(-1)}>
            <Icon name="back" />
          </button>
          <span className="caption" aria-live="polite">
            {t('pageOf').replace('{n}', String(page + 1)).replace('{total}', String(pageCount))}
          </span>
          <button className="icon-btn" aria-label={t('nextPage')} disabled={page >= pageCount - 1} onClick={() => turn(1)}>
            <Icon name="forward" />
          </button>
        </nav>
      ) : null}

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
          <LayoutControl />
          <div className="list-row">
            <span className="grow">{t('showTranslation')}</span>
            <Toggle checked={showTr} onChange={(v) => setSetting('showTranslationsByDefault', v)} label={t('showTranslation')} />
          </div>
          <div className="list-row">
            <span className="grow">
              {t('ponteLayer')}
              <span className="caption" style={{ display: 'block' }}>{t('ponteLayerHint')}</span>
            </span>
            <Toggle checked={ponteLayer} onChange={(v) => setSetting('ponteLayer', v)} label={t('ponteLayer')} />
          </div>
          <div className="lens-row">
            <span className="grow">
              {t('grammarLens')}
              <span className="caption" style={{ display: 'block' }}>{t('grammarLensHint')}</span>
            </span>
            <div className="lens-chips" role="radiogroup" aria-label={t('grammarLens')}>
              {(['none', ...LENSES.map((l) => l.id)] as const).map((id) => (
                <button key={id} className="chip" role="radio" aria-checked={grammarLens === id} onClick={() => setSetting('grammarLens', id)}>
                  {id === 'none' ? t('lensNone') : LENSES.find((l) => l.id === id)![lang]}
                </button>
              ))}
            </div>
          </div>
          <div className="list-row">
            <span className="grow">
              {t('nebbia')}
              <span className="caption" style={{ display: 'block' }}>{t('nebbiaHint')}</span>
            </span>
            <Toggle checked={nebbia} onChange={(v) => setSetting('nebbia', v)} label={t('nebbia')} />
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
  selected,
  listening,
  cleared,
  knowledge,
  level,
  ponte,
  lens,
  packKey
}: {
  s: Sentence;
  colour: string | undefined;
  saved: Set<string | undefined> | undefined;
  dict: ReturnType<typeof getDictionary>;
  selected: Token | null | undefined;
  listening?: boolean;
  cleared?: boolean;
  knowledge?: Map<string, Knowledge['status']> | null | undefined;
  level: Level;
  ponte: boolean;
  lens: LensId | 'none';
  packKey: string;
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
  // Per-word marks for Nebbia (k = a word you know) and the Ponte layer.
  const wordMarks = useMemo(() => {
    const out = new Map<number, string>();
    if (!knowledge && !ponte) return out;
    tokens.forEach((tk, i) => {
      if (!tk.isWord) return;
      const first = analyse(dict, tk.text).candidates[0]?.lemma;
      if (!first) return;
      const cls: string[] = [];
      if (knowledge && (first.pos === 'art' || first.pos === 'name' || isFamiliar(first.id, dict, knowledge, level))) cls.push('k');
      const p = ponte ? ponteMark(first) : undefined;
      if (p) cls.push(`p-${p}`);
      if (cls.length) out.set(i, cls.join(' '));
    });
    return out;
  }, [tokens, knowledge, ponte, dict, level]);
  const lensed = useMemo(
    () => (lens === 'none' ? null : lensStarts(dict, s.text, lens)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- packKey: tint again once the dictionary pack has been added
    [s.text, lens, dict, packKey]
  );
  const cls = ['sent', cleared ? 'clear' : '', colour ? `hl-${colour}` : '', selected !== undefined ? 'active' : '', listening ? 'listening' : ''].filter(Boolean).join(' ');
  return (
    <span className={cls} data-sid={s.id} tabIndex={0}>
      {tokens.map((tk, i) =>
        tk.isWord ? (
          <span
            key={i}
            data-w={i}
            className={['w', savedWords.has(i) ? 'saved' : '', wordMarks.get(i) ?? '', lensed?.has(tk.start) ? 'g-lens' : '', selected && selected.start === tk.start ? 'on' : ''].filter(Boolean).join(' ')}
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

/**
 * Pages are CSS columns in a scroller as wide as one column, with a gap of two margins, so one page
 * plus its gap is exactly the reading box's width. Margins sit outside the scroller: padding on a
 * multi-column scroller pushes later pages sideways in WebKit.
 */
const GUTTER = 22;
const EMPTY: ReadonlySet<string> = new Set();

function countPages(pager: HTMLElement, pitch: number): number {
  return Math.max(1, Math.round((pager.scrollWidth + 2 * GUTTER) / pitch));
}

/** Which page of a column-paged chapter an element sits on. */
function pageOf(el: HTMLElement, pager: HTMLElement | null, pitch: number): number {
  if (!pager || !pitch) return 0;
  // A sentence can run across two columns: its first line box says where it starts.
  const rect = el.getClientRects()[0] ?? el.getBoundingClientRect();
  const x = rect.left - pager.getBoundingClientRect().left + pager.scrollLeft;
  return Math.max(0, Math.floor((x + 2) / pitch));
}
