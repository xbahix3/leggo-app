"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, localDay } from "@/lib/client";
import type { VocabCardDTO } from "@/lib/services/types";
import { GRADES, intervalLabel, schedule, type Grade } from "@/lib/srs";
import { ArabicText } from "./ArabicText";
import { HighlightedSentence } from "./HighlightedSentence";
import { PronunciationGuide } from "./Pronunciation";
import { StatusChip } from "./StatusChip";

type Queue = { cards: VocabCardDTO[]; dueCount: number; totalSaved: number; nextDueAt: string | null };

const GRADE_STYLE: Record<Grade, string> = {
  again: "border-accent-dark/30 text-accent-dark",
  hard: "border-gold/60 text-ink",
  good: "border-olive/40 text-olive",
  easy: "border-sky/40 text-sky",
};

export function Flashcards() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [tally, setTally] = useState<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 });
  const [mastered, setMastered] = useState(0);
  const touchX = useRef<number | null>(null);
  const [dragX, setDragX] = useState(0);

  const load = useCallback(async () => {
    setLoadError(null);
    setQueue(null);
    try {
      const q = await apiFetch<Queue>("/api/review?limit=20");
      setQueue(q);
      setPos(0);
      setFlipped(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load your cards");
    }
  }, []);

  useEffect(() => {
    // Fetch on mount: data loading from an external API, not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const card = queue?.cards[pos];

  const grade = useCallback(
    async (g: Grade) => {
      if (!card || busy) return;
      setBusy(true);
      setGradeError(null);
      try {
        const { word } = await apiFetch<{ word: VocabCardDTO }>(`/api/review/${card.id}`, {
          method: "POST",
          body: { grade: g, day: localDay() },
        });
        setTally((t) => ({ ...t, [g]: t[g] + 1 }));
        if (word.status === "mastered" && card.status !== "mastered") setMastered((m) => m + 1);
        setPos((p) => p + 1);
        setFlipped(false);
      } catch (err) {
        setGradeError(err instanceof Error ? err.message : "Could not save your answer");
      } finally {
        setBusy(false);
      }
    },
    [card, busy],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card) return;
      if (e.key === " " || e.key === "Enter") {
        if (!flipped) {
          e.preventDefault();
          setFlipped(true);
        }
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        void grade(GRADES[Number(e.key) - 1]!);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, flipped, grade]);

  if (loadError) {
    return (
      <div className="safe-x" role="alert">
        <p className="rounded-2xl border border-line bg-card p-4">{loadError}</p>
        <button type="button" onClick={load} className="mt-3 flex min-h-11 items-center rounded-xl border border-line px-5 font-medium">
          Try again
        </button>
      </div>
    );
  }

  if (!queue) {
    return (
      <div className="safe-x" aria-busy="true" aria-label="Loading cards">
        <div className="skeleton h-80 rounded-3xl" />
        <div className="mt-4 grid grid-cols-4 gap-2">
          {GRADES.map((g) => (
            <div key={g} className="skeleton h-14 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (queue.totalSaved === 0) {
    return (
      <div className="safe-x" data-testid="review-empty">
        <div className="rounded-2xl border border-dashed border-line bg-card p-6 text-center">
          <p className="text-4xl" aria-hidden>
            📚
          </p>
          <p className="mt-2 font-semibold">No saved words yet</p>
          <p className="mt-1 text-sm text-muted">Tap a word while reading and press Save word. It will show up here.</p>
          <Link href="/" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-medium text-white">
            Start reading
          </Link>
        </div>
      </div>
    );
  }

  if (!card) {
    const reviewed = Object.values(tally).reduce((a, b) => a + b, 0);
    const remaining = queue.dueCount - reviewed;
    return (
      <div className="safe-x" data-testid="review-done">
        <div className="rounded-2xl bg-olive-soft p-6 text-center text-olive" role="status">
          <p className="text-4xl" aria-hidden>
            {reviewed > 0 ? "✨" : "☕️"}
          </p>
          <p className="mt-2 text-lg font-semibold">{reviewed > 0 ? `${reviewed} cards reviewed` : "Nothing due right now"}</p>
          {reviewed > 0 && (
            <p className="mt-1 text-sm" data-testid="review-tally">
              {tally.again} again · {tally.hard} hard · {tally.good} good · {tally.easy} easy
              {mastered > 0 ? ` · ${mastered} newly mastered` : ""}
            </p>
          )}
          {reviewed === 0 && queue.nextDueAt && (
            <p className="mt-1 text-sm">Next card in {intervalLabel(new Date(), new Date(queue.nextDueAt))}.</p>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          {remaining > 0 && (
            <button
              type="button"
              onClick={load}
              className="flex min-h-12 items-center justify-center rounded-xl bg-accent font-semibold text-white"
            >
              Review {remaining} more
            </button>
          )}
          <Link href="/vocab" className="flex min-h-12 items-center justify-center rounded-xl border border-line font-medium">
            See all saved words
          </Link>
          <Link href="/" className="flex min-h-11 items-center justify-center text-sm font-medium text-accent">
            Keep reading
          </Link>
        </div>
      </div>
    );
  }

  const a = card.annotation;
  const now = new Date();
  const state = {
    ease: card.ease,
    intervalDays: card.intervalDays,
    repetitions: card.repetitions,
    lapses: card.lapses,
    status: card.status,
    dueAt: new Date(card.dueAt),
    lastReviewedAt: card.lastReviewedAt ? new Date(card.lastReviewedAt) : null,
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (touchX.current === null || !flipped) return;
    setDragX((e.touches[0]?.clientX ?? touchX.current) - touchX.current);
  };
  const onTouchEnd = () => {
    const dx = dragX;
    touchX.current = null;
    setDragX(0);
    if (!flipped) return;
    if (dx > 80) void grade("good");
    else if (dx < -80) void grade("again");
  };

  return (
    <div className="safe-x" data-testid="flashcards">
      <div className="mb-3 flex items-center justify-between text-sm text-muted">
        <span data-testid="review-progress">
          Card {pos + 1} of {queue.cards.length}
        </span>
        <StatusChip status={card.status} />
      </div>

      <div
        className="card-scene"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{
          transform: dragX ? `translateX(${dragX}px) rotate(${dragX / 40}deg)` : undefined,
          transition: dragX ? "none" : "transform 200ms ease",
        }}
      >
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          aria-label={flipped ? "Show the Italian side" : "Show the answer"}
          data-testid="flashcard"
          data-flipped={flipped}
          className="block min-h-80 w-full rounded-3xl border border-line bg-card p-5 text-left shadow-sm"
        >
          {!flipped ? (
            <div className="flex min-h-70 flex-col justify-between" data-testid="card-front">
              <div>
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">Italian</p>
                <p lang="it" className="mt-2 font-serif text-4xl font-semibold break-words">
                  {a.form}
                </p>
                <div className="mt-3">
                  <PronunciationGuide p={a.pronunciation} />
                </div>
              </div>
              <div>
                <HighlightedSentence text={card.context.it} form={a.form} className="font-serif text-lg leading-relaxed" />
                <p className="mt-1 text-xs text-muted">
                  {card.context.bookTitle} · {card.context.chapterTitle}
                </p>
                <p className="mt-4 text-center text-sm font-medium text-accent">Tap to reveal</p>
              </div>
            </div>
          ) : (
            <div className="flex min-h-70 flex-col gap-3" data-testid="card-back">
              <p lang="it" className="font-serif text-2xl font-semibold">
                {a.form} <span className="text-base font-normal text-muted">· {a.pos}</span>
              </p>
              <div className="rounded-2xl bg-sky-soft p-3">
                <p lang="en" className="text-lg font-medium" data-testid="card-en">
                  {a.en}
                </p>
                {a.cognate && <p className="mt-1 text-sm">🔗 {a.cognate}</p>}
              </div>
              <div className="rounded-2xl bg-olive-soft p-3">
                <ArabicText className="text-xl font-medium" testId="card-ar">
                  {a.ar}
                </ArabicText>
              </div>
              <p lang="en" className="text-sm leading-relaxed">
                {a.grammarNote}
              </p>
              <p lang="en" className="text-sm text-muted">
                “{card.context.en}”
              </p>
            </div>
          )}
        </button>
      </div>

      {flipped ? (
        <>
          <div className="mt-4 grid grid-cols-4 gap-2" role="group" aria-label="How well did you know it?">
            {GRADES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => grade(g)}
                disabled={busy}
                data-testid={`grade-${g}`}
                className={`flex min-h-14 flex-col items-center justify-center rounded-xl border-2 bg-card text-sm font-semibold capitalize disabled:opacity-50 ${GRADE_STYLE[g]}`}
              >
                {g}
                <span className="text-[0.7rem] font-normal text-muted">{intervalLabel(now, schedule(state, g, now).dueAt)}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-xs text-muted">Swipe right for good, left for again.</p>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setFlipped(true)}
          data-testid="reveal"
          className="mt-4 flex min-h-14 w-full items-center justify-center rounded-xl bg-accent font-semibold text-white"
        >
          Show answer
        </button>
      )}
      {gradeError && (
        <p role="alert" className="mt-3 text-sm text-accent-dark">
          {gradeError}. Please try again.
        </p>
      )}
    </div>
  );
}
