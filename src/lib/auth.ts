/**
 * Optional write protection.
 *
 * By default the archive is open: anyone who can reach the site can add and
 * edit lyrics, which is what was asked for. Set LYRICS_EDIT_TOKEN to require a
 * key before any write is accepted. The key is compared in constant time and
 * kept in an http-only cookie once entered.
 */

import { cookies, headers } from "next/headers";
import { timingSafeEqual } from "node:crypto";

export const EDIT_COOKIE = "lyrics_edit_key";

export function editToken(): string {
  return (process.env.LYRICS_EDIT_TOKEN ?? "").trim();
}

export function editingIsProtected(): boolean {
  return editToken().length > 0;
}

export function keyMatches(candidate: string): boolean {
  const expected = editToken();
  if (expected.length === 0) return true;
  const given = Buffer.from(candidate ?? "", "utf8");
  const wanted = Buffer.from(expected, "utf8");
  if (given.length !== wanted.length) return false;
  return timingSafeEqual(given, wanted);
}

/** True when the current request is allowed to write. */
export async function canEdit(): Promise<boolean> {
  if (!editingIsProtected()) return true;
  const jar = await cookies();
  return keyMatches(jar.get(EDIT_COOKIE)?.value ?? "");
}

export const LOCKED_MESSAGE =
  "Editing is locked on this deployment. Unlock it with the edit key first.";

/**
 * Work out whether the current request arrived over HTTPS, so the edit-key
 * cookie can be marked `Secure` only when the browser can actually store it.
 * Marking it Secure on a plain-HTTP deployment silently drops the cookie.
 */
export async function requestIsHttps(): Promise<boolean> {
  const headerList = await headers();
  const forwarded = (headerList.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  if (forwarded === "https" || forwarded === "http") return forwarded === "https";

  const origin = headerList.get("origin");
  if (origin) return origin.startsWith("https://");

  const referer = headerList.get("referer");
  if (referer) return referer.startsWith("https://");

  return false;
}
