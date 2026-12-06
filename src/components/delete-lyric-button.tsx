"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { deleteLyric } from "@/app/actions";

export function DeleteLyricButton({
  id,
  date,
  label,
}: {
  id: string;
  date: string;
  label: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleDelete() {
    const confirmed = window.confirm(
      `Delete “${label}” from ${date}?\n\nA snapshot is kept in the version history, so this can be undone.`,
    );
    if (!confirmed) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteLyric(id);
      if (!result.ok) {
        setError(result.error ?? "Could not delete this lyric.");
        return;
      }
      router.push(`/day/${date}`);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" className="btn btn-sm btn-danger" onClick={handleDelete} disabled={pending}>
        {pending ? "Deleting…" : "Delete"}
      </button>
      {error ? (
        <p role="alert" className="max-w-64 text-right text-xs font-medium text-maroon">
          {error}
        </p>
      ) : null}
    </div>
  );
}
