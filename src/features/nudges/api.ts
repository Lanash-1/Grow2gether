import { useMutation, useQuery } from '@tanstack/react-query';

import { inboxKey } from '@/features/notifications/api';
import type { Tables } from '@/lib/database.types';
import { addDays, type LocalDate } from '@/lib/dates';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

export type Nudge = Tables<'nudges'>;

/** Ready-made messages; `{habit}` stands for the habit's name. */
export const NUDGE_PRESETS = [
  'You can do it!',
  'Time for {habit}?',
  'Keep the streak going!',
  'Doing mine now. Join me?',
] as const;

export const NUDGE_MAX_LENGTH = 140;

export const nudgesKey = ['nudges'] as const;

/** `habit id:date` for a nudge, the form `useSentNudges` answers in. */
export function nudgeMark(habitId: string, date: LocalDate): string {
  return `${habitId}:${date}`;
}

/**
 * The nudges the signed-in person has sent lately, as marks, so a habit they
 * already nudged today can say so. `today` is their own date; circle mates
 * may be a day ahead or behind, hence the margin.
 */
export function useSentNudges(userId: string | undefined, today: LocalDate) {
  const since = addDays(today, -1);
  return useQuery({
    queryKey: [...nudgesKey, 'sent', since],
    enabled: !!userId,
    queryFn: async (): Promise<Set<string>> => {
      const { data, error } = await getSupabase()
        .from('nudges')
        .select('habit_id, local_date')
        .eq('sender_id', userId!)
        .gte('local_date', since);
      if (error) throw error;
      return new Set(data.map((row) => nudgeMark(row.habit_id, row.local_date)));
    },
  });
}

export function useSendNudge() {
  return useMutation({
    mutationFn: async (input: { habitId: string; circleId: string; message: string }): Promise<Nudge> => {
      const { data, error } = await getSupabase().rpc('send_nudge', {
        p_habit_id: input.habitId,
        p_circle_id: input.circleId,
        p_message: input.message,
      });
      if (error) throw error;
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: nudgesKey }),
  });
}

/** Answers a nudge with "On it". */
export function useReplyToNudge() {
  return useMutation({
    mutationFn: async (nudgeId: string): Promise<Nudge> => {
      const { data, error } = await getSupabase().rpc('reply_to_nudge', { p_nudge_id: nudgeId });
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKey }),
  });
}
