import { afterAll, describe, expect, it } from "vitest";
import { seed } from "../../prisma/seed";
import { prisma, resetDatabase } from "../support/db";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("seed", () => {
  it("is deterministic and keeps learner data across re-seeds", async () => {
    await resetDatabase();
    const counts = async () => ({
      books: await prisma.book.count(),
      chapters: await prisma.chapter.count(),
      sentences: await prisma.sentence.count(),
      words: await prisma.wordAnnotation.count(),
      questions: await prisma.quizQuestion.count(),
    });
    const before = await counts();
    expect(before).toMatchObject({ books: 2, chapters: 6 });

    const annotation = await prisma.wordAnnotation.findUniqueOrThrow({ where: { form: "gatto" } });
    const sentence = await prisma.sentence.findFirstOrThrow({ where: { it: { contains: "gatto" } } });
    await prisma.savedVocabulary.create({
      data: { annotationId: annotation.id, sentenceId: sentence.id, dueAt: new Date() },
    });

    await seed(prisma);
    expect(await counts()).toEqual(before);
    const kept = await prisma.savedVocabulary.findMany({ include: { annotation: true, sentence: true } });
    expect(kept).toHaveLength(1);
    expect(kept[0]!.annotation.form).toBe("gatto");
    expect(kept[0]!.sentence.it).toBe(sentence.it);

    await seed(prisma, { reset: true });
    expect(await prisma.savedVocabulary.count()).toBe(0);
  });
});
