import { tokenize } from "@/lib/tokenize";

/** An Italian sentence with one word form highlighted. */
export function HighlightedSentence({ text, form, className = "" }: { text: string; form: string; className?: string }) {
  return (
    <p lang="it" className={className}>
      {tokenize(text).map((t) =>
        t.kind === "word" && t.norm === form ? (
          <mark key={t.index} className="rounded bg-accent-soft px-0.5 text-accent-dark">
            {t.text}
          </mark>
        ) : (
          <span key={t.index}>{t.text}</span>
        ),
      )}
    </p>
  );
}
