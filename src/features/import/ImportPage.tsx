import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { TopBar } from '../../ui/TopBar';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { Toggle } from '../../ui/Toggle';
import { Cover } from '../../ui/Cover';
import { useT, type StringKey } from '../../app/i18n';
import { useToast } from '../../ui/toastStore';
import { db, nowIso, uid } from '../../core/store/db';
import { getDictionary } from '../../core/lang/load';
import type { Level } from '../../core/doc/model';
import { ImportError, chapterText, draftWordCount, type DraftChapter, type ImportDraft, type ImportErrorCode } from '../../core/import/draft';
import { textToDraft, editedTextToChapters } from '../../core/import/text';
import { epubToDraft } from '../../core/import/epub';
import { joinPages } from '../../core/import/ocrText';
import { buildImported, profileText } from '../../core/import/build';
import { saveImported, type KeepOriginal } from '../../core/library/library';
import type { OcrPage } from '../../core/import/ocr';
import './import.css';

type Step =
  | { k: 'choose' }
  | { k: 'paste' }
  | { k: 'ocrConsent'; files: File[] }
  | { k: 'working'; label: string }
  | { k: 'checkPhotos'; pages: OcrPage[] }
  | { k: 'preview'; draft: ImportDraft; original?: KeepOriginal }
  | { k: 'error'; code: ImportErrorCode | 'ocr' };

const ERROR_KEY: Record<ImportErrorCode | 'ocr', StringKey> = {
  drm: 'errDrm',
  notEpub: 'errNotEpub',
  pdfPassword: 'errPdfPassword',
  scannedPdf: 'errScannedPdf',
  empty: 'errEmpty',
  unsupported: 'errUnsupported',
  damaged: 'errDamaged',
  ocr: 'errOcr'
};

function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Older Italian text files are often in Windows-1252.
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function ImportPage() {
  const t = useT();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>({ k: 'choose' });
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  const fail = (e: unknown) => {
    console.error(e);
    setStep({ k: 'error', code: e instanceof ImportError ? e.code : 'damaged' });
  };

  const onFile = async (f: File) => {
    setStep({ k: 'working', label: t('readingFile') });
    try {
      const name = f.name.toLowerCase();
      const bytes = new Uint8Array(await f.arrayBuffer());
      let draft: ImportDraft;
      if (name.endsWith('.epub') || f.type === 'application/epub+zip') draft = epubToDraft(bytes, { fileName: f.name });
      else if (name.endsWith('.pdf') || f.type === 'application/pdf') {
        const { readPdf } = await import('../../core/import/pdf');
        draft = await readPdf(bytes, f.name, (n, total) =>
          setStep({ k: 'working', label: t('readingPdfPage').replace('{n}', String(n)).replace('{total}', String(total)) })
        );
      } else if (name.endsWith('.txt') || f.type.startsWith('text/')) draft = textToDraft(decodeText(bytes), { title: f.name.replace(/\.txt$/i, ''), format: 'txt' });
      else throw new ImportError('unsupported');
      setStep({ k: 'preview', draft, original: { name: f.name, mime: f.type || 'application/octet-stream', blob: f } });
    } catch (e) {
      fail(e);
    }
  };

  const runOcr = async (files: File[]) => {
    setStep({ k: 'working', label: t('ocrLoading') });
    try {
      const { recognisePhotos } = await import('../../core/import/ocr');
      const pages = await recognisePhotos(files, (p) =>
        setStep({ k: 'working', label: p.stage === 'loading' ? t('ocrLoading') : t('ocrPage').replace('{n}', String(p.page)).replace('{total}', String(p.pages)) })
      );
      await db.meta.put({ key: 'ocrReady', value: nowIso() });
      setStep({ k: 'checkPhotos', pages });
    } catch (e) {
      console.error(e);
      setStep({ k: 'error', code: 'ocr' });
    }
  };

  const onPhotos = async (files: File[]) => {
    if (!files.length) return;
    const ready = await db.meta.get('ocrReady');
    if (ready) void runOcr(files);
    else setStep({ k: 'ocrConsent', files });
  };

  return (
    <>
      <TopBar title={step.k === 'preview' ? t('beforeYouAdd') : step.k === 'checkPhotos' ? t('checkText') : t('importTitle')} fallback="/library" />
      <main className="page import-page" style={{ paddingTop: 4 }}>
        {step.k === 'choose' ? (
          <>
            <div className="list">
              <button className="list-row import-option" onClick={() => fileRef.current?.click()}>
                <Icon name="text" />
                <span className="grow"><strong>{t('importFile')}</strong><span className="caption">{t('importFileSub')}</span></span>
              </button>
              <button className="list-row import-option" onClick={() => setStep({ k: 'paste' })}>
                <Icon name="note" />
                <span className="grow"><strong>{t('importPaste')}</strong><span className="caption">{t('importPasteSub')}</span></span>
              </button>
              <button className="list-row import-option" onClick={() => photoRef.current?.click()}>
                <Icon name="mark" />
                <span className="grow"><strong>{t('importPhotos')}</strong><span className="caption">{t('importPhotosSub')}</span></span>
              </button>
            </div>
            <p className="caption import-privacy">{t('importPrivacy')}</p>
          </>
        ) : null}
        <input
          ref={fileRef}
          type="file"
          hidden
          data-testid="import-file"
          accept=".epub,.pdf,.txt,application/epub+zip,application/pdf,text/plain"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void onFile(f);
          }}
        />
        <input
          ref={photoRef}
          type="file"
          hidden
          multiple
          data-testid="import-photos"
          accept="image/*"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            void onPhotos(files);
          }}
        />

        {step.k === 'paste' ? <PasteForm onDone={(draft) => setStep({ k: 'preview', draft })} onError={fail} /> : null}

        {step.k === 'ocrConsent' ? (
          <section className="card import-card">
            <h2>{t('ocrPackTitle')}</h2>
            <p>{t('ocrPackBody').replace('{mb}', '6')}</p>
            <div className="row-actions">
              <button className="btn btn-primary" onClick={() => void runOcr(step.files)}>
                <Icon name="download" size={18} /> {t('downloadAndContinue')}
              </button>
              <button className="btn" onClick={() => setStep({ k: 'choose' })}>{t('cancel')}</button>
            </div>
          </section>
        ) : null}

        {step.k === 'working' ? (
          <div className="import-working" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <p>{step.label}</p>
          </div>
        ) : null}

        {step.k === 'error' ? (
          <section className="card import-card" role="alert">
            <p>{t(ERROR_KEY[step.code])}</p>
            <div className="row-actions">
              <button className="btn btn-primary" onClick={() => setStep({ k: 'choose' })}>{t('tryAgain')}</button>
            </div>
          </section>
        ) : null}

        {step.k === 'checkPhotos' ? (
          <CheckPhotos
            pages={step.pages}
            onDone={(pages) => {
              try {
                const draft = textToDraft(joinPages(pages.map((p) => p.text)), { format: 'photo' });
                const day = new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
                const title = draft.chapters.length === 1 && draft.title === 'Testo' ? `Pagine del ${day}` : draft.title;
                const low = pages.map((p, i) => (p.confidence < 75 ? i + 1 : 0)).filter(Boolean);
                setStep({
                  k: 'preview',
                  draft: { ...draft, title, warnings: low.length ? [...draft.warnings, { kind: 'lowConfidence', pages: low }] : draft.warnings },
                  original: { name: 'photos', mime: 'image/jpeg', pages: pages.map((p) => p.image) }
                });
              } catch (e) {
                fail(e);
              }
            }}
          />
        ) : null}

        {step.k === 'preview' ? (
          <Preview
            draft={step.draft}
            original={step.original}
            onAdded={(id) => navigate(`/book/${id}`, { replace: true })}
          />
        ) : null}
      </main>
    </>
  );
}

function PasteForm({ onDone, onError }: { onDone: (d: ImportDraft) => void; onError: (e: unknown) => void }) {
  const t = useT();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  return (
    <form
      className="import-form"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          onDone(textToDraft(text, { title, format: 'paste' }));
        } catch (err) {
          onError(err);
        }
      }}
    >
      <label className="field">
        <span className="caption">{t('titleField')}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} lang="it" autoComplete="off" />
      </label>
      <label className="field">
        <span className="caption">{t('italianText')}</span>
        <textarea className="paste-area" value={text} onChange={(e) => setText(e.target.value)} lang="it" />
      </label>
      <button className="btn btn-primary" type="submit" disabled={!text.trim()}>{t('continueBtn')}</button>
    </form>
  );
}

function CheckPhotos({ pages: initial, onDone }: { pages: OcrPage[]; onDone: (p: OcrPage[]) => void }) {
  const t = useT();
  const [pages, setPages] = useState(initial);
  const urls = useMemo(() => initial.map((p) => URL.createObjectURL(p.image)), [initial]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <>
      <p className="muted" style={{ marginBottom: 12 }}>{t('checkTextHint')}</p>
      {pages.map((p, i) => (
        <section key={i} className="photo-check">
          <img src={urls[i]} alt={t('photoN').replace('{n}', String(i + 1))} />
          {p.confidence < 75 ? <p className="warn-line">{t('lowConfidence')}</p> : null}
          <label className="field">
            <span className="caption">{t('photoN').replace('{n}', String(i + 1))}</span>
            <textarea
              className="paste-area"
              lang="it"
              value={p.text}
              onChange={(e) => setPages((ps) => ps.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
            />
          </label>
        </section>
      ))}
      <button className="btn btn-primary" onClick={() => onDone(pages)} disabled={!pages.some((p) => p.text.trim())}>{t('continueBtn')}</button>
    </>
  );
}

const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2'];

function Preview({ draft: initial, original, onAdded }: { draft: ImportDraft; original?: KeepOriginal | undefined; onAdded: (id: string) => void }) {
  const t = useT();
  const toast = useToast((s) => s.show);
  const [title, setTitle] = useState(initial.title);
  const [author, setAuthor] = useState(initial.author);
  const [chapters, setChapters] = useState<(DraftChapter & { out?: boolean })[]>(initial.chapters);
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [keep, setKeep] = useState(Boolean(original));
  const [busy, setBusy] = useState(false);
  const profile = useMemo(() => profileText(initial.chapters.slice(0, 3).flatMap((c) => c.blocks.map((b) => b.text)), getDictionary()), [initial]);
  const [level, setLevel] = useState<Level>(profile.level);
  const coverUrl = useMemo(() => (initial.cover ? URL.createObjectURL(initial.cover) : null), [initial.cover]);
  useEffect(() => () => {
    if (coverUrl) URL.revokeObjectURL(coverUrl);
  }, [coverUrl]);

  const kept = chapters.filter((c) => !c.out);
  const warnings = [...initial.warnings];

  const add = async () => {
    setBusy(true);
    try {
      const id = uid();
      const built = buildImported({ ...initial, title, author, chapters: kept }, getDictionary(), { id, now: nowIso() });
      built.book.level = level;
      built.book.levelEstimated = level === profile.level;
      await saveImported(built, { ...(initial.cover ? { cover: initial.cover } : {}), ...(keep && original ? { original } : {}) });
      toast(t('addedToLibrary'));
      onAdded(id);
    } catch (e) {
      console.error('Saving the imported book failed', e);
      toast(t('importSaveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="import-head">
        {coverUrl ? <img className="import-cover" src={coverUrl} alt="" /> : <Cover book={{ title: title || '…', author, level, cover: { hue: 200, emblem: 4 } }} size="sm" />}
        <div className="grow">
          <label className="field">
            <span className="caption">{t('titleField')}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} lang="it" />
          </label>
          <label className="field">
            <span className="caption">{t('authorField')}</span>
            <input value={author} onChange={(e) => setAuthor(e.target.value)} lang="it" />
          </label>
        </div>
      </div>

      <div className="field">
        <span className="caption" id="lvl-label">{t('levelEstimated')}</span>
        <div className="segmented" role="radiogroup" aria-labelledby="lvl-label">
          {LEVELS.map((l) => (
            <button key={l} role="radio" aria-checked={level === l} onClick={() => setLevel(l)}>{l}</button>
          ))}
        </div>
      </div>

      {warnings.length || !profile.italian ? (
        <ul className="import-warnings">
          {!profile.italian ? <li>{t('warnNotItalian')}</li> : null}
          {warnings.map((w, i) => (
            <li key={i}>
              {w.kind === 'footnotes'
                ? t('warnFootnotes').replace('{n}', String(w.count))
                : w.kind === 'headersRemoved'
                  ? t('warnHeaders')
                  : w.kind === 'autoSplit'
                    ? t('warnAutoSplit')
                    : w.kind === 'lowConfidence'
                      ? `${t('lowConfidence')}: ${w.pages.join(', ')}`
                      : null}
            </li>
          ))}
        </ul>
      ) : null}

      <section className="section">
        <div className="section-head">
          <h2>{t('chapters')}</h2>
          <span className="caption">{kept.length} · {draftWordCount(kept)} {t('words_count')}</span>
        </div>
        <ol className="import-chapters">
          {chapters.map((c, i) => {
            const words = draftWordCount([c]);
            const first = c.blocks[0]?.text.slice(0, 90) ?? '';
            return (
              <li key={i} className={c.out ? 'out' : undefined}>
                <div className="ch-row">
                  <span className="caption ch-num">{i + 1}</span>
                  <input
                    className="ch-title"
                    aria-label={`${t('chapter')} ${i + 1}`}
                    value={c.title}
                    lang="it"
                    disabled={c.out}
                    onChange={(e) => setChapters((cs) => cs.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                  />
                </div>
                <p className="caption ch-meta">
                  {words} {t('words_count')}{words < 40 ? ` · ${t('shortChapter')}` : ''}
                </p>
                <p className="ch-first" lang="it">{first}{first.length >= 90 ? '…' : ''}</p>
                <div className="ch-actions">
                  {!c.out ? (
                    <button className="btn btn-small" onClick={() => { setEditText(chapterText(c)); setEditing(i); }}>{t('editText')}</button>
                  ) : null}
                  {i > 0 && !c.out ? (
                    <button
                      className="btn btn-small"
                      onClick={() => setChapters((cs) => cs.flatMap((x, j) => (j === i ? [] : j === i - 1 ? [{ ...x, blocks: [...x.blocks, ...cs[i]!.blocks] }] : [x])))}
                    >
                      {t('mergeUp')}
                    </button>
                  ) : null}
                  <button
                    className="btn btn-small"
                    disabled={!c.out && kept.length === 1}
                    onClick={() => setChapters((cs) => cs.map((x, j) => (j === i ? { ...x, out: !x.out } : x)))}
                  >
                    {c.out ? t('putBack') : t('leaveOut')}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {original ? (
        <div className="list" style={{ marginBottom: 16 }}>
          <div className="list-row">
            <span className="grow">{t('keepOriginal')}</span>
            <Toggle checked={keep} onChange={setKeep} label={t('keepOriginal')} />
          </div>
        </div>
      ) : null}

      <button className="btn btn-primary btn-block" disabled={busy || !title.trim() || !kept.length} onClick={() => void add()}>
        <Icon name="plus" size={18} /> {t('addToLibrary')}
      </button>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} label={t('editText')}>
        {editing !== null ? (
          <div className="sheet-body">
            <h2 lang="it" style={{ marginBottom: 6 }}>{chapters[editing]?.title}</h2>
            <p className="caption" style={{ marginBottom: 8 }}>{t('editTextHint')}</p>
            <textarea className="paste-area tall" lang="it" aria-label={t('editText')} value={editText} onChange={(e) => setEditText(e.target.value)} />
            <div className="row-actions">
              <button
                className="btn btn-primary"
                onClick={() => {
                  const i = editing;
                  const repl = editedTextToChapters(chapters[i]!.title, editText).filter((c) => c.blocks.length);
                  setChapters((cs) => [...cs.slice(0, i), ...repl, ...cs.slice(i + 1)]);
                  setEditing(null);
                }}
              >
                {t('save')}
              </button>
              <button className="btn" onClick={() => setEditing(null)}>{t('cancel')}</button>
            </div>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
