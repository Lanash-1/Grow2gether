import { useQuery } from '@tanstack/react-query';

import { getSupabase } from '@/lib/supabase';

import type { XpEntry } from './history';

export const xpKey = ['xp'] as const;

/** How many entries the history goes back. */
const HISTORY_LENGTH = 200;

/** The signed-in person's XP ledger, latest first. */
export function useXpHistory(userId: string | undefined) {
  return useQuery({
    queryKey: [...xpKey, userId],
    enabled: !!userId,
    queryFn: async (): Promise<XpEntry[]> => {
      const { data, error } = await getSupabase()
        .from('xp_events')
        .select('id, kind, amount, label, local_date, created_at')
        .order('local_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(HISTORY_LENGTH);
      if (error) throw error;
      return data;
    },
  });
}
