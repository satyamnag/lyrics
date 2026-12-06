import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CopyPanel } from "@/components/copy-panel";
import { LyricTable } from "@/components/lyric-table";
import { ReadOnlyChip, ReadOnlyNotice } from "@/components/read-only-notice";
import { canonicalSiteUrl, readOnlyReason } from "@/lib/config";
import { getDayView } from "@/lib/data";
import { dateLabel, formatDateMedium, isIsoDate, parseIsoDate, toIsoDate, UNDATED_YEAR } from "@/lib/dates";
import { entryFigures, figureLabel } from "@/lib/figures";
import { variantIsMeaningful } from "@/lib/text";

type Params = Promise<{ date: string }>;

export default function DayPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<DaySkeleton />}>
        <DayScreen params={params} />
      </Suspense>
    </div>
  );
}

async function DayScreen({ params }: { params: Params }) {
  const { date } = await params;
  if (!isIsoDate(date)) notFound();
  const view = await getDayView(date);
  if (!view) notFound();

  const parts = parseIsoDate(date);
  const monthHref = parts ? `/?y=${parts.year}&m=${parts.month}` : "/";
  const monthLabel = parts ? `${parts.year}-${String(parts.month).padStart(2, "0")}` : "";
  // A day whose tabs carried no date must not be shown as an exact day.
  const everyUndated = view.entries.length > 0 && view.entries.every((item) => item.datePrecision !== "day");
  const headline = date.startsWith(String(UNDATED_YEAR))
    ? { eyebrow: "No date in the source", title: "Undated lyrics" }
    : everyUndated
      ? { eyebrow: "Lyrics written in", title: dateLabel(date, "unknown") }
      : { eyebrow: "Lyrics written on", title: formatDateMedium(date) };

  const readOnly = readOnlyReason();
  const canonicalUrl = canonicalSiteUrl();

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-faint">
        <Link className="link" href="/">
          Calendar
        </Link>
        <span aria-hidden="true">/</span>
        <Link className="link" href={monthHref}>
          {monthLabel}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-ink-soft">{date}</span>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{headline.eyebrow}</p>
          <h1 className="display text-3xl text-ink sm:text-4xl">{headline.title}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {view.entries.length === 0
              ? "Nothing archived for this date yet."
              : `${view.entries.length} ${view.entries.length === 1 ? "lyric" : "lyrics"} archived`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {view.previousDate ? (
            <Link href={`/day/${view.previousDate}`} className="btn btn-sm" aria-label={`Previous date with lyrics: ${view.previousDate}`}>
              ← {view.previousDate}
            </Link>
          ) : null}
          {view.nextDate ? (
            <Link href={`/day/${view.nextDate}`} className="btn btn-sm" aria-label={`Next date with lyrics: ${view.nextDate}`}>
              {view.nextDate} →
            </Link>
          ) : null}
          {readOnly ? <ReadOnlyChip reason={readOnly} /> : null}
          {readOnly ? null : (
            <Link href={`/new?date=${date}`} className="btn btn-primary btn-sm">
              + Add a lyric
            </Link>
          )}
        </div>
      </header>

      <ReadOnlyNotice reason={readOnly} canonicalUrl={canonicalUrl} />

      {view.entries.length === 0 ? (
        <section className="surface p-8 text-center">
          <p className="display text-xl text-ink">No lyric recorded on this day</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
            The archive has {view.yearTotal} lyrics in {date.slice(0, 4)}. You can add one for this date, or jump to
            the nearest day that has something.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {readOnly ? null : (
              <Link href={`/new?date=${date}`} className="btn btn-primary">
                Add a lyric for {date}
              </Link>
            )}
            {view.previousDate ? (
              <Link href={`/day/${view.previousDate}`} className="btn">
                Previous: {view.previousDate}
              </Link>
            ) : null}
            {view.nextDate ? (
              <Link href={`/day/${view.nextDate}`} className="btn">
                Next: {view.nextDate}
              </Link>
            ) : null}
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {view.entries.map((entry, index) => (
            <article key={entry.id} className="surface overflow-hidden">
              <header className="flex flex-wrap items-start gap-3 border-b border-line/70 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="eyebrow">
                    Lyric {index + 1} of {view.entries.length}
                    {variantIsMeaningful(entry.variant) ? ` · label ${entry.variant}` : ""}
                  </p>
                  <h2 className="display mt-0.5 text-xl leading-snug text-ink">
                    <Link href={`/lyrics/${entry.id}`} className="underline-offset-4 hover:underline">
                      {entry.title || "(untitled lyric)"}
                    </Link>
                  </h2>
                  {entry.titleEn ? <p className="mt-0.5 text-sm text-ink-soft">{entry.titleEn}</p> : null}
                  {entryFigures(entry).length > 1 ? (
                    <p className="mt-0.5 text-[0.6875rem] text-ink-faint">
                      also mentions{" "}
                      {entryFigures(entry)
                        .filter((id) => id !== entry.figuresPrimary)
                        .map((id) => figureLabel(id))
                        .join(", ")}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {entry.figuresPrimary ? (
                    <Link href={`/figures/${entry.figuresPrimary}`} className="chip">
                      {figureLabel(entry.figuresPrimary)}
                    </Link>
                  ) : null}
                  {entry.datePrecision !== "day" ? <span className="chip chip-warn">date uncertain</span> : null}
                  {entry.origin === "user" ? <span className="chip">added here</span> : null}
                  {readOnly ? null : (
                    <Link href={`/lyrics/${entry.id}/edit`} className="btn btn-sm">
                      Edit
                    </Link>
                  )}
                  <Link href={`/lyrics/${entry.id}`} className="btn btn-sm btn-ghost">
                    Open
                  </Link>
                </div>
              </header>

              <div className="px-4 py-3 sm:px-5">
                <LyricTable rows={entry.rows} columns={entry.columns} />
              </div>

              <footer className="flex flex-wrap items-center gap-3 border-t border-line/70 bg-parchment-deep/25 px-4 py-3 sm:px-5">
                <CopyPanel entry={entry} />
                {entry.source ? (
                  <p className="ml-auto text-xs text-ink-faint">
                    Source: {entry.source.file} · tab “{entry.source.sheet}”
                  </p>
                ) : null}
              </footer>
            </article>
          ))}
        </div>
      )}

      <p className="text-xs text-ink-faint">
        Dates come from the sheet tabs of the original workbooks. About{" "}
        {view.yearTotal.toLocaleString("en-US")} lyrics are archived for {parts ? parts.year : date.slice(0, 4)}.
        {parts ? (
          <>
            {" "}
            <Link className="link" href={`/?y=${parts.year}&m=${parts.month}`}>
              Back to {toIsoDate(parts.year, parts.month, 1).slice(0, 7)}
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
}

function DaySkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-4 w-40 animate-pulse rounded bg-parchment-deep" />
      <div className="h-10 w-80 animate-pulse rounded-lg bg-parchment-deep" />
      <div className="surface h-72 animate-pulse" />
      <span className="sr-only">Loading the lyrics for this date…</span>
    </div>
  );
}
