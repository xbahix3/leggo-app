import Link from "next/link";
import type { StatsDTO } from "@/lib/services/types";

export function StatsStrip({ stats }: { stats: StatsDTO }) {
  const items = [
    { label: "Day streak", value: stats.streak, icon: "🔥", testId: "stat-streak" },
    { label: "Saved words", value: stats.savedWords, icon: "🔖", testId: "stat-saved" },
    { label: "Chapters done", value: `${stats.chaptersCompleted}/${stats.totalChapters}`, icon: "✅", testId: "stat-chapters" },
  ];
  return (
    <section aria-label="Your progress" className="safe-x">
      <ul className="grid grid-cols-3 gap-2">
        {items.map((it) => (
          <li key={it.label} className="rounded-2xl border border-line bg-card px-2 py-3 text-center">
            <div className="text-xl font-semibold tabular-nums" data-testid={it.testId}>
              <span aria-hidden className="mr-1 text-base">{it.icon}</span>
              {it.value}
            </div>
            <div className="mt-0.5 text-[0.7rem] font-medium tracking-wide text-muted uppercase">{it.label}</div>
          </li>
        ))}
      </ul>
      {stats.dueWords > 0 && (
        <Link
          href="/review"
          className="mt-3 flex min-h-11 items-center justify-between rounded-2xl bg-accent px-4 py-3 font-medium text-white"
          data-testid="due-banner"
        >
          <span>
            {stats.dueWords} {stats.dueWords === 1 ? "word" : "words"} ready to review
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}
    </section>
  );
}
