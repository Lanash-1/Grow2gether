import { useInfiniteQuery, useMutation, useQuery, type InfiniteData } from '@tanstack/react-query';

import { inboxKey } from '@/features/notifications/api';
import type { Tables } from '@/lib/database.types';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

export type Message = Pick<
  Tables<'messages'>,
  'id' | 'circle_id' | 'sender_id' | 'body' | 'created_at'
>;

export const chatKey = ['chat'] as const;
const messagesKey = (circleId: string) => [...chatKey, 'messages', circleId] as const;
const unreadKey = [...chatKey, 'unread'] as const;

const PAGE_SIZE = 40;

type Pages = InfiniteData<Message[], string | null>;

/** A circle's messages, newest first, a page at a time. */
export function useMessages(circleId: string) {
  return useInfiniteQuery({
    queryKey: messagesKey(circleId),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<Message[]> => {
      let query = getSupabase()
        .from('messages')
        .select('id, circle_id, sender_id, body, created_at')
        .eq('circle_id', circleId)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);
      if (pageParam) query = query.lt('created_at', pageParam);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    // Messages older than the last one loaded; none if the page came up short.
    getNextPageParam: (page) =>
      page.length === PAGE_SIZE ? page[page.length - 1].created_at : undefined,
  });
}

export function useSendMessage(circleId: string) {
  return useMutation({
    mutationFn: async (body: string): Promise<Message> => {
      const { data, error } = await getSupabase().rpc('send_message', {
        p_circle_id: circleId,
        p_body: body,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (message) => {
      // Shown at once; the refetch that follows confirms it.
      queryClient.setQueryData<Pages>(messagesKey(circleId), (current) => {
        if (!current || current.pages[0]?.some((other) => other.id === message.id)) return current;
        const [first = [], ...rest] = current.pages;
        return { ...current, pages: [[message, ...first], ...rest] };
      });
      return queryClient.invalidateQueries({ queryKey: chatKey });
    },
  });
}

export function useDeleteMessage() {
  return useMutation({
    mutationFn: async (messageId: string): Promise<void> => {
      const { error } = await getSupabase().rpc('delete_message', { p_message_id: messageId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chatKey }),
  });
}

/** How many unread messages each of the person's circles holds, by circle id. */
export function useChatUnread() {
  return useQuery({
    queryKey: unreadKey,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await getSupabase().rpc('chat_unread');
      if (error) throw error;
      return Object.fromEntries(data.map((row) => [row.circle_id, row.unread]));
    },
  });
}

/**
 * Tells the server the person has the circle's chat in front of them. That
 * clears its unread count and its notification, and holds back new ones for
 * the next couple of minutes.
 */
export function useMarkChatRead() {
  return useMutation({
    mutationFn: async (circleId: string): Promise<void> => {
      const { error } = await getSupabase().rpc('mark_chat_read', { p_circle_id: circleId });
      if (error) throw error;
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: unreadKey }),
        queryClient.invalidateQueries({ queryKey: inboxKey }),
      ]),
  });
}
