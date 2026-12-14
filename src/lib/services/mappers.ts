import type { WordAnnotation, UserProgress } from "@/generated/prisma/client";
import { pronounce } from "../syllables";
import type { AnnotationDTO, ChapterProgressDTO } from "./types";

export function toAnnotationDTO(a: WordAnnotation): AnnotationDTO {
  return {
    id: a.id,
    form: a.form,
    lemma: a.lemma,
    pos: a.pos,
    en: a.en,
    ar: a.ar,
    gender: a.gender,
    number: a.number,
    cognate: a.cognate,
    grammarNote: a.grammarNote,
    falseFriend: a.falseFriend,
    pronunciation: pronounce(a.form, { syllables: a.syllables, stress: a.stress }),
  };
}

export function toProgressDTO(p: UserProgress | null | undefined): ChapterProgressDTO | null {
  if (!p) return null;
  return {
    readAt: p.readAt?.toISOString() ?? null,
    quizScore: p.quizScore,
    quizTotal: p.quizTotal,
    completedAt: p.completedAt?.toISOString() ?? null,
  };
}
