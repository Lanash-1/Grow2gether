import { addDays, isoWeekday, weekStart, type LocalDate } from '../../lib/dates.ts';
import { isScheduledOn, type CheckinMark, type HabitSchedule } from './schedule.ts';

/** The stored totals of a habit that streak logic needs. */
export type StreakStats = {
  /** Length of the most recent run; it may have ended since. */
  current_streak: number;
  /** Last day of that run; for weekly habits, the Monday of its last week. */
  streak_end: LocalDate | null;
  best_streak: number;
};

/**
 * The streak that is alive on `today`. A run stays alive while no scheduled
 * day has gone by unfinished: today itself can still be done, and for weekly
 * habits so can the current week.
 */
export function liveStreak(
  habit: HabitSchedule,
  stats: StreakStats | null | undefined,
  today: LocalDate,
): number {
  if (!stats?.streak_end || stats.current_streak <= 0 || habit.archived_at) return 0;

  if (habit.schedule_type === 'weekly') {
    const lastWeek = addDays(weekStart(today), -7);
    return stats.streak_end >= lastWeek ? stats.current_streak : 0;
  }

  // Any scheduled day between the end of the run and today was missed.
  for (let day = addDays(today, -1); day > stats.streak_end; day = addDays(day, -1)) {
    if (isScheduledOn(habit, day)) return 0;
  }
  return stats.current_streak;
}

/** `day` for one, `days` otherwise; weeks for weekly habits. */
export function streakUnit(habit: HabitSchedule, count: number): string {
  const unit = habit.schedule_type === 'weekly' ? 'week' : 'day';
  return count === 1 ? unit : `${unit}s`;
}

/**
 * The share of what was scheduled that got done over the last `windowDays`
 * days, from 0 to 1, or null if nothing was scheduled. Today, and for weekly
 * habits the current week, only count once they are complete, so an unfinished
 * day does not drag the rate down while there is still time.
 */
export function completionRate(
  habit: HabitSchedule,
  checkins: readonly CheckinMark[],
  today: LocalDate,
  windowDays = 30,
): number | null {
  const from = [habit.start_date, addDays(today, 1 - windowDays)].sort()[1];
  if (from > today) return null;
  const doneOn = new Set(checkins.filter((c) => c.completed).map((c) => c.local_date));

  if (habit.schedule_type === 'weekly') {
    const target = habit.times_per_week ?? 1;
    const thisWeek = weekStart(today);
    let weeks = 0;
    let score = 0;
    for (let monday = weekStart(from); monday <= thisWeek; monday = addDays(monday, 7)) {
      let done = 0;
      for (let i = 0; i < 7; i++) if (doneOn.has(addDays(monday, i))) done++;
      if (monday === thisWeek && done < target) continue;
      weeks++;
      score += Math.min(done, target) / target;
    }
    return weeks === 0 ? null : score / weeks;
  }

  let scheduled = 0;
  let done = 0;
  for (let day = from; day <= today; day = addDays(day, 1)) {
    if (!isScheduledOn({ ...habit, archived_at: null }, day)) continue;
    const isDone = doneOn.has(day);
    if (day === today && !isDone) continue;
    scheduled++;
    if (isDone) done++;
  }
  return scheduled === 0 ? null : done / scheduled;
}

/**
 * How one day looks on a habit's calendar:
 * - done: completed
 * - partial: something recorded, short of the target
 * - missed: scheduled, in the past, nothing completed
 * - open: today, scheduled, not done yet
 * - off: nothing was expected (a day off, or any free day of a weekly habit)
 * - outside: before the habit began, or in the future
 */
export type DayCell = 'done' | 'partial' | 'missed' | 'open' | 'off' | 'outside';

export type CalendarDay = { date: LocalDate; cell: DayCell };

/**
 * The last `weeks` weeks as columns of seven days, Monday first, ending with
 * the week that contains `today`.
 */
export function calendarWeeks(
  habit: HabitSchedule,
  checkins: readonly CheckinMark[],
  today: LocalDate,
  weeks = 16,
): CalendarDay[][] {
  const marks = new Map(checkins.map((c) => [c.local_date, c]));
  const schedule = { ...habit, archived_at: null };
  const first = addDays(weekStart(today), -7 * (weeks - 1));
  const columns: CalendarDay[][] = [];

  for (let w = 0; w < weeks; w++) {
    const column: CalendarDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(first, w * 7 + d);
      const mark = marks.get(date);
      let cell: DayCell;
      if (date > today || date < habit.start_date) cell = 'outside';
      else if (mark?.completed) cell = 'done';
      else if (mark) cell = 'partial';
      else if (habit.schedule_type === 'weekly' || !isScheduledOn(schedule, date)) cell = 'off';
      else cell = date === today ? 'open' : 'missed';
      column.push({ date, cell });
    }
    columns.push(column);
  }
  return columns;
}

/** Whether a weekly habit's week is over on `date`, so an unmet week counts as missed. */
export function closesWeek(date: LocalDate): boolean {
  return isoWeekday(date) === 7;
}
