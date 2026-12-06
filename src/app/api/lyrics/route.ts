import { revalidatePath } from "next/cache";
import { connection } from "next/server";

import { fail, json, parseDay, parseLimit, parseMonth, parseYear, readJsonObject } from "@/lib/api";
import { LOCKED_MESSAGE, canEdit } from "@/lib/auth";
import { READ_ONLY_MESSAGE, isReadOnly } from "@/lib/config";
import * as store from "@/lib/store";
import { entryText } from "@/lib/text";
import { entryFigures, figureFromSlug } from "@/lib/figures";
import { validateDraft } from "@/lib/validate";

/** Fields returned by the list endpoint (rows only with `full=1`). */
const PUBLIC_FIELDS = [
  "id",
  "date",
  "year",
  "month",
  "day",
  "datePrecision",
  "dateNote",
  "variant",
  "title",
  "titleEn",
  "columns",
  "order",
  "origin",
  "source",
  "attachments",
  "alsoIn",
  "figures",
  "figuresPrimary",
  "figuresConfidence",
  "createdAt",
  "updatedAt",
  "rev",
] as const;

/** GET /api/lyrics?year=2026&month=1&day=5&full=1&text=1&limit=500 */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const year = parseYear(url.searchParams.get("year"));
  const month = parseMonth(url.searchParams.get("month"));
  const day = parseDay(url.searchParams.get("day"));
  const figureParam = url.searchParams.get("figure");
  const figure = figureParam ? figureFromSlug(figureParam) : null;
  // mode=primary (default) means "this figure is the main subject";
  // mode=any also returns lyrics that only mention it.
  const figureMode = url.searchParams.get("mode") === "any" ? "any" : "primary";
  const full = url.searchParams.get("full") === "1";
  const withText = url.searchParams.get("text") === "1";
  const limit = parseLimit(url.searchParams.get("limit"), 5000, 20000);

  const years = year ? [year] : await store.listYears();
  const collected: Record<string, unknown>[] = [];
  let stopped = false;

  for (const value of years) {
    const entries = await store.listEntriesForYear(value);
    for (const entry of entries) {
      if (month && entry.month !== month) continue;
      if (day && entry.day !== day) continue;
      if (figureParam) {
        if (!figure) continue; // unknown figure id: return nothing rather than everything
        const matches =
          figureMode === "primary"
            ? entry.figuresPrimary === figure.id
            : entryFigures(entry).includes(figure.id);
        if (!matches) continue;
      }

      const record: Record<string, unknown> = {};
      for (const field of PUBLIC_FIELDS) record[field] = entry[field];
      if (figure) record.figure = { id: figure.id, label: figure.label, mode: figureMode };
      if (full) record.rows = entry.rows;
      if (withText) record.text = entryText(entry);
      collected.push(record);

      if (collected.length >= limit) {
        stopped = true;
        break;
      }
    }
    if (stopped) break;
  }

  return json({
    ok: true,
    year: year ?? null,
    month: month ?? null,
    day: day ?? null,
    count: collected.length,
    truncated: stopped,
    entries: collected,
  });
}

/** POST /api/lyrics — add a lyric. Body: { date, title?, titleEn?, variant?, rows } */
export async function POST(request: Request) {
  if (isReadOnly()) return fail(403, READ_ONLY_MESSAGE);
  if (!(await canEdit())) return fail(401, LOCKED_MESSAGE);

  const body = await readJsonObject(request);
  if (!body) return fail(400, "Send a JSON object with at least date and rows.");

  const validated = validateDraft(body);
  if (!validated.ok) return fail(422, validated.error, { fieldErrors: validated.fieldErrors });

  try {
    const entry = await store.createEntry(validated.draft);
    revalidatePath("/");
    revalidatePath(`/day/${entry.date}`);
    revalidatePath(`/lyrics/${entry.id}`);
    return json({ ok: true, entry: { ...entry, text: entryText(entry) } }, 201);
  } catch (error) {
    return fail(500, error instanceof Error ? error.message : "Could not save the lyric.");
  }
}
