import Link from "next/link";

/**
 * Explains that this copy of the archive cannot be written to, and what to do
 * instead. Rendered only when `isReadOnly()` is true.
 */
export function ReadOnlyNotice({ reason, className = "" }: { reason: string | null; className?: string }) {
  if (!reason) return null;

  return (
    <aside
      className={`rounded-xl border border-[#e0c48c] bg-[#fdf3dd] px-4 py-3 text-sm leading-relaxed text-[#7a5410] ${className}`}
    >
      <p className="font-semibold">Read-only archive</p>
      <p className="mt-1">{reason}</p>
      <p className="mt-1 text-[0.8125rem]">
        Everything can be browsed, searched and copied. To add or edit lyrics, run the app yourself with{" "}
        <code className="rounded bg-[#f6e7c6] px-1.5 py-0.5 text-xs">npm run dev</code> or host it somewhere with a
        persistent disk — see{" "}
        <Link className="underline underline-offset-2" href="/about">
          about the data
        </Link>
        .
      </p>
    </aside>
  );
}

/** Compact variant for list headers. */
export function ReadOnlyChip({ reason }: { reason: string | null }) {
  if (!reason) return null;
  return (
    <span className="chip chip-warn" title={reason}>
      read-only
    </span>
  );
}
