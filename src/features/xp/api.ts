import { useQuery } from '@tanstack/react-query';

import { profilesKey } from '@/features/profile/api';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

import type { XpEntry } from './history';

export const xpKey = ['xp'] as const;

/**
 * Rereads the person's XP after something they did that can earn or lose it.
 * The database announces XP changes too; asking straight away means the
 * celebration does not wait on that announcement.
 */
export function refreshXp() {
  queryClient.invalidateQueries({ queryKey: xpKey });
  queryClient.invalidateQueries({ queryKey: profilesKey });
}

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

/** How many of the newest entries are watched for something to celebrate. */
const LATEST_LENGTH = 12;

/**
 * The newest few entries of the signed-in person's ledger. It is refetched
 * whenever the database announces XP, which is how a toast or a celebration
 * finds out what was just earned.
 */
export function useLatestXp(userId: string | undefined) {
  return useQuery({
    queryKey: [...xpKey, 'latest', userId],
    enabled: !!userId,
    queryFn: async (): Promise<XpEntry[]> => {
      const { data, error } = await getSupabase()
        .from('xp_events')
        .select('id, kind, amount, label, local_date, created_at')
        .order('created_at', { ascending: false })
        .limit(LATEST_LENGTH);
      if (error) throw error;
      return data;
    },
  });
}
