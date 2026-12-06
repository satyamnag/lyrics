import Link from "next/link";
import { Suspense } from "react";

import { getArchiveView } from "@/lib/data";
import { formatDateLong, isUndatedYear, MONTH_SHORT, yearLabel } from "@/lib/dates";

export const metadata = {
  title: "Archive",
};

export default function ArchivePage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<ArchiveSkeleton />}>
        <ArchiveScreen />
      </Suspense>
    </div>
  );
}

async function ArchiveScreen() {
  const view = await getArchiveView();

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Everything</p>
          <h1 className="display text-3xl text-ink sm:text-4xl">Archive by year</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {view.total.toLocaleString("en-US")} lyrics across {view.years.length}{" "}
            {view.years.length === 1 ? "year" : "years"}
            {view.earliest && view.latest ? `, from ${formatDateLong(view.earliest)} to ${formatDateLong(view.latest)}` : ""}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="chip">{view.datedCount.toLocaleString("en-US")} with an exact date</span>
          <span className="chip chip-warn">{view.undatedCount.toLocaleString("en-US")} without a day</span>
        </div>
      </header>

      <div className="space-y-2.5">
        {view.years.map((year) => (
          <section key={year.year} className="surface p-3.5 sm:p-4" aria-labelledby={`year-${year.year}`}>
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 id={`year-${year.year}`} className="display text-xl text-ink">
                {yearLabel(year.year)}
              </h2>
              <span className="text-xs text-ink-faint">
                {year.count.toLocaleString("en-US")} {year.count === 1 ? "lyric" : "lyrics"}
              </span>
            </div>
            {isUndatedYear(year.year) ? (
              <p className="mt-2 text-xs text-ink-faint">
                Lyrics whose source workbooks carried no date at all.{" "}
                <Link className="link" href={`/?y=${year.year}`}>
                  Open the undated collection
                </Link>
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
                {year.months.map((month) => {
                  const label = MONTH_SHORT[month.month - 1];
                  const active = month.count > 0;
                  return (
                    <Link
                      key={month.month}
                      href={`/?y=${year.year}&m=${month.month}`}
                      className={
                        active
                          ? "flex flex-col items-center rounded-lg border border-line bg-paper px-2 py-1.5 text-[0.8125rem] font-medium text-ink transition-colors hover:border-gold hover:bg-parchment-deep"
                          : "flex flex-col items-center rounded-lg border border-transparent px-2 py-1.5 text-[0.8125rem] font-medium text-ink-faint transition-colors hover:bg-parchment-deep"
                      }
                    >
                      {label}
                      <span className="text-[0.625rem] font-normal text-ink-faint">
                        {active ? month.count : "—"}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>

      <p className="text-xs text-ink-faint">
        Looking for something specific?{" "}
        <Link className="link" href="/search">
          Search all lyrics
        </Link>{" "}
        or read{" "}
        <Link className="link" href="/about">
          how this archive was built
        </Link>
        .
      </p>
    </div>
  );
}

function ArchiveSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-10 w-72 animate-pulse rounded-lg bg-parchment-deep" />
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="surface h-28 animate-pulse" />
      ))}
      <span className="sr-only">Loading the archive index…</span>
    </div>
  );
}
