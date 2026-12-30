import type { Href } from 'expo-router';

/** The parts of a notification that decide where it leads. */
export type NotificationTarget = {
  type: string;
  circle_id: string | null;
  habit_id: string | null;
};

/** About the person's own open habits. */
const OWN_HABITS = ['nudge', 'reminder', 'end_of_day', 'streak_at_risk'];

/** About a post in a circle's feed. */
const POSTS = ['reaction', 'comment', 'friend_milestone', 'member_joined'];

/** Whether a notification is about habits the person still has open. */
export function isAboutOwnHabits(type: string): boolean {
  return OWN_HABITS.includes(type);
}

/** Where opening a notification leads, if anywhere. */
export function linkFor(target: NotificationTarget): Href | null {
  // Today is where the person acts on their own habits.
  if (isAboutOwnHabits(target.type)) return '/';
  if (target.circle_id) {
    return POSTS.includes(target.type)
      ? { pathname: '/circles/[id]', params: { id: target.circle_id, view: 'feed' } }
      : { pathname: '/circles/[id]', params: { id: target.circle_id } };
  }
  if (target.habit_id) return { pathname: '/habits/[id]', params: { id: target.habit_id } };
  return null;
}
