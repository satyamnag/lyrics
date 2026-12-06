/** Small helpers shared by the read/write JSON API routes. */

import { UNDATED_YEAR } from "./dates";

export const NO_STORE = {
  "cache-control": "no-store, max-age=0",
} as const;

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export function fail(status: number, message: string, extra?: Record<string, unknown>): Response {
  return json({ ok: false, error: message, ...extra }, status);
}

export function parseYear(value: string | null): number | undefined {
  if (!value) return undefined;
  const year = Number(value);
  if (!Number.isInteger(year)) return undefined;
  // 9999 is the undated collection, so it must be queryable like any other year.
  if (year === UNDATED_YEAR) return UNDATED_YEAR;
  return year >= 1900 && year <= 2100 ? year : undefined;
}

export function parseMonth(value: string | null): number | undefined {
  if (!value) return undefined;
  const month = Number(value);
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined;
}

export function parseDay(value: string | null): number | undefined {
  if (!value) return undefined;
  const day = Number(value);
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : undefined;
}

export function parseLimit(value: string | null, fallback: number, max: number): number {
  if (!value) return fallback;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit <= 0) return fallback;
  return Math.min(limit, max);
}

/** Read a JSON body, rejecting anything that is not an object. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return null;
  }
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return null;
  return payload as Record<string, unknown>;
}
