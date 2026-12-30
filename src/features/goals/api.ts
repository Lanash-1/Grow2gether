import { useMutation, useQuery } from '@tanstack/react-query';

import type { Database, Tables } from '@/lib/database.types';
import type { LocalDate } from '@/lib/dates';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';
import { refreshXp } from '@/features/xp/api';
import type { AccentName } from '@/theme/tokens';

export type Goal = Tables<'goals'>;
export type GoalMilestone = Tables<'goal_milestones'>;

/** A goal with the circles it is shared with and, for a checklist, its milestones in order. */
export type GoalWithParts = Goal & {
  shares: { circle_id: string }[];
  milestones: GoalMilestone[];
};

/** One entry of a goal's history, with the milestone it ticked off, if it did. */
export type GoalUpdate = Tables<'goal_updates'> & { milestone: { title: string } | null };

export const goalsKey = ['goals'] as const;
const mineKey = [...goalsKey, 'mine'] as const;

/** The signed-in person's goals, oldest first, whatever their state. */
export function useMyGoals(userId: string | undefined) {
  return useQuery({
    queryKey: [...mineKey, userId],
    enabled: !!userId,
    queryFn: async (): Promise<GoalWithParts[]> => {
      const { data, error } = await getSupabase()
        .from('goals')
        .select('*, shares:goal_shares (circle_id), milestones:goal_milestones (*)')
        .eq('owner_id', userId!)
        .order('created_at');
      if (error) throw error;
      return data.map((goal) => ({
        ...goal,
        milestones: [...goal.milestones].sort((a, b) => a.position - b.position),
      }));
    },
  });
}

/** A goal's updates, newest first. */
export function useGoalUpdates(goalId: string | undefined) {
  return useQuery({
    queryKey: [...goalsKey, 'updates', goalId],
    enabled: !!goalId,
    queryFn: async (): Promise<GoalUpdate[]> => {
      const { data, error } = await getSupabase()
        .from('goal_updates')
        .select('*, milestone:goal_milestones (title)')
        .eq('goal_id', goalId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

function refreshGoals() {
  // Milestones and achieved goals earn XP.
  refreshXp();
  return queryClient.invalidateQueries({ queryKey: goalsKey });
}

export type GoalInput = {
  title: string;
  emoji: string;
  color: AccentName;
  kind: 'numeric' | 'milestones';
  /** Numeric goals: where the number starts and where it should end. */
  startValue: number | null;
  targetValue: number | null;
  unit: string | null;
  /** Checklist goals: the milestones in order. Those with an id already exist. */
  milestones: { id?: string; title: string }[];
  deadline: LocalDate | null;
  circleIds: string[];
};

/** A stored goal in the shape the goal form edits. */
export function toGoalInput(goal: GoalWithParts): GoalInput {
  return {
    title: goal.title,
    emoji: goal.emoji,
    color: goal.color as AccentName,
    kind: goal.kind === 'numeric' ? 'numeric' : 'milestones',
    startValue: goal.start_value,
    targetValue: goal.target_value,
    unit: goal.unit,
    milestones: goal.milestones.map(({ id, title }) => ({ id, title })),
    deadline: goal.deadline,
    circleIds: goal.shares.map((share) => share.circle_id),
  };
}

type Functions = Database['public']['Functions'];

/** Creates a goal, or saves changes to the one with `goalId`. */
export function useSaveGoal(goalId?: string) {
  return useMutation({
    mutationFn: async (input: GoalInput): Promise<Goal> => {
      const numeric = input.kind === 'numeric';
      const shared = {
        p_title: input.title,
        p_emoji: input.emoji,
        p_color: input.color,
        p_start_value: numeric ? input.startValue : null,
        p_target_value: numeric ? input.targetValue : null,
        p_unit: numeric ? input.unit : null,
        p_milestones: numeric ? null : input.milestones,
        p_deadline: input.deadline,
        p_circle_ids: input.circleIds,
      };
      const supabase = getSupabase();
      // The generated types leave out that these arguments accept null.
      const { data, error } = goalId
        ? await supabase.rpc('update_goal', {
            p_goal_id: goalId,
            ...shared,
          } as Functions['update_goal']['Args'])
        : await supabase.rpc('create_goal', {
            p_kind: input.kind,
            ...shared,
          } as Functions['create_goal']['Args']);
      if (error) throw error;
      return data;
    },
    onSuccess: refreshGoals,
  });
}

/** Records where a numeric goal stands now. */
export function useLogGoalProgress() {
  return useMutation({
    mutationFn: async (input: {
      goalId: string;
      value: number;
      note?: string | null;
      photoPath?: string | null;
    }): Promise<Goal> => {
      const { data, error } = await getSupabase().rpc('log_goal_progress', {
        p_goal_id: input.goalId,
        p_value: input.value,
        p_note: input.note ?? undefined,
        p_photo_path: input.photoPath ?? undefined,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshGoals,
  });
}

/** Ticks a milestone off, or unticks it. */
export function useSetMilestoneDone() {
  return useMutation({
    mutationFn: async (input: {
      milestoneId: string;
      done: boolean;
      note?: string | null;
      photoPath?: string | null;
    }): Promise<Goal> => {
      const { data, error } = await getSupabase().rpc('set_milestone_done', {
        p_milestone_id: input.milestoneId,
        p_done: input.done,
        p_note: input.note ?? undefined,
        p_photo_path: input.photoPath ?? undefined,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshGoals,
  });
}

/** Takes an update back. */
export function useDeleteGoalUpdate() {
  return useMutation({
    mutationFn: async (updateId: string): Promise<Goal> => {
      const { data, error } = await getSupabase().rpc('delete_goal_update', {
        p_update_id: updateId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshGoals,
  });
}

/** Drops a goal, or picks a dropped one up again. */
export function useSetGoalAbandoned() {
  return useMutation({
    mutationFn: async (input: { goalId: string; abandoned: boolean }): Promise<Goal> => {
      const { data, error } = await getSupabase().rpc('set_goal_abandoned', {
        p_goal_id: input.goalId,
        p_abandoned: input.abandoned,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshGoals,
  });
}

export function useDeleteGoal() {
  return useMutation({
    mutationFn: async (goalId: string): Promise<void> => {
      const { error } = await getSupabase().rpc('delete_goal', { p_goal_id: goalId });
      if (error) throw error;
    },
    onSuccess: refreshGoals,
  });
}
