const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * How long ago `then` was, in a few words: `just now`, `5 min ago`,
 * `3 h ago`, `2 d ago`, and a date such as `28 Dec` from a week on. The date
 * is given in `timezone` and carries its year when that differs from now's.
 */
export function timeAgo(then: Date | string, now: Date = new Date(), timezone = 'UTC'): string {
  const at = typeof then === 'string' ? new Date(then) : then;
  const elapsed = now.getTime() - at.getTime();

  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h ago`;
  if (elapsed < 7 * DAY) return `${Math.floor(elapsed / DAY)} d ago`;

  const parts = (date: Date) => {
    const out: Record<string, number> = {};
    for (const part of new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(date)) {
      if (part.type !== 'literal') out[part.type] = Number(part.value);
    }
    return out;
  };
  const date = parts(at);
  const short = `${date.day} ${MONTHS[date.month - 1]}`;
  return date.year === parts(now).year ? short : `${short} ${date.year}`;
}
