import type { MasteryStatus } from "@/lib/srs";

const STYLE: Record<MasteryStatus, string> = {
  new: "bg-sky-soft text-sky",
  learning: "bg-accent-soft text-accent-dark",
  review: "bg-gold/20 text-ink",
  mastered: "bg-olive-soft text-olive",
};

export function StatusChip({ status }: { status: MasteryStatus }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${STYLE[status]}`} data-status={status}>
      {status}
    </span>
  );
}
