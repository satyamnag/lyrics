/**
 * Pure text helpers shared by server components, client components, the copy
 * buttons and the API. Nothing here touches the filesystem.
 */

import type { LyricRecord } from "./types";

const HEADER_WORDS = new Set([
  "original", "telugu", "eng (translation)", "eng (transliteration)",
  "english", "translation", "transliteration",
]);

/** A row of the sheet that only contains column labels ("Telugu | English …"). */
export function isHeaderRow(cells: string[]): boolean {
  const values = cells.map((cell) => cell.trim().toLowerCase()).filter(Boolean);
  return values.length >= 2 && values.every((value) => HEADER_WORDS.has(value));
}

/** The cells of `row`, padded out to `columns` entries. */
export function padRow(row: string[], columns: number): string[] {
  if (row.length >= columns) return row;
  return [...row, ...Array<string>(columns - row.length).fill("")];
}

/** Every row as a line, with a blank line for paragraph breaks. */
export function entryLines(entry: Pick<LyricRecord, "rows" | "columns">): string[] {
  const lines: string[] = [];
  for (const row of entry.rows) {
    if (row.length === 0) {
      lines.push("");
      continue;
    }
    const cells = row.map((cell) => cell.trim()).filter((cell) => cell !== "");
    lines.push(cells.join(" | "));
  }
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  while (lines.length > 0 && lines[0] === "") lines.shift();
  return lines;
}

/** Full lyric as plain text, all columns kept, separated by " | ". */
export function entryText(entry: Pick<LyricRecord, "rows" | "columns">): string {
  return entryLines(entry).join("\n");
}

/**
 * One column of the lyric as plain lines.
 * Column 0 is the Telugu column in every workbook format present in this
 * archive, so this is what "copy lyrics" gives you by default.
 */
export function columnText(entry: Pick<LyricRecord, "rows">, index = 0): string {
  const lines: string[] = [];
  for (const row of entry.rows) {
    const cell = (row[index] ?? "").trim();
    if (cell !== "") lines.push(cell);
    else if (row.length > 0) lines.push("");
  }
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const text = lines.join("\n");
  return text.trim() === "" ? entryText(entry as LyricRecord) : text;
}

/** Tab separated, ready to paste into a spreadsheet. */
export function entryTsv(entry: Pick<LyricRecord, "rows" | "columns">): string {
  return entry.rows
    .map((row) => padRow(row, entry.columns).map((cell) => cell.replace(/\t/g, " ")).join("\t"))
    .join("\n");
}

/** Markdown table, handy for documentation and issues. */
export function entryMarkdown(entry: Pick<LyricRecord, "rows" | "columns">): string {
  const rows = entry.rows
    .filter((row) => row.length > 0)
    .map((row) => padRow(row, entry.columns).map((cell) => cell.replace(/\|/g, "\\|").trim()));
  if (rows.length === 0) return "";
  const header = `| ${rows[0].join(" | ")} |`;
  const divider = `| ${rows[0].map(() => "---").join(" | ")} |`;
  const body = rows.slice(1).map((row) => `| ${row.join(" | ")} |`).join("\n");
  return [header, divider, body].filter(Boolean).join("\n");
}

export function entryCharCount(entry: Pick<LyricRecord, "rows">): number {
  let total = 0;
  for (const row of entry.rows) for (const cell of row) total += cell.length;
  return total;
}

/** Title for lists and page headings, falling back to something useful. */
export function displayTitle(entry: Pick<LyricRecord, "title" | "date" | "variant">): string {
  const title = (entry.title ?? "").trim();
  if (title !== "") return title;
  return `Lyric of ${entry.date} (${entry.variant})`;
}

/** Second line under the title in lists. */
export function subtitleFor(entry: Pick<LyricRecord, "source" | "titleEn">): string {
  const en = (entry.titleEn ?? "").trim();
  if (en !== "") return en;
  if (entry.source) return `${entry.source.file} · ${entry.source.sheet}`;
  return "";
}

/** "Telugu · English · Transliteration" style guess for a column count. */
export function columnLabel(count: number, index: number): string {
  if (count === 4) {
    return ["Telugu (original)", "Telugu", "English translation", "Transliteration"][index] ?? `Column ${index + 1}`;
  }
  if (count === 3) {
    return ["Telugu", "Transliteration", "English translation"][index] ?? `Column ${index + 1}`;
  }
  if (count === 2) {
    return ["Telugu", "English"][index] ?? `Column ${index + 1}`;
  }
  return `Column ${index + 1}`;
}

/** True when a variant carries real information ("B", "P1") rather than the default. */
export function variantIsMeaningful(variant: string): boolean {
  return variant !== "" && variant !== "A";
}

/**
 * Section labels that start a sheet but are not titles. Telugu labels are
 * written as escapes so the source file stays plain ASCII.
 */
const SECTION_LABELS = [
  // Telugu: pallavi, anupallavi, charanam, charanamu, charanalu, padyam,
  //         prardhana, ragam, sangeetam, ganam, thedi
  "\u0c2a\u0c32\u0c4d\u0c32\u0c35\u0c3f",
  "\u0c05\u0c28\u0c41\u0c2a\u0c32\u0c4d\u0c32\u0c35\u0c3f",
  "\u0c1a\u0c30\u0c23\u0c02",
  "\u0c1a\u0c30\u0c23\u0c2e\u0c41",
  "\u0c1a\u0c30\u0c23\u0c3e\u0c32\u0c41",
  "\u0c2a\u0c26\u0c4d\u0c2f\u0c02",
  "\u0c2a\u0c4d\u0c30\u0c3e\u0c30\u0c4d\u0c27\u0c28",
  "\u0c30\u0c3e\u0c17\u0c02",
  "\u0c38\u0c02\u0c17\u0c40\u0c24\u0c02",
  "\u0c17\u0c3e\u0c28\u0c02",
  "\u0c24\u0c47\u0c26\u0c3f",
  // Latin
  "pallavi",
  "anupallavi",
  "charanam",
  "charana",
  "charanams",
  "repeat pallavi",
  "prayer",
  "ragam",
  "raga",
  "music",
  "vocals",
  "song",
  "pata",
  "paata",
  "lyrics",
  "date",
  "original",
  "telugu",
  "english",
  "translation",
  "transliteration",
  "chorus",
  "verse",
  "refrain",
  "saranam",
  "meaning",
];

function isSectionLabel(line: string): boolean {
  const bare = line
    .replace(/[\[\]{}()<>|;:!*#]/g, " ")
    .replace(/[.\s]+$/, "")
    .replace(/^\d+\s*[).]?\s*/, "")
    .trim()
    .toLowerCase();
  if (bare === "" || /^\d+$/.test(bare)) return true;
  const compact = bare.replace(/\s+/g, " ");
  return SECTION_LABELS.some((label) => compact === label || compact.startsWith(`${label} `));
}

/**
 * Pick a title for a lyric that has none: the first row that is not a column
 * header and not just a section label such as "Pallavi".
 */
export function deriveTitleFromRows(rows: string[][]): string {
  for (const row of rows) {
    if (row.length === 0 || isHeaderRow(row)) continue;
    const first = row.map((cell) => cell.trim()).find((cell) => cell !== "") ?? "";
    if (first === "" || isSectionLabel(first)) continue;
    return first.replace(/[.\s]+$/, "").slice(0, 160);
  }
  return "";
}
