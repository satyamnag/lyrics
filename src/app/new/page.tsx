import Link from "next/link";
import { Suspense } from "react";

import { LyricEditor } from "@/components/lyric-editor";
import { ReadOnlyNotice } from "@/components/read-only-notice";
import { canonicalSiteUrl, isReadOnly, readOnlyReason } from "@/lib/config";
import { getYearOptions } from "@/lib/data";
import { formatDateMedium, isIsoDate, todayIso } from "@/lib/dates";
import type { LyricDraft } from "@/lib/types";

export const metadata = {
  title: "Add a lyric",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function NewLyricPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<EditorSkeleton />}>
        <NewScreen searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  // Touch the data layer first: that keeps "today" out of the prerendered shell.
  const years = await getYearOptions();

  const requested = typeof params.date === "string" ? params.date : "";
  const date = isIsoDate(requested) ? requested : todayIso();

  const initial: LyricDraft = {
    date,
    title: "",
    titleEn: "",
    variant: "",
    rows: [[""]],
  };

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-faint">
        <Link className="link" href="/">
          Calendar
        </Link>
        <span aria-hidden="true">/</span>
        <Link className="link" href={`/day/${date}`}>
          {formatDateMedium(date)}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-ink-soft">add</span>
      </nav>

      <header>
        <p className="eyebrow">New entry</p>
        <h1 className="display text-2xl text-ink sm:text-3xl">Add a lyric for {formatDateMedium(date)}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
          Fill in the lyrics below. One row per line; use “+ Column” if you also want transliteration or
          translation columns, and “+ Paragraph break” to separate stanzas. The archive holds {years.length}{" "}
          {years.length === 1 ? "year" : "years"} of lyrics.
        </p>
      </header>

      {isReadOnly() ? (
        <ReadOnlyNotice reason={readOnlyReason()} canonicalUrl={canonicalSiteUrl()} />
      ) : (
        <LyricEditor mode="create" initial={initial} backHref={`/day/${date}`} />
      )}
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-4 w-44 animate-pulse rounded bg-parchment-deep" />
      <div className="h-9 w-2/3 animate-pulse rounded-lg bg-parchment-deep" />
      <div className="surface h-36 animate-pulse" />
      <div className="surface h-64 animate-pulse" />
      <span className="sr-only">Loading the editor…</span>
    </div>
  );
}
