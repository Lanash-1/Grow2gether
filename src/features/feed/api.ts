import { useInfiniteQuery, useMutation, type InfiniteData } from '@tanstack/react-query';

import type { Tables } from '@/lib/database.types';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

export const REACTIONS = ['👏', '🔥', '💪', '❤️', '😂', '🎉'] as const;
export type ReactionEmoji = (typeof REACTIONS)[number];

export type FeedReaction = Pick<Tables<'reactions'>, 'emoji' | 'user_id'>;
export type FeedComment = Pick<Tables<'comments'>, 'id' | 'body' | 'created_at' | 'user_id'>;

/** One entry of a circle's feed, with what it is about and the responses to it. */
export type FeedEvent = Pick<
  Tables<'feed_events'>,
  'id' | 'circle_id' | 'actor_id' | 'kind' | 'data' | 'created_at'
> & {
  habit: Pick<Tables<'habits'>, 'id' | 'title' | 'emoji' | 'color' | 'kind' | 'unit' | 'schedule_type'> | null;
  checkin: Pick<
    Tables<'checkins'>,
    'id' | 'local_date' | 'value' | 'note' | 'photo_path' | 'backfilled'
  > | null;
  goal: Pick<
    Tables<'goals'>,
    'id' | 'title' | 'emoji' | 'color' | 'kind' | 'start_value' | 'target_value' | 'current_value' | 'unit'
  > | null;
  /** The update a goal event is about, with the milestone it ticked off, if it did. */
  goal_update:
    | (Pick<Tables<'goal_updates'>, 'id' | 'value' | 'note' | 'photo_path'> & {
        milestone: { title: string } | null;
      })
    | null;
  challenge: Pick<
    Tables<'challenges'>,
    | 'id'
    | 'title'
    | 'emoji'
    | 'color'
    | 'kind'
    | 'target'
    | 'unit'
    | 'schedule_type'
    | 'weekdays'
    | 'times_per_week'
    | 'start_date'
    | 'end_date'
    | 'ended_at'
  > | null;
  /** The week a recap post is about. */
  recap: Pick<Tables<'weekly_recaps'>, 'week_start' | 'data'> | null;
  reactions: FeedReaction[];
  comments: FeedComment[];
};

export const feedKey = ['feed'] as const;
const circleFeedKey = (circleId: string) => [...feedKey, circleId] as const;

const PAGE_SIZE = 20;

/** A circle's feed, newest first, loaded a page at a time. */
export function useFeed(circleId: string) {
  return useInfiniteQuery({
    queryKey: circleFeedKey(circleId),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<FeedEvent[]> => {
      let query = getSupabase()
        .from('feed_events')
        .select(
          `id, circle_id, actor_id, kind, data, created_at,
          habit:habits (id, title, emoji, color, kind, unit, schedule_type),
          checkin:checkins (id, local_date, value, note, photo_path, backfilled),
          goal:goals (id, title, emoji, color, kind, start_value, target_value, current_value, unit),
          goal_update:goal_updates (id, value, note, photo_path, milestone:goal_milestones (title)),
          challenge:challenges (
            id, title, emoji, color, kind, target, unit, schedule_type, weekdays, times_per_week,
            start_date, end_date, ended_at
          ),
          recap:weekly_recaps (week_start, data),
          reactions (emoji, user_id),
          comments (id, body, created_at, user_id)`,
        )
        .eq('circle_id', circleId)
        .order('created_at', { ascending: false })
        .order('created_at', { referencedTable: 'comments' })
        .limit(PAGE_SIZE);
      if (pageParam) query = query.lt('created_at', pageParam);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    // Events older than the last one loaded; none if the page came up short.
    getNextPageParam: (page) => (page.length === PAGE_SIZE ? page[page.length - 1].created_at : undefined),
  });
}

function refreshFeed(circleId: string) {
  return queryClient.invalidateQueries({ queryKey: circleFeedKey(circleId) });
}

type Pages = InfiniteData<FeedEvent[], string | null>;

/**
 * Adds the person's reaction to an event, or takes it back. The feed shows
 * the change at once and is corrected if the server refuses.
 */
export function useToggleReaction(circleId: string, userId: string | undefined) {
  const key = circleFeedKey(circleId);
  return useMutation({
    mutationFn: async (input: { eventId: string; emoji: ReactionEmoji }): Promise<void> => {
      const { error } = await getSupabase().rpc('toggle_reaction', {
        p_event_id: input.eventId,
        p_emoji: input.emoji,
      });
      if (error) throw error;
    },
    onMutate: async ({ eventId, emoji }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<Pages>(key);
      if (before && userId) {
        queryClient.setQueryData<Pages>(key, {
          ...before,
          pages: before.pages.map((page) =>
            page.map((event) => {
              if (event.id !== eventId) return event;
              const mine = (r: FeedReaction) => r.emoji === emoji && r.user_id === userId;
              return {
                ...event,
                reactions: event.reactions.some(mine)
                  ? event.reactions.filter((r) => !mine(r))
                  : [...event.reactions, { emoji, user_id: userId }],
              };
            }),
          ),
        });
      }
      return before;
    },
    onError: (_error, _input, before) => {
      if (before) queryClient.setQueryData(key, before);
    },
    onSettled: () => refreshFeed(circleId),
  });
}

export function useAddComment(circleId: string) {
  return useMutation({
    mutationFn: async (input: { eventId: string; body: string }): Promise<void> => {
      const { error } = await getSupabase().rpc('add_comment', {
        p_event_id: input.eventId,
        p_body: input.body,
      });
      if (error) throw error;
    },
    onSuccess: () => refreshFeed(circleId),
  });
}

export function useDeleteComment(circleId: string) {
  return useMutation({
    mutationFn: async (commentId: string): Promise<void> => {
      const { error } = await getSupabase().rpc('delete_comment', { p_comment_id: commentId });
      if (error) throw error;
    },
    onSuccess: () => refreshFeed(circleId),
  });
}
