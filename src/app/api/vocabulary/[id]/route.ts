import { handler, json, parse } from "@/lib/api";
import { deleteSaved } from "@/lib/services/vocabulary";
import { idParam } from "@/lib/validation";

export const DELETE = handler(async (_request: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = parse(idParam, await ctx.params);
  await deleteSaved(id);
  return json({ ok: true });
});
