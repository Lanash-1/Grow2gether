import { useMutation, useQuery } from '@tanstack/react-query';

import { feedKey } from '@/features/feed/api';
import { habitsKey, type Checkin, type Habit, type HabitInput } from '@/features/habits/api';
import type { Database, Tables } from '@/lib/database.types';
import type { LocalDate } from '@/lib/dates';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

export type Challenge = Tables<'challenges'>;

export const challengesKey = ['challenges'] as const;

/** A circle's challenges, newest first. */
export function useChallenges(circleId: string | undefined) {
  return useQuery({
    queryKey: [...challengesKey, 'circle', circleId],
    enabled: !!circleId,
    queryFn: async (): Promise<Challenge[]> => {
      const { data, error } = await getSupabase()
        .from('challenges')
        .select('*')
        .eq('circle_id', circleId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

/** One challenge. Resolves to null if it is gone or belongs to a circle the person is not in. */
export function useChallenge(challengeId: string | null | undefined) {
  return useQuery({
    queryKey: [...challengesKey, 'one', challengeId],
    enabled: !!challengeId,
    queryFn: async (): Promise<Challenge | null> => {
      const { data, error } = await getSupabase()
        .from('challenges')
        .select('*')
        .eq('id', challengeId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** The habit of someone taking part in a challenge, with its check-ins. */
export type ChallengeHabit = Pick<Habit, 'id' | 'owner_id' | 'start_date' | 'archived_at'> & {
  checkins: Pick<Checkin, 'local_date' | 'value' | 'completed'>[];
};

/** Everyone's habit for a challenge, with check-ins from `since` on, in the order they joined. */
export function useChallengeHabits(challengeId: string | undefined, since: LocalDate | undefined) {
  return useQuery({
    queryKey: [...challengesKey, 'habits', challengeId, since],
    enabled: !!challengeId && !!since,
    queryFn: async (): Promise<ChallengeHabit[]> => {
      const { data, error } = await getSupabase()
        .from('habits')
        .select('id, owner_id, start_date, archived_at, checkins (local_date, value, completed)')
        .eq('challenge_id', challengeId!)
        .gte('checkins.local_date', since!)
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

/** Joining, leaving and the rest change habits and the feed as well. */
function refresh() {
  return Promise.all(
    [challengesKey, habitsKey, feedKey].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}

/** What defines a challenge: a habit's definition, and the days it runs. */
export type ChallengeInput = Pick<
  HabitInput,
  'title' | 'emoji' | 'color' | 'kind' | 'target' | 'unit' | 'scheduleType' | 'weekdays' | 'timesPerWeek'
> & {
  /** The first day; null for today. */
  startDate: LocalDate | null;
  /** The last day; null to run until it is ended. */
  endDate: LocalDate | null;
};

type CreateArgs = Database['public']['Functions']['create_challenge']['Args'];
type UpdateArgs = Database['public']['Functions']['update_challenge']['Args'];

export function useCreateChallenge(circleId: string) {
  return useMutation({
    mutationFn: async (input: ChallengeInput): Promise<Challenge> => {
      const args = {
        p_circle_id: circleId,
        p_title: input.title,
        p_emoji: input.emoji,
        p_color: input.color,
        p_kind: input.kind,
        p_target: input.kind === 'count' ? input.target : null,
        p_unit: input.kind === 'count' ? input.unit : null,
        p_schedule_type: input.scheduleType,
        p_weekdays: input.scheduleType === 'weekdays' ? input.weekdays : null,
        p_times_per_week: input.scheduleType === 'weekly' ? input.timesPerWeek : null,
        p_start_date: input.startDate,
        p_end_date: input.endDate,
      };
      // The generated types leave out that these arguments accept null.
      const { data, error } = await getSupabase().rpc('create_challenge', args as CreateArgs);
      if (error) throw error;
      return data;
    },
    onSuccess: refresh,
  });
}

/** Renames a challenge or moves its last day; the rest is fixed once it starts. */
export function useUpdateChallenge(challengeId: string) {
  return useMutation({
    mutationFn: async (
      input: Pick<ChallengeInput, 'title' | 'emoji' | 'color' | 'endDate'>,
    ): Promise<Challenge> => {
      const args = {
        p_challenge_id: challengeId,
        p_title: input.title,
        p_emoji: input.emoji,
        p_color: input.color,
        p_end_date: input.endDate,
      };
      const { data, error } = await getSupabase().rpc('update_challenge', args as UpdateArgs);
      if (error) throw error;
      return data;
    },
    onSuccess: refresh,
  });
}

/** Takes part in a challenge. Resolves to the person's new habit for it. */
export function useJoinChallenge() {
  return useMutation({
    mutationFn: async (challengeId: string): Promise<Habit> => {
      const { data, error } = await getSupabase().rpc('join_challenge', {
        p_challenge_id: challengeId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refresh,
  });
}

export function useLeaveChallenge() {
  return useMutation({
    mutationFn: async (challengeId: string): Promise<void> => {
      const { error } = await getSupabase().rpc('leave_challenge', { p_challenge_id: challengeId });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

/** Stops a challenge now, keeping its results. */
export function useEndChallenge() {
  return useMutation({
    mutationFn: async (challengeId: string): Promise<Challenge> => {
      const { data, error } = await getSupabase().rpc('end_challenge', {
        p_challenge_id: challengeId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refresh,
  });
}

export function useDeleteChallenge() {
  return useMutation({
    mutationFn: async (challengeId: string): Promise<void> => {
      const { error } = await getSupabase().rpc('delete_challenge', {
        p_challenge_id: challengeId,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}
