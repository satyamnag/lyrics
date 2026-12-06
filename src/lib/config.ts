/**
 * Where the archive may be written.
 *
 * Vercel Functions have a read-only filesystem except for `/tmp`, and `/tmp`
 * belongs to one instance and disappears when it stops, so an archive stored as
 * files cannot be persisted there. Rather than letting a save fail with EROFS,
 * the app detects that environment and refuses writes with a clear message.
 *
 * Resolution order:
 *   1. LYRICS_READ_ONLY=1|0 (explicit, always wins)
 *   2. VERCEL=1          -> read-only (Vercel's documented system variable)
 *   3. otherwise         -> writable (local, VPS, Docker with a disk)
 */

const TRUTHY = new Set(["1", "true", "yes", "on"]);
const FALSY = new Set(["0", "false", "no", "off"]);

function explicitFlag(): boolean | null {
  const raw = (process.env.LYRICS_READ_ONLY ?? "").trim().toLowerCase();
  if (raw === "") return null;
  if (TRUTHY.has(raw)) return true;
  if (FALSY.has(raw)) return false;
  return null;
}

export function isReadOnly(): boolean {
  return readOnlyReason() !== null;
}

/** Why writes are disabled, or null when the archive is writable. */
export function readOnlyReason(): string | null {
  const flag = explicitFlag();
  if (flag === true) {
    return "This copy of the archive is configured read-only (LYRICS_READ_ONLY is set).";
  }
  if (flag === false) return null;
  if (process.env.VERCEL === "1") {
    return "Vercel Functions have a read-only filesystem, so this deployment can be browsed and copied but not edited.";
  }
  return null;
}

/** Shown to someone who tries to write anyway (server actions and the API). */
export const READ_ONLY_MESSAGE =
  "This deployment is read-only: lyrics can be read, searched and copied, but not added or edited here. " +
  "Run the app locally or deploy it to a host with a persistent disk to make changes (see README).";

/** Human readable explanation used in the UI. */
export function readOnlyHelp(): string {
  return (
    "To add or edit lyrics, run the app locally (npm run dev) or deploy it to a host with a " +
    "persistent disk — then every edit is written to data/lyrics and snapshotted in data/history."
  );
}

/**
 * Public address of the writable copy of the archive.
 *
 * A read-only deployment (for example the Vercel mirror) uses this to send
 * visitors to the site where they can actually add and edit lyrics. Set
 * `LYRICS_CANONICAL_URL` to e.g. `http://203.0.113.10`. Only http(s) URLs are
 * accepted, so a bad value can never inject another scheme into the page.
 */
export function canonicalSiteUrl(): string | null {
  const raw = (process.env.LYRICS_CANONICAL_URL ?? "").trim();
  if (raw === "") return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}
