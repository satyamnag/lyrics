import { connection } from "next/server";

import { json } from "@/lib/api";
import * as store from "@/lib/store";
import { entryText } from "@/lib/text";

/**
 * GET /api/export — the whole archive as one JSON document.
 * `?text=1` also includes the plain-text rendering of every lyric.
 */
export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const withText = url.searchParams.get("text") === "1";

  const years = await store.listYears();
  const data: unknown[] = [];
  for (const year of years) {
    const entries = await store.listEntriesForYear(year);
    for (const entry of entries) {
      data.push(withText ? { ...entry, text: entryText(entry) } : entry);
    }
  }

  return json({
    ok: true,
    archive: "Lyrics Calendar",
    exportedAt: new Date().toISOString(),
    years: years.slice().sort((a, b) => a - b),
    count: data.length,
    entries: data,
  });
}
