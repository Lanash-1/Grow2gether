import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { CharacterKind } from '@/characters/types';
import type { Tables } from '@/lib/database.types';
import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';
import type { AccentName } from '@/theme/tokens';

export type Profile = Tables<'profiles'>;

export const profilesKey = ['profile'] as const;
const profileKey = (userId: string | undefined) => [...profilesKey, userId] as const;

/**
 * The signed-in person's profile, or null if they have not finished
 * onboarding. Disabled until a user id is known.
 */
export function useMyProfile(userId: string | undefined) {
  return useQuery({
    queryKey: profileKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await getSupabase()
        .from('profiles')
        .select('*')
        .eq('id', userId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export type NewProfile = {
  userId: string;
  displayName: string;
  characterKind: CharacterKind;
  characterName: string;
  characterColor: AccentName;
};

/** Creates the profile row that marks the end of onboarding. */
export function useCreateProfile() {
  return useMutation({
    mutationFn: async (input: NewProfile): Promise<Profile> => {
      const { data, error } = await getSupabase()
        .from('profiles')
        .insert({
          id: input.userId,
          display_name: input.displayName,
          character_kind: input.characterKind,
          character_name: input.characterName,
          character_color: input.characterColor,
          timezone: deviceTimezone(),
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKey(profile.id), profile);
    },
  });
}

export type ProfileChanges = {
  userId: string;
  displayName: string;
  characterKind: CharacterKind;
  characterName: string;
  characterColor: AccentName;
};

/** Changes the person's name and their buddy. */
export function useUpdateProfile() {
  return useMutation({
    mutationFn: async (input: ProfileChanges): Promise<Profile> => {
      const { data, error } = await getSupabase()
        .from('profiles')
        .update({
          display_name: input.displayName,
          character_kind: input.characterKind,
          character_name: input.characterName,
          character_color: input.characterColor,
        })
        .eq('id', input.userId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKey(profile.id), profile);
      // The person's own name and buddy are shown among everyone else's.
      queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== profilesKey[0] });
    },
  });
}

/**
 * Keeps the stored timezone in step with the device. The server decides what
 * "today" is from the profile, so a person who travels needs it updated.
 */
export function useSyncTimezone(profile: Profile | null | undefined) {
  const id = profile?.id;
  const stored = profile?.timezone;

  useEffect(() => {
    const current = deviceTimezone();
    if (!id || !stored || stored === current) return;
    getSupabase()
      .from('profiles')
      .update({ timezone: current })
      .eq('id', id)
      .then(({ error }) => {
        if (!error) queryClient.invalidateQueries({ queryKey: profileKey(id) });
      });
  }, [id, stored]);
}

/** IANA timezone of this device, such as 'Asia/Kolkata'. */
export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
