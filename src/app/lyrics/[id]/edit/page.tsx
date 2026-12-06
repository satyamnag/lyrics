import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { LyricEditor } from "@/components/lyric-editor";
import { isReadOnly } from "@/lib/config";
import { getLyricView } from "@/lib/data";
import { formatDateMedium } from "@/lib/dates";
import type { LyricDraft } from "@/lib/types";

type Params = Promise<{ id: string }>;

export default function EditLyricPage({ params }: { params: Params }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<EditorSkeleton />}>
        <EditScreen params={params} />
      </Suspense>
    </div>
  );
}

async function EditScreen({ params }: { params: Params }) {
  const { id } = await params;
  const view = await getLyricView(decodeURIComponent(id));
  if (!view) notFound();

  const { entry } = view;
  // A read-only deployment explains itself on the lyric page instead of opening
  // an editor that could not save.
  if (isReadOnly()) redirect(`/lyrics/${entry.id}`);

  const initial: LyricDraft = {
    date: entry.date,
    title: entry.title,
    titleEn: entry.titleEn,
    variant: entry.variant,
    rows: entry.rows,
  };

  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-faint">
        <Link className="link" href="/">
          Calendar
        </Link>
        <span aria-hidden="true">/</span>
        <Link className="link" href={`/day/${entry.date}`}>
          {formatDateMedium(entry.date)}
        </Link>
        <span aria-hidden="true">/</span>
        <Link className="link" href={`/lyrics/${entry.id}`}>
          lyric
        </Link>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-ink-soft">edit</span>
      </nav>

      <header>
        <p className="eyebrow">Editing</p>
        <h1 className="display text-2xl text-ink sm:text-3xl">Edit “{entry.title || entry.id}”</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Changes are saved to the archive and the previous version stays available in the version history.
        </p>
      </header>

      <LyricEditor
        key={entry.id}
        mode="edit"
        initial={initial}
        lyricId={entry.id}
        rev={entry.rev}
        backHref={`/lyrics/${entry.id}`}
        note={
          entry.source ? (
            <>
              Imported from <code className="rounded bg-parchment-deep px-1.5 py-0.5">{entry.source.file}</code>, tab
              “{entry.source.sheet}”. The original spreadsheet is never modified.
            </>
          ) : (
            <>This lyric was added in the app.</>
          )
        }
      />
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
