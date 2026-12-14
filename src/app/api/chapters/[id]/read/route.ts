import { handler, json, parse, readJson } from "@/lib/api";
import { markChapterRead } from "@/lib/services/chapters";
import { dayBody, idParam } from "@/lib/validation";

export const POST = handler(async (request: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = parse(idParam, await ctx.params);
  const hasBody = request.headers.has("content-type");
  const { day } = hasBody ? parse(dayBody, await readJson(request)) : { day: undefined };
  return json({ progress: await markChapterRead(id, day) });
});
