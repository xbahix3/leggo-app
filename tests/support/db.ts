import { prisma } from "@/lib/db";
import { seed } from "../../prisma/seed";

/** Rebuild content and wipe learner data. */
export async function resetDatabase() {
  await seed(prisma, { reset: true });
}

export { prisma };
