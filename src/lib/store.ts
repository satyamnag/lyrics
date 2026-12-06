/**
 * The lyrics store.
 *
 * Layout on disk (all under `data/` unless LYRICS_DATA_DIR says otherwise):
 *
 *   data/lyrics/<year>.json               one document per year
 *   data/history/<year>/<id>.<stamp>.json snapshot written before every change
 *
 * Design notes:
 *   * A year file is the unit of atomicity: it is written to a temporary file,
 *     flushed, then renamed over the original, so a crash can never leave a
 *     half-written file behind.
 *   * All writes go through a single in-process queue. Writes are rare (a human
 *     saving one lyric) and serialising everything makes cross-year moves and
 *     read-modify-write cycles trivially safe.
 *   * Reads are cached in memory, so a running server always sees its own
 *     writes without re-parsing every file.
 *   * Every save snapshots the previous version into `data/history`, so an
 *     accidental overwrite or delete can be undone from the UI.
 */

import { promises as fs } from "node:fs";
import path from "node:path";

import { UNDATED_YEAR, yearFromLyricId } from "./dates";
import { deriveTitleFromRows } from "./text";
import type { HistoryItem, LyricDraft, LyricRecord, YearFile } from "./types";

export type { HistoryItem };

export const DATA_DIR = process.env.LYRICS_DATA_DIR
  ? path.resolve(process.env.LYRICS_DATA_DIR)
  : path.join(process.cwd(), "data");

export const LYRICS_DIR = path.join(DATA_DIR, "lyrics");
export const HISTORY_DIR = path.join(DATA_DIR, "history");

const YEAR_FILE_RE = /^(\d{4})\.json$/;
const HISTORY_LIMIT = 25;

/**
 * Parsed year files, validated against the file's `mtime`+`size` on every read.
 * A `stat` is cheap; re-parsing a 3 MB year file is not. This also means an
 * edit made by another process — or by hand, straight in `data/` — is picked up
 * on the next request instead of being masked by a stale cache.
 */
const yearCache = new Map<number, { stamp: string; file: YearFile }>();

let writeQueue: Promise<unknown> = Promise.resolve();

/* -------------------------------------------------------------------------- */
/* helpers                                                                     */
/* -------------------------------------------------------------------------- */

function emptyYear(year: number): YearFile {
  return { version: 1, year, entries: [] };
}

function sortEntries(entries: LyricRecord[]): LyricRecord[] {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.order !== b.order) return a.order - b.order;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function normalizeEntry(raw: unknown, fallbackYear: number): LyricRecord | null {
  if (raw === null || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const id = typeof value.id === "string" ? value.id : "";
  const date = typeof value.date === "string" ? value.date : "";
  if (!id || !/^\d{4}-\d{2}-\d{2}/.test(date)) return null;

  const rows: string[][] = Array.isArray(value.rows)
    ? (value.rows as unknown[]).map((row) =>
        Array.isArray(row) ? row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))) : [],
      )
    : [];

  const reportedColumns = typeof value.columns === "number" ? value.columns : 0;
  const columns = Math.max(1, reportedColumns || rows.reduce((max, row) => Math.max(max, row.length), 1));

  return {
    id,
    date,
    year: typeof value.year === "number" ? value.year : Number(date.slice(0, 4)) || fallbackYear,
    month: typeof value.month === "number" ? value.month : Number(date.slice(5, 7)),
    day: typeof value.day === "number" ? value.day : null,
    datePrecision: value.datePrecision === "day" ? "day" : "unknown",
    dateNote: typeof value.dateNote === "string" ? value.dateNote : "",
    variant: typeof value.variant === "string" && value.variant ? value.variant : "A",
    title: typeof value.title === "string" ? value.title : "",
    titleEn: typeof value.titleEn === "string" ? value.titleEn : "",
    columns,
    rows,
    order: typeof value.order === "number" ? value.order : 0,
    origin: value.origin === "user" ? "user" : "import",
    source:
      value.source && typeof value.source === "object"
        ? {
            folder: String((value.source as Record<string, unknown>).folder ?? ""),
            file: String((value.source as Record<string, unknown>).file ?? ""),
            sheet: String((value.source as Record<string, unknown>).sheet ?? ""),
            sheetIndex: Number((value.source as Record<string, unknown>).sheetIndex ?? 0),
          }
        : null,
    attachments:
      value.attachments && typeof value.attachments === "object"
        ? { images: Number((value.attachments as Record<string, unknown>).images ?? 0) }
        : undefined,
    alsoIn: Array.isArray(value.alsoIn) ? (value.alsoIn as unknown[]).map(String) : undefined,
    // Deity/figure classification: preserved verbatim so an edit never drops it.
    figures: Array.isArray(value.figures) ? (value.figures as unknown[]).map(String) : undefined,
    figuresPrimary: typeof value.figuresPrimary === "string" ? value.figuresPrimary : undefined,
    figuresConfidence: typeof value.figuresConfidence === "number" ? value.figuresConfidence : undefined,
    figuresEvidence: typeof value.figuresEvidence === "string" ? value.figuresEvidence : undefined,
    figuresModel: typeof value.figuresModel === "string" ? value.figuresModel : undefined,
    figuresAt: typeof value.figuresAt === "string" ? value.figuresAt : undefined,
    figuresNote: typeof value.figuresNote === "string" ? value.figuresNote : undefined,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date(0).toISOString(),
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : new Date(0).toISOString(),
    rev: typeof value.rev === "number" && value.rev > 0 ? value.rev : 1,
  };
}

function withWriteLock<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function historyStamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

/* -------------------------------------------------------------------------- */
/* reading                                                                     */
/* -------------------------------------------------------------------------- */

async function fileStamp(file: string): Promise<string> {
  try {
    const info = await fs.stat(file);
    return `${info.mtimeMs}:${info.size}`;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "missing";
    throw error;
  }
}

export async function readYear(year: number): Promise<YearFile> {
  const file = path.join(LYRICS_DIR, `${year}.json`);
  const stamp = await fileStamp(file);
  const cached = yearCache.get(year);
  if (cached && cached.stamp === stamp) return cached.file;

  if (stamp === "missing") {
    const fresh = emptyYear(year);
    yearCache.set(year, { stamp, file: fresh });
    return fresh;
  }

  const raw = await fs.readFile(file, "utf8");

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`data/lyrics/${year}.json is not valid JSON: ${(error as Error).message}`);
  }

  const record = (parsed ?? {}) as Record<string, unknown>;
  const rawEntries = Array.isArray(record.entries) ? (record.entries as unknown[]) : [];
  const entries = sortEntries(
    rawEntries.map((entry) => normalizeEntry(entry, year)).filter((entry): entry is LyricRecord => entry !== null),
  );

  const result: YearFile = { version: 1, year, entries };
  yearCache.set(year, { stamp, file: result });
  return result;
}

/** Years that currently have lyrics, newest first. */
export async function listYears(): Promise<number[]> {
  let names: string[];
  try {
    names = await fs.readdir(LYRICS_DIR);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const years = new Set<number>();
  for (const name of names) {
    const match = YEAR_FILE_RE.exec(name);
    if (match) years.add(Number(match[1]));
  }
  // A lookup for a year that has no file (a 404 such as /lyrics/1999-…) leaves
  // an empty entry in the cache; it must never show up as a year of the archive.
  for (const [year, cached] of yearCache) {
    if (cached.file.entries.length > 0) years.add(year);
  }
  // Newest first, with the undated sentinel always last.
  return Array.from(years).sort((a, b) => {
    if (a === UNDATED_YEAR) return 1;
    if (b === UNDATED_YEAR) return -1;
    return b - a;
  });
}

export async function listEntriesForYear(year: number): Promise<LyricRecord[]> {
  return (await readYear(year)).entries;
}

export async function listAllEntries(): Promise<LyricRecord[]> {
  const years = await listYears();
  const chunks = await Promise.all(years.map((year) => readYear(year)));
  return chunks.flatMap((chunk) => chunk.entries);
}

export async function getEntry(id: string): Promise<LyricRecord | null> {
  const year = yearFromLyricId(id);
  if (year === null) return null;
  const file = await readYear(year);
  return file.entries.find((entry) => entry.id === id) ?? null;
}

export async function listEntriesForDate(date: string): Promise<LyricRecord[]> {
  const year = Number(date.slice(0, 4));
  if (!Number.isFinite(year)) return [];
  const entries = await listEntriesForYear(year);
  return entries
    .filter((entry) => entry.date === date)
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}

/** "2026-01-05" -> 2 */
export async function countByDate(year: number): Promise<Map<string, number>> {
  const entries = await listEntriesForYear(year);
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(entry.date, (counts.get(entry.date) ?? 0) + 1);
  return counts;
}

/* -------------------------------------------------------------------------- */
/* writing                                                                     */
/* -------------------------------------------------------------------------- */

function toSlug(value: string, fallback: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return cleaned.length > 0 ? cleaned : fallback;
}

async function writeYearFile(file: YearFile): Promise<void> {
  const entries = sortEntries(file.entries);
  await fs.mkdir(LYRICS_DIR, { recursive: true });
  const target = path.join(LYRICS_DIR, `${file.year}.json`);
  const tmp = path.join(
    LYRICS_DIR,
    `.${file.year}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`,
  );
  const payload = `${JSON.stringify({ version: 1, year: file.year, entries })}\n`;

  const handle = await fs.open(tmp, "w");
  try {
    await handle.writeFile(payload, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }

  try {
    await fs.rename(tmp, target);
  } catch (error) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw error;
  }
  yearCache.set(file.year, {
    stamp: await fileStamp(target),
    file: { version: 1, year: file.year, entries },
  });
}

/** Drop the in-memory cache, e.g. after editing the JSON files by hand. */
export function clearCache(): void {
  yearCache.clear();
}

async function snapshot(entry: LyricRecord, reason: string): Promise<void> {
  const year = yearFromLyricId(entry.id) ?? entry.year;
  const dir = path.join(HISTORY_DIR, String(year));
  await fs.mkdir(dir, { recursive: true });
  const stamp = historyStamp();
  const file = path.join(dir, `${entry.id}.${stamp}.json`);
  const payload = `${JSON.stringify({ savedAt: new Date().toISOString(), reason, entry }, null, 1)}\n`;
  await fs.writeFile(file, payload, "utf8");

  const prefix = `${entry.id}.`;
  const names = (await fs.readdir(dir)).filter((name) => name.startsWith(prefix) && name.endsWith(".json"));
  if (names.length > HISTORY_LIMIT) {
    names.sort();
    const stale = names.slice(0, names.length - HISTORY_LIMIT);
    await Promise.all(stale.map((name) => fs.rm(path.join(dir, name), { force: true })));
  }
}

function nextFreeVariant(entries: LyricRecord[], date: string): string {
  const used = new Set(entries.filter((entry) => entry.date === date).map((entry) => entry.variant));
  for (let i = 0; i < 26; i += 1) {
    const candidate = String.fromCharCode(65 + i);
    if (!used.has(candidate)) return candidate;
  }
  for (let i = 1; i < 100; i += 1) {
    const candidate = `X${i}`;
    if (!used.has(candidate)) return candidate;
  }
  throw new Error("Too many lyrics are already stored on this date.");
}

function uniqueId(entries: LyricRecord[], date: string, variant: string): string {
  const base = `${date}--${variant}`;
  const taken = new Set(entries.map((entry) => entry.id));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 1000; i += 1) {
    const candidate = `${base}--${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error("Could not allocate a unique id for this lyric.");
}

export async function createEntry(draft: LyricDraft): Promise<LyricRecord> {
  return withWriteLock(async () => {
    const year = Number(draft.date.slice(0, 4));
    const file = await readYear(year);
    const variant = toSlug(draft.variant, nextFreeVariant(file.entries, draft.date));
    const now = new Date().toISOString();

    const entry: LyricRecord = {
      id: uniqueId(file.entries, draft.date, variant),
      date: draft.date,
      year,
      month: Number(draft.date.slice(5, 7)),
      day: Number(draft.date.slice(8, 10)),
      datePrecision: "day",
      dateNote: "",
      variant,
      title: draft.title.trim() !== "" ? draft.title : deriveTitleFromRows(draft.rows),
      titleEn: draft.titleEn,
      columns: Math.max(1, draft.rows.reduce((max, row) => Math.max(max, row.length), 1)),
      rows: draft.rows,
      order: file.entries.filter((item) => item.date === draft.date).length,
      origin: "user",
      source: null,
      createdAt: now,
      updatedAt: now,
      rev: 1,
    };

    await writeYearFile({ ...file, entries: [...file.entries, entry] });
    return entry;
  });
}

/**
 * Save a lyric. When the date or the label changes the id changes with it, so
 * ids always stay readable (`2026-01-05--A`) and the caller gets the new one.
 */
export async function updateEntry(
  id: string,
  draft: LyricDraft,
  expectedRev?: number,
): Promise<LyricRecord> {
  return withWriteLock(async () => {
    const oldYear = yearFromLyricId(id);
    if (oldYear === null) throw new Error("not-found");

    const current = await readYear(oldYear);
    const existing = current.entries.find((entry) => entry.id === id);
    if (!existing) throw new Error("not-found");
    if (typeof expectedRev === "number" && existing.rev !== expectedRev) throw new Error("conflict");

    const newYear = Number(draft.date.slice(0, 4));
    const variant = toSlug(draft.variant, existing.variant);
    const others = current.entries.filter((entry) => entry.id !== id);
    const replacementEntries =
      newYear === oldYear ? others : (await readYear(newYear)).entries.filter((entry) => entry.id !== id);
    const newId =
      draft.date === existing.date && variant === existing.variant
        ? id
        : uniqueId(replacementEntries, draft.date, variant);

    const updated: LyricRecord = {
      ...existing,
      id: newId,
      date: draft.date,
      year: newYear,
      month: Number(draft.date.slice(5, 7)),
      day: Number(draft.date.slice(8, 10)),
      datePrecision: "day",
      dateNote: "",
      variant,
      title: draft.title.trim() !== "" ? draft.title : deriveTitleFromRows(draft.rows),
      titleEn: draft.titleEn,
      columns: Math.max(1, draft.rows.reduce((max, row) => Math.max(max, row.length), 1)),
      rows: draft.rows,
      updatedAt: new Date().toISOString(),
      rev: existing.rev + 1,
    };

    await snapshot(existing, newId === id ? "update" : "move");

    if (newYear === oldYear) {
      await writeYearFile({ ...current, entries: [...others, updated] });
    } else {
      await writeYearFile({ ...current, entries: others });
      const target = await readYear(newYear);
      await writeYearFile({
        ...target,
        entries: [...target.entries.filter((entry) => entry.id !== newId), updated],
      });
    }
    return updated;
  });
}

export async function deleteEntry(id: string): Promise<boolean> {
  return withWriteLock(async () => {
    const year = yearFromLyricId(id);
    if (year === null) return false;
    const file = await readYear(year);
    const existing = file.entries.find((entry) => entry.id === id);
    if (!existing) return false;
    await snapshot(existing, "delete");
    await writeYearFile({ ...file, entries: file.entries.filter((entry) => entry.id !== id) });
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/* history                                                                     */
/* -------------------------------------------------------------------------- */

function historyDirFor(id: string): string | null {
  const year = yearFromLyricId(id);
  if (year === null) return null;
  return path.join(HISTORY_DIR, String(year));
}

export async function listHistory(id: string): Promise<HistoryItem[]> {
  const dir = historyDirFor(id);
  if (!dir) return [];
  let names: string[];
  try {
    names = await fs.readdir(dir);
  } catch {
    return [];
  }
  const prefix = `${id}.`;
  const items: HistoryItem[] = [];
  for (const name of names) {
    if (!name.startsWith(prefix) || !name.endsWith(".json")) continue;
    try {
      const raw = await fs.readFile(path.join(/* turbopackIgnore: true */ dir, name), "utf8");
      const parsed = JSON.parse(raw) as { savedAt?: string; reason?: string; entry?: LyricRecord };
      items.push({
        stamp: name.slice(prefix.length, -".json".length),
        savedAt: parsed.savedAt ?? "",
        reason: parsed.reason ?? "update",
        title: parsed.entry?.title ?? "",
        rev: parsed.entry?.rev ?? 0,
        date: parsed.entry?.date ?? "",
      });
    } catch {
      // ignore unreadable snapshots rather than breaking the page
    }
  }
  return items.sort((a, b) => (a.stamp < b.stamp ? 1 : -1));
}

const STAMP_RE = /^[0-9A-Za-z._:-]+$/;

export async function restoreHistory(id: string, stamp: string): Promise<LyricRecord | null> {
  if (!STAMP_RE.test(stamp)) throw new Error("Malformed history stamp.");
  const dir = historyDirFor(id);
  if (!dir) return null;

  const raw = await fs
    .readFile(path.join(/* turbopackIgnore: true */ dir, `${id}.${stamp}.json`), "utf8")
    .catch(() => null);
  if (raw === null) return null;
  const parsed = JSON.parse(raw) as { entry?: LyricRecord };
  const source = parsed.entry ? normalizeEntry(parsed.entry, yearFromLyricId(id) ?? 0) : null;
  if (!source) return null;

  return withWriteLock(async () => {
    const year = yearFromLyricId(source.id) ?? yearFromLyricId(id);
    if (year === null) return null;
    const current = await readYear(year);
    const existing = current.entries.find((entry) => entry.id === source.id) ?? null;
    const now = new Date().toISOString();
    const restored: LyricRecord = {
      ...source,
      updatedAt: now,
      rev: (existing?.rev ?? source.rev) + 1,
    };
    if (existing) await snapshot(existing, "restore");
    const entries = existing
      ? current.entries.map((entry) => (entry.id === source.id ? restored : entry))
      : [...current.entries, restored];
    await writeYearFile({ ...current, entries });
    return restored;
  });
}
