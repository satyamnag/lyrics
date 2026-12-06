import { connection } from "next/server";

import { json } from "@/lib/api";
import * as store from "@/lib/store";

/** GET /api/years — how many lyrics each year holds. */
export async function GET() {
  await connection();
  const years = await store.listYears();
  const rows = [];
  let total = 0;
  for (const year of years) {
    const entries = await store.listEntriesForYear(year);
    total += entries.length;
    const months = Array.from({ length: 12 }, () => 0);
    let undated = 0;
    for (const entry of entries) {
      months[entry.month - 1] += 1;
      if (entry.datePrecision !== "day") undated += 1;
    }
    rows.push({
      year,
      count: entries.length,
      undated,
      months: months.map((count, index) => ({ month: index + 1, count })),
    });
  }
  return json({ ok: true, total, years: rows });
}
