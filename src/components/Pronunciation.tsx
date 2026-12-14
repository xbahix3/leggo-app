import type { Pronunciation as P } from "@/lib/syllables";

export function PronunciationGuide({ p }: { p: P }) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="pronunciation">
      <span className="text-xs font-semibold tracking-wide text-muted uppercase">Say it</span>
      <span className="flex flex-wrap gap-1" aria-label={`Syllables: ${p.guide}, stress on syllable ${p.stress + 1}`}>
        {p.syllables.map((s, i) => (
          <span
            key={`${s}-${i}`}
            className={`rounded-md px-2 py-0.5 font-mono text-sm ${
              i === p.stress && p.syllables.length > 1 ? "bg-accent text-white" : "bg-paper text-ink"
            }`}
          >
            {i === p.stress && p.syllables.length > 1 ? s.toUpperCase() : s}
          </span>
        ))}
      </span>
      <span className="font-mono text-sm text-muted">/{p.guide}/</span>
    </div>
  );
}
