import Link from "next/link";
import { BookCard } from "@/components/BookCard";
import { PageHeader } from "@/components/PageHeader";
import { StatsStrip } from "@/components/StatsStrip";
import { listBooks } from "@/lib/services/books";
import { getStats } from "@/lib/services/stats";
import { LEVELS } from "@/lib/validation";

export const dynamic = "force-dynamic";

const LEVEL_NAMES: Record<string, string> = {
  A1: "Beginner",
  A2: "Elementary",
  B1: "Intermediate",
};

export default async function LibraryPage() {
  const [books, stats] = await Promise.all([listBooks(), getStats()]);
  const continueBook = books.find((b) => b.chaptersRead > 0 && b.nextChapterId) ?? books.find((b) => b.nextChapterId);

  return (
    <>
      <PageHeader
        title="Leggo"
        subtitle={
          <>
            Learn Italian by reading · <span lang="it">Impara l&apos;italiano leggendo</span>
          </>
        }
      />
      <StatsStrip stats={stats} />

      {continueBook?.nextChapterId && (
        <section aria-labelledby="continue-heading" className="safe-x mt-5">
          <h2 id="continue-heading" className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
            {continueBook.chaptersRead > 0 ? "Continue reading" : "Start here"}
          </h2>
          <Link
            href={`/read/${continueBook.nextChapterId}`}
            data-testid="continue-reading"
            className="flex min-h-11 items-center gap-3 rounded-2xl bg-ink px-4 py-4 text-white"
          >
            <span aria-hidden className="text-3xl">{continueBook.coverEmoji}</span>
            <span className="min-w-0 flex-1">
              <span lang="it" className="block font-serif text-lg font-semibold">{continueBook.title}</span>
              <span className="block text-sm text-white/75">
                Chapter {continueBook.chaptersCompleted + 1} of {continueBook.chapterCount}
              </span>
            </span>
            <span aria-hidden className="text-xl">→</span>
          </Link>
        </section>
      )}

      {LEVELS.map((level) => {
        const shelf = books.filter((b) => b.level === level);
        return (
          <section key={level} aria-labelledby={`level-${level}`} className="safe-x mt-6">
            <h2 id={`level-${level}`} className="mb-2 flex items-baseline gap-2">
              <span className="font-serif text-xl font-semibold">{level}</span>
              <span className="text-sm text-muted">{LEVEL_NAMES[level]}</span>
            </h2>
            {shelf.length === 0 ? (
              <p
                data-testid={`empty-${level}`}
                className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted"
              >
                No {level} books yet. Finish the {level === "B1" ? "A2" : "earlier"} stories first. More are on the way.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {shelf.map((b) => (
                  <li key={b.id}>
                    <BookCard book={b} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
