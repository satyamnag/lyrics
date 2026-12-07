import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";

import { UnlockForm } from "@/components/unlock-form";
import { EDIT_COOKIE, editingIsProtected, keyMatches } from "@/lib/auth";

export const metadata = {
  title: "Unlock editing",
};

export default function UnlockPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-8 sm:py-12">
      <Suspense fallback={<UnlockSkeleton />}>
        <UnlockScreen />
      </Suspense>
    </div>
  );
}

async function UnlockScreen() {
  // Read the cookie jar unconditionally: that keeps this page out of the
  // prerendered shell whether or not a key is configured at build time.
  const jar = await cookies();
  const protectedEditing = editingIsProtected();
  const unlocked = !protectedEditing || keyMatches(jar.get(EDIT_COOKIE)?.value ?? "");

  return (
    <div className="space-y-4">
      <header>
        <p className="eyebrow">Admin</p>
        <h1 className="display text-3xl text-ink">Unlock editing</h1>
      </header>

      <section className="surface space-y-3 p-5 text-sm leading-relaxed text-ink-soft">
        {!protectedEditing ? (
          <>
            <p className="font-medium text-ink">Editing is open on this deployment.</p>
            <p>
              No key is needed here — anyone with the link can add, edit and delete lyrics. Set{" "}
              <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">LYRICS_EDIT_TOKEN</code> on the
              server to require a key.
            </p>
          </>
        ) : unlocked ? (
          <>
            <p className="font-medium text-ink">This browser is already unlocked.</p>
            <p>
              You can add, edit and delete lyrics for the next 30 days on this device. Use the button below to
              lock it again on a shared computer.
            </p>
            <UnlockForm unlocked />
          </>
        ) : (
          <>
            <p className="font-medium text-ink">Enter the edit key</p>
            <p>
              Adding, editing and deleting lyrics needs the key for this archive. The key is kept outside this
              site (in <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">.lyrics-edit-token.txt</code>{" "}
              next to the project, and in <code className="rounded bg-parchment-deep px-1.5 py-0.5 text-xs">/etc/lyrics/env</code>{" "}
              on the server).
            </p>
            <UnlockForm unlocked={false} />
          </>
        )}

        <p className="border-t border-line/70 pt-3 text-xs text-ink-faint">
          Reading, copying and searching never needs the key.
        </p>
      </section>

      <nav className="flex flex-wrap gap-2">
        <Link href="/" className="btn btn-sm">
          Calendar
        </Link>
        <Link href="/figures" className="btn btn-sm">
          Deities &amp; figures
        </Link>
        <Link href="/about" className="btn btn-ghost btn-sm">
          About the data
        </Link>
      </nav>
    </div>
  );
}

function UnlockSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-9 w-52 animate-pulse rounded-lg bg-parchment-deep" />
      <div className="surface h-40 animate-pulse" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
