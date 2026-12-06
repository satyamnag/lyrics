"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Calendar" },
  { href: "/figures", label: "Figures" },
  { href: "/archive", label: "Archive" },
  { href: "/search", label: "Search" },
];

const BASE = "rounded-lg px-3 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-parchment-deep hover:text-ink";
const ACTIVE = "rounded-lg bg-parchment-deep px-3 py-1.5 text-sm font-semibold text-ink";

/**
 * `usePathname()` is URL data, so this component must render inside a Suspense
 * boundary (see the header). The fallback renders the same links without the
 * active highlight, so nothing shifts when it is replaced.
 */
export function NavLinks() {
  const pathname = usePathname() ?? "/";

  return (
    <nav aria-label="Main" className="flex items-center gap-1">
      {LINKS.map((link) => {
        const active =
          link.href === "/"
            ? pathname === "/" || pathname.startsWith("/day") || pathname.startsWith("/lyrics")
            : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={active ? ACTIVE : BASE}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function NavLinksFallback() {
  return (
    <nav aria-label="Main" className="flex items-center gap-1">
      {LINKS.map((link) => (
        <Link key={link.href} href={link.href} className={BASE}>
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
