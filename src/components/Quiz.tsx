"use client";

import Link from "next/link";
import { useState } from "react";
import { apiFetch, localDay } from "@/lib/client";
import type { QuizQuestionDTO, QuizResultDTO } from "@/lib/services/types";
import { ArabicText } from "./ArabicText";

const KIND_LABEL: Record<string, string> = {
  choice: "Choose the answer",
  cloze: "Fill the gap",
  translate: "Pick the translation",
};

export function Quiz({
  chapterId,
  questions,
  nextHref,
  bookHref,
}: {
  chapterId: number;
  questions: QuizQuestionDTO[];
  nextHref: string | null;
  bookHref: string;
}) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [result, setResult] = useState<QuizResultDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (questions.length === 0) {
    return (
      <div className="safe-x" data-testid="quiz-empty">
        <p className="rounded-2xl border border-line bg-card p-4 text-muted">This chapter has no quiz yet.</p>
      </div>
    );
  }

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const { result: r } = await apiFetch<{ result: QuizResultDTO }>(`/api/chapters/${chapterId}/quiz`, {
        method: "POST",
        body: {
          answers: questions.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? "" })),
          day: localDay(),
        },
      });
      setResult(r);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check your answers");
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <QuizResults
        result={result}
        questions={questions}
        nextHref={nextHref}
        bookHref={bookHref}
        onRetry={() => {
          setResult(null);
          setAnswers({});
          setStep(0);
        }}
      />
    );
  }

  const q = questions[step]!;
  const last = step === questions.length - 1;
  const chosen = answers[q.id];

  return (
    <div className="safe-x" data-testid="quiz">
      <div className="mb-4 flex items-center gap-2" aria-hidden>
        {questions.map((x, i) => (
          <span
            key={x.id}
            className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-accent" : i === step ? "bg-accent/60" : "bg-line"}`}
          />
        ))}
      </div>
      <fieldset key={q.id} className="animate-fade-in">
        <legend className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
          Question {step + 1} of {questions.length} · {KIND_LABEL[q.kind] ?? "Answer"}
        </legend>
        <p lang="it" className="font-serif text-2xl leading-snug font-semibold" data-testid="quiz-prompt">
          {q.prompt}
        </p>
        {q.promptEn && (
          <p lang="en" className="mt-1 text-sm text-muted">
            {q.promptEn}
          </p>
        )}
        <div className="mt-5 flex flex-col gap-2" role="radiogroup" aria-label="Answers">
          {q.options.map((opt) => {
            const isChosen = chosen === opt;
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={isChosen}
                onClick={() => setAnswers((a) => ({ ...a, [q.id]: opt }))}
                className={`flex min-h-12 items-center rounded-xl border-2 px-4 py-2 text-left text-lg ${
                  isChosen ? "border-accent bg-accent-soft font-semibold text-accent-dark" : "border-line bg-card"
                }`}
              >
                <span lang="it">{opt}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="mt-4 text-sm text-accent-dark">
          {error}. Please try again.
        </p>
      )}

      <div className="mt-6 flex gap-2">
        {step > 0 && (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="flex min-h-12 items-center rounded-xl border border-line px-5 font-medium"
          >
            Back
          </button>
        )}
        {last ? (
          <button
            type="button"
            onClick={submit}
            disabled={!chosen || submitting}
            data-testid="quiz-submit"
            className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-accent font-semibold text-white disabled:opacity-50"
          >
            {submitting ? "Checking…" : "Check answers"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setStep((s) => s + 1)}
            disabled={!chosen}
            data-testid="quiz-next"
            className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-accent font-semibold text-white disabled:opacity-50"
          >
            Next
          </button>
        )}
      </div>
    </div>
  );
}

function QuizResults({
  result,
  questions,
  nextHref,
  bookHref,
  onRetry,
}: {
  result: QuizResultDTO;
  questions: QuizQuestionDTO[];
  nextHref: string | null;
  bookHref: string;
  onRetry: () => void;
}) {
  const prompts = new Map(questions.map((q) => [q.id, q]));
  return (
    <div className="safe-x" data-testid="quiz-results">
      <div
        className={`rounded-2xl p-5 text-center ${result.passed ? "bg-olive-soft text-olive" : "bg-accent-soft text-accent-dark"}`}
        role="status"
      >
        <p className="text-4xl" aria-hidden>
          {result.passed ? "🎉" : "💪"}
        </p>
        <p className="mt-1 text-2xl font-semibold" data-testid="quiz-score">
          {result.score} / {result.total}
        </p>
        <p className="mt-1 font-medium">{result.passed ? "Chapter complete. Bravo!" : "Almost. Read it again and retry."}</p>
      </div>

      <ol className="mt-5 flex flex-col gap-3">
        {result.results.map((r, i) => {
          const q = prompts.get(r.questionId);
          return (
            <li key={r.questionId} className="rounded-2xl border border-line bg-card p-4" data-testid={`result-${i}`}>
              <p className="flex items-start gap-2">
                <span aria-hidden className={r.correct ? "text-olive" : "text-accent-dark"}>
                  {r.correct ? "✓" : "✗"}
                </span>
                <span lang="it" className="font-medium">{q?.prompt}</span>
              </p>
              <p className="mt-2 text-sm">
                <span className="sr-only">{r.correct ? "Correct." : "Incorrect."} </span>
                Answer: <span lang="it" className="font-semibold">{r.answer}</span>
                {!r.correct && r.given && (
                  <>
                    {" "}
                    · you chose <span lang="it">{r.given}</span>
                  </>
                )}
              </p>
              <p className="mt-1 text-sm text-muted">{r.explanation}</p>
              {r.explanationAr && <ArabicText className="mt-1 text-[0.95rem]">{r.explanationAr}</ArabicText>}
            </li>
          );
        })}
      </ol>

      <div className="mt-6 flex flex-col gap-2">
        {result.passed && nextHref ? (
          <Link
            href={nextHref}
            data-testid="next-chapter"
            className="flex min-h-12 items-center justify-center rounded-xl bg-accent font-semibold text-white"
          >
            Next chapter
          </Link>
        ) : null}
        {!result.passed && (
          <button
            type="button"
            onClick={onRetry}
            className="flex min-h-12 items-center justify-center rounded-xl bg-accent font-semibold text-white"
          >
            Try again
          </button>
        )}
        <Link href="/review" className="flex min-h-12 items-center justify-center rounded-xl border border-line font-medium">
          Review my words
        </Link>
        <Link href={bookHref} className="flex min-h-11 items-center justify-center text-sm font-medium text-accent">
          Back to the book
        </Link>
      </div>
    </div>
  );
}
