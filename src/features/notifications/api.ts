import { useMutation, useQuery } from '@tanstack/react-query';

import type { Tables } from '@/lib/database.types';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

/** One entry of the inbox, with who it is from and the nudge it carries, if any. */
export type InboxItem = Pick<
  Tables<'notifications'>,
  | 'id'
  | 'type'
  | 'title'
  | 'body'
  | 'created_at'
  | 'read_at'
  | 'actor_id'
  | 'circle_id'
  | 'habit_id'
  | 'event_id'
  | 'challenge_id'
> & {
  /** Null for the app's own alerts, and for people no longer in a shared circle. */
  actor: Pick<Tables<'profiles'>, 'display_name' | 'character_kind' | 'character_color'> | null;
  nudge: Pick<Tables<'nudges'>, 'id' | 'local_date' | 'replied_at'> | null;
};

export const inboxKey = ['inbox'] as const;

/** The signed-in person's latest notifications, newest first. */
export function useInbox() {
  return useQuery({
    queryKey: inboxKey,
    queryFn: async (): Promise<InboxItem[]> => {
      const { data, error } = await getSupabase()
        .from('notifications')
        .select(
          `id, type, title, body, created_at, read_at, actor_id, circle_id, habit_id, event_id,
          challenge_id,
          actor:profiles!notifications_actor_id_fkey (display_name, character_kind, character_color),
          nudge:nudges (id, local_date, replied_at)`,
        )
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });
}

/** How many of the latest notifications have not been read. */
export function useUnreadCount(): number {
  const { data } = useInbox();
  return (data ?? []).filter((item) => !item.read_at).length;
}

/** Marks everything in the inbox as read. */
export function useMarkInboxRead() {
  return useMutation({
    mutationFn: async (): Promise<void> => {
      const { error } = await getSupabase().rpc('mark_notifications_read');
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: inboxKey }),
  });
}

export type Settings = Tables<'user_settings'>;

export const settingsKey = ['settings'] as const;

/** The signed-in person's notification preferences. */
export function useSettings() {
  return useQuery({
    queryKey: settingsKey,
    queryFn: async (): Promise<Settings> => {
      const { data, error } = await getSupabase().from('user_settings').select('*').single();
      if (error) throw error;
      return data;
    },
  });
}

export type SettingsChange = {
  mutedTypes?: string[];
  quietHours?: boolean;
  /** `HH:MM`. */
  quietStart?: string;
  quietEnd?: string;
  endOfDayTime?: string;
};

/** Changes some preferences; the screen shows the change at once. */
export function useUpdateSettings() {
  return useMutation({
    mutationFn: async (change: SettingsChange): Promise<Settings> => {
      const { data, error } = await getSupabase().rpc('update_settings', {
        p_muted_types: change.mutedTypes,
        p_quiet_hours: change.quietHours,
        p_quiet_start: change.quietStart,
        p_quiet_end: change.quietEnd,
        p_end_of_day_time: change.endOfDayTime,
      });
      if (error) throw error;
      return data;
    },
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: settingsKey });
      const before = queryClient.getQueryData<Settings>(settingsKey);
      if (before) {
        queryClient.setQueryData<Settings>(settingsKey, {
          ...before,
          muted_types: change.mutedTypes ?? before.muted_types,
          quiet_hours: change.quietHours ?? before.quiet_hours,
          quiet_start: change.quietStart ?? before.quiet_start,
          quiet_end: change.quietEnd ?? before.quiet_end,
          end_of_day_time: change.endOfDayTime ?? before.end_of_day_time,
        });
      }
      return before;
    },
    onError: (_error, _change, before) => {
      if (before) queryClient.setQueryData(settingsKey, before);
    },
    onSuccess: (settings) => queryClient.setQueryData(settingsKey, settings),
  });
}

export const mutesKey = ['circle-mutes'] as const;

/** The ids of the circles the signed-in person has muted. */
export function useCircleMutes() {
  return useQuery({
    queryKey: mutesKey,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await getSupabase().from('circle_mutes').select('circle_id');
      if (error) throw error;
      return data.map((row) => row.circle_id);
    },
  });
}

export function useSetCircleMuted() {
  return useMutation({
    mutationFn: async (input: { circleId: string; muted: boolean }): Promise<void> => {
      const { error } = await getSupabase().rpc('set_circle_muted', {
        p_circle_id: input.circleId,
        p_muted: input.muted,
      });
      if (error) throw error;
    },
    onMutate: async ({ circleId, muted }) => {
      await queryClient.cancelQueries({ queryKey: mutesKey });
      const before = queryClient.getQueryData<string[]>(mutesKey);
      if (before) {
        queryClient.setQueryData<string[]>(
          mutesKey,
          muted ? [...new Set([...before, circleId])] : before.filter((id) => id !== circleId),
        );
      }
      return before;
    },
    onError: (_error, _input, before) => {
      if (before) queryClient.setQueryData(mutesKey, before);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: mutesKey }),
  });
}
