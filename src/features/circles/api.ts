import { useMutation, useQuery } from '@tanstack/react-query';

import type { Tables } from '@/lib/database.types';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';
import type { AccentName } from '@/theme/tokens';

export type Circle = Tables<'circles'>;

/** What circle mates see of each other. */
export type MemberProfile = Pick<
  Tables<'profiles'>,
  'id' | 'display_name' | 'character_kind' | 'character_name' | 'character_color' | 'xp' | 'timezone'
>;

export type CircleMember = {
  user_id: string;
  joined_at: string;
  profile: MemberProfile;
};

export type CircleWithMembers = Circle & { members: CircleMember[] };

export const circlesKey = ['circles'] as const;

/** Every circle the signed-in person is in, with its members, oldest first. */
export function useCircles() {
  return useQuery({
    queryKey: circlesKey,
    queryFn: async (): Promise<CircleWithMembers[]> => {
      const { data, error } = await getSupabase()
        .from('circles')
        .select(
          `*, members:circle_members (
            user_id, joined_at,
            profile:profiles (id, display_name, character_kind, character_name, character_color, xp, timezone)
          )`,
        )
        .order('created_at');
      if (error) throw error;
      return data.map((circle) => ({
        ...circle,
        members: [...circle.members].sort((a, b) => a.joined_at.localeCompare(b.joined_at)),
      }));
    },
  });
}

/** One circle from the list above; `circle` is undefined if the person is not in it. */
export function useCircle(id: string | undefined) {
  const query = useCircles();
  return { ...query, circle: query.data?.find((c) => c.id === id) };
}

function refreshCircles() {
  return queryClient.invalidateQueries({ queryKey: circlesKey });
}

export type CircleDetails = { name: string; emoji: string; color: AccentName };

export function useCreateCircle() {
  return useMutation({
    mutationFn: async (input: CircleDetails): Promise<Circle> => {
      const { data, error } = await getSupabase().rpc('create_circle', {
        p_name: input.name,
        p_emoji: input.emoji,
        p_color: input.color,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshCircles,
  });
}

export function useUpdateCircle(circleId: string) {
  return useMutation({
    mutationFn: async (input: CircleDetails): Promise<Circle> => {
      const { data, error } = await getSupabase().rpc('update_circle', {
        p_circle_id: circleId,
        p_name: input.name,
        p_emoji: input.emoji,
        p_color: input.color,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshCircles,
  });
}

export type CirclePreview = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  member_count: number;
  is_member: boolean;
};

/** What an invite code leads to, or null if it matches no circle. */
export function useCirclePreview(code: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['circle-preview', code],
    enabled: enabled && !!code,
    queryFn: async (): Promise<CirclePreview | null> => {
      const { data, error } = await getSupabase().rpc('preview_circle', { p_code: code! });
      if (error) throw error;
      return data[0] ?? null;
    },
  });
}

export function useJoinCircle() {
  return useMutation({
    mutationFn: async (code: string): Promise<Circle> => {
      const { data, error } = await getSupabase().rpc('join_circle', { p_code: code });
      if (error) throw error;
      return data;
    },
    onSuccess: refreshCircles,
  });
}

/** A circle action that takes only the circle and returns nothing useful. */
function useCircleAction(fn: 'leave_circle' | 'delete_circle' | 'reset_invite_code') {
  return useMutation({
    mutationFn: async (circleId: string): Promise<void> => {
      const { error } = await getSupabase().rpc(fn, { p_circle_id: circleId });
      if (error) throw error;
    },
    onSuccess: refreshCircles,
  });
}

export const useLeaveCircle = () => useCircleAction('leave_circle');
export const useDeleteCircle = () => useCircleAction('delete_circle');
export const useResetInviteCode = () => useCircleAction('reset_invite_code');

/** A circle action aimed at one member. */
function useMemberAction(fn: 'remove_circle_member' | 'transfer_circle_ownership') {
  return useMutation({
    mutationFn: async (input: { circleId: string; userId: string }): Promise<void> => {
      const { error } = await getSupabase().rpc(fn, {
        p_circle_id: input.circleId,
        p_user_id: input.userId,
      });
      if (error) throw error;
    },
    onSuccess: refreshCircles,
  });
}

export const useRemoveMember = () => useMemberAction('remove_circle_member');
export const useTransferOwnership = () => useMemberAction('transfer_circle_ownership');
