import type { Href } from 'expo-router';

/** The parts of a notification that decide where it leads. */
export type NotificationTarget = {
  type: string;
  circle_id: string | null;
  habit_id: string | null;
};

/** Where opening a notification leads, if anywhere. */
export function linkFor(target: NotificationTarget): Href | null {
  // A nudge is about the person's own open habit; Today is where they act on it.
  if (target.type === 'nudge') return '/';
  if (target.circle_id) return `/circles/${target.circle_id}`;
  if (target.habit_id) return `/habits/${target.habit_id}`;
  return null;
}
