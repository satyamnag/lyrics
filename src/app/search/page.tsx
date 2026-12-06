import Link from "next/link";
import { Suspense } from "react";

import { searchLyrics } from "@/lib/data";
import { formatDateMedium } from "@/lib/dates";

export const metadata = {
  title: "Search",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function textParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" ? raw : "";
}

export default function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <Suspense fallback={<SearchSkeleton />}>
        <SearchScreen searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SearchScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query = textParam(params.q).slice(0, 200);
  const yearRaw = Number(textParam(params.y));
  const year = Number.isFinite(yearRaw) && yearRaw > 1900 && yearRaw < 2100 ? yearRaw : undefined;
  const view = await searchLyrics(query, year, 200);

  return (
    <div className="space-y-4">
      <header>
        <p className="eyebrow">Search</p>
        <h1 className="display text-3xl text-ink sm:text-4xl">Find a lyric</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Searches Telugu, transliteration and English text, in every archived year.
        </p>
      </header>

      <form action="/search" method="get" role="search" className="surface flex flex-wrap items-end gap-2 p-3 sm:p-4">
        <div className="min-w-56 flex-1">
          <label className="field-label" htmlFor="search-q">
            Words to look for
          </label>
          <input
            id="search-q"
            name="q"
            type="search"
            className="input telugu"
            defaultValue={query}
            placeholder="కృష్ణ … or “venkateswara”"
            autoFocus={query === ""}
          />
        </div>
        <div className="w-32">
          <label className="field-label" htmlFor="search-year">
            Year
          </label>
          <select id="search-year" name="y" className="select" defaultValue={year ? String(year) : ""}>
            <option value="">All</option>
            {view.years.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      {query === "" ? (
        <p className="text-sm text-ink-faint">
          Type a word above. You can also browse the{" "}
          <Link className="link" href="/">
            calendar
          </Link>{" "}
          or the{" "}
          <Link className="link" href="/archive">
            year index
          </Link>
          .
        </p>
      ) : (
        <section aria-live="polite" aria-label="Search results">
          <p className="mb-3 text-sm text-ink-soft">
            {view.total === 0 ? (
              <>
                Nothing matches <strong className="font-semibold text-ink">“{query}”</strong>
                {year ? ` in ${year}` : ""}.
              </>
            ) : (
              <>
                <strong className="font-semibold text-ink">{view.total.toLocaleString("en-US")}</strong>{" "}
                {view.total === 1 ? "lyric" : "lyrics"} match{" "}
                <strong className="font-semibold text-ink">“{query}”</strong>
                {year ? ` in ${year}` : ""}
                {view.truncated ? " — showing the first 200" : ""}.
              </>
            )}
          </p>

          <ul className="space-y-2">
            {view.hits.map((hit) => (
              <li key={hit.id} className="surface p-3.5 sm:p-4">
                <div className="flex flex-wrap items-baseline gap-2">
                  <Link href={`/day/${hit.date}`} className="chip">
                    {formatDateMedium(hit.date)}
                  </Link>
                  <span className="chip">label {hit.variant}</span>
                  {hit.matchedIn === "title" ? <span className="chip chip-solid">title match</span> : null}
                  {hit.origin === "user" ? <span className="chip">added here</span> : null}
                </div>
                <h2 className="display mt-1.5 text-lg leading-snug">
                  <Link href={`/lyrics/${hit.id}`} className="telugu hover:underline">
                    {hit.title || hit.id}
                  </Link>
                </h2>
                {hit.titleEn ? <p className="text-sm text-ink-soft">{hit.titleEn}</p> : null}
                <p className="telugu mt-1.5 text-sm text-ink-soft">{highlight(hit.snippet, query)}</p>
                <p className="mt-1 text-xs text-ink-faint">{hit.sourceText}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function highlight(text: string, query: string): React.ReactNode {
  if (!query) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = text.split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="rounded bg-[#f7e2b3] px-0.5 text-ink">
        {part}
      </mark>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

function SearchSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-10 w-64 animate-pulse rounded-lg bg-parchment-deep" />
      <div className="surface h-24 animate-pulse" />
      <div className="surface h-28 animate-pulse" />
      <span className="sr-only">Searching…</span>
    </div>
  );
}
