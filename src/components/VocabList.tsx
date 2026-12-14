"use client";

import { useMemo, useState } from "react";
import { apiFetch } from "@/lib/client";
import type { VocabCardDTO } from "@/lib/services/types";
import type { MasteryStatus } from "@/lib/srs";
import { ArabicText } from "./ArabicText";
import { StatusChip } from "./StatusChip";
import Link from "next/link";

const FILTERS: ("all" | MasteryStatus)[] = ["all", "new", "learning", "review", "mastered"];

export function VocabList({ initial }: { initial: VocabCardDTO[] }) {
  const [words, setWords] = useState(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<number | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: words.length };
    for (const w of words) c[w.status] = (c[w.status] ?? 0) + 1;
    return c;
  }, [words]);
  const shown = filter === "all" ? words : words.filter((w) => w.status === filter);

  const remove = async (w: VocabCardDTO) => {
    setPending(w.id);
    setError(null);
    try {
      await apiFetch(`/api/vocabulary/${w.id}`, { method: "DELETE" });
      setWords((list) => list.filter((x) => x.id !== w.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the word");
    } finally {
      setPending(null);
    }
  };

  if (words.length === 0) {
    return (
      <div className="safe-x" data-testid="vocab-empty">
        <div className="rounded-2xl border border-dashed border-line bg-card p-6 text-center">
          <p className="text-4xl" aria-hidden>
            🔖
          </p>
          <p className="mt-2 font-semibold">Your word list is empty</p>
          <p className="mt-1 text-sm text-muted">Words you save while reading are kept here with the sentence you found them in.</p>
          <Link href="/" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-accent px-5 font-medium text-white">
            Open the library
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="safe-x">
      <div className="-mx-1 flex gap-1 overflow-x-auto pb-2" role="tablist" aria-label="Filter by status" data-scroll-x>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={`flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium capitalize ${
              filter === f ? "bg-ink text-paper" : "bg-card text-muted"
            }`}
          >
            {f} <span className="ml-1 opacity-70">{counts[f] ?? 0}</span>
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mb-2 text-sm text-accent-dark">
          {error}
        </p>
      )}
      {shown.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card p-4 text-sm text-muted" data-testid="vocab-filter-empty">
          No words are “{filter}” yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="vocab-list">
          {shown.map((w) => (
            <li key={w.id} className="rounded-2xl border border-line bg-card p-4" data-testid={`vocab-${w.annotation.form}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span lang="it" className="font-serif text-xl font-semibold">
                      {w.annotation.form}
                    </span>
                    <span lang="en" className="text-muted">
                      {w.annotation.en}
                    </span>
                  </p>
                  <ArabicText className="text-lg">{w.annotation.ar}</ArabicText>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <StatusChip status={w.status} />
                  <button
                    type="button"
                    onClick={() => remove(w)}
                    disabled={pending === w.id}
                    aria-label={`Remove ${w.annotation.form}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full text-muted disabled:opacity-40"
                  >
                    🗑
                  </button>
                </div>
              </div>
              <p lang="it" className="mt-2 text-sm text-ink/80 italic">
                {w.context.it}
              </p>
              <p className="mt-1 text-xs text-muted">
                {w.context.bookTitle} · {w.context.chapterTitle}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
