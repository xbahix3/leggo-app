import { handler, json, notFound, parse } from "@/lib/api";
import { getChapter } from "@/lib/services/chapters";
import { idParam } from "@/lib/validation";

export const GET = handler(async (_request: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = parse(idParam, await ctx.params);
  const chapter = await getChapter(id);
  if (!chapter) throw notFound("Chapter");
  return json({ chapter });
});
