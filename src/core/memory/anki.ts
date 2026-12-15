import { db, type Item } from '../store/db';
import type { Dictionary } from '../lang/dictionary';
import type { Sentence } from '../doc/model';
import { tokenize } from '../doc/segment';
import { analyse } from '../lang/lemmatize';

/**
 * Anki-compatible export (F-ME-04): one note per saved word or sentence, as a CSV file with
 * Anki's header lines, so File › Import picks the separator, HTML and tag column by itself.
 * Columns: Italian, meaning in English, meaning in Arabic, your sentence, its translation, tags.
 */
export interface AnkiRow {
  front: string;
  en: string;
  ar: string;
  sentence: string;
  translation: string;
  tags: string;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function csvField(s: string): string {
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function ankiRows(items: Item[], sentences: Map<string, Sentence>, dict: Dictionary): AnkiRow[] {
  return items
    .filter((i) => !i.deletedAt)
    .map((i) => {
      const s = sentences.get(i.sentenceId);
      const lemma = i.lemmaId ? dict.lemmas.get(i.lemmaId) : undefined;
      let sentence = escapeHtml(s?.text ?? (i.type === 'word' ? '' : i.text));
      if (s && i.lemmaId) {
        const t = tokenize(s.text).find((x) => x.isWord && analyse(dict, x.text).candidates.some((c) => c.lemma.id === i.lemmaId));
        if (t) sentence = `${escapeHtml(s.text.slice(0, t.start))}<b>${escapeHtml(t.text)}</b>${escapeHtml(s.text.slice(t.end))}`;
      }
      return {
        front: escapeHtml(i.text),
        en: escapeHtml(lemma?.en ?? ''),
        ar: escapeHtml(lemma?.ar ?? ''),
        sentence,
        translation: escapeHtml([s?.en, s?.ar].filter(Boolean).join(' / ')),
        tags: ['leggo', i.type, i.origin === 'saved' ? 'saved' : 'from-reading', s?.bookId ?? ''].filter(Boolean).join(' ')
      };
    });
}

export function ankiCsv(rows: AnkiRow[]): string {
  const head = ['#separator:Comma', '#html:true', '#columns:Italian,English,Arabic,Sentence,Translation,Tags', '#tags column:6'];
  const body = rows.map((r) => [r.front, r.en, r.ar, r.sentence, r.translation, r.tags].map(csvField).join(','));
  return [...head, ...body].join('\n') + '\n';
}

export async function exportAnki(dict: Dictionary): Promise<{ csv: string; count: number }> {
  const items = await db.items.filter((i) => !i.deletedAt).toArray();
  const sentences = new Map(
    (await db.sentences.bulkGet([...new Set(items.map((i) => i.sentenceId))])).flatMap((s) => (s ? [[s.id, s] as const] : []))
  );
  const rows = ankiRows(items, sentences, dict);
  return { csv: ankiCsv(rows), count: rows.length };
}
