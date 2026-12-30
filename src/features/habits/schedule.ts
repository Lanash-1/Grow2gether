import { addDays, isoWeekday, weekStart, weekdayName, type LocalDate } from '../../lib/dates.ts';

/** The parts of a habit that decide when it is expected. */
export type HabitSchedule = {
  schedule_type: string;
  weekdays: number[] | null;
  times_per_week: number | null;
  start_date: LocalDate;
  archived_at: string | null;
};

/** The parts of a check-in that decide whether a day counts. */
export type CheckinMark = {
  local_date: LocalDate;
  value: number;
  completed: boolean;
};

/**
 * Whether the habit can take a check-in on `date`. Weekly habits are open
 * every day; how many times they are still wanted is a separate question.
 */
export function isScheduledOn(habit: HabitSchedule, date: LocalDate): boolean {
  if (habit.archived_at || date < habit.start_date) return false;
  if (habit.schedule_type === 'weekdays') {
    return (habit.weekdays ?? []).includes(isoWeekday(date));
  }
  return true;
}

export type DayStatus = {
  /** A completed check-in exists for the date. */
  done: boolean;
  /** Amount recorded for the date; 0 if nothing was. */
  value: number;
  /** The habit wants doing on the date: it is scheduled and not yet satisfied. */
  due: boolean;
  /**
   * Counts toward the date's progress: everything due, plus what was done.
   * A weekly habit already met for the week is not expected again.
   */
  expected: boolean;
  /** Weekly habits only: completed days so far in the date's week, and the goal. */
  week?: { done: number; target: number };
};

/** How a habit stands on `date`, given its check-ins (any range covering the date's week). */
export function statusOn(
  habit: HabitSchedule,
  checkins: readonly CheckinMark[],
  date: LocalDate,
): DayStatus {
  const mark = checkins.find((c) => c.local_date === date);
  const done = !!mark?.completed;
  const value = mark?.value ?? 0;
  const scheduled = isScheduledOn(habit, date);

  if (habit.schedule_type !== 'weekly') {
    return { done, value, due: scheduled && !done, expected: scheduled };
  }

  const from = weekStart(date);
  const to = addDays(from, 6);
  const target = habit.times_per_week ?? 1;
  const weekDone = checkins.filter(
    (c) => c.completed && c.local_date >= from && c.local_date <= to,
  ).length;
  const met = weekDone >= target;

  return {
    done,
    value,
    due: scheduled && !done && !met,
    expected: scheduled && (done || !met),
    week: { done: weekDone, target },
  };
}

/** A schedule in words, such as `Every day`, `Mon, Wed, Fri` or `3 times a week`. */
export function describeSchedule(habit: HabitSchedule): string {
  if (habit.schedule_type === 'weekdays') {
    const days = [...(habit.weekdays ?? [])].sort((a, b) => a - b);
    if (days.length === 7) return 'Every day';
    if (days.join() === '1,2,3,4,5') return 'Weekdays';
    if (days.join() === '6,7') return 'Weekends';
    return days.map(weekdayName).join(', ');
  }
  if (habit.schedule_type === 'weekly') {
    const n = habit.times_per_week ?? 1;
    if (n >= 7) return 'Every day';
    return n === 1 ? 'Once a week' : `${n} times a week`;
  }
  return 'Every day';
}

/** An amount without trailing zeros: 8, 2.5, 0.25. */
export function formatAmount(value: number): string {
  return String(Math.round(value * 100) / 100);
}
