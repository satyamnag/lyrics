/**
 * Validation for anything that writes lyrics. Every write path (server action
 * and HTTP API) funnels through `validateDraft`, so the store only ever sees
 * clean data.
 */

import { isIsoDate } from "./dates";
import type { LyricDraft } from "./types";

export const LIMITS = {
  maxRows: 800,
  maxCells: 12,
  maxCellLength: 20000,
  maxTotalLength: 400000,
  maxTitleLength: 300,
  maxVariantLength: 6,
} as const;

export interface ValidationSuccess {
  ok: true;
  draft: LyricDraft;
}

export interface ValidationFailure {
  ok: false;
  error: string;
  fieldErrors: Record<string, string>;
}

export type ValidationResult = ValidationSuccess | ValidationFailure;

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

function cleanCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\r\n?/g, "\n").replace(CONTROL_CHARS, "").replace(/\s+$/, "");
}

function isScalarCell(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    typeof value === "string" ||
    typeof value === "number"
  );
}

export function normalizeRows(input: unknown, fieldErrors: Record<string, string>): string[][] {
  if (!Array.isArray(input)) {
    fieldErrors.rows = "The lyric body must be a list of rows.";
    return [];
  }
  if (input.length > LIMITS.maxRows) {
    fieldErrors.rows = `A lyric can have at most ${LIMITS.maxRows} rows (got ${input.length}).`;
    return [];
  }

  const rows: string[][] = [];
  let totalLength = 0;

  for (let index = 0; index < input.length; index += 1) {
    const rawRow = input[index];
    const rawCells = Array.isArray(rawRow) ? rawRow : [rawRow];
    if (rawCells.length > LIMITS.maxCells) {
      fieldErrors.rows = `Row ${index + 1} has too many columns (limit ${LIMITS.maxCells}).`;
      return [];
    }
    if (!rawCells.every(isScalarCell)) {
      fieldErrors.rows = `Row ${index + 1} contains a value that is not text.`;
      return [];
    }
    const cells = rawCells.map(cleanCell);
    while (cells.length > 0 && cells[cells.length - 1] === "") cells.pop();
    for (const cell of cells) {
      if (cell.length > LIMITS.maxCellLength) {
        fieldErrors.rows = `Row ${index + 1} has a cell longer than ${LIMITS.maxCellLength} characters.`;
        return [];
      }
      totalLength += cell.length;
    }
    rows.push(cells);
  }

  while (rows.length > 0 && rows[rows.length - 1].length === 0) rows.pop();
  while (rows.length > 0 && rows[0].length === 0) rows.shift();

  if (totalLength > LIMITS.maxTotalLength) {
    fieldErrors.rows = `The lyric is too long (${totalLength} characters, limit ${LIMITS.maxTotalLength}).`;
    return [];
  }
  if (rows.length === 0) {
    fieldErrors.rows = "A lyric needs at least one row of text.";
    return [];
  }

  return rows;
}

export function validateDraft(input: unknown): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  if (input === null || typeof input !== "object") {
    return { ok: false, error: "No lyric data was received.", fieldErrors: { form: "No lyric data was received." } };
  }

  const value = input as Record<string, unknown>;

  const date = typeof value.date === "string" ? value.date.trim() : "";
  if (!isIsoDate(date)) {
    fieldErrors.date = "Pick a real date (YYYY-MM-DD).";
  } else {
    const year = Number(date.slice(0, 4));
    // 9999 is the sentinel year for lyrics whose source carried no date, so it
    // must stay editable (the user can replace it with a real date).
    const sentinel = year === 9999;
    if (!sentinel && (year < 1900 || year > 2100)) {
      fieldErrors.date = "The year must be between 1900 and 2100.";
    }
  }

  const title = (typeof value.title === "string" ? value.title : "").replace(/\s+/g, " ").trim();
  if (title.length > LIMITS.maxTitleLength) {
    fieldErrors.title = `Keep the title under ${LIMITS.maxTitleLength} characters.`;
  }

  const titleEn = (typeof value.titleEn === "string" ? value.titleEn : "").replace(/\s+/g, " ").trim();
  if (titleEn.length > LIMITS.maxTitleLength) {
    fieldErrors.titleEn = `Keep the alternate title under ${LIMITS.maxTitleLength} characters.`;
  }

  let variant = (typeof value.variant === "string" ? value.variant : "").trim().toUpperCase();
  variant = variant.replace(/[^A-Z0-9]/g, "");
  if (variant.length > LIMITS.maxVariantLength) {
    fieldErrors.variant = `The label must be ${LIMITS.maxVariantLength} characters or fewer.`;
  }

  const rows = normalizeRows(value.rows, fieldErrors);

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors,
    };
  }

  return { ok: true, draft: { date, title, titleEn, variant, rows } };
}
