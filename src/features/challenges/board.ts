import {
  addDays,
  daysBetween,
  formatDate,
  formatDay,
  localDateIn,
  weekStart,
  type LocalDate,
} from '../../lib/dates.ts';
import {
  describeSchedule,
  formatAmount,
  isScheduledOn,
  type CheckinMark,
  type HabitSchedule,
} from '../habits/schedule.ts';
import type { CalendarDay, DayCell } from '../habits/streaks.ts';

/** The parts of a challenge that say what it asks and when it runs. */
export type ChallengeTerms = {
  kind: string;
  target: number | null;
  unit: string | null;
  schedule_type: string;
  weekdays: number[] | null;
  times_per_week: number | null;
  /** The first day that counts. */
  start_date: LocalDate;
  /** The last day that counts, if one was set. */
  end_date: LocalDate | null;
  /** When it was stopped, if it was stopped early. */
  ended_at: string | null;
};

export type ChallengeState = 'upcoming' | 'running' | 'ended';

/** Where a challenge stands on `today`. */
export function challengeState(
  challenge: Pick<ChallengeTerms, 'start_date' | 'end_date' | 'ended_at'>,
  today: LocalDate,
): ChallengeState {
  if (challenge.ended_at || (challenge.end_date && challenge.end_date < today)) return 'ended';
  return challenge.start_date > today ? 'upcoming' : 'running';
}

/**
 * The last day that counts, if the challenge has or had one: its last day, or
 * the day it was stopped, as a date in `timezone`.
 */
export function lastDay(
  challenge: Pick<ChallengeTerms, 'end_date' | 'ended_at'>,
  timezone: string,
): LocalDate | null {
  const stopped = challenge.ended_at ? localDateIn(timezone, new Date(challenge.ended_at)) : null;
  if (stopped && challenge.end_date) return stopped < challenge.end_date ? stopped : challenge.end_date;
  return stopped ?? challenge.end_date;
}

/** What a challenge asks, such as `Every day · 10000 steps a day`. */
export function describeTerms(challenge: ChallengeTerms): string {
  const schedule = describeSchedule({ ...challenge, archived_at: null });
  if (challenge.kind !== 'count') return schedule;
  const amount = formatAmount(challenge.target ?? 0) + (challenge.unit ? ` ${challenge.unit}` : '');
  return `${schedule} · ${amount} a day`;
}

/** When a challenge runs: `Starts tomorrow`, `Day 3 of 31`, `Day 12`, `Ended 31 Jan 2027`. */
export function describeTiming(challenge: ChallengeTerms, today: LocalDate, timezone: string): string {
  const state = challengeState(challenge, today);
  if (state === 'upcoming') {
    return daysBetween(today, challenge.start_date) === 1
      ? 'Starts tomorrow'
      : `Starts ${formatDay(challenge.start_date)}`;
  }
  if (state === 'ended') {
    const last = lastDay(challenge, timezone);
    return last ? `Ended ${formatDate(last)}` : 'Ended';
  }
  const day = daysBetween(challenge.start_date, today) + 1;
  return challenge.end_date
    ? `Day ${day} of ${daysBetween(challenge.start_date, challenge.end_date) + 1}`
    : `Day ${day}`;
}

/** Someone taking part: their habit for the challenge and its check-ins. */
export type Participant = {
  habit: Pick<HabitSchedule, 'start_date'>;
  checkins: readonly CheckinMark[];
  /** Today's date where they live. */
  today: LocalDate;
};

type Span = { from: LocalDate; to: LocalDate };

/**
 * The days of a challenge that have come round for one person: from when they
 * joined to their today, or to the challenge's last day. Null if none have.
 */
function spanOf(challenge: ChallengeTerms, person: Participant, last: LocalDate | null): Span | null {
  const joined = person.habit.start_date;
  const from = joined > challenge.start_date ? joined : challenge.start_date;
  const to = last && last < person.today ? last : person.today;
  return from <= to ? { from, to } : null;
}

function asksFor(challenge: ChallengeTerms, date: LocalDate): boolean {
  return isScheduledOn({ ...challenge, archived_at: null }, date);
}

function doneDays(person: Participant): Set<LocalDate> {
  return new Set(person.checkins.filter((c) => c.completed).map((c) => c.local_date));
}

/** Completed days in the week starting `monday`, within the person's span. */
function doneInWeek(done: Set<LocalDate>, span: Span, monday: LocalDate): number {
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    if (date >= span.from && date <= span.to && done.has(date)) count++;
  }
  return count;
}

export type Standing = {
  /** Days finished; for a challenge counted by the week, weeks in which the target was met. */
  done: number;
  /** The share of what was asked that got done, 0 to 1; null if nothing has been asked yet. */
  rate: number | null;
  /**
   * Whether today is finished, or this week for a challenge counted by the
   * week. Null when nothing is asked of them now.
   */
  doneNow: boolean | null;
};

/**
 * How one person is doing in a challenge. `last` is the challenge's last day,
 * if it has one (see `lastDay`). A day or week that can still be finished
 * only counts toward the rate once it is.
 */
export function standingOf(
  challenge: ChallengeTerms,
  person: Participant,
  last: LocalDate | null,
): Standing {
  const span = spanOf(challenge, person, last);
  if (!span) return { done: 0, rate: null, doneNow: null };
  const done = doneDays(person);
  // The last day of the span is still open if it is their today.
  const open = span.to === person.today;

  if (challenge.schedule_type === 'weekly') {
    const target = challenge.times_per_week ?? 1;
    const current = weekStart(span.to);
    let weeks = 0;
    let met = 0;
    let score = 0;
    let doneNow: boolean | null = null;
    for (let monday = weekStart(span.from); monday <= current; monday = addDays(monday, 7)) {
      const count = doneInWeek(done, span, monday);
      if (count >= target) met++;
      if (monday === current && open) {
        doneNow = count >= target;
        if (!doneNow) continue;
      }
      weeks++;
      score += Math.min(count, target) / target;
    }
    return { done: met, rate: weeks === 0 ? null : score / weeks, doneNow };
  }

  let asked = 0;
  let finished = 0;
  let doneNow: boolean | null = null;
  for (let date = span.from; date <= span.to; date = addDays(date, 1)) {
    if (!asksFor(challenge, date)) continue;
    const isDone = done.has(date);
    if (date === span.to && open) {
      doneNow = isDone;
      if (!isDone) continue;
    }
    asked++;
    if (isDone) finished++;
  }
  return { done: finished, rate: asked === 0 ? null : finished / asked, doneNow };
}

/**
 * The last `days` days for one person, oldest first, ending on their today or
 * on the challenge's last day. Cells read as on a habit's calendar.
 */
export function recentDays(
  challenge: ChallengeTerms,
  person: Participant,
  last: LocalDate | null,
  days = 7,
): CalendarDay[] {
  const span = spanOf(challenge, person, last);
  const end = span?.to ?? person.today;
  const marks = new Map(person.checkins.map((c) => [c.local_date, c]));
  const cells: CalendarDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(end, -i);
    const mark = marks.get(date);
    let cell: DayCell;
    if (!span || date < span.from || date > span.to) cell = 'outside';
    else if (mark?.completed) cell = 'done';
    else if (mark) cell = 'partial';
    else if (challenge.schedule_type === 'weekly' || !asksFor(challenge, date)) cell = 'off';
    else cell = date === person.today ? 'open' : 'missed';
    cells.push({ date, cell });
  }
  return cells;
}

/** How many of those asked today, or this week, have finished. */
export function tally(
  challenge: ChallengeTerms,
  people: readonly Participant[],
  last: LocalDate | null,
): { done: number; asked: number } {
  const now = people.map((person) => standingOf(challenge, person, last).doneNow);
  return {
    done: now.filter((done) => done === true).length,
    asked: now.filter((done) => done !== null).length,
  };
}

/**
 * The run of days, up to now, on which everyone taking part finished; weeks
 * for a challenge counted by the week. A day counts for the people who had
 * joined by then, and one that someone can still finish neither adds to the
 * run nor breaks it.
 */
export function groupStreak(
  challenge: ChallengeTerms,
  people: readonly Participant[],
  last: LocalDate | null,
): number {
  const taking = people.flatMap((person) => {
    const span = spanOf(challenge, person, last);
    return span ? [{ person, span, done: doneDays(person) }] : [];
  });
  if (taking.length === 0) return 0;
  const end = taking.map((entry) => entry.span.to).sort().at(-1)!;
  const weekly = challenge.schedule_type === 'weekly';
  const target = challenge.times_per_week ?? 1;
  const step = weekly ? 7 : 1;
  const first = weekly ? weekStart(challenge.start_date) : challenge.start_date;

  let streak = 0;
  for (let date = weekly ? weekStart(end) : end; date >= first; date = addDays(date, -step)) {
    if (!weekly && !asksFor(challenge, date)) continue;
    const until = addDays(date, step - 1);
    const asked = taking.filter((entry) => entry.span.from <= until && entry.span.to >= date);
    if (asked.length === 0) continue;

    const behind = asked.filter((entry) =>
      weekly ? doneInWeek(entry.done, entry.span, date) < target : !entry.done.has(date),
    );
    if (behind.length === 0) {
      streak++;
      continue;
    }
    // Still theirs to finish: the period holds their today, and the challenge is running.
    const canStill = behind.every(
      ({ person, span }) => span.to === person.today && person.today >= date && person.today <= until,
    );
    if (!canStill) break;
  }
  return streak;
}
