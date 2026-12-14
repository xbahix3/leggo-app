import { prisma } from "../db";
import { tokenize, wordForms } from "../tokenize";
import { notFound } from "../api";
import { logActivity, resolveDay } from "./activity";
import { toAnnotationDTO, toProgressDTO } from "./mappers";
import type { AnnotationDTO, ChapterDTO, ChapterProgressDTO } from "./types";

export async function getChapter(id: number): Promise<ChapterDTO | null> {
  const chapter = await prisma.chapter.findUnique({
    where: { id },
    include: {
      book: { include: { chapters: { select: { id: true, number: true }, orderBy: { number: "asc" } } } },
      sentences: { orderBy: { index: "asc" } },
      progress: true,
      _count: { select: { questions: true } },
    },
  });
  if (!chapter) return null;

  const forms = [...new Set(chapter.sentences.flatMap((s) => wordForms(s.it)))];
  const annotations = await prisma.wordAnnotation.findMany({
    where: { form: { in: forms } },
    include: { saved: { select: { id: true } } },
  });
  const byForm: Record<string, AnnotationDTO> = {};
  const savedForms: string[] = [];
  for (const a of annotations) {
    byForm[a.form] = toAnnotationDTO(a);
    if (a.saved) savedForms.push(a.form);
  }

  const siblings = chapter.book.chapters;
  const position = siblings.findIndex((c) => c.id === chapter.id);

  return {
    id: chapter.id,
    number: chapter.number,
    title: chapter.title,
    titleEn: chapter.titleEn,
    summaryEn: chapter.summaryEn,
    book: {
      slug: chapter.book.slug,
      title: chapter.book.title,
      level: chapter.book.level,
      chapterCount: siblings.length,
    },
    sentences: chapter.sentences.map((s) => ({
      id: s.id,
      index: s.index,
      it: s.it,
      en: s.en,
      ar: s.ar,
      note: s.note,
      tokens: tokenize(s.it),
    })),
    annotations: byForm,
    savedForms,
    progress: toProgressDTO(chapter.progress),
    prevChapterId: position > 0 ? siblings[position - 1]!.id : null,
    nextChapterId: position >= 0 && position < siblings.length - 1 ? siblings[position + 1]!.id : null,
    questionCount: chapter._count.questions,
  };
}

export async function markChapterRead(id: number, day?: string): Promise<ChapterProgressDTO> {
  const chapter = await prisma.chapter.findUnique({ where: { id }, include: { progress: true } });
  if (!chapter) throw notFound("Chapter");
  const d = resolveDay(day);
  const progress = await prisma.$transaction(async (tx) => {
    const firstRead = !chapter.progress?.readAt;
    const p = await tx.userProgress.upsert({
      where: { chapterId: id },
      create: { chapterId: id, readAt: new Date() },
      update: { readAt: chapter.progress?.readAt ?? new Date() },
    });
    if (firstRead) await logActivity(tx, d, "chaptersRead");
    return p;
  });
  return toProgressDTO(progress)!;
}
