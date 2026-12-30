import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { queryClient } from '@/lib/query';
import { getSupabase, isSupabaseConfigured, readSavedSession } from '@/lib/supabase';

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
    // Counts what the client has reported, so that an answer read from
    // storage is dropped if the client has said something newer meanwhile.
    let reports = 0;

    /** Signs in with the session in storage, if it holds one. */
    function signInFromStorage(otherwise: AuthState | null) {
      const asked = reports;
      void readSavedSession().then((saved) => {
        if (asked !== reports) return;
        if (saved) setState({ status: 'signed_in', session: saved });
        else if (otherwise) setState(otherwise);
      });
    }

    // The client reports only after renewing an expired session, and without
    // a connection it keeps trying for half a minute first. What is in
    // storage says who is signed in at once, so the app can open on what
    // the device has saved.
    signInFromStorage(null);

    // The listener fires once on subscribe with the stored session, if any.
    const { data } = getSupabase().auth.onAuthStateChange((event, session) => {
      reports += 1;
      if (session) {
        setState({ status: 'signed_in', session });
        // A session that works again: send what was waiting for one, and
        // load again what failed without one.
        if (event === 'TOKEN_REFRESHED') {
          void queryClient.resumePausedMutations();
          void queryClient.refetchQueries({
            type: 'active',
            predicate: (query) => query.state.status === 'error',
          });
        }
        return;
      }
      if (event === 'INITIAL_SESSION') {
        // No usable session. Either nobody is signed in, or an expired
        // session could not be renewed for lack of a connection: then it is
        // still in storage, and the person stays signed in until the
        // connection is back and it can be renewed.
        signInFromStorage({ status: 'signed_out' });
        return;
      }
      setState({ status: 'signed_out' });
      // Nothing cached for one person should be shown to the next.
      if (event === 'SIGNED_OUT') queryClient.clear();
    });
    return () => {
      reports += 1;
      data.subscription.unsubscribe();
    };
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
