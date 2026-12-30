import type { CircleMember } from '@/features/circles/api';
import { localDateIn } from '@/lib/dates';

import type { Participant } from './board';

/** A circle member taking part in a challenge. */
export type Taking = Participant & {
  member: CircleMember;
  /** Their habit for the challenge. */
  habitId: string;
};

type LinkedHabit = {
  id: string;
  owner_id: string;
  start_date: string;
  checkins: Participant['checkins'];
};

/**
 * Pairs each habit of a challenge with the circle member it belongs to. The
 * signed-in person comes first, then the others in the order they joined the
 * circle.
 */
export function takingPart(
  habits: readonly LinkedHabit[],
  members: readonly CircleMember[],
  userId: string | undefined,
): Taking[] {
  const now = new Date();
  return [...members]
    .sort((a, b) => Number(b.user_id === userId) - Number(a.user_id === userId))
    .flatMap((member) => {
      const habit = habits.find((item) => item.owner_id === member.user_id);
      if (!habit) return [];
      return [
        {
          member,
          habitId: habit.id,
          habit,
          checkins: habit.checkins,
          today: localDateIn(member.profile.timezone, now),
        },
      ];
    });
}
