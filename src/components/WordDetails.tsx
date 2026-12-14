import type { AnnotationDTO } from "@/lib/services/types";
import { ArabicText } from "./ArabicText";
import { PronunciationGuide } from "./Pronunciation";

const GENDER: Record<string, string> = { m: "masculine", f: "feminine" };
const NUMBER: Record<string, string> = { sg: "singular", pl: "plural" };

export function WordDetails({ a, surface }: { a: AnnotationDTO; surface?: string }) {
  const chips = [a.pos, a.gender ? GENDER[a.gender] : null, a.number ? NUMBER[a.number] : null].filter(
    Boolean,
  ) as string[];
  return (
    <div className="flex flex-col gap-4" data-testid="word-details">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 lang="it" className="font-serif text-3xl font-semibold" data-testid="word-title">
            {surface ?? a.form}
          </h2>
          {a.lemma.toLowerCase() !== a.form && (
            <span className="text-sm text-muted">
              from <span lang="it" className="font-medium text-ink">{a.lemma}</span>
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap gap-1">
          {chips.map((c) => (
            <span key={c} className="rounded-full bg-paper px-2 py-0.5 text-xs text-muted">
              {c}
            </span>
          ))}
        </div>
        <div className="mt-3">
          <PronunciationGuide p={a.pronunciation} />
        </div>
      </div>

      <section aria-label="English" className="rounded-2xl bg-sky-soft p-3">
        <h3 className="text-xs font-semibold tracking-wide text-sky uppercase">English</h3>
        <p lang="en" className="mt-1 text-lg font-medium" data-testid="word-en">{a.en}</p>
        {a.cognate && (
          <p className="mt-1 text-sm text-ink/80" data-testid="word-cognate">
            <span aria-hidden>🔗 </span>
            <span className="font-medium">Cognate:</span> {a.cognate}
          </p>
        )}
        {a.falseFriend && (
          <p className="mt-1 text-sm font-medium text-accent-dark" data-testid="word-false-friend">
            <span aria-hidden>⚠️ </span>False friend: {a.falseFriend}
          </p>
        )}
      </section>

      <section aria-label="Arabic" className="rounded-2xl bg-olive-soft p-3">
        <ArabicText as="h3" className="text-xs font-semibold text-olive">
          العربية
        </ArabicText>
        <ArabicText className="mt-1 text-xl font-medium" testId="word-ar">
          {a.ar}
        </ArabicText>
      </section>

      <section aria-label="Grammar bridge" className="rounded-2xl border border-line p-3">
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Grammar bridge · IT ↔ EN ↔ AR</h3>
        <p lang="en" className="mt-1 text-[0.95rem] leading-relaxed" data-testid="word-grammar">
          {a.grammarNote}
        </p>
      </section>
    </div>
  );
}
