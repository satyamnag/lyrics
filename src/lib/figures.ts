/**
 * The figure/deity taxonomy used by the filter.
 *
 * `src/lib/figures.json` is the single source of truth: the classifier script
 * reads the same file, so the ids it writes always exist here.
 */

import taxonomy from "./figures.json";

export interface FigureDef {
  id: string;
  label: string;
  group: string;
  aliases: string[];
}

export interface FigureGroup {
  id: string;
  label: string;
  description: string;
}

export const FIGURE_GROUPS: FigureGroup[] = taxonomy.groups;
export const FIGURES: FigureDef[] = taxonomy.figures;

const BY_ID = new Map(FIGURES.map((figure) => [figure.id, figure]));

export function figureById(id: string): FigureDef | null {
  return BY_ID.get(id) ?? null;
}

/** Display name for an id, falling back to the raw value so nothing is lost. */
export function figureLabel(id: string): string {
  return BY_ID.get(id)?.label ?? id;
}

export function figureGroup(id: string): string {
  return BY_ID.get(id)?.group ?? "theme";
}

/** Stable, URL-safe slug for a figure id. */
export function figureSlug(id: string): string {
  return id;
}

/** Look up an id from a slug, tolerating case and separators. */
export function figureFromSlug(slug: string): FigureDef | null {
  const normalised = decodeURIComponent(slug).trim().toLowerCase().replace(/[\s_]+/g, "-");
  return BY_ID.get(normalised) ?? null;
}

export interface FigureUser {
  figures?: string[];
  figuresPrimary?: string;
}

/** The figures of an entry, primary first. */
export function entryFigures(entry: FigureUser): string[] {
  const list = Array.isArray(entry.figures) ? entry.figures.filter((id) => BY_ID.has(id)) : [];
  const primary = entry.figuresPrimary && BY_ID.has(entry.figuresPrimary) ? entry.figuresPrimary : null;
  if (primary) {
    return [primary, ...list.filter((id) => id !== primary)];
  }
  return list;
}

/** Count lyrics per figure id across a set of entries. */
export function countFigures(entries: FigureUser[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    for (const id of new Set(entryFigures(entry))) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

/** Figures grouped for display, only the ones that actually occur, largest first. */
export function groupedFigures(counts: Map<string, number>): {
  group: FigureGroup;
  items: { figure: FigureDef; count: number }[];
}[] {
  return FIGURE_GROUPS.map((group) => ({
    group,
    items: FIGURES.filter((figure) => figure.group === group.id && (counts.get(figure.id) ?? 0) > 0)
      .map((figure) => ({ figure, count: counts.get(figure.id) ?? 0 }))
      .sort((a, b) => b.count - a.count || a.figure.label.localeCompare(b.figure.label)),
  })).filter((block) => block.items.length > 0);
}
