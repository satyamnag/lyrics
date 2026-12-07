import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line/80 bg-parchment-deep/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-ink-soft sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xl space-y-1.5">
          <p className="display text-base text-ink">Lyrics Calendar</p>
          <p className="leading-relaxed">
            A date-wise archive of the Telugu lyrics written by Dr. Ramakanta Rao Chakalakonda, built
            from the original monthly spreadsheets.
          </p>
          <p className="text-xs text-ink-faint">
            Every change keeps a restorable snapshot. Editing may be open to everyone or protected by
            an edit key — see{" "}
            <Link className="link" href="/about">
              About the data
            </Link>
            .
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
          <Link className="link" href="/archive">
            Browse by year
          </Link>
          <Link className="link" href="/search">
            Search lyrics
          </Link>
          <Link className="link" href="/about">
            About the data
          </Link>
          <Link className="link" href="/unlock">
            Unlock editing
          </Link>
          <a className="link" href="/api/lyrics?year=2026" target="_blank" rel="noreferrer">
            JSON API
          </a>
        </nav>
      </div>
    </footer>
  );
}
