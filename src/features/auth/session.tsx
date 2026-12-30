import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { queryClient } from '@/lib/query';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export type AuthState =
  | { status: 'loading' }
  | { status: 'signed_out' }
  | { status: 'signed_in'; session: Session };

const SessionContext = createContext<AuthState>({ status: 'loading' });

/** Tracks the Supabase session and shares it with the app. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(
    isSupabaseConfigured ? { status: 'loading' } : { status: 'signed_out' },
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // The listener fires once on subscribe with the stored session, if any.
    const { data } = getSupabase().auth.onAuthStateChange((event, session) => {
      setState(session ? { status: 'signed_in', session } : { status: 'signed_out' });
      // Nothing cached for one person should be shown to the next.
      if (event === 'SIGNED_OUT') queryClient.clear();
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <SessionContext value={state}>{children}</SessionContext>;
}

export function useSession(): AuthState {
  return use(SessionContext);
}

/** The signed-in user's id. Only call under a route that requires sign-in. */
export function useUserId(): string {
  const auth = useSession();
  if (auth.status !== 'signed_in') {
    throw new Error('useUserId was called without a signed-in user.');
  }
  return auth.session.user.id;
}
