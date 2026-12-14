import { handler, json, notFound, parse } from "@/lib/api";
import { getBook } from "@/lib/services/books";
import { slugParam } from "@/lib/validation";

export const GET = handler(async (_request: Request, ctx: { params: Promise<{ slug: string }> }) => {
  const { slug } = parse(slugParam, await ctx.params);
  const book = await getBook(slug);
  if (!book) throw notFound("Book");
  return json({ book });
});
