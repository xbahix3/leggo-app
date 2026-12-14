export interface DictEntry {
  form: string;
  lemma: string;
  pos: string;
  en: string;
  ar: string;
  grammarNote: string;
  gender?: "m" | "f";
  number?: "sg" | "pl";
  cognate?: string;
  falseFriend?: string;
  /** Pronunciation override, syllables joined by "-". */
  syllables?: string;
  /** Pronunciation override, 0-based stressed syllable. */
  stress?: number;
}

export type QuizKind = "choice" | "cloze" | "translate";

export interface QuizContent {
  kind: QuizKind;
  prompt: string;
  promptEn?: string;
  options: string[];
  answer: string;
  explanation: string;
  explanationAr?: string;
}

export interface SentenceContent {
  it: string;
  en: string;
  ar: string;
  note?: string;
}

export interface ChapterContent {
  number: number;
  title: string;
  titleEn: string;
  summaryEn: string;
  sentences: SentenceContent[];
  quiz: QuizContent[];
}

export interface BookContent {
  slug: string;
  title: string;
  titleEn: string;
  titleAr: string;
  author: string;
  level: "A1" | "A2" | "B1";
  description: string;
  coverEmoji: string;
  coverColor: string;
  order: number;
  chapters: ChapterContent[];
}
