"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Lyrics archive error:", error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center">
      <p className="eyebrow">Something broke</p>
      <h1 className="display mt-1 text-3xl text-ink">This page could not be loaded</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-soft">
        The archive hit an unexpected error. Nothing was deleted — your lyrics are still in{" "}
        <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">data/lyrics</code>.
      </p>
      {error.digest ? <p className="mt-2 text-xs text-ink-faint">Reference: {error.digest}</p> : null}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" className="btn btn-primary" onClick={reset}>
          Try again
        </button>
        <Link href="/" className="btn">
          Open the calendar
        </Link>
      </div>
    </div>
  );
}
