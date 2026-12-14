import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '../../ui/Sheet';
import { useT } from '../../app/i18n';
import { db } from '../../core/store/db';

function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’`´]/g, "'").toLowerCase();
}

/** Accent-insensitive search inside one book. */
export function SearchSheet({ open, bookId, onClose }: { open: boolean; bookId: string; onClose: () => void }) {
  const t = useT();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const sentences = useLiveQuery(
    () => (open ? db.sentences.where('[bookId+chapter]').between([bookId, -Infinity], [bookId, Infinity]).toArray() : []),
    [open, bookId]
  );
  const hits = useMemo(() => {
    const needle = fold(q.trim());
    if (needle.length < 2 || !sentences) return [];
    return sentences
      .filter((s) => fold(s.text).includes(needle))
      .sort((a, b) => a.chapter - b.chapter || a.block - b.block || a.idx - b.idx)
      .slice(0, 50);
  }, [q, sentences]);
  return (
    <Sheet open={open} onClose={onClose} label={t('searchInBook')}>
      <input
        className="search-input"
        type="search"
        lang="it"
        placeholder={t('searchInBook')}
        aria-label={t('searchInBook')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus
      />
      <div style={{ marginTop: 8 }} role="list">
        {q.trim().length >= 2 && hits.length === 0 ? <p className="muted" style={{ padding: 12 }}>{t('noResults')}</p> : null}
        {hits.map((s) => {
          const start = fold(s.text).indexOf(fold(q.trim()));
          const end = start + q.trim().length;
          return (
            <button
              key={s.id}
              role="listitem"
              className="search-hit"
              onClick={() => {
                onClose();
                void navigate(`/read/${bookId}?c=${s.chapter}&s=${encodeURIComponent(s.id)}`, { replace: true });
              }}
            >
              <span className="caption">{t('chapter')} {s.chapter + 1}</span>
              <p className="it" lang="it">
                {s.text.slice(0, start)}
                <mark>{s.text.slice(start, end)}</mark>
                {s.text.slice(end)}
              </p>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
