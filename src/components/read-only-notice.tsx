import Link from "next/link";

/**
 * Explains that this copy of the archive cannot be written to, and what to do
 * instead. Rendered only when `isReadOnly()` is true. When the writable copy is
 * known (`LYRICS_CANONICAL_URL`) it links straight to it.
 */
export function ReadOnlyNotice({
  reason,
  canonicalUrl = null,
  className = "",
}: {
  reason: string | null;
  canonicalUrl?: string | null;
  className?: string;
}) {
  if (!reason) return null;

  return (
    <aside
      className={`rounded-xl border border-[#e0c48c] bg-[#fdf3dd] px-4 py-3 text-sm leading-relaxed text-[#7a5410] ${className}`}
    >
      <p className="font-semibold">Read-only archive</p>
      <p className="mt-1">{reason}</p>
      {canonicalUrl ? (
        <p className="mt-1">
          To add or edit lyrics, use the up-to-date copy at{" "}
          <a className="font-semibold underline underline-offset-2" href={canonicalUrl}>
            {canonicalUrl}
          </a>
          .
        </p>
      ) : null}
      <p className="mt-1 text-[0.8125rem]">
        Everything here can be browsed, searched and copied. To edit on your own machine, run{" "}
        <code className="rounded bg-[#f6e7c6] px-1.5 py-0.5 text-xs">npm run dev</code>, or host it
        somewhere with a persistent disk — see{" "}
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
