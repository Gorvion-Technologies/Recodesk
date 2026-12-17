// Shared helpers for the date / month filters used across modules.
// Convention follows the existing dashboard code: boundaries are computed in
// the server's local time so a "month" lines up with the calendar month.

import { HttpError } from '../middleware/errorHandler';

export interface DateRange {
  gte?: Date;
  lt?: Date;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function monthLabel(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1] ?? '?'} ${year}`;
}

/** First instant of the given month (local time). */
export function startOfMonth(year: number, month: number): Date {
  return new Date(year, month - 1, 1, 0, 0, 0, 0);
}

/** First instant of the month after the given month (local time). */
export function startOfNextMonth(year: number, month: number): Date {
  return new Date(year, month, 1, 0, 0, 0, 0);
}

/** A {gte, lt} range covering the whole of (year, month). */
export function monthRange(year: number, month: number): DateRange {
  return { gte: startOfMonth(year, month), lt: startOfNextMonth(year, month) };
}

function currentYearMonth(): { year: number; month: number } {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/**
 * Resolve a required (year, month) from query params, defaulting to the
 * current calendar month. Throws 400 on out-of-range values.
 */
export function resolveMonth(query: Record<string, unknown>): { year: number; month: number } {
  const def = currentYearMonth();
  const year = query.year !== undefined ? Number(query.year) : def.year;
  const month = query.month !== undefined ? Number(query.month) : def.month;

  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new HttpError(400, 'Invalid year');
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new HttpError(400, 'Invalid month (expected 1-12)');
  }
  return { year, month };
}

function parseDay(value: string, endOfDay: boolean): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) throw new HttpError(400, `Invalid date "${value}" (expected YYYY-MM-DD)`);
  const [, y, mo, d] = m.map(Number) as unknown as [string, number, number, number];
  // endOfDay uses the start of the *next* day with an exclusive `lt`.
  return endOfDay ? new Date(y, mo - 1, d + 1, 0, 0, 0, 0) : new Date(y, mo - 1, d, 0, 0, 0, 0);
}

export interface ParsedRange {
  /** Prisma filter fragment for a date field, or undefined for "all time". */
  range?: DateRange;
  /** Human-readable description for report headers. */
  label: string;
}

/**
 * Parse list-style date filters. Precedence:
 *   1. explicit ?from / ?to  (either bound optional)
 *   2. ?year & ?month        (whole month)
 *   3. nothing               (all time)
 */
export function parseDateRange(query: Record<string, unknown>): ParsedRange {
  const from = query.from ? String(query.from) : undefined;
  const to = query.to ? String(query.to) : undefined;

  if (from || to) {
    const range: DateRange = {};
    if (from) range.gte = parseDay(from, false);
    if (to) range.lt = parseDay(to, true);
    const label =
      from && to ? `${from} to ${to}` : from ? `From ${from}` : `Until ${to}`;
    return { range, label };
  }

  if (query.year !== undefined && query.month !== undefined) {
    const { year, month } = resolveMonth(query);
    return { range: monthRange(year, month), label: monthLabel(year, month) };
  }

  return { label: 'All time' };
}
