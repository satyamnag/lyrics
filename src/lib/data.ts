/**
 * Read helpers used by pages and route handlers.
 *
 * Every helper starts with `await io()`: with Cache Components enabled that
 * keeps the read out of the prerendered shell so the archive is always shown
 * from the current state of `data/`, even straight after an edit.
 */

import { io } from "next/cache";

import {
  buildMonthGrid,
  formatDateLong,
  isIsoDate,
  parseIsoDate,
  todayIso,
  UNDATED_YEAR,
} from "./dates";
import { entryFigures, FIGURES, FIGURE_GROUPS, figureById, figureFromSlug } from "./figures";
import * as store from "./store";
import { entryText, isHeaderRow } from "./text";
import type { LyricRecord } from "./types";

export interface CalendarDay {
  iso: string;
  day: number;
  inMonth: boolean;
  weekday: number;
  count: number;
  titles: string[];
  hasUndated: boolean;
}

export interface CalendarView {
  year: number;
  month: number;
  today: string;
  years: number[];
  yearTotal: number;
  monthTotal: number;
  monthCounts: number[];
  days: CalendarDay[];
  undated: LyricRecord[];
}

export async function getCalendarView(
  requestedYear: number | undefined,
  requestedMonth: number | undefined,
): Promise<CalendarView> {
  await io();

  const today = todayIso();
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  const years = await store.listYears();

  const pickedYear =
    requestedYear && years.includes(requestedYear)
      ? requestedYear
      : years.includes(todayYear)
        ? todayYear
        : (years[0] ?? todayYear);

  const entries = await store.listEntriesForYear(pickedYear);
  const monthCounts = Array.from({ length: 12 }, () => 0);
  for (const entry of entries) monthCounts[entry.month - 1] += 1;

  // Newest month that holds anything; today's month wins when it has lyrics.
  let latestMonth = todayMonth;
  for (let index = 11; index >= 0; index -= 1) {
    if (monthCounts[index] > 0) {
      latestMonth = index + 1;
      break;
    }
  }

  const month =
    requestedMonth && requestedMonth >= 1 && requestedMonth <= 12
      ? requestedMonth
      : monthCounts[todayMonth - 1] > 0
        ? todayMonth
        : latestMonth;

  const byDate = new Map<string, LyricRecord[]>();
  for (const entry of entries) {
    const bucket = byDate.get(entry.date);
    if (bucket) bucket.push(entry);
    else byDate.set(entry.date, [entry]);
  }

  const days: CalendarDay[] = buildMonthGrid(pickedYear, month).map((cell) => {
    const bucket = byDate.get(cell.iso) ?? [];
    return {
      ...cell,
      count: bucket.length,
      titles: bucket.map((entry) => entry.title).filter(Boolean).slice(0, 4),
      hasUndated: bucket.some((entry) => entry.datePrecision !== "day"),
    };
  });

  const undated = entries.filter((entry) => entry.datePrecision !== "day");

  return {
    year: pickedYear,
    month,
    today,
    years,
    yearTotal: entries.length,
    monthTotal: monthCounts[month - 1] ?? 0,
    monthCounts,
    days,
    undated,
  };
}

export interface DayView {
  date: string;
  label: string;
  entries: LyricRecord[];
  previousDate: string | null;
  nextDate: string | null;
  yearTotal: number;
}

export async function getDayView(date: string): Promise<DayView | null> {
  await io();
  if (!isIsoDate(date)) return null;

  const entries = await store.listEntriesForYear(Number(date.slice(0, 4)));
  const dates = Array.from(new Set(entries.map((entry) => entry.date))).sort();
  const index = dates.indexOf(date);

  return {
    date,
    label: formatDateLong(date),
    entries: entries.filter((entry) => entry.date === date).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1)),
    previousDate: index > 0 ? dates[index - 1] : null,
    nextDate: index >= 0 && index < dates.length - 1 ? dates[index + 1] : null,
    yearTotal: entries.length,
  };
}

export interface LyricView {
  entry: LyricRecord;
  sameDay: LyricRecord[];
  previousDate: string | null;
  nextDate: string | null;
  historyCount: number;
}

export async function getLyricView(id: string): Promise<LyricView | null> {
  await io();
  const entry = await store.getEntry(id);
  if (!entry) return null;

  const yearEntries = await store.listEntriesForYear(entry.year);
  const dates = Array.from(new Set(yearEntries.map((item) => item.date))).sort();
  const index = dates.indexOf(entry.date);
  const history = await store.listHistory(id);

  return {
    entry,
    sameDay: yearEntries
      .filter((item) => item.date === entry.date && item.id !== entry.id)
      .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1)),
    previousDate: index > 0 ? dates[index - 1] : null,
    nextDate: index >= 0 && index < dates.length - 1 ? dates[index + 1] : null,
    historyCount: history.length,
  };
}

export interface ArchiveYear {
  year: number;
  count: number;
  months: { month: number; count: number }[];
}

export interface ArchiveView {
  years: ArchiveYear[];
  total: number;
  datedCount: number;
  undatedCount: number;
  earliest: string | null;
  latest: string | null;
}

export async function getArchiveView(): Promise<ArchiveView> {
  await io();
  const years = await store.listYears();
  const result: ArchiveYear[] = [];
  let total = 0;
  let datedCount = 0;
  let undatedCount = 0;
  let earliest: string | null = null;
  let latest: string | null = null;

  for (const year of years) {
    const entries = await store.listEntriesForYear(year);
    const months = Array.from({ length: 12 }, () => 0);
    for (const entry of entries) {
      months[entry.month - 1] += 1;
      if (entry.datePrecision === "day") datedCount += 1;
      else undatedCount += 1;
      if (earliest === null || entry.date < earliest) earliest = entry.date;
      if (latest === null || entry.date > latest) latest = entry.date;
    }
    total += entries.length;
    result.push({ year, count: entries.length, months: months.map((count, index) => ({ month: index + 1, count })) });
  }

  return { years: result, total, datedCount, undatedCount, earliest, latest };
}

export interface SearchHit {
  id: string;
  date: string;
  datePrecision: LyricRecord["datePrecision"];
  title: string;
  titleEn: string;
  variant: string;
  origin: LyricRecord["origin"];
  sourceText: string;
  snippet: string;
  matchedIn: "title" | "body";
}

export interface SearchView {
  query: string;
  total: number;
  hits: SearchHit[];
  truncated: boolean;
  years: number[];
  year: number | null;
}

function makeSnippet(entry: LyricRecord, needle: string): string {
  for (const row of entry.rows) {
    for (const cell of row) {
      const position = cell.toLowerCase().indexOf(needle);
      if (position === -1) continue;
      const start = Math.max(0, position - 60);
      const end = Math.min(cell.length, position + needle.length + 90);
      const prefix = start > 0 ? "…" : "";
      const suffix = end < cell.length ? "…" : "";
      return `${prefix}${cell.slice(start, end).replace(/\s+/g, " ").trim()}${suffix}`;
    }
  }
  return entryText(entry).slice(0, 160);
}

export async function searchLyrics(rawQuery: string, yearFilter?: number, limit = 200): Promise<SearchView> {
  await io();
  const query = rawQuery.trim();
  const years = await store.listYears();
  if (query.length === 0) {
    return { query, total: 0, hits: [], truncated: false, years, year: yearFilter ?? null };
  }
  const needle = query.toLowerCase();
  const searchYears = yearFilter ? [yearFilter] : years;

  const hits: SearchHit[] = [];
  let total = 0;

  for (const year of searchYears) {
    const entries = await store.listEntriesForYear(year);
    for (const entry of entries) {
      const title = entry.title.toLowerCase();
      const titleEn = entry.titleEn.toLowerCase();
      let matchedIn: "title" | "body" | null = null;
      if (title.includes(needle) || titleEn.includes(needle)) matchedIn = "title";
      else {
        for (const row of entry.rows) {
          if (isHeaderRow(row)) continue;
          for (const cell of row) {
            if (cell.toLowerCase().includes(needle)) {
              matchedIn = "body";
              break;
            }
          }
          if (matchedIn) break;
        }
      }
      if (!matchedIn) continue;
      total += 1;
      if (hits.length < limit) {
        hits.push({
          id: entry.id,
          date: entry.date,
          datePrecision: entry.datePrecision,
          title: entry.title,
          titleEn: entry.titleEn,
          variant: entry.variant,
          origin: entry.origin,
          sourceText: entry.source ? `${entry.source.file} · ${entry.source.sheet}` : "added in the app",
          snippet: makeSnippet(entry, needle),
          matchedIn,
        });
      }
    }
  }

  return { query, total, hits, truncated: total > hits.length, years, year: yearFilter ?? null };
}

export interface NeighbourDates {
  previous: string | null;
  next: string | null;
}

export async function getNeighbourDates(date: string): Promise<NeighbourDates> {
  await io();
  const parts = parseIsoDate(date);
  if (!parts) return { previous: null, next: null };
  const entries = await store.listEntriesForYear(parts.year);
  const dates = Array.from(new Set(entries.map((entry) => entry.date))).sort();
  const index = dates.indexOf(date);
  return {
    previous: index > 0 ? dates[index - 1] : null,
    next: index >= 0 && index < dates.length - 1 ? dates[index + 1] : null,
  };
}

export async function getHistoryFor(id: string) {
  await io();
  return store.listHistory(id);
}

export async function getYearOptions(): Promise<number[]> {
  await io();
  return store.listYears();
}

/* -------------------------------------------------------------------------- */
/* deities & figures                                                          */
/* -------------------------------------------------------------------------- */

export interface FigureCount {
  id: string;
  label: string;
  group: string;
  count: number;
  mentions: number;
}

export interface FigureIndexGroup {
  id: string;
  label: string;
  description: string;
  items: FigureCount[];
}

export interface FigureIndex {
  total: number;
  classified: number;
  primaryTotal: number;
  figures: FigureCount[];
  groups: FigureIndexGroup[];
}

/**
 * How many lyrics each figure is the *primary* subject of, and how many merely
 * mention it. Keeping the two apart is what makes the filter trustworthy: a
 * Vaishnava song that lists Rama and Krishna in a refrain should not show up
 * under Rama as if Rama were its subject.
 */
export async function getFigureIndex(): Promise<FigureIndex> {
  await io();
  const all = await store.listAllEntries();

  const primaryCounts = new Map<string, number>();
  const mentionCounts = new Map<string, number>();
  for (const entry of all) {
    const figures = entryFigures(entry);
    for (const id of figures) {
      if (entry.figuresPrimary === id) primaryCounts.set(id, (primaryCounts.get(id) ?? 0) + 1);
      else mentionCounts.set(id, (mentionCounts.get(id) ?? 0) + 1);
    }
  }

  const definitions = FIGURES;
  const figures: FigureCount[] = definitions
    .map((figure) => ({
      id: figure.id,
      label: figure.label,
      group: figure.group,
      count: primaryCounts.get(figure.id) ?? 0,
      mentions: mentionCounts.get(figure.id) ?? 0,
    }))
    .filter((figure) => figure.count > 0 || figure.mentions > 0)
    .sort((a, b) => b.count - a.count || b.mentions - a.mentions || a.label.localeCompare(b.label));

  const groups: FigureIndexGroup[] = FIGURE_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    description: group.description,
    items: figures.filter((figure) => figure.group === group.id),
  })).filter((group) => group.items.length > 0);

  return {
    total: all.length,
    classified: all.filter((entry) => (entry.figures?.length ?? 0) > 0).length,
    primaryTotal: all.filter((entry) => Boolean(entry.figuresPrimary)).length,
    figures,
    groups,
  };
}

export interface FigureView {
  id: string;
  label: string;
  group: string;
  aliases: string[];
  primaryEntries: LyricRecord[];
  mentionEntries: LyricRecord[];
  related: { id: string; label: string; count: number }[];
}

/** Lyrics whose main subject is this figure, plus the ones that mention it. */
export async function getFigureView(slug: string): Promise<FigureView | null> {
  await io();
  const figure = figureFromSlug(slug);
  if (!figure) return null;

  const all = await store.listAllEntries();
  const matches = all
    .filter((entry) => entryFigures(entry).includes(figure.id))
    .sort((a, b) => {
      const aUndated = a.year === UNDATED_YEAR ? 1 : 0;
      const bUndated = b.year === UNDATED_YEAR ? 1 : 0;
      if (aUndated !== bUndated) return aUndated - bUndated;
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.id.localeCompare(b.id);
    });

  const primaryEntries = matches.filter((entry) => entry.figuresPrimary === figure.id);
  const mentionEntries = matches.filter((entry) => entry.figuresPrimary !== figure.id);

  const relatedCounts = new Map<string, number>();
  for (const entry of matches) {
    for (const id of entryFigures(entry)) {
      if (id === figure.id) continue;
      relatedCounts.set(id, (relatedCounts.get(id) ?? 0) + 1);
    }
  }
  const related = Array.from(relatedCounts.entries())
    .map(([id, count]) => ({ id, label: figureById(id)?.label ?? id, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    id: figure.id,
    label: figure.label,
    group: figure.group,
    aliases: figure.aliases ?? [],
    primaryEntries,
    mentionEntries,
    related,
  };
}
