import type { Book, Chapter, Level, Sentence } from '../doc/model';
import { sentenceId } from '../doc/model';
import { sentenceHash } from '../doc/hash';
import { countWords, splitSentences, tokenize } from '../doc/segment';
import type { Dictionary } from '../lang/dictionary';
import { analyse } from '../lang/lemmatize';
import type { BuiltBook } from '../../content/starter';
import type { DraftBlock, ImportDraft } from './draft';

/** Draft to stored rows: sentences are split here, with the same ids and hashes as starter books. */

function blockSentences(b: DraftBlock): string[] {
  if (b.kind === 'verse' || b.kind === 'list') return b.text.split('\n').map((l) => l.trim()).filter(Boolean);
  if (b.kind === 'h') return [b.text.trim()].filter(Boolean);
  return splitSentences(b.text);
}

function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2'];
const FUNCTION_WORDS = new Set(['il', 'la', 'le', 'lo', 'gli', 'di', 'che', 'e', 'è', 'non', 'un', 'una', 'per', 'in', 'con', 'si', 'mi', 'ma', 'ha', 'del', 'della', 'a', 'al', 'da', 'sono', 'era', 'come', 'più']);

export interface TextProfile {
  level: Level;
  italian: boolean;
}

/**
 * An estimate, labelled as such in the app. Among the words Leggo's dictionary knows, it finds
 * the lowest level that covers 90% of them; if more than 15% of the words are not in the
 * dictionary at all, the text counts as B2.
 */
export function profileText(texts: string[], dict: Dictionary, sampleWords = 6000): TextProfile {
  const tally = new Map<Level, number>();
  let words = 0;
  let unknown = 0;
  let fn = 0;
  outer: for (const t of texts)
    for (const tok of tokenize(t)) {
      if (!tok.isWord || /^\d/.test(tok.text)) continue;
      if (FUNCTION_WORDS.has(tok.text.toLowerCase())) fn++;
      const first = analyse(dict, tok.text).candidates[0];
      if (first && first.lemma.pos === 'name') continue;
      words++;
      if (!first) unknown++;
      else {
        const lvl = LEVELS.includes(first.lemma.level as Level) ? (first.lemma.level as Level) : 'B2';
        tally.set(lvl, (tally.get(lvl) ?? 0) + 1);
      }
      if (words >= sampleWords) break outer;
    }
  const known = words - unknown;
  let level: Level = 'B2';
  if (known && unknown / words <= 0.15) {
    let covered = 0;
    for (const l of LEVELS.slice(0, 3)) {
      covered += tally.get(l) ?? 0;
      if (covered / known >= 0.9) {
        level = l;
        break;
      }
    }
  }
  return { level, italian: words < 30 || fn / words > 0.12 };
}

export function buildImported(draft: ImportDraft, dict: Dictionary, opts: { id: string; now: string }): BuiltBook {
  const bookId = opts.id;
  const chapters: Chapter[] = [];
  const sentences: Sentence[] = [];
  let total = 0;
  for (const ch of draft.chapters) {
    const ci = chapters.length;
    let words = 0;
    const blocks: Chapter['blocks'] = [];
    for (const b of ch.blocks) {
      const texts = blockSentences(b);
      if (!texts.length) continue;
      const bi = blocks.length;
      const ids = texts.map((text, si) => {
        const id = sentenceId(bookId, ci, bi, si);
        sentences.push({ id, bookId, chapter: ci, block: bi, idx: si, text, hash: sentenceHash(text) });
        words += countWords(text);
        return id;
      });
      blocks.push({ kind: b.kind, sentenceIds: ids });
    }
    if (!blocks.length) continue;
    total += words;
    chapters.push({ bookId, idx: ci, title: ch.title.trim() || `Capitolo ${ci + 1}`, blocks, sentenceCount: blocks.reduce((n, b) => n + b.sentenceIds.length, 0), wordCount: words });
  }
  const sample: string[] = [];
  for (const s of sentences) {
    sample.push(s.text);
    if (sample.length > 600) break;
  }
  const profile = profileText(sample, dict);
  const h = hash32(draft.title + draft.author);
  const book: Book = {
    id: bookId,
    title: draft.title.trim() || 'Senza titolo',
    author: draft.author.trim(),
    language: 'it',
    level: profile.level,
    levelEstimated: true,
    source: 'import',
    format: draft.format,
    cover: { hue: h % 360, emblem: (h >>> 9) % 8 },
    wordCount: total,
    chapterCount: chapters.length,
    archived: false,
    collectionIds: [],
    hasCover: Boolean(draft.cover),
    createdAt: opts.now,
    updatedAt: opts.now
  };
  return { book, chapters, sentences, notes: {} };
}
