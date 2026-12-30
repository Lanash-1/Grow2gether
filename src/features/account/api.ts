import { useMutation } from '@tanstack/react-query';

import { signOutOfGoogle } from '@/features/auth/google-sign-in';
import { forgetPush } from '@/features/notifications/push';
import { getSupabase } from '@/lib/supabase';

/**
 * Deletes the signed-in person's account for good: their profile, habits,
 * check-ins, photos, goals, messages and memberships. Afterwards this device
 * is signed out.
 */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: async (): Promise<void> => {
      const supabase = getSupabase();
      // While the account still exists: this device stops getting its pushes.
      await forgetPush().catch(() => {});

      const { error } = await supabase.functions.invoke('delete-account', {
        body: { confirm: 'DELETE' },
      });
      if (error) throw error;

      await signOutOfGoogle().catch(() => {});
      // The account is gone, so there is nothing to sign out of on the server.
      await supabase.auth.signOut({ scope: 'local' });
    },
  });
}
