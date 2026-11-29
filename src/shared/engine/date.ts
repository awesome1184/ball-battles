// Days are UTC calendar dates written as YYYY-MM-DD.

const DAY_MS = 86_400_000;

/** Day #1 of Ball Battles on Reddit. */
export const FIRST_DAY = '2026-11-28';

export function todayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function isDateKey(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

export function dateToMs(key: string): number {
  return Date.parse(`${key}T00:00:00Z`);
}

export function addDays(key: string, days: number): string {
  return todayKey(dateToMs(key) + days * DAY_MS);
}

export function dayDiff(a: string, b: string): number {
  return Math.round((dateToMs(b) - dateToMs(a)) / DAY_MS);
}

/** Fight number shown in post titles. Days before launch count from 1 too. */
export function fightNumber(key: string): number {
  return Math.max(1, dayDiff(FIRST_DAY, key) + 1);
}

export function msUntilNextDay(now: number): number {
  return DAY_MS - (now % DAY_MS);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function prettyDate(key: string): string {
  const d = new Date(dateToMs(key));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function weekdayName(key: string): string {
  return WEEKDAYS[new Date(dateToMs(key)).getUTCDay()] ?? '';
}
