import Link from "next/link";
import { Suspense } from "react";

import { CalendarGrid } from "@/components/calendar-grid";
import { MonthSwitcher } from "@/components/month-switcher";
import { getCalendarView, type CalendarView } from "@/lib/data";
import { formatDateLong, formatMonthLong, isUndatedYear, yearLabel } from "@/lib/dates";

export const metadata = {
  title: "Calendar",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function numberParam(value: string | string[] | undefined): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export default function HomePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<CalendarSkeleton />}>
        <CalendarScreen searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CalendarScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const view = await getCalendarView(numberParam(params.y), numberParam(params.m));

  if (view.years.length === 0) {
    return (
      <section className="surface p-8 text-center">
        <h1 className="display text-2xl">No lyrics yet</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
          The archive is empty. Import the spreadsheets with{" "}
          <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">npm run import</code>, or add the first
          lyric by hand.
        </p>
        <Link href="/new" className="btn btn-primary mt-5">
          Add the first lyric
        </Link>
      </section>
    );
  }

  if (isUndatedYear(view.year)) {
    return <UndatedPanel view={view} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Date-wise archive</p>
          <h1 className="display text-3xl text-ink sm:text-4xl">Lyrics calendar</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <span className="chip">
            {view.yearTotal.toLocaleString("en-US")} in {yearLabel(view.year)}
          </span>
          <span className="chip">{view.monthTotal.toLocaleString("en-US")} in this month</span>
          <Link href={`/day/${view.today}`} className="btn btn-sm">
            Today · {formatDateLong(view.today)}
          </Link>
        </div>
      </div>

      <section className="surface p-3 sm:p-5" aria-label="Calendar">
        <MonthSwitcher
          year={view.year}
          month={view.month}
          years={view.years}
          monthCounts={view.monthCounts}
          today={view.today}
        />
        <hr className="hairline my-4" />
        <CalendarGrid view={view} />
        {view.monthTotal === 0 && view.yearTotal > 0 ? (
          <p className="mt-3 rounded-lg border border-line bg-parchment-deep/50 px-3 py-2 text-xs text-ink-soft">
            Nothing is archived for {formatMonthLong(view.year, view.month)} yet.{" "}
            {(() => {
              const latest = view.monthCounts.reduce(
                (best, count, index) => (count > 0 ? index + 1 : best),
                0,
              );
              return latest > 0 ? (
                <Link className="link" href={`/?y=${view.year}&m=${latest}`}>
                  Jump to {formatMonthLong(view.year, latest)} ({view.monthCounts[latest - 1]} lyrics)
                </Link>
              ) : null;
            })()}
          </p>
        ) : null}
        <p className="mt-3 text-xs text-ink-faint">
          Every day with lyrics is a link. Days marked{" "}
          <span className="chip chip-warn px-1 py-0 text-[0.625rem]">date?</span> come from tabs that carried no
          date, so they are shown on the first of their month.
        </p>
      </section>

      {view.undated.length > 0 ? (
        <section className="surface p-4 sm:p-5" aria-labelledby="undated-heading">
          <h2 id="undated-heading" className="eyebrow mb-1">
            Without an exact date in {view.year}
          </h2>
          <p className="mb-3 text-xs text-ink-faint">
            These tabs had names like “Sheet1” instead of a day, so the month is known but the day is not.
          </p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {view.undated.map((entry) => (
              <li key={entry.id}>
                <Link
                  href={`/lyrics/${entry.id}`}
                  className="flex items-baseline gap-2 rounded-lg border border-transparent px-2 py-1.5 text-sm transition-colors hover:border-line hover:bg-parchment-deep/60"
                >
                  <span className="text-xs tabular-nums text-ink-faint">{entry.date.slice(5)}</span>
                  <span className="telugu truncate text-ink">{entry.title || "(untitled)"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function UndatedPanel({ view }: { view: CalendarView }) {
  const entries = view.undated;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">No date in the source</p>
          <h1 className="display text-3xl text-ink sm:text-4xl">Undated lyrics</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <span className="chip">{entries.length} lyrics without a date</span>
          <Link href="/" className="btn btn-sm">
            Back to the calendar
          </Link>
        </div>
      </div>

      <section className="surface p-4 sm:p-5">
        <p className="text-sm leading-relaxed text-ink-soft">
          These lyrics come from workbooks whose tabs carried no date at all — “Ganesh Songs - Date not
          known.xlsx” and “Govinda Namalu.xlsx”. No date has been invented for them: they are kept here
          as their own group, with the workbook and tab they came from shown on each lyric.
        </p>
      </section>

      <section className="surface p-4 sm:p-5" aria-labelledby="undated-list">
        <h2 id="undated-list" className="eyebrow mb-3">
          All {entries.length} undated lyrics
        </h2>
        <ol className="grid gap-1.5 sm:grid-cols-2">
          {entries.map((entry) => (
            <li key={entry.id}>
              <Link
                href={`/lyrics/${entry.id}`}
                className="flex items-baseline gap-2 rounded-lg border border-transparent px-2 py-1.5 text-sm transition-colors hover:border-line hover:bg-parchment-deep/60"
              >
                <span className="chip chip-warn px-1 py-0 text-[0.625rem]">no date</span>
                <span className="telugu truncate text-ink">{entry.title || "(untitled)"}</span>
                {entry.source ? (
                  <span className="ml-auto shrink-0 text-[0.6875rem] text-ink-faint">
                    {entry.source.file} · {entry.source.sheet}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-xs text-ink-faint">
        Know when one of these was written? Open it, choose a real date and save — the edit key is
        described on the About page.
      </p>
    </div>
  );
}

function CalendarSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-9 w-64 animate-pulse rounded-lg bg-parchment-deep" />
      <div className="surface p-4 sm:p-5">
        <div className="h-8 w-52 animate-pulse rounded-lg bg-parchment-deep" />
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {Array.from({ length: 35 }).map((_, index) => (
            <div key={index} className="h-20 animate-pulse rounded-lg bg-parchment-deep/70" />
          ))}
        </div>
      </div>
      <span className="sr-only">Loading the calendar…</span>
    </div>
  );
}
