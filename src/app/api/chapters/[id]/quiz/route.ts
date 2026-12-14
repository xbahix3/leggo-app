import { handler, json, notFound, parse, readJson } from "@/lib/api";
import { getQuiz, submitQuiz } from "@/lib/services/quiz";
import { idParam, quizSubmitBody } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_request: Request, ctx: Ctx) => {
  const { id } = parse(idParam, await ctx.params);
  const quiz = await getQuiz(id);
  if (!quiz) throw notFound("Chapter");
  return json(quiz);
});

export const POST = handler(async (request: Request, ctx: Ctx) => {
  const { id } = parse(idParam, await ctx.params);
  const body = parse(quizSubmitBody, await readJson(request));
  return json({ result: await submitQuiz(id, body.answers, body.day) });
});
