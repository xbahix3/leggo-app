import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArabicText } from "@/components/ArabicText";
import { PageHeader } from "@/components/PageHeader";
import { ProgressBar } from "@/components/ProgressBar";
import { getBook } from "@/lib/services/books";
import { slugParam } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

async function load(params: Props["params"]) {
  const parsed = slugParam.safeParse(await params);
  if (!parsed.success) return null;
  return getBook(parsed.data.slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = await load(params);
  return { title: book?.title ?? "Book" };
}

export default async function BookPage({ params }: Props) {
  const book = await load(params);
  if (!book) notFound();

  return (
    <>
      <PageHeader title={book.title} back={{ href: "/", label: "Library" }} />
      <section className="safe-x">
        <div className="flex gap-4 rounded-2xl border border-line bg-card p-4">
          <div
            aria-hidden
            className="flex h-28 w-20 shrink-0 items-center justify-center rounded-xl text-5xl"
            style={{ background: book.coverColor }}
          >
            {book.coverEmoji}
          </div>
          <div className="min-w-0">
            <span className="rounded-full bg-sky-soft px-2 py-0.5 text-xs font-semibold text-sky">{book.level}</span>
            <p className="mt-1 text-sm font-medium">{book.titleEn}</p>
            <ArabicText className="text-sm">{book.titleAr}</ArabicText>
            <p className="mt-1 text-sm text-muted">{book.description}</p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <ProgressBar value={book.progress} label={`${book.title} progress`} />
          <span className="shrink-0 text-xs text-muted">
            {book.chaptersCompleted} of {book.chapterCount} done
          </span>
        </div>
      </section>

      <section aria-labelledby="chapters-heading" className="safe-x mt-6">
        <h2 id="chapters-heading" className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
          Chapters
        </h2>
        <ol className="flex flex-col gap-2">
          {book.chapters.map((c) => {
            const done = !!c.progress?.completedAt;
            const read = !!c.progress?.readAt;
            return (
              <li key={c.id} className="rounded-2xl border border-line bg-card">
                <Link
                  href={`/read/${c.id}`}
                  data-testid={`chapter-${c.number}`}
                  className="flex min-h-11 items-center gap-3 p-3"
                >
                  <span
                    aria-hidden
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                      done ? "bg-olive text-white" : "bg-paper text-muted"
                    }`}
                  >
                    {done ? "✓" : c.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span lang="it" className="block font-serif text-lg leading-snug font-semibold">{c.title}</span>
                    <span className="block text-sm text-muted">{c.titleEn}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">
                    {done
                      ? `Quiz ${c.progress?.quizScore}/${c.progress?.quizTotal}`
                      : read
                        ? "Quiz next"
                        : `${c.sentenceCount} lines`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
