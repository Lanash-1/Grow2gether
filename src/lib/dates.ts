/**
 * Calendar-date helpers. A person's day is decided by their timezone, so
 * dates travel through the app as plain `YYYY-MM-DD` strings with no time or
 * zone attached, and the arithmetic here is done in UTC to keep it that way.
 */

/** A calendar date as `YYYY-MM-DD`. */
export type LocalDate = string;

const DAY_MS = 86_400_000;

function toUtc(date: LocalDate): Date {
  return new Date(`${date}T00:00:00Z`);
}

function fromUtc(date: Date): LocalDate {
  return date.toISOString().slice(0, 10);
}

function partsIn(timezone: string, at: Date): Record<string, number> {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const out: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') out[part.type] = Number(part.value);
  }
  return out;
}

/** The calendar date in `timezone` at the instant `at`. */
export function localDateIn(timezone: string, at: Date = new Date()): LocalDate {
  const { year, month, day } = partsIn(timezone, at);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The hour of the day, 0 to 23, in `timezone` at the instant `at`. */
export function localHourIn(timezone: string, at: Date = new Date()): number {
  return partsIn(timezone, at).hour;
}

/** The time of day in `timezone` at the instant `at`, on the 24-hour clock, such as `07:05`. */
export function localTimeIn(timezone: string, at: Date = new Date()): string {
  const { hour, minute } = partsIn(timezone, at);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Milliseconds from `at` until the date changes in `timezone`. Never less than a second. */
export function msUntilNextDay(timezone: string, at: Date = new Date()): number {
  const { hour, minute, second } = partsIn(timezone, at);
  const elapsed = ((hour * 60 + minute) * 60 + second) * 1000;
  return Math.max(DAY_MS - elapsed, 1000);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtc(new Date(toUtc(date).getTime() + days * DAY_MS));
}

/** Whole days from `from` to `to`; negative if `to` is earlier. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

/** ISO weekday: 1 for Monday through 7 for Sunday. */
export function isoWeekday(date: LocalDate): number {
  return toUtc(date).getUTCDay() || 7;
}

/** The Monday on or before `date`. Weeks run Monday to Sunday. */
export function weekStart(date: LocalDate): LocalDate {
  return addDays(date, 1 - isoWeekday(date));
}

const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Short name of an ISO weekday, such as `Mon` for 1. */
export function weekdayName(isoDay: number): string {
  return WEEKDAY_NAMES[isoDay - 1];
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * A date for display, such as `Wed, 30 Dec`. Built by hand because engines
 * disagree on the punctuation Intl puts between the parts.
 */
export function formatDay(date: LocalDate): string {
  const utc = toUtc(date);
  return `${weekdayName(isoWeekday(date))}, ${utc.getUTCDate()} ${MONTH_NAMES[utc.getUTCMonth()]}`;
}

/** A date without its weekday or year, such as `30 Jun`. */
export function formatShortDate(date: LocalDate): string {
  const utc = toUtc(date);
  return `${utc.getUTCDate()} ${MONTH_NAMES[utc.getUTCMonth()]}`;
}

/** A date with its year, such as `30 Jun 2027`. */
export function formatDate(date: LocalDate): string {
  const utc = toUtc(date);
  return `${utc.getUTCDate()} ${MONTH_NAMES[utc.getUTCMonth()]} ${utc.getUTCFullYear()}`;
}

/** The month a date is in, such as `Jun 2027`. */
export function formatMonth(date: LocalDate): string {
  const utc = toUtc(date);
  return `${MONTH_NAMES[utc.getUTCMonth()]} ${utc.getUTCFullYear()}`;
}

/** The first day of the month `months` after the one `date` is in. */
export function monthStart(date: LocalDate, months = 0): LocalDate {
  const utc = toUtc(date);
  return fromUtc(new Date(Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth() + months, 1)));
}
