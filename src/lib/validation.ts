import { z } from "zod";
import { GRADES } from "./srs";

export const LEVELS = ["A1", "A2", "B1"] as const;
export type Level = (typeof LEVELS)[number];

export const levelQuery = z.object({
  level: z.enum(LEVELS).optional(),
});

export const slugParam = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,64}$/, "Invalid book slug"),
});

export const idParam = z.object({
  id: z.coerce
    .number({ error: "Id must be a number" })
    .int("Id must be an integer")
    .positive("Id must be positive")
    .max(2_147_483_647),
});

// A word form: letters (any script incl. accents), optional elision apostrophe.
export const formParam = z.object({
  form: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)*['’]?$/u, "Invalid word form"),
});

export const saveWordBody = z
  .object({
    form: formParam.shape.form,
    sentenceId: z.number().int().positive(),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const vocabularyQuery = z.object({
  status: z.enum(["new", "learning", "review", "mastered"]).optional(),
});

export const reviewQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const reviewBody = z
  .object({
    grade: z.enum(GRADES),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const quizSubmitBody = z
  .object({
    answers: z
      .array(
        z
          .object({
            questionId: z.number().int().positive(),
            answer: z.string().trim().max(200),
          })
          .strict(),
      )
      .min(1)
      .max(50)
      .refine((a) => new Set(a.map((x) => x.questionId)).size === a.length, {
        message: "Each question may be answered once",
      }),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const dayBody = z
  .object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() })
  .strict();

export const quizOptions = z.array(z.string().min(1)).max(8);

export type SaveWordBody = z.infer<typeof saveWordBody>;
export type QuizSubmitBody = z.infer<typeof quizSubmitBody>;
