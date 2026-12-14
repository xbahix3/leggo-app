import Link from "next/link";
import type { BookSummaryDTO } from "@/lib/services/types";
import { ArabicText } from "./ArabicText";
import { ProgressBar } from "./ProgressBar";

export function BookCard({ book }: { book: BookSummaryDTO }) {
  return (
    <Link
      href={`/books/${book.slug}`}
      data-testid={`book-${book.slug}`}
      className="flex min-h-11 gap-4 rounded-2xl border border-line bg-card p-3 shadow-sm active:scale-[0.99]"
    >
      <div
        aria-hidden
        className="flex h-24 w-[4.5rem] shrink-0 items-center justify-center rounded-xl text-4xl shadow-inner"
        style={{ background: book.coverColor }}
      >
        {book.coverEmoji}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-sky-soft px-2 py-0.5 text-[0.7rem] font-semibold text-sky">{book.level}</span>
          <span className="text-xs text-muted">
            {book.chapterCount} chapters
          </span>
        </div>
        <h3 lang="it" className="mt-1 font-serif text-lg leading-snug font-semibold">{book.title}</h3>
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
          <span lang="en">{book.titleEn}</span>
          <span aria-hidden>·</span>
          <ArabicText as="span" className="text-sm">{book.titleAr}</ArabicText>
        </div>
        <div className="mt-auto flex items-center gap-2 pt-2">
          <ProgressBar value={book.progress} label={`${book.title} progress`} />
          <span className="shrink-0 text-xs font-medium text-muted">
            {book.chaptersCompleted}/{book.chapterCount}
          </span>
        </div>
      </div>
    </Link>
  );
}
