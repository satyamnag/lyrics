"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { restoreLyricVersion } from "@/app/actions";
import type { HistoryItem } from "@/lib/types";

const REASON_LABEL: Record<string, string> = {
  update: "edited",
  move: "moved to another date",
  delete: "deleted",
  restore: "restored",
};

function describeWhen(item: HistoryItem): string {
  if (!item.savedAt) return item.stamp;
  const date = new Date(item.savedAt);
  if (Number.isNaN(date.getTime())) return item.savedAt;
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function HistoryPanel({
  id,
  items,
  readOnly = false,
}: {
  id: string;
  items: HistoryItem[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [busyStamp, setBusyStamp] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <p className="text-sm text-ink-faint">
        No earlier versions yet. A snapshot is saved automatically before every edit or delete.
      </p>
    );
  }

  function restore(stamp: string) {
    setError(null);
    setBusyStamp(stamp);
    startTransition(async () => {
      const result = await restoreLyricVersion(id, stamp);
      setBusyStamp(null);
      if (!result.ok) {
        setError(result.error ?? "Could not restore that version.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-line/70 text-sm">
        {items.map((item) => (
          <li key={item.stamp} className="flex flex-wrap items-center gap-2 py-1.5">
            <span className="font-medium text-ink">{describeWhen(item)}</span>
            <span className="chip">{REASON_LABEL[item.reason] ?? item.reason}</span>
            <span className="text-xs text-ink-faint">version {item.rev}</span>
            {readOnly ? null : (
              <button
                type="button"
                className="btn btn-sm ml-auto"
                onClick={() => restore(item.stamp)}
                disabled={pending}
              >
                {busyStamp === item.stamp ? "Restoring…" : "Restore this version"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-xs font-medium text-maroon">
          {error}
        </p>
      ) : null}
    </div>
  );
}
