import { prisma } from "../db";
import { normalise } from "../tokenize";
import { toAnnotationDTO } from "./mappers";
import type { AnnotationDTO } from "./types";

export async function getWord(form: string): Promise<(AnnotationDTO & { savedId: number | null }) | null> {
  const a = await prisma.wordAnnotation.findUnique({
    where: { form: normalise(form) },
    include: { saved: { select: { id: true } } },
  });
  if (!a) return null;
  return { ...toAnnotationDTO(a), savedId: a.saved?.id ?? null };
}
