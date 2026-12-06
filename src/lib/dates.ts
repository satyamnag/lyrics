/**
 * Date helpers. Everything here is pure and timezone independent so that the
 * server and the browser always produce the same strings.
 */

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export const MONTH_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

export const WEEKDAY_NAMES = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
] as const;

export const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"] as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonth(year, month);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  if (!isIsoDate(value)) return null;
  return {
    year: Number(value.slice(0, 4)),
    month: Number(value.slice(5, 7)),
    day: Number(value.slice(8, 10)),
  };
}

export function toIsoDate(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/** 0 = Sunday … 6 = Saturday, computed in UTC. */
export function weekdayIndex(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** "5 January 2026" */
export function formatDateLong(iso: string): string {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  return `${parts.day} ${MONTH_NAMES[parts.month - 1]} ${parts.year}`;
}

/** "Mon, 5 Jan 2026" */
export function formatDateMedium(iso: string): string {
  const parts = parseIsoDate(iso);
  if (!parts) return iso;
  const weekday = WEEKDAY_NAMES[weekdayIndex(parts.year, parts.month, parts.day)].slice(0, 3);
  return `${weekday}, ${parts.day} ${MONTH_SHORT[parts.month - 1]} ${parts.year}`;
}

/** "January 2026" */
export function formatMonthLong(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function formatMonthShort(year: number, month: number): string {
  return `${MONTH_SHORT[month - 1]} ${year}`;
}

/** Shift a (year, month) pair by `delta` months. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + delta;
  return { year: Math.floor(zeroBased / 12), month: (zeroBased % 12) + 1 };
}

/** The UTC calendar date for "now"; safe to call on the server. */
export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
}

export interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
  weekday: number;
}

/**
 * Build a Sunday-first grid for a month, padded to whole weeks.
 * Padding days come from the neighbouring months so the grid never has holes.
 */
export function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const first = weekdayIndex(year, month, 1);
  const total = daysInMonth(year, month);
  const cells: CalendarCell[] = [];

  const prev = shiftMonth(year, month, -1);
  const prevTotal = daysInMonth(prev.year, prev.month);
  for (let i = first - 1; i >= 0; i -= 1) {
    const day = prevTotal - i;
    cells.push({ iso: toIsoDate(prev.year, prev.month, day), day, inMonth: false, weekday: (first - 1 - i) % 7 });
  }
  for (let day = 1; day <= total; day += 1) {
    cells.push({ iso: toIsoDate(year, month, day), day, inMonth: true, weekday: weekdayIndex(year, month, day) });
  }
  const next = shiftMonth(year, month, 1);
  let day = 1;
  while (cells.length % 7 !== 0) {
    cells.push({ iso: toIsoDate(next.year, next.month, day), day, inMonth: false, weekday: cells.length % 7 });
    day += 1;
  }
  return cells;
}

/**
 * Sentinel year for lyrics whose source carried no date at all.
 * 9999 is deliberately not a real archive year, so it reads as "undated"
 * rather than inventing a date for the lyric.
 */
export const UNDATED_YEAR = 9999;

/** "2026" — or "Undated" for the sentinel year. */
export function yearLabel(year: number): string {
  return year === UNDATED_YEAR ? "Undated" : String(year);
}

export function isUndatedYear(year: number): boolean {
  return year === UNDATED_YEAR;
}

/**
 * How to show a lyric's date. Never prints a fabricated day:
 * an exact day shows as "Mon, 5 Jan 2026", a month-only source as
 * "April 2013 · day not known", and a dateless source as "Date unknown".
 */
export function entryDateLabel(entry: { date: string; datePrecision?: string }): string {
  const parts = parseIsoDate(entry.date);
  if (!parts) return entry.date;
  if (parts.year === UNDATED_YEAR) return "Date unknown";
  if (entry.datePrecision === "day") return formatDateMedium(entry.date);
  return `${MONTH_NAMES[parts.month - 1]} ${parts.year} · day not known`;
}

/** Same idea for a bare date string. */
export function dateLabel(iso: string, precision: "day" | "unknown" = "day"): string {
  return entryDateLabel({ date: iso, datePrecision: precision });
}

/** "2026-01-05 09:12 UTC" — deterministic on server and client. */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(
    date.getUTCHours(),
  )}:${pad(date.getUTCMinutes())} UTC`;
}

/** "2026-01-05--A" -> "2026" */
export function yearFromLyricId(id: string): number | null {
  const match = /^(\d{4})-/.exec(id);
  return match ? Number(match[1]) : null;
}
