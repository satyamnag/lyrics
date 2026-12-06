"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { lockEditing, unlockEditing } from "@/app/actions";

/**
 * Both states are always rendered and toggled with `hidden`. Swapping one
 * subtree for another mid-hydration makes React report a mismatch, so the DOM
 * shape stays the same and only the `hidden` attribute changes.
 */
export function UnlockForm({ unlocked }: { unlocked: boolean }) {
  const router = useRouter();
  const keyFieldId = `edit-key-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (key.length === 0) return;
    setError(null);
    startTransition(async () => {
      const result = await unlockEditing(key);
      if (!result.ok) {
        setError(result.error ?? "That key is not correct.");
        return;
      }
      setKey("");
      router.refresh();
    });
  }

  function lock() {
    startTransition(async () => {
      await lockEditing();
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <form onSubmit={submit} hidden={unlocked} className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1">
          <label className="field-label" htmlFor={keyFieldId}>
            Edit key
          </label>
          <input
            id={keyFieldId}
            type="password"
            className="input"
            value={key}
            autoComplete="current-password"
            onChange={(event) => setKey(event.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={pending || key.length === 0}>
          {pending ? "Checking…" : "Unlock editing"}
        </button>
        {error ? (
          <p role="alert" className="w-full text-xs font-medium text-maroon">
            {error}
          </p>
        ) : null}
      </form>

      <div hidden={!unlocked} className="flex flex-wrap items-center gap-2">
        <span className="chip chip-warn">Editing unlocked on this browser</span>
        <button type="button" className="btn btn-sm" onClick={lock} disabled={pending}>
          Lock editing again
        </button>
      </div>
    </div>
  );
}
