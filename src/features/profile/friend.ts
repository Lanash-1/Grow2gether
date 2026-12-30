import { useQuery } from '@tanstack/react-query';

import { goalsKey, type Goal } from '@/features/goals/api';
import { habitsKey, type Habit, type HabitStats } from '@/features/habits/api';
import { getSupabase } from '@/lib/supabase';

/** A circle mate's habit, with the circles the viewer sees it in. */
export type FriendHabit = Habit & {
  shares: { circle_id: string }[];
  stats: HabitStats | null;
};

/**
 * A person's active habits that the signed-in person can see: the ones shared
 * with a circle they are both in. `shares` names only those circles.
 */
export function useFriendHabits(userId: string | undefined) {
  return useQuery({
    queryKey: [...habitsKey, 'friend', userId],
    enabled: !!userId,
    queryFn: async (): Promise<FriendHabit[]> => {
      const { data, error } = await getSupabase()
        .from('habits')
        .select('*, shares:habit_shares!inner (circle_id), stats:habit_stats (*)')
        .eq('owner_id', userId!)
        .is('archived_at', null)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

/** A circle mate's goal, with how far along its checklist is. */
export type FriendGoal = Goal & {
  shares: { circle_id: string }[];
  milestones: { completed_at: string | null }[];
};

/** A person's goals shared with a circle the signed-in person is also in, dropped ones aside. */
export function useFriendGoals(userId: string | undefined) {
  return useQuery({
    queryKey: [...goalsKey, 'friend', userId],
    enabled: !!userId,
    queryFn: async (): Promise<FriendGoal[]> => {
      const { data, error } = await getSupabase()
        .from('goals')
        .select('*, shares:goal_shares!inner (circle_id), milestones:goal_milestones (completed_at)')
        .eq('owner_id', userId!)
        .neq('status', 'abandoned')
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}
