import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { goesOutAsNobody, readStoredSession, sessionStorageKey } from '@/features/offline/rules';

import type { Database } from './database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** False until `.env.local` holds the project URL and publishable key. */
export const isSupabaseConfigured = Boolean(url && publishableKey);

let client: SupabaseClient<Database> | null = null;

/**
 * The shared Supabase client. Sign-in on every platform exchanges a Google ID
 * token, so the client never reads a session from the URL.
 */
export function getSupabase(): SupabaseClient<Database> {
  if (client) return client;
  if (!url || !publishableKey) {
    throw new Error(
      'Supabase is not configured. Copy .env.example to .env.local and fill in the project URL and publishable key.',
    );
  }

  client = createClient<Database>(url, publishableKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    global: { fetch: fetchAsSomeone(publishableKey) },
  });

  // On native, token refresh only needs to run while the app is in the foreground.
  if (Platform.OS !== 'web') {
    const supabase = client;
    AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
  }

  return client;
}

/**
 * With no session ready, the client sends requests with the public key, and
 * the database refuses them as coming from nobody. That is the wrong answer
 * while someone is signed in and their session only waits to be renewed, as
 * it does after time without a connection. Such a request is failed here as
 * if it could not be sent, so it is tried again instead of taken as refused.
 */
function fetchAsSomeone(publicKey: string): typeof fetch {
  return async (input, init) => {
    const address =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const authorization = new Headers(init?.headers).get('Authorization');
    if (goesOutAsNobody(address, authorization, publicKey) && (await readSavedSession())) {
      throw new TypeError('Network request failed: the session is not renewed yet.');
    }
    return fetch(input, init);
  };
}

/**
 * The session kept on this device, read straight from storage. The client
 * reports no session when it cannot refresh an expired one, which is what
 * happens without a connection; the session is still stored then, and says
 * who is signed in.
 */
export async function readSavedSession(): Promise<Session | null> {
  if (!url) return null;
  try {
    return readStoredSession<Session>(await AsyncStorage.getItem(sessionStorageKey(url)));
  } catch {
    return null;
  }
}
