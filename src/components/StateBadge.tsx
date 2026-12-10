import { STATE_TONE, type State } from "@/lib/status";

/** Būsena visada rodoma žodžiu, ne vien spalva (prieinamumas). */
export function StateBadge({ state, label, className = "" }: { state: State; label: string; className?: string }) {
  const t = STATE_TONE[state];
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13px] font-semibold whitespace-nowrap ring-1 ring-inset ${t.bg} ${t.text} ${t.ring} ${className}`}>
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${t.dot}`} />
      {label}
    </span>
  );
}
