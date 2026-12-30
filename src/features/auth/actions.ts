import { forgetPush } from '@/features/notifications/push';
import { getSupabase } from '@/lib/supabase';

import { signOutOfGoogle } from './google-sign-in';

export async function signOut(): Promise<void> {
  // While still signed in: this device must stop getting this person's pushes.
  await forgetPush().catch(() => {});
  await signOutOfGoogle();
  const { error } = await getSupabase().auth.signOut();
  if (error) throw error;
}

/**
 * Sign in as a throwaway user with no credentials. Development only: it lets
 * several test people exist without real accounts. Anonymous sign-in is turned
 * off in the Supabase project before release.
 */
export async function signInAsTestUser(): Promise<void> {
  const { error } = await getSupabase().auth.signInAnonymously();
  if (error) throw error;
}
