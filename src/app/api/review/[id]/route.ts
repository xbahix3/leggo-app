import { handler, json, parse, readJson } from "@/lib/api";
import { gradeCard } from "@/lib/services/review";
import { idParam, reviewBody } from "@/lib/validation";

export const POST = handler(async (request: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = parse(idParam, await ctx.params);
  const { grade, day } = parse(reviewBody, await readJson(request));
  return json({ word: await gradeCard(id, grade, { day }) });
});
