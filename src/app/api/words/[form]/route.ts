import { handler, json, notFound, parse } from "@/lib/api";
import { getWord } from "@/lib/services/words";
import { formParam } from "@/lib/validation";

export const GET = handler(async (_request: Request, ctx: { params: Promise<{ form: string }> }) => {
  const raw = await ctx.params;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw.form);
  } catch {
    decoded = raw.form;
  }
  const { form } = parse(formParam, { form: decoded });
  const word = await getWord(form);
  if (!word) throw notFound("Word");
  return json({ word });
});
