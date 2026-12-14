import { prisma } from "../db";
import type { Level } from "../validation";
import { toProgressDTO } from "./mappers";
import type { BookSummaryDTO, ChapterSummaryDTO } from "./types";

const bookInclude = {
  chapters: {
    orderBy: { number: "asc" as const },
    include: { progress: true, _count: { select: { sentences: true } } },
  },
};

type BookWithChapters = NonNullable<Awaited<ReturnType<typeof findBook>>>;

function findBook(slug: string) {
  return prisma.book.findUnique({ where: { slug }, include: bookInclude });
}

function summarise(book: BookWithChapters): BookSummaryDTO {
  const chapterCount = book.chapters.length;
  const chaptersCompleted = book.chapters.filter((c) => c.progress?.completedAt).length;
  const chaptersRead = book.chapters.filter((c) => c.progress?.readAt).length;
  const next = book.chapters.find((c) => !c.progress?.completedAt) ?? null;
  return {
    id: book.id,
    slug: book.slug,
    title: book.title,
    titleEn: book.titleEn,
    titleAr: book.titleAr,
    author: book.author,
    level: book.level,
    description: book.description,
    coverEmoji: book.coverEmoji,
    coverColor: book.coverColor,
    chapterCount,
    chaptersCompleted,
    chaptersRead,
    progress: chapterCount === 0 ? 0 : chaptersCompleted / chapterCount,
    nextChapterId: next?.id ?? null,
  };
}

export async function listBooks(level?: Level): Promise<BookSummaryDTO[]> {
  const books = await prisma.book.findMany({
    where: level ? { level } : undefined,
    orderBy: [{ level: "asc" }, { order: "asc" }],
    include: bookInclude,
  });
  return books.map(summarise);
}

export async function getBook(
  slug: string,
): Promise<(BookSummaryDTO & { chapters: ChapterSummaryDTO[] }) | null> {
  const book = await findBook(slug);
  if (!book) return null;
  return {
    ...summarise(book),
    chapters: book.chapters.map((c) => ({
      id: c.id,
      number: c.number,
      title: c.title,
      titleEn: c.titleEn,
      summaryEn: c.summaryEn,
      sentenceCount: c._count.sentences,
      progress: toProgressDTO(c.progress),
    })),
  };
}
