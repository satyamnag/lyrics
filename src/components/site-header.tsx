import Link from "next/link";
import { Suspense } from "react";

import { NavLinks, NavLinksFallback } from "./nav-links";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/80 bg-parchment/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="group flex items-baseline gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-maroon text-[13px] font-semibold text-[#fff8f0] shadow-sm"
          >
            ల
          </span>
          <span className="flex flex-col leading-none">
            <span className="display text-[1.0625rem] text-ink">Lyrics Calendar</span>
            <span className="mt-0.5 text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
              Chakalakonda gitalu
            </span>
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-1.5">
          <Suspense fallback={<NavLinksFallback />}>
            <NavLinks />
          </Suspense>
          <Link href="/new" className="btn btn-primary btn-sm ml-1">
            <span aria-hidden="true">+</span> Add lyric
          </Link>
        </div>
      </div>
    </header>
  );
}
