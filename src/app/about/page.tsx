import Link from "next/link";
import { Suspense } from "react";

import { UnlockForm } from "@/components/unlock-form";
import { canEdit, editingIsProtected } from "@/lib/auth";
import { canonicalSiteUrl, readOnlyReason } from "@/lib/config";
import { getArchiveView } from "@/lib/data";
import { formatDateLong } from "@/lib/dates";

export const metadata = {
  title: "About the data",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<AboutSkeleton />}>
        <AboutScreen />
      </Suspense>
    </div>
  );
}

async function AboutScreen() {
  const view = await getArchiveView();
  const protectedEditing = editingIsProtected();
  const unlocked = await canEdit();
  const readOnly = readOnlyReason();
  const canonicalUrl = canonicalSiteUrl();

  return (
    <div className="space-y-5">
      <header>
        <p className="eyebrow">About</p>
        <h1 className="display text-3xl text-ink sm:text-4xl">How this archive was built</h1>
      </header>

      <section className="surface space-y-2 p-4 text-sm leading-relaxed text-ink-soft sm:p-5">
        <h2 className="display text-lg text-ink">Where the lyrics come from</h2>
        <p>
          Every lyric here was written by <strong className="text-ink">Dr. Ramakanta Rao Chakalakonda</strong>. The
          source is the collection of monthly spreadsheets kept in folders named after each year — one workbook per
          month, with one tab per date. This app turns those tabs into a small database so the same lyrics can be
          read, searched and copied by date.
        </p>
        <ul className="ml-4 list-disc space-y-1">
          <li>
            240 workbooks read — 228 monthly workbooks (1953, 2002, 2006–2026), the ten
            <code className="rounded bg-parchment-deep px-1 py-0.5 text-xs">OtherYears.xlsx</code>, and two
            collections — 3,214 tabs in total.
          </li>
          <li>
            {view.total.toLocaleString("en-US")} lyrics archived
            {view.earliest && view.latest
              ? `, from ${formatDateLong(view.earliest)} to ${formatDateLong(view.latest)}`
              : ""}
            .
          </li>
          <li>46 tabs were byte-for-byte copies of another tab on the same date, so they were merged.</li>
          <li>
            14 tabs of the monthly workbooks carried no day in their name (for example “Sheet1”); they
            are kept, marked <span className="chip chip-warn">date?</span>, and filed on the first of
            their month. Three more tabs gave only a month (<code className="rounded bg-parchment-deep px-1 py-0.5 text-xs">2008-09</code>)
            and are marked the same way.
          </li>
          <li>
            Eight tabs carried no date at all (“Ganesh Songs - Date not known.xlsx”, “Govinda Namalu.xlsx”).
            They are kept in an <strong className="text-ink">undated collection</strong> — no date is invented
            for them — and each one names the workbook and tab it came from.
          </li>
          <li>
            Two tabs were named “31” in a 30-day month (September 2009, November 2010) and one was named
            <code className="rounded bg-parchment-deep px-1 py-0.5 text-xs">2013-04-00</code>; each is stored on the
            last day of its month, marked <span className="chip chip-warn">date?</span>, with the note shown on the
            lyric itself.
          </li>
          <li>
            Text is stored exactly as it appears in the sheet, in the same rows and columns, including the Telugu,
            transliteration and English columns when a sheet has them.
          </li>
          <li>
            36 decorative images embedded in one 2026 workbook are not lyrics; the lyric page still mentions them so
            nothing is silently dropped.
          </li>
        </ul>
        <p className="text-xs text-ink-faint">
          The source spreadsheets are only ever opened read-only; nothing in this project writes to them.
        </p>
      </section>

      <section className="surface space-y-2 p-4 text-sm leading-relaxed text-ink-soft sm:p-5">
        <h2 className="display text-lg text-ink">Reading, copying and editing</h2>
        <p>
          Browse the calendar, open a day, then open a lyric. Each lyric page has a copy panel: copy just the Telugu
          column, copy the whole table, copy it as tab-separated text for a spreadsheet, or download a{" "}
          <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">.txt</code> file.
        </p>
        <p>
          {readOnly ? (
            <>
              <strong className="text-ink">This deployment is read-only.</strong> {readOnly} You can browse, search
              and copy everything, but not add or edit lyrics here.
              {canonicalUrl ? (
                <>
                  {" "}
                  Use{" "}
                  <a className="link font-semibold" href={canonicalUrl}>
                    {canonicalUrl}
                  </a>{" "}
                  for the up-to-date copy where editing works.
                </>
              ) : null}
            </>
          ) : (
            <>
              Editing is {protectedEditing ? "protected by an edit key" : "open to anyone with the link"}. Every save
              keeps a snapshot first, so the “Version history” section on a lyric can put an earlier version back.
            </>
          )}
        </p>
        {protectedEditing && !readOnly ? (
          <div className="pt-1">
            <UnlockForm unlocked={unlocked} />
            <p className="mt-2 text-xs text-ink-faint">
              This page and <Link className="link" href="/unlock">/unlock</Link> both accept the key.
            </p>
          </div>
        ) : null}
      </section>

      <section className="surface space-y-2 p-4 text-sm leading-relaxed text-ink-soft sm:p-5">
        <h2 className="display text-lg text-ink">The data is yours</h2>
        <p>
          Lyrics live as one JSON file per year in{" "}
          <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">data/lyrics/</code>. Nothing is hidden in
          a proprietary database, and the original spreadsheets are never written to.
        </p>
        <ul className="ml-4 list-disc space-y-1">
          <li>
            <Link className="link" href="/api/years">
              /api/years
            </Link>{" "}
            — how many lyrics each year holds.
          </li>
          <li>
            <Link className="link" href="/api/lyrics?year=2026">
              /api/lyrics?year=2026
            </Link>{" "}
            — every lyric of a year (add <code className="rounded bg-parchment-deep px-1 py-0.5 text-xs">full=1</code>{" "}
            for the rows).
          </li>
          <li>
            <Link className="link" href="/api/lyrics/2026-01-05--A">
              /api/lyrics/2026-01-05--A
            </Link>{" "}
            — one lyric.
          </li>
          <li>
            <Link className="link" href="/api/export">
              /api/export
            </Link>{" "}
            — the whole archive in one document.
          </li>
        </ul>
        <p className="text-xs text-ink-faint">
          Write endpoints (<code className="rounded bg-parchment-deep px-1 py-0.5">POST</code>{" "}
          <code className="rounded bg-parchment-deep px-1 py-0.5">PATCH</code>{" "}
          <code className="rounded bg-parchment-deep px-1 py-0.5">DELETE</code>) accept the same JSON shape and honour
          the same edit key.
        </p>
      </section>

      <section className="surface space-y-2 p-4 text-sm leading-relaxed text-ink-soft sm:p-5">
        <h2 className="display text-lg text-ink">Running it yourself</h2>
        <p>
          <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">npm run dev</code> for development,{" "}
          <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">npm run build</code> then{" "}
          <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">npm start</code> for production.
        </p>
        <p>
          Re-import after adding new spreadsheets with{" "}
          <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">npm run import</code>. Existing lyrics are
          left alone unless you add <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">--force</code>.
        </p>
        <p className="text-xs text-ink-faint">
          See <code className="rounded bg-parchment-deep px-1 py-0.5">README.md</code> for deployment, the{" "}
          <code className="rounded bg-parchment-deep px-1 py-0.5">LYRICS_EDIT_TOKEN</code> variable and backups.
        </p>
      </section>
    </div>
  );
}

function AboutSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-10 w-72 animate-pulse rounded-lg bg-parchment-deep" />
      <div className="surface h-48 animate-pulse" />
      <div className="surface h-32 animate-pulse" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
