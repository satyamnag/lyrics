import { connection } from "next/server";

import { json } from "@/lib/api";
import { getFigureIndex } from "@/lib/data";

/** GET /api/figures — how many lyrics each deity/figure is the main subject of. */
export async function GET() {
  await connection();
  const index = await getFigureIndex();
  return json({
    ok: true,
    total: index.total,
    classified: index.classified,
    primaryTotal: index.primaryTotal,
    figures: index.figures,
    groups: index.groups.map((group) => ({
      id: group.id,
      label: group.label,
      items: group.items.map((item) => item.id),
    })),
  });
}
