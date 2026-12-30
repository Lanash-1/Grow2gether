import type { Mood } from '../../characters/types.ts';
import { addDays, type LocalDate } from '../../lib/dates.ts';
import { statusOn, type CheckinMark, type DayStatus, type HabitSchedule } from './schedule.ts';
import { closesWeek, liveStreak, type StreakStats } from './streaks.ts';

/** The hour from which unfinished habits start to worry a character. */
export const EVENING_HOUR = 20;
/** A live streak this long fires a character up. */
export const FIRED_UP_STREAK = 7;

/** A habit with what is needed to judge a day: schedule, recent check-ins, stats. */
export type TrackedHabit = HabitSchedule & {
  checkins: readonly CheckinMark[];
  stats: StreakStats | null;
};

export type DayEntry<T> = {
  habit: T;
  status: DayStatus;
  /** The habit's streak if it is alive today, else 0. */
  streak: number;
};

export type DaySummary<T> = {
  /** Every active habit, in the order given. */
  entries: DayEntry<T>[];
  /** Wanted today and not finished. */
  todo: DayEntry<T>[];
  /** Finished today. */
  done: DayEntry<T>[];
  /** Weekly habits already met for the week: not asked for today, extras welcome. */
  extra: DayEntry<T>[];
  /** Left unfinished yesterday and still open to a late check-in. */
  missed: DayEntry<T>[];
  /** How many habits count toward today's progress. */
  expected: number;
  allDone: boolean;
  /** The longest streak alive today. */
  topStreak: number;
  mood: Mood;
};

/**
 * Sorts a person's habits into what today asks of them, and reads their
 * character's mood from it. `hour` is the hour of the day where they live.
 *
 * The habits need check-ins going back to the start of yesterday's week.
 */
export function summarizeDay<T extends TrackedHabit>(
  habits: readonly T[],
  today: LocalDate,
  hour: number,
): DaySummary<T> {
  const yesterday = addDays(today, -1);
  const active = habits.filter((habit) => !habit.archived_at);

  const entries = active.map((habit) => ({
    habit,
    status: statusOn(habit, habit.checkins, today),
    streak: liveStreak(habit, habit.stats, today),
  }));
  const todo = entries.filter((entry) => entry.status.due);
  const done = entries.filter((entry) => entry.status.done);
  const extra = entries.filter(
    (entry) => !entry.status.due && !entry.status.done && entry.status.week !== undefined,
  );
  const missed = active
    .map((habit) => ({
      habit,
      status: statusOn(habit, habit.checkins, yesterday),
      streak: liveStreak(habit, habit.stats, today),
    }))
    .filter((entry) => entry.status.due);

  const expected = entries.filter((entry) => entry.status.expected).length;
  const allDone = expected > 0 && todo.length === 0;
  const topStreak = Math.max(0, ...entries.map((entry) => entry.streak));
  // A weekly habit still has the rest of its week, so it only counts as
  // missed once the week has closed.
  const slipped = missed.some(
    (entry) => entry.habit.schedule_type !== 'weekly' || closesWeek(yesterday),
  );

  let mood: Mood = 'idle';
  if (allDone) mood = 'celebrating';
  else if (todo.length > 0 && hour >= EVENING_HOUR) mood = 'worried';
  else if (topStreak >= FIRED_UP_STREAK) mood = 'fired_up';
  else if (slipped) mood = 'down';

  return { entries, todo, done, extra, missed, expected, allDone, topStreak, mood };
}
