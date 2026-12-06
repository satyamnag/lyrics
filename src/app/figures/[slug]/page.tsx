import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getFigureView } from "@/lib/data";
import { entryDateLabel, UNDATED_YEAR, yearLabel } from "@/lib/dates";
import type { LyricRecord } from "@/lib/types";

type Params = Promise<{ slug: string }>;

export default function FigurePage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<FigureSkeleton />}>
        <FigureScreen params={params} />
      </Suspense>
    </div>
  );
}

function LyricRow({ entry }: { entry: LyricRecord }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-b border-line/60 py-1.5 last:border-0">
      <Link
        href={`/lyrics/${entry.id}`}
        className="telugu min-w-0 flex-1 truncate text-sm text-ink hover:underline"
        title={entry.title}
      >
        {entry.title || entry.id}
      </Link>
      <span className="shrink-0 text-[0.6875rem] text-ink-faint">{entryDateLabel(entry)}</span>
      {entry.datePrecision !== "day" ? (
        <span className="chip chip-warn px-1 py-0 text-[0.625rem]">date?</span>
      ) : null}
    </li>
  );
}

async function FigureScreen({ params }: { params: Params }) {
  const { slug } = await params;
  const view = await getFigureView(decodeURIComponent(slug));
  if (!view) notFound();

  const years = Array.from(new Set(view.primaryEntries.map((entry) => entry.year))).sort((a, b) => {
    if (a === UNDATED_YEAR) return 1;
    if (b === UNDATED_YEAR) return -1;
    return b - a;
  });

  return (
    <div className="space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-faint">
        <Link className="link" href="/">
          Calendar
        </Link>
        <span aria-hidden="true">/</span>
        <Link className="link" href="/figures">
          Deities &amp; figures
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-ink-soft">{view.label}</span>
      </nav>

      <header className="space-y-1">
        <p className="eyebrow">Lyrics whose main subject is</p>
        <h1 className="display text-3xl text-ink sm:text-4xl">{view.label}</h1>
        <p className="text-sm text-ink-soft">
          {view.primaryEntries.length.toLocaleString("en-US")}{" "}
          {view.primaryEntries.length === 1 ? "lyric" : "lyrics"}
          {years.length > 0 ? ` across ${years.map((year) => yearLabel(year)).join(", ")}` : ""}
          {view.mentionEntries.length > 0
            ? ` · ${view.mentionEntries.length.toLocaleString("en-US")} more mention ${view.label}`
            : ""}
        </p>
        {view.aliases.length > 0 ? (
          <p className="text-xs text-ink-faint">Also known as: {view.aliases.join(", ")}</p>
        ) : null}
      </header>

      {view.primaryEntries.length === 0 ? (
        <section className="surface p-6 text-sm text-ink-soft">
          No lyric has {view.label} as its main subject — only passing mentions. They are listed below.
        </section>
      ) : (
        <section className="surface p-4 sm:p-5" aria-labelledby="primary-heading">
          <h2 id="primary-heading" className="eyebrow mb-2">
            Main subject · newest first
          </h2>
          <ul>
            {view.primaryEntries.map((entry) => (
              <LyricRow key={entry.id} entry={entry} />
            ))}
          </ul>
        </section>
      )}

      {view.mentionEntries.length > 0 ? (
        <details className="surface p-4 sm:p-5">
          <summary className="cursor-pointer text-sm font-semibold text-ink">
            Lyrics that mention {view.label} ({view.mentionEntries.length})
          </summary>
          <p className="mt-2 text-xs text-ink-faint">
            These songs are about something else but name {view.label} in the text.
          </p>
          <ul className="mt-2">
            {view.mentionEntries.map((entry) => (
              <LyricRow key={entry.id} entry={entry} />
            ))}
          </ul>
        </details>
      ) : null}

      {view.related.length > 0 ? (
        <section className="surface p-4 sm:p-5" aria-labelledby="related-heading">
          <h2 id="related-heading" className="eyebrow mb-2">
            Often appears together with
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {view.related.map((figure) => (
              <Link key={figure.id} href={`/figures/${figure.id}`} className="chip hover:border-gold">
                {figure.label}
                <span className="text-ink-faint">{figure.count}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <p className="text-xs text-ink-faint">
        <Link className="link" href="/figures">
          All deities &amp; figures
        </Link>
      </p>
    </div>
  );
}

function FigureSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-4 w-48 animate-pulse rounded bg-parchment-deep" />
      <div className="h-10 w-64 animate-pulse rounded-lg bg-parchment-deep" />
      <div className="surface h-72 animate-pulse" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
