import { handler, json, parse, queryObject } from "@/lib/api";
import { dueCards } from "@/lib/services/review";
import { reviewQuery } from "@/lib/validation";

export const GET = handler(async (request: Request) => {
  const { limit } = parse(reviewQuery, queryObject(request));
  return json(await dueCards(limit));
});
