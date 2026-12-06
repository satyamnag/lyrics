import { revalidatePath } from "next/cache";
import { connection } from "next/server";

import { fail, json, readJsonObject } from "@/lib/api";
import { LOCKED_MESSAGE, canEdit } from "@/lib/auth";
import { READ_ONLY_MESSAGE, isReadOnly } from "@/lib/config";
import * as store from "@/lib/store";
import { entryText } from "@/lib/text";
import { validateDraft } from "@/lib/validate";

type Context = { params: Promise<{ id: string }> };

/** GET /api/lyrics/[id] */
export async function GET(_request: Request, context: Context) {
  await connection();
  const { id } = await context.params;
  const entry = await store.getEntry(decodeURIComponent(id));
  if (!entry) return fail(404, "No lyric with that id.");
  return json({ ok: true, entry: { ...entry, text: entryText(entry) } });
}

/** PATCH /api/lyrics/[id] — full replacement of the editable fields. */
export async function PATCH(request: Request, context: Context) {
  if (isReadOnly()) return fail(403, READ_ONLY_MESSAGE);
  if (!(await canEdit())) return fail(401, LOCKED_MESSAGE);

  const { id } = await context.params;
  const body = await readJsonObject(request);
  if (!body) return fail(400, "Send a JSON object with date and rows.");

  const validated = validateDraft(body);
  if (!validated.ok) return fail(422, validated.error, { fieldErrors: validated.fieldErrors });

  const expectedRev = typeof body.rev === "number" ? body.rev : undefined;
  try {
    const entry = await store.updateEntry(decodeURIComponent(id), validated.draft, expectedRev);
    revalidatePath("/");
    revalidatePath(`/lyrics/${entry.id}`);
    revalidatePath(`/day/${entry.date}`);
    if (entry.id !== id) revalidatePath(`/lyrics/${decodeURIComponent(id)}`);
    return json({ ok: true, id: entry.id, entry: { ...entry, text: entryText(entry) } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the lyric.";
    if (message === "not-found") return fail(404, "No lyric with that id.");
    if (message === "conflict") return fail(409, "This lyric changed since you loaded it. Re-read it and retry.");
    return fail(500, message);
  }
}

/** DELETE /api/lyrics/[id] — a snapshot is kept in data/history. */
export async function DELETE(_request: Request, context: Context) {
  if (isReadOnly()) return fail(403, READ_ONLY_MESSAGE);
  if (!(await canEdit())) return fail(401, LOCKED_MESSAGE);

  const { id } = await context.params;
  const removed = await store.deleteEntry(decodeURIComponent(id));
  if (!removed) return fail(404, "No lyric with that id.");
  revalidatePath("/");
  revalidatePath(`/lyrics/${decodeURIComponent(id)}`);
  return json({ ok: true, deleted: id });
}
