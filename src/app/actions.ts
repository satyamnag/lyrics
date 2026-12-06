"use server";

import { cookies } from "next/headers";
import { refresh, revalidatePath } from "next/cache";

import { EDIT_COOKIE, LOCKED_MESSAGE, canEdit, keyMatches, requestIsHttps } from "@/lib/auth";
import { READ_ONLY_MESSAGE, isReadOnly } from "@/lib/config";
import * as store from "@/lib/store";
import type { ActionResult, LyricDraft } from "@/lib/types";
import { validateDraft } from "@/lib/validate";

function describe(error: unknown): string {
  if (error instanceof Error) {
    if (error.message === "conflict") {
      return "Someone else saved this lyric while you were editing. Reload the page to get the latest version, then reapply your change.";
    }
    if (error.message === "not-found") {
      return "That lyric no longer exists. It may have been deleted in another tab.";
    }
    return error.message;
  }
  return "Something went wrong while saving.";
}

function invalidate(date: string, id: string, extraId?: string): void {
  revalidatePath("/");
  revalidatePath(`/day/${date}`);
  revalidatePath(`/lyrics/${id}`);
  if (extraId) revalidatePath(`/lyrics/${extraId}`);
  refresh();
}

/** Add a new lyric on a given date. */
export async function createLyric(input: LyricDraft): Promise<ActionResult> {
  if (isReadOnly()) return { ok: false, error: READ_ONLY_MESSAGE };
  if (!(await canEdit())) return { ok: false, error: LOCKED_MESSAGE };

  const validated = validateDraft(input);
  if (!validated.ok) return { ok: false, error: validated.error, fieldErrors: validated.fieldErrors };

  try {
    const entry = await store.createEntry(validated.draft);
    invalidate(entry.date, entry.id);
    return { ok: true, id: entry.id };
  } catch (error) {
    return { ok: false, error: describe(error) };
  }
}

/** Save changes to an existing lyric. The id changes if the date or label changes. */
export async function updateLyric(
  id: string,
  input: LyricDraft,
  expectedRev?: number,
): Promise<ActionResult> {
  if (isReadOnly()) return { ok: false, error: READ_ONLY_MESSAGE };
  if (!(await canEdit())) return { ok: false, error: LOCKED_MESSAGE };
  if (typeof id !== "string" || id.length === 0) return { ok: false, error: "Missing lyric id." };

  const validated = validateDraft(input);
  if (!validated.ok) return { ok: false, error: validated.error, fieldErrors: validated.fieldErrors };

  try {
    const entry = await store.updateEntry(id, validated.draft, expectedRev);
    invalidate(entry.date, entry.id, entry.id === id ? undefined : id);
    return { ok: true, id: entry.id };
  } catch (error) {
    return { ok: false, error: describe(error) };
  }
}

/** Remove a lyric. A snapshot stays in data/history so it can be restored. */
export async function deleteLyric(id: string): Promise<ActionResult> {
  if (isReadOnly()) return { ok: false, error: READ_ONLY_MESSAGE };
  if (!(await canEdit())) return { ok: false, error: LOCKED_MESSAGE };
  try {
    const existing = await store.getEntry(id);
    const removed = await store.deleteEntry(id);
    if (!removed) return { ok: false, error: "That lyric does not exist." };
    invalidate(existing?.date ?? "", id);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: describe(error) };
  }
}

/** Undo: restore a snapshot from the history of a lyric. */
export async function restoreLyricVersion(id: string, stamp: string): Promise<ActionResult> {
  if (isReadOnly()) return { ok: false, error: READ_ONLY_MESSAGE };
  if (!(await canEdit())) return { ok: false, error: LOCKED_MESSAGE };
  try {
    const entry = await store.restoreHistory(id, stamp);
    if (!entry) return { ok: false, error: "That version could not be read." };
    invalidate(entry.date, entry.id, entry.id === id ? undefined : id);
    return { ok: true, id: entry.id };
  } catch (error) {
    return { ok: false, error: describe(error) };
  }
}

/* -------------------------------------------------------------------------- */
/* optional edit key                                                          */
/* -------------------------------------------------------------------------- */

export async function unlockEditing(key: string): Promise<ActionResult> {
  if (!keyMatches(key)) return { ok: false, error: "That key is not correct." };
  const jar = await cookies();
  jar.set(EDIT_COOKIE, key, {
    httpOnly: true,
    sameSite: "lax",
    secure: await requestIsHttps(),
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  refresh();
  return { ok: true };
}

export async function lockEditing(): Promise<ActionResult> {
  const jar = await cookies();
  jar.delete(EDIT_COOKIE);
  refresh();
  return { ok: true };
}
