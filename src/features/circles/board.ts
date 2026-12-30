import { summarizeDay, type DaySummary } from '@/features/habits/day';
import type { HabitWithProgress } from '@/features/habits/api';
import { localDateIn, localHourIn, type LocalDate } from '@/lib/dates';

import type { CircleMember, CircleWithMembers } from './api';

export type MemberDay = {
  member: CircleMember;
  /** Today's date where the member lives. */
  today: LocalDate;
  /** Their day, judged only on the habits they share with this circle. */
  day: DaySummary<HabitWithProgress>;
};

/**
 * How each member of a circle is doing today on the habits they share with
 * it. `sharedHabits` may hold habits of other circles too. The signed-in
 * person comes first, then the others in the order they joined.
 */
export function memberDays(
  circle: CircleWithMembers,
  sharedHabits: readonly HabitWithProgress[],
  userId: string | undefined,
): MemberDay[] {
  const inCircle = sharedHabits.filter((habit) =>
    habit.shares.some((share) => share.circle_id === circle.id),
  );
  const now = new Date();

  return [...circle.members]
    .sort((a, b) => Number(b.user_id === userId) - Number(a.user_id === userId))
    .map((member) => {
      const timezone = member.profile.timezone;
      const today = localDateIn(timezone, now);
      const habits = inCircle.filter((habit) => habit.owner_id === member.user_id);
      return { member, today, day: summarizeDay(habits, today, localHourIn(timezone, now)) };
    });
}

/** `2 of 3 done today`, or what to say when nothing is due or shared. */
export function describeDay({ day }: MemberDay): string {
  if (day.entries.length === 0) return 'Nothing shared here yet';
  if (day.expected === 0) return 'Nothing due today';
  if (day.allDone) return 'All done today';
  return `${day.done.length} of ${day.expected} done today`;
}
