import { handler, json, parse, queryObject } from "@/lib/api";
import { listBooks } from "@/lib/services/books";
import { levelQuery } from "@/lib/validation";

export const GET = handler(async (request: Request) => {
  const { level } = parse(levelQuery, queryObject(request));
  return json({ books: await listBooks(level) });
});
