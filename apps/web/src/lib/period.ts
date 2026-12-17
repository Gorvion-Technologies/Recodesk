import type { MonthFilter } from '../types';

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function currentYearMonth(): MonthFilter {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? '?';
}

export function monthLabel({ year, month }: MonthFilter): string {
  return `${monthName(month)} ${year}`;
}

/** The most recent `count` months (incl. current), newest first. */
export function recentMonths(count = 18): MonthFilter[] {
  const now = new Date();
  const out: MonthFilter[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return out;
}

/**
 * Month options for a picker: `future` months ahead of the current month, the
 * current month, and `past - 1` previous months — newest (furthest future)
 * first. Future months let supervisors assign/plan collections ahead of time.
 */
export function monthOptions(past = 18, future = 12): MonthFilter[] {
  const now = new Date();
  const out: MonthFilter[] = [];
  for (let i = future; i >= -(past - 1); i--) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    out.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return out;
}

/** Build a query-param key for a month filter, e.g. "2026-6". */
export function monthKey({ year, month }: MonthFilter): string {
  return `${year}-${month}`;
}

export function parseMonthKey(key: string): MonthFilter {
  const [year, month] = key.split('-').map(Number);
  return { year, month };
}
