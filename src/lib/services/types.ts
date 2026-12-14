import type { Pronunciation } from "../syllables";
import type { Token } from "../tokenize";
import type { MasteryStatus } from "../srs";

export interface AnnotationDTO {
  id: number;
  form: string;
  lemma: string;
  pos: string;
  en: string;
  ar: string;
  gender: string | null;
  number: string | null;
  cognate: string | null;
  grammarNote: string;
  falseFriend: string | null;
  pronunciation: Pronunciation;
}

export interface SentenceDTO {
  id: number;
  index: number;
  it: string;
  en: string;
  ar: string;
  note: string | null;
  tokens: Token[];
}

export interface ChapterProgressDTO {
  readAt: string | null;
  quizScore: number | null;
  quizTotal: number | null;
  completedAt: string | null;
}

export interface BookSummaryDTO {
  id: number;
  slug: string;
  title: string;
  titleEn: string;
  titleAr: string;
  author: string;
  level: string;
  description: string;
  coverEmoji: string;
  coverColor: string;
  chapterCount: number;
  chaptersCompleted: number;
  chaptersRead: number;
  /** 0..1 */
  progress: number;
  nextChapterId: number | null;
}

export interface ChapterSummaryDTO {
  id: number;
  number: number;
  title: string;
  titleEn: string;
  summaryEn: string;
  sentenceCount: number;
  progress: ChapterProgressDTO | null;
}

export interface ChapterDTO {
  id: number;
  number: number;
  title: string;
  titleEn: string;
  summaryEn: string;
  book: { slug: string; title: string; level: string; chapterCount: number };
  sentences: SentenceDTO[];
  annotations: Record<string, AnnotationDTO>;
  savedForms: string[];
  progress: ChapterProgressDTO | null;
  prevChapterId: number | null;
  nextChapterId: number | null;
  questionCount: number;
}

export interface VocabCardDTO {
  id: number;
  status: MasteryStatus;
  ease: number;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  dueAt: string;
  lastReviewedAt: string | null;
  createdAt: string;
  annotation: AnnotationDTO;
  context: {
    sentenceId: number;
    it: string;
    en: string;
    ar: string;
    chapterId: number;
    chapterTitle: string;
    bookTitle: string;
  };
}

export interface QuizQuestionDTO {
  id: number;
  index: number;
  kind: string;
  prompt: string;
  promptEn: string | null;
  options: string[];
}

export interface QuizResultDTO {
  score: number;
  total: number;
  passed: boolean;
  results: {
    questionId: number;
    correct: boolean;
    given: string;
    answer: string;
    explanation: string;
    explanationAr: string | null;
  }[];
}

export interface StatsDTO {
  streak: number;
  today: string;
  activeToday: boolean;
  savedWords: number;
  masteredWords: number;
  dueWords: number;
  chaptersCompleted: number;
  totalChapters: number;
}
