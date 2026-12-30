import type { LocalDate } from '../../lib/dates.ts';

/** One line of a person's XP ledger. */
export type XpEntry = {
  id: string;
  kind: string;
  amount: number;
  /** The habit or goal it was earned on, such as `📚 Read`. */
  label: string | null;
  /** The person's day it counts for. */
  local_date: LocalDate;
  created_at: string;
};

const KINDS: Record<string, string> = {
  checkin: 'Check-in',
  day_complete: 'Everything done for the day',
  streak_milestone: 'Streak milestone',
  goal_milestone: 'Goal milestone',
  goal_achieved: 'Goal achieved',
  cheer: 'Cheered a friend on',
  nudge_assist: 'Your nudge did the trick',
};

/** What an entry was earned for. A kind added later reads as plain XP. */
export function describeXp(kind: string): string {
  return KINDS[kind] ?? 'XP earned';
}

export type XpDay = { date: LocalDate; total: number; entries: XpEntry[] };

/** The ledger gathered into days, latest day first and latest entry first within it. */
export function byDay(entries: readonly XpEntry[]): XpDay[] {
  const days = new Map<LocalDate, XpDay>();
  for (const entry of entries) {
    const day = days.get(entry.local_date) ?? { date: entry.local_date, total: 0, entries: [] };
    day.total += entry.amount;
    day.entries.push(entry);
    days.set(entry.local_date, day);
  }
  return [...days.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((day) => ({
      ...day,
      entries: day.entries.sort((a, b) => b.created_at.localeCompare(a.created_at)),
    }));
}

/** How XP is earned, as shown under the history. */
export const XP_RULES = [
  { earnedFor: 'A check-in', xp: '10' },
  { earnedFor: 'Everything planned for the day done', xp: '15' },
  { earnedFor: 'A streak reaching 7, 30, 100 or 365', xp: '50 to 1000' },
  { earnedFor: 'A goal milestone', xp: '30' },
  { earnedFor: 'A goal achieved', xp: '200' },
  { earnedFor: 'Cheering on a friend’s post, up to 10 a day', xp: '2' },
  { earnedFor: 'A nudge answered within 3 hours, up to 5 a day', xp: '5' },
] as const;
