import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CopyPanel } from "@/components/copy-panel";
import { DeleteLyricButton } from "@/components/delete-lyric-button";
import { HistoryPanel } from "@/components/history-panel";
import { LyricColumns } from "@/components/lyric-columns";
import { ReadOnlyNotice } from "@/components/read-only-notice";
import { canonicalSiteUrl, readOnlyReason } from "@/lib/config";
import { getHistoryFor, getLyricView } from "@/lib/data";
import { entryDateLabel, formatTimestamp, parseIsoDate } from "@/lib/dates";
import { entryFigures, figureLabel } from "@/lib/figures";
import { entryCharCount, variantIsMeaningful } from "@/lib/text";

type Params = Promise<{ id: string }>;

export default function LyricPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<LyricSkeleton />}>
        <LyricScreen params={params} />
      </Suspense>
    </div>
  );
}

async function LyricScreen({ params }: { params: Params }) {
  const { id } = await params;
  const view = await getLyricView(decodeURIComponent(id));
  if (!view) notFound();

  const { entry } = view;
  const history = await getHistoryFor(entry.id);
  const parts = parseIsoDate(entry.date);
  const monthHref = parts ? `/?y=${parts.year}&m=${parts.month}` : "/";
  const lines = entry.rows.filter((row) => row.length > 0).length;
  const readOnly = readOnlyReason();
  const figures = entryFigures(entry);
  const canonicalUrl = canonicalSiteUrl();

  return (
    <article className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-faint">
        <Link className="link" href="/">
          Calendar
        </Link>
        <span aria-hidden="true">/</span>
        <Link className="link" href={monthHref}>
          {entry.date.slice(0, 7)}
        </Link>
        <span aria-hidden="true">/</span>
        <Link className="link" href={`/day/${entry.date}`}>
          {entryDateLabel(entry)}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-ink-soft">lyric</span>
      </nav>

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/day/${entry.date}`} className="chip">
            {entryDateLabel(entry)}
          </Link>
          {variantIsMeaningful(entry.variant) ? <span className="chip">label {entry.variant}</span> : null}
          {entry.datePrecision !== "day" ? <span className="chip chip-warn">date uncertain</span> : null}
          {entry.origin === "user" ? <span className="chip">added in this app</span> : null}
          {entry.source ? <span className="chip">{entry.source.file}</span> : null}
        </div>

        <h1 className="display text-3xl leading-tight text-ink sm:text-[2.1rem] telugu">
          {entry.title || "(untitled lyric)"}
        </h1>
        {entry.titleEn ? <p className="text-base text-ink-soft">{entry.titleEn}</p> : null}

        {figures.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-ink-faint">
              Subject
            </span>
            {figures.map((id) => (
              <Link
                key={id}
                href={`/figures/${id}`}
                className={id === entry.figuresPrimary ? "chip chip-solid" : "chip hover:border-gold"}
              >
                {figureLabel(id)}
              </Link>
            ))}
          </div>
        ) : null}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {readOnly ? null : (
          <>
            <Link href={`/lyrics/${entry.id}/edit`} className="btn btn-primary btn-sm">
              Edit lyric
            </Link>
            <Link href={`/new?date=${entry.date}`} className="btn btn-sm">
              + Add another on this date
            </Link>
          </>
        )}
        <Link href={`/day/${entry.date}`} className="btn btn-ghost btn-sm">
          Everything from {entry.date}
        </Link>
        {readOnly ? (
          <span className="chip chip-warn">read-only deployment</span>
        ) : (
          <div className="ml-auto">
            <DeleteLyricButton id={entry.id} date={entry.date} label={entry.title || entry.id} />
          </div>
        )}
      </div>

      <ReadOnlyNotice reason={readOnly} canonicalUrl={canonicalUrl} />

      {entry.dateNote ? (
        <p className="rounded-lg border border-[#e0c48c] bg-[#fdf3dd] px-3 py-2 text-sm text-[#7a5410]">
          <strong className="font-semibold">Date note.</strong> {entry.dateNote}
        </p>
      ) : null}

      <section className="surface p-4 sm:p-5" aria-label="Lyric text">
        <LyricColumns rows={entry.rows} columns={entry.columns} />
      </section>

      <section className="surface p-4 sm:p-5" aria-label="Copy">
        <h2 className="eyebrow mb-2.5">Copy</h2>
        <CopyPanel entry={entry} />
      </section>

      <section className="surface p-4 sm:p-5" aria-labelledby="details-heading">
        <h2 id="details-heading" className="eyebrow mb-3">
          Details
        </h2>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
          <dt className="text-ink-faint">Date</dt>
          <dd className="text-ink">
            {entryDateLabel(entry)} · {lines} {lines === 1 ? "line" : "lines"} ·{" "}
            {entryCharCount(entry).toLocaleString("en-US")}{" "}
            characters
          </dd>

          <dt className="text-ink-faint">Label</dt>
          <dd className="text-ink">{entry.variant}</dd>

          <dt className="text-ink-faint">Source</dt>
          <dd className="text-ink">
            {entry.source ? (
              <>
                <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">
                  {entry.source.folder}/{entry.source.file}
                </code>{" "}
                · tab <span className="telugu">“{entry.source.sheet}”</span>
              </>
            ) : (
              "Added in this app"
            )}
          </dd>

          {entry.alsoIn && entry.alsoIn.length > 0 ? (
            <>
              <dt className="text-ink-faint">Also in</dt>
              <dd className="text-ink">
                <ul className="space-y-0.5 text-xs">
                  {entry.alsoIn.map((where) => (
                    <li key={where}>
                      <code className="rounded bg-parchment-deep px-1.5 py-0.5">{where}</code>
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          ) : null}

          {entry.attachments && entry.attachments.images > 0 ? (
            <>
              <dt className="text-ink-faint">Artwork</dt>
              <dd className="text-ink">
                {entry.attachments.images} decorative image
                {entry.attachments.images === 1 ? "" : "s"} were embedded in the original sheet and are not copied
                into this archive.
              </dd>
            </>
          ) : null}

          {figures.length > 0 ? (
            <>
              <dt className="text-ink-faint">Classified</dt>
              <dd className="text-ink">
                <span className="telugu">{figureLabel(entry.figuresPrimary ?? figures[0])}</span> as the main
                subject
                {typeof entry.figuresConfidence === "number"
                  ? ` · confidence ${Math.round(entry.figuresConfidence * 100)}%`
                  : ""}
                {entry.figuresModel ? (
                  <span className="text-ink-faint"> · by {entry.figuresModel}</span>
                ) : null}
                {entry.figuresEvidence ? (
                  <span className="mt-1 block text-xs italic text-ink-faint telugu">
                    “{entry.figuresEvidence}”
                  </span>
                ) : null}
                {entry.figuresNote ? (
                  <span className="mt-1 block text-xs text-ink-faint">{entry.figuresNote}</span>
                ) : null}
              </dd>
            </>
          ) : null}

          <dt className="text-ink-faint">Version</dt>
          <dd className="text-ink">
            v{entry.rev} · last saved {formatTimestamp(entry.updatedAt)}
          </dd>

          <dt className="text-ink-faint">Identifier</dt>
          <dd className="text-ink">
            <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">{entry.id}</code>
          </dd>
        </dl>
      </section>

      {view.sameDay.length > 0 ? (
        <section className="surface p-4 sm:p-5" aria-labelledby="sameday-heading">
          <h2 id="sameday-heading" className="eyebrow mb-2">
            Also written on {entryDateLabel(entry)}
          </h2>
          <ul className="space-y-1">
            {view.sameDay.map((other) => (
              <li key={other.id}>
                <Link href={`/lyrics/${other.id}`} className="link telugu text-sm">
                  {other.title || other.id}
                </Link>
                <span className="ml-2 chip">{other.variant}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <details className="surface p-4 sm:p-5">
        <summary className="cursor-pointer text-sm font-semibold text-ink">
          Version history ({history.length}) — restore an earlier version
        </summary>
        <div className="mt-3">
          <HistoryPanel id={entry.id} items={history} readOnly={Boolean(readOnly)} />
        </div>
      </details>

      <nav className="flex items-center justify-between gap-2 text-sm" aria-label="Archive navigation">
        {view.previousDate ? (
          <Link href={`/day/${view.previousDate}`} className="btn btn-sm">
            ← {view.previousDate}
          </Link>
        ) : (
          <span />
        )}
        {view.nextDate ? (
          <Link href={`/day/${view.nextDate}`} className="btn btn-sm">
            {view.nextDate} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}

function LyricSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-4 w-48 animate-pulse rounded bg-parchment-deep" />
      <div className="h-10 w-4/5 animate-pulse rounded-lg bg-parchment-deep" />
      <div className="surface h-80 animate-pulse" />
      <span className="sr-only">Loading this lyric…</span>
    </div>
  );
}
