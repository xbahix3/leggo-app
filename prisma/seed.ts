/**
 * Deterministic seed. Rebuilds all course content from prisma/content in one
 * transaction. Learner data (saved words, progress, streak) is kept unless
 * `--reset` is passed. Fails loudly if any sentence uses a word with no
 * dictionary entry.
 */
import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { books, dictionary } from "./content";
import { normalise, wordForms } from "../src/lib/tokenize";

export function validateContent(): string[] {
  const problems: string[] = [];
  const forms = new Set<string>();
  for (const entry of dictionary) {
    const key = normalise(entry.form);
    if (forms.has(key)) problems.push(`Duplicate dictionary form: ${key}`);
    forms.add(key);
  }
  const slugs = new Set<string>();
  for (const book of books) {
    if (slugs.has(book.slug)) problems.push(`Duplicate book slug: ${book.slug}`);
    slugs.add(book.slug);
    for (const chapter of book.chapters) {
      for (const sentence of chapter.sentences) {
        for (const form of wordForms(sentence.it)) {
          if (!forms.has(form)) problems.push(`No dictionary entry for "${form}" in: ${sentence.it}`);
        }
      }
      for (const q of chapter.quiz) {
        if (!q.options.includes(q.answer)) problems.push(`Quiz answer not in options: ${q.prompt}`);
      }
    }
  }
  return problems;
}

export async function seed(prisma: PrismaClient, { reset = false } = {}): Promise<void> {
  const problems = validateContent();
  if (problems.length > 0) throw new Error(`Content problems:\n${problems.join("\n")}`);

  // Learner data that should survive a content rebuild, keyed by natural keys.
  const keptSaved = reset
    ? []
    : await prisma.savedVocabulary.findMany({
        include: { annotation: true, sentence: { include: { chapter: { include: { book: true } } } } },
      });
  const keptProgress = reset
    ? []
    : await prisma.userProgress.findMany({ include: { chapter: { include: { book: true } } } });

  await prisma.$transaction(async (tx) => {
    await tx.savedVocabulary.deleteMany();
    await tx.userProgress.deleteMany();
    await tx.quizQuestion.deleteMany();
    await tx.sentence.deleteMany();
    await tx.chapter.deleteMany();
    await tx.book.deleteMany();
    await tx.wordAnnotation.deleteMany();
    if (reset) await tx.activityDay.deleteMany();

    for (const e of dictionary) {
      await tx.wordAnnotation.create({
        data: {
          form: normalise(e.form),
          lemma: e.lemma,
          pos: e.pos,
          en: e.en,
          ar: e.ar,
          grammarNote: e.grammarNote,
          gender: e.gender ?? null,
          number: e.number ?? null,
          cognate: e.cognate ?? null,
          falseFriend: e.falseFriend ?? null,
          syllables: e.syllables ?? null,
          stress: e.stress ?? null,
        },
      });
    }

    for (const book of books) {
      await tx.book.create({
        data: {
          slug: book.slug,
          title: book.title,
          titleEn: book.titleEn,
          titleAr: book.titleAr,
          author: book.author,
          level: book.level,
          description: book.description,
          coverEmoji: book.coverEmoji,
          coverColor: book.coverColor,
          order: book.order,
          chapters: {
            create: book.chapters.map((c) => ({
              number: c.number,
              title: c.title,
              titleEn: c.titleEn,
              summaryEn: c.summaryEn,
              sentences: {
                create: c.sentences.map((s, index) => ({ index, it: s.it, en: s.en, ar: s.ar, note: s.note ?? null })),
              },
              questions: {
                create: c.quiz.map((q, index) => ({
                  index,
                  kind: q.kind,
                  prompt: q.prompt,
                  promptEn: q.promptEn ?? null,
                  options: JSON.stringify(q.options),
                  answer: q.answer,
                  explanation: q.explanation,
                  explanationAr: q.explanationAr ?? null,
                })),
              },
            })),
          },
        },
      });
    }

    // Restore learner data where the content still matches.
    for (const p of keptProgress) {
      const chapter = await tx.chapter.findFirst({
        where: { number: p.chapter.number, book: { slug: p.chapter.book.slug } },
      });
      if (!chapter) continue;
      await tx.userProgress.create({
        data: {
          chapterId: chapter.id,
          readAt: p.readAt,
          quizScore: p.quizScore,
          quizTotal: p.quizTotal,
          completedAt: p.completedAt,
        },
      });
    }
    for (const s of keptSaved) {
      const annotation = await tx.wordAnnotation.findUnique({ where: { form: s.annotation.form } });
      const sentence = await tx.sentence.findFirst({
        where: {
          index: s.sentence.index,
          chapter: { number: s.sentence.chapter.number, book: { slug: s.sentence.chapter.book.slug } },
        },
      });
      if (!annotation || !sentence) continue;
      await tx.savedVocabulary.create({
        data: {
          annotationId: annotation.id,
          sentenceId: sentence.id,
          ease: s.ease,
          intervalDays: s.intervalDays,
          repetitions: s.repetitions,
          lapses: s.lapses,
          status: s.status,
          dueAt: s.dueAt,
          lastReviewedAt: s.lastReviewedAt,
          createdAt: s.createdAt,
        },
      });
    }
  });
}

async function main() {
  const url = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
  const prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  const reset = process.argv.includes("--reset");
  try {
    await seed(prisma, { reset });
    const [b, c, s, w, q] = await Promise.all([
      prisma.book.count(),
      prisma.chapter.count(),
      prisma.sentence.count(),
      prisma.wordAnnotation.count(),
      prisma.quizQuestion.count(),
    ]);
    console.log(`Seeded ${b} books, ${c} chapters, ${s} sentences, ${w} dictionary entries, ${q} quiz questions${reset ? " (learner data reset)" : ""}.`);
  } finally {
    await prisma.$disconnect();
  }
}

// Run only when executed directly (not when imported by tests).
if (process.argv[1] && /seed\.ts$/.test(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
