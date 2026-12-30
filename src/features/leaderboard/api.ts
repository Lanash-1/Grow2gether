import { useQuery } from '@tanstack/react-query';

import { addDays, type LocalDate } from '@/lib/dates';
import { getSupabase } from '@/lib/supabase';

import { parseRecap, type Recap, type Standing } from './standings';

export const leaderboardKey = ['leaderboard'] as const;

/** A circle's running week. */
export type LiveBoard = {
  /** The Monday the week began, in the circle's timezone. */
  weekStart: LocalDate;
  standings: Standing[];
};

/** How a circle's members are doing this week, or null if the person is not in it. */
export function useLeaderboard(circleId: string) {
  return useQuery({
    queryKey: [...leaderboardKey, circleId, 'live'],
    queryFn: async (): Promise<LiveBoard | null> => {
      const { data, error } = await getSupabase().rpc('circle_leaderboard', {
        p_circle_id: circleId,
      });
      if (error) throw error;
      if (data.length === 0) return null;
      return {
        weekStart: data[0].week_start,
        standings: data.map((row) => ({
          user_id: row.user_id,
          scheduled: row.scheduled,
          done: row.done,
          checkins: row.checkins,
          // The generated type misses that an unranked member has no place.
          rank: row.rank as number | null,
        })),
      };
    },
  });
}

/**
 * The recap of the week before the one beginning on `weekStart`, or null if
 * it has not been posted. Waits until `weekStart` is known.
 */
export function useLastRecap(circleId: string, weekStart: LocalDate | undefined) {
  const lastWeek = weekStart ? addDays(weekStart, -7) : undefined;
  return useQuery({
    queryKey: [...leaderboardKey, circleId, 'recap', lastWeek],
    enabled: !!lastWeek,
    queryFn: async (): Promise<Recap | null> => {
      const { data, error } = await getSupabase()
        .from('weekly_recaps')
        .select('data')
        .eq('circle_id', circleId)
        .eq('week_start', lastWeek!)
        .maybeSingle();
      if (error) throw error;
      return data ? parseRecap(data.data) : null;
    },
  });
}
