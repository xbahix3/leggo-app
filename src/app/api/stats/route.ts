import { handler, json, parse, queryObject } from "@/lib/api";
import { getStats } from "@/lib/services/stats";
import { z } from "zod";

const statsQuery = z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });

export const GET = handler(async (request: Request) => {
  const { day } = parse(statsQuery, queryObject(request));
  return json({ stats: await getStats({ day }) });
});
