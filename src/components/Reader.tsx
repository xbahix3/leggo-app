"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { apiFetch, localDay } from "@/lib/client";
import type { ChapterDTO, SentenceDTO } from "@/lib/services/types";
import { ArabicText } from "./ArabicText";
import { BottomSheet } from "./BottomSheet";
import { HighlightedSentence } from "./HighlightedSentence";
import { WordDetails } from "./WordDetails";

type Selection =
  | { kind: "word"; form: string; surface: string; sentenceId: number }
  | { kind: "sentence"; sentenceId: number }
  | null;

type SaveState = "idle" | "saving" | "error";

export function Reader({ chapter }: { chapter: ChapterDTO }) {
  const router = useRouter();
  const [selection, setSelection] = useState<Selection>(null);
  const [saved, setSaved] = useState(() => new Set(chapter.savedForms));
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);

  const sentences = useMemo(() => new Map(chapter.sentences.map((s) => [s.id, s])), [chapter.sentences]);
  const close = useCallback(() => {
    setSelection(null);
    setSaveState("idle");
    setSaveError(null);
  }, []);

  const openWord = (form: string, surface: string, sentenceId: number) => {
    setSaveState("idle");
    setSaveError(null);
    setSelection({ kind: "word", form, surface, sentenceId });
  };

  const save = async (form: string, sentenceId: number) => {
    if (saved.has(form) || saveState === "saving") return;
    setSaveState("saving");
    setSaveError(null);
    setSaved((prev) => new Set(prev).add(form)); // optimistic
    try {
      await apiFetch("/api/vocabulary", { method: "POST", body: { form, sentenceId, day: localDay() } });
      setSaveState("idle");
    } catch (err) {
      setSaved((prev) => {
        const next = new Set(prev);
        next.delete(form);
        return next;
      });
      setSaveState("error");
      setSaveError(err instanceof Error ? err.message : "Could not save the word");
    }
  };

  const finish = async () => {
    setFinishing(true);
    setFinishError(null);
    try {
      await apiFetch(`/api/chapters/${chapter.id}/read`, { method: "POST", body: { day: localDay() } });
      router.push(`/read/${chapter.id}/quiz`);
    } catch (err) {
      setFinishing(false);
      setFinishError(err instanceof Error ? err.message : "Something went wrong");
    }
  };

  const selected = selection ? sentences.get(selection.sentenceId) : undefined;
  const annotation = selection?.kind === "word" ? chapter.annotations[selection.form] : undefined;

  return (
    <>
      <article className="safe-x" aria-label={`Chapter ${chapter.number}: ${chapter.title}`}>
        <p className="mb-4 text-sm text-muted">Tap any word for its meaning. Tap ⋯ for the whole sentence.</p>
        <div className="flex flex-col gap-1" data-testid="reader-text">
          {chapter.sentences.map((s) => (
            <SentenceRow
              key={s.id}
              sentence={s}
              saved={saved}
              annotated={chapter.annotations}
              activeForm={selection?.kind === "word" && selection.sentenceId === s.id ? selection.form : null}
              activeSentence={selection?.kind === "sentence" && selection.sentenceId === s.id}
              onWord={openWord}
              onSentence={() => setSelection({ kind: "sentence", sentenceId: s.id })}
            />
          ))}
        </div>

        <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
          <p className="font-medium">
            {chapter.progress?.readAt ? "You have read this chapter." : "Finished reading?"}
          </p>
          <button
            type="button"
            onClick={finish}
            disabled={finishing}
            data-testid="finish-chapter"
            className="flex min-h-12 items-center justify-center rounded-xl bg-accent px-5 font-semibold text-white disabled:opacity-60"
          >
            {finishing ? "Opening quiz…" : `Take the quiz (${chapter.questionCount} questions)`}
          </button>
          {finishError && (
            <p role="alert" className="text-sm text-accent-dark">
              {finishError}
            </p>
          )}
          <div className="flex justify-between gap-2 text-sm">
            {chapter.prevChapterId ? (
              <Link href={`/read/${chapter.prevChapterId}`} className="flex min-h-11 items-center font-medium text-accent">
                ‹ Previous chapter
              </Link>
            ) : (
              <span />
            )}
            {chapter.nextChapterId && (
              <Link href={`/read/${chapter.nextChapterId}`} className="flex min-h-11 items-center font-medium text-accent">
                Next chapter ›
              </Link>
            )}
          </div>
        </div>
      </article>

      <BottomSheet
        open={selection?.kind === "word" && !!annotation && !!selected}
        onClose={close}
        label="Word details"
        testId="word-sheet"
      >
        {selection?.kind === "word" && annotation && selected && (
          <div className="flex flex-col gap-4 pt-1">
            <WordDetails a={annotation} surface={selection.surface} />
            <section aria-label="In this sentence" className="rounded-2xl bg-paper p-3">
              <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">In this sentence</h3>
              <HighlightedSentence text={selected.it} form={selection.form} className="mt-1 font-serif text-lg" />
              <p lang="en" className="mt-1 text-sm text-muted">{selected.en}</p>
            </section>
            {saved.has(selection.form) ? (
              <div className="flex flex-col gap-2">
                <p
                  className="flex min-h-12 items-center justify-center rounded-xl bg-olive-soft font-semibold text-olive"
                  data-testid="word-saved"
                  role="status"
                >
                  ✓ Saved to your words
                </p>
                <Link href="/vocab" className="flex min-h-11 items-center justify-center text-sm font-medium text-accent">
                  See all saved words
                </Link>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => save(selection.form, selection.sentenceId)}
                disabled={saveState === "saving"}
                data-testid="save-word"
                className="flex min-h-12 items-center justify-center rounded-xl bg-accent font-semibold text-white disabled:opacity-60"
              >
                ＋ Save word
              </button>
            )}
            {saveError && (
              <p role="alert" className="text-sm text-accent-dark">
                {saveError}. Please try again.
              </p>
            )}
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={selection?.kind === "sentence" && !!selected}
        onClose={close}
        label="Sentence translation"
        testId="sentence-sheet"
      >
        {selection?.kind === "sentence" && selected && <SentenceDetails s={selected} />}
      </BottomSheet>
    </>
  );
}

function SentenceRow({
  sentence,
  saved,
  annotated,
  activeForm,
  activeSentence,
  onWord,
  onSentence,
}: {
  sentence: SentenceDTO;
  saved: Set<string>;
  annotated: ChapterDTO["annotations"];
  activeForm: string | null;
  activeSentence: boolean;
  onWord: (form: string, surface: string, sentenceId: number) => void;
  onSentence: () => void;
}) {
  return (
    <div
      className={`flex items-start gap-1 rounded-xl ${activeSentence ? "bg-accent-soft/60" : ""}`}
      data-testid={`sentence-${sentence.index}`}
    >
      <p lang="it" className="reading min-w-0 flex-1 py-1">
        {groupTokens(sentence.tokens).map((group) =>
          group.kind === "space" ? (
            <span key={group.key}>{group.tokens[0]!.text}</span>
          ) : (
            // Words and their punctuation stay on one line ("Sofia." never wraps the full stop alone).
            <span key={group.key} className="whitespace-nowrap">
              {group.tokens.map((t) => {
                if (t.kind !== "word" || !t.norm || !annotated[t.norm]) return <span key={t.index}>{t.text}</span>;
                return (
                  <button
                    key={t.index}
                    type="button"
                    className="word-btn"
                    data-form={t.norm}
                    data-saved={saved.has(t.norm)}
                    data-active={activeForm === t.norm}
                    onClick={() => onWord(t.norm!, t.text, sentence.id)}
                  >
                    {t.text}
                  </button>
                );
              })}
            </span>
          ),
        )}
      </p>
      <button
        type="button"
        onClick={onSentence}
        aria-label={`Translate sentence ${sentence.index + 1}`}
        data-testid={`translate-${sentence.index}`}
        className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg text-muted active:bg-line/60"
      >
        ⋯
      </button>
    </div>
  );
}

type TokenGroup = { kind: "space" | "text"; key: number; tokens: SentenceDTO["tokens"] };

/** Split tokens at spaces so each word keeps its attached punctuation and elisions. */
function groupTokens(tokens: SentenceDTO["tokens"]): TokenGroup[] {
  const groups: TokenGroup[] = [];
  for (const t of tokens) {
    const last = groups.at(-1);
    if (t.kind === "space") groups.push({ kind: "space", key: t.index, tokens: [t] });
    else if (last && last.kind === "text") last.tokens.push(t);
    else groups.push({ kind: "text", key: t.index, tokens: [t] });
  }
  return groups;
}

function SentenceDetails({ s }: { s: SentenceDTO }) {
  return (
    <div className="flex flex-col gap-4 pt-1" data-testid="sentence-details">
      <p lang="it" className="font-serif text-xl leading-relaxed font-medium">
        {s.it}
      </p>
      <section aria-label="English" className="rounded-2xl bg-sky-soft p-3">
        <h3 className="text-xs font-semibold tracking-wide text-sky uppercase">English</h3>
        <p lang="en" className="mt-1 text-lg" data-testid="sentence-en">{s.en}</p>
      </section>
      <section aria-label="Arabic" className="rounded-2xl bg-olive-soft p-3">
        <ArabicText as="h3" className="text-xs font-semibold text-olive">
          العربية
        </ArabicText>
        <ArabicText className="mt-1 text-xl" testId="sentence-ar">
          {s.ar}
        </ArabicText>
      </section>
      {s.note && (
        <section aria-label="Grammar note" className="rounded-2xl border border-line p-3">
          <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Grammar note</h3>
          <p lang="en" className="mt-1 text-[0.95rem] leading-relaxed">{s.note}</p>
        </section>
      )}
    </div>
  );
}
