import type { ImportDraft } from './draft';

/** A compact, readable summary of a draft, compared with the committed golden files. */
export function summarise(d: ImportDraft) {
  return {
    title: d.title,
    author: d.author,
    format: d.format,
    cover: Boolean(d.cover),
    warnings: d.warnings,
    chapters: d.chapters.map((c) => ({
      title: c.title,
      blocks: c.blocks.map((b) => `${b.kind}: ${b.text}`)
    }))
  };
}
