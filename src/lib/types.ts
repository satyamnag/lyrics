/**
 * Shared data shapes for the lyrics archive.
 *
 * The on-disk format is one JSON document per year:
 *   data/lyrics/<year>.json -> { version: 1, year, entries: LyricRecord[] }
 *
 * `rows` is the single source of truth for a lyric: each row is the list of
 * cells as they appear in the original spreadsheet. A row is an empty array
 * when the spreadsheet had a blank line there (a paragraph break).
 */

export type DatePrecision = "day" | "unknown";

export interface LyricSource {
  /** Year folder the workbook lived in, e.g. "2018". */
  folder: string;
  /** Workbook file name, e.g. "Jul (1).xlsx". */
  file: string;
  /** Worksheet/tab name inside the workbook, e.g. "05A-01-2026". */
  sheet: string;
  /** 0-based worksheet position inside the workbook. */
  sheetIndex: number;
}

export interface LyricRecord {
  /** Stable identifier, e.g. "2026-01-05--A". Also used as the URL segment. */
  id: string;
  /** ISO calendar date, always present (see `datePrecision`). */
  date: string;
  year: number;
  month: number;
  /** Day of month, or null when the source tab carried no date. */
  day: number | null;
  /** "day" = the tab name gave an exact day; "unknown" = it did not. */
  datePrecision: DatePrecision;
  /** Human readable note explaining any uncertainty about the date. */
  dateNote: string;
  /** Disambiguator for several lyrics on one date: "A", "B", "P1", ... */
  variant: string;
  title: string;
  titleEn: string;
  /** Number of columns used when rendering the table. */
  columns: number;
  rows: string[][];
  /** Original tab order within the workbook. */
  order: number;
  origin: "import" | "user";
  source: LyricSource | null;
  attachments?: { images: number };
  /** Other workbooks that held an identical copy of this lyric. */
  alsoIn?: string[];
  /**
   * Deity / figure classification (added by scripts/apply-figures.mjs).
   * All optional so nothing depends on it; ids come from src/lib/figures.json.
   */
  figures?: string[];
  figuresPrimary?: string;
  figuresConfidence?: number;
  figuresEvidence?: string;
  figuresModel?: string;
  figuresAt?: string;
  figuresNote?: string;
  createdAt: string;
  updatedAt: string;
  /** Bumped on every save; used for optimistic concurrency checks. */
  rev: number;
}

export interface YearFile {
  version: 1;
  year: number;
  entries: LyricRecord[];
}

/** Editable fields accepted from the editor and the write API. */
export interface LyricDraft {
  date: string;
  title: string;
  titleEn: string;
  variant: string;
  rows: string[][];
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  /** Field level messages keyed by field name. */
  fieldErrors?: Record<string, string>;
  id?: string;
}

/** One saved snapshot of a lyric in `data/history`. */
export interface HistoryItem {
  stamp: string;
  savedAt: string;
  reason: string;
  title: string;
  rev: number;
  date: string;
}

export interface DaySummary {
  date: string;
  day: number;
  count: number;
  titles: string[];
}

export interface YearSummary {
  year: number;
  count: number;
  months: { month: number; count: number; days: DaySummary[] }[];
}
