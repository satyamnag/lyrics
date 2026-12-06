import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center">
      <p className="eyebrow">404</p>
      <h1 className="display mt-1 text-3xl text-ink">That page is not in the archive</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-soft">
        The lyric, date or link you followed does not exist. It may have been moved to another date, or the address may
        have a typo.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/" className="btn btn-primary">
          Open the calendar
        </Link>
        <Link href="/search" className="btn">
          Search lyrics
        </Link>
        <Link href="/archive" className="btn btn-ghost">
          Browse by year
        </Link>
      </div>
    </div>
  );
}
