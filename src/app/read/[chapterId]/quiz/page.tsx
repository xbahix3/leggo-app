import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Quiz } from "@/components/Quiz";
import { getQuiz } from "@/lib/services/quiz";
import { idParam } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ chapterId: string }> };

async function load(params: Props["params"]) {
  const parsed = idParam.safeParse({ id: (await params).chapterId });
  if (!parsed.success) return null;
  return getQuiz(parsed.data.id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const quiz = await load(params);
  return { title: quiz ? `Quiz · ${quiz.chapter.title}` : "Quiz" };
}

export default async function QuizPage({ params }: Props) {
  const quiz = await load(params);
  if (!quiz) notFound();
  const { chapter } = quiz;
  return (
    <>
      <PageHeader
        title="Chapter quiz"
        subtitle={
          <>
            <span lang="it">{chapter.title}</span> · {chapter.bookTitle}
          </>
        }
        back={{ href: `/read/${chapter.id}`, label: "Back to the chapter" }}
      />
      <Quiz
        chapterId={chapter.id}
        questions={quiz.questions}
        nextHref={chapter.nextChapterId ? `/read/${chapter.nextChapterId}` : null}
        bookHref={`/books/${chapter.bookSlug}`}
      />
    </>
  );
}
