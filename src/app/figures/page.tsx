import Link from "next/link";
import { Suspense } from "react";

import { getFigureIndex } from "@/lib/data";

export const metadata = {
  title: "Deities & figures",
};

export default function FiguresPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<FiguresSkeleton />}>
        <FiguresScreen />
      </Suspense>
    </div>
  );
}

async function FiguresScreen() {
  const index = await getFigureIndex();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Filter by subject</p>
          <h1 className="display text-3xl text-ink sm:text-4xl">Deities &amp; figures</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
            Every lyric was read in full and classified by the deity, saint, person or theme it is
            really about. Counts below are lyrics whose <em>main subject</em> is that figure; the
            small number is how many further lyrics mention it in passing.
          </p>
        </div>
        <span className="chip">
          {index.primaryTotal.toLocaleString("en-US")} of {index.total.toLocaleString("en-US")} classified
        </span>
      </header>

      {index.primaryTotal === 0 ? (
        <section className="surface p-6 text-sm text-ink-soft">
          These lyrics have not been classified yet. Run{" "}
          <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">npm run figures:apply</code> after
          classifying them.
        </section>
      ) : null}

      {index.groups.map((group) => (
        <section key={group.id} className="surface p-4 sm:p-5" aria-labelledby={`group-${group.id}`}>
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 id={`group-${group.id}`} className="display text-xl text-ink">
              {group.label}
            </h2>
            <span className="text-xs text-ink-faint">{group.description}</span>
          </div>
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {group.items.map((figure) => (
              <li key={figure.id}>
                <Link
                  href={`/figures/${figure.id}`}
                  className="flex items-baseline gap-2 rounded-lg border border-line/70 bg-paper px-3 py-2 text-sm transition-colors hover:border-gold hover:bg-parchment-deep/60"
                >
                  <span className="truncate font-medium text-ink">{figure.label}</span>
                  <span className="ml-auto shrink-0 tabular-nums text-xs text-ink-soft">{figure.count}</span>
                  {figure.mentions > 0 ? (
                    <span
                      className="shrink-0 text-[0.6875rem] text-ink-faint"
                      title={`${figure.mentions} more lyrics mention ${figure.label}`}
                    >
                      +{figure.mentions}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="text-xs text-ink-faint">
        Classification is a best-effort reading by{" "}
        <code className="rounded bg-parchment-deep px-1 py-0.5">gpt-4.1-mini</code> of the whole lyric — Telugu,
        transliteration and English together — with a confidence score and a quoted line kept for every answer. It
        is a guide, not a verdict: open a lyric to see what it was based on.
      </p>
    </div>
  );
}

function FiguresSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-10 w-72 animate-pulse rounded-lg bg-parchment-deep" />
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="surface h-40 animate-pulse" />
      ))}
      <span className="sr-only">Loading the figures…</span>
    </div>
  );
}
