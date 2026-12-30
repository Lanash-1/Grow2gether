import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { IsRestoringProvider, type Query } from '@tanstack/react-query';
import {
  persistQueryClientRestore,
  persistQueryClientSubscribe,
} from '@tanstack/react-query-persist-client';
import Constants from 'expo-constants';
import { useEffect, useState, type ReactNode } from 'react';

import { useSession } from '@/features/auth/session';
// Loaded here for its side effect: it tells the query client how to send a
// check-in that was saved before the app was closed.
import '@/features/habits/api';
import '@/lib/online';
import { queryClient } from '@/lib/query';

import { KEPT_ROOTS, cacheKeyFor, isKept, othersCacheKeys } from './rules';

const DAY = 24 * 60 * 60 * 1000;
/** Saved data older than this is not shown; the app waits for a connection instead. */
const MAX_AGE = 7 * DAY;
/** Data saved by another version of the app may have another shape, so it is dropped. */
const VERSION = Constants.expoConfig?.version ?? 'dev';

// What is saved must also stay in memory as long, or it would be dropped
// from the device the moment no screen shows it.
KEPT_ROOTS.forEach((root) => queryClient.setQueryDefaults([root], { gcTime: MAX_AGE }));

/**
 * Whose saved data is read into the query client, and when that is done.
 * Reading it a second time would add the check-ins waiting to be sent a
 * second time.
 */
let loaded: { userId: string; done: Promise<unknown> } | undefined;

/** Removes what this device saved for anyone but `userId`: for everyone, if nobody is signed in. */
async function removeOthers(userId: string | undefined) {
  try {
    const stale = othersCacheKeys(await AsyncStorage.getAllKeys(), userId ?? '');
    if (stale.length > 0) await AsyncStorage.multiRemove(stale);
  } catch {
    // Storage is unavailable; there is nothing saved to worry about then.
  }
}

/**
 * Keeps the signed-in person's own data on the device, so the app opens and
 * check-ins can be made without a connection. Each person's data is saved
 * apart, and removed when they sign out or someone else signs in.
 *
 * While saved data is being read back, queries below wait for it.
 */
export function SavedData({ children }: { children: ReactNode }) {
  const auth = useSession();
  const userId = auth.status === 'signed_in' ? auth.session.user.id : undefined;
  const [restoredFor, setRestoredFor] = useState<string>();

  useEffect(() => {
    if (!userId) return;
    const options = {
      queryClient,
      persister: createAsyncStoragePersister({
        storage: AsyncStorage,
        key: cacheKeyFor(userId),
        throttleTime: 1000,
      }),
      maxAge: MAX_AGE,
      buster: VERSION,
      dehydrateOptions: {
        // Whatever there is to show, also when the last refresh of it failed:
        // that is when it is needed most.
        shouldDehydrateQuery: (query: Query) =>
          query.state.data !== undefined && isKept(query.queryKey),
      },
    };
    let stopSaving = () => {};
    let left = false;

    if (loaded?.userId !== userId) {
      loaded = { userId, done: persistQueryClientRestore(options).catch(() => {}) };
    }
    void loaded.done.then(() => {
      if (left) return;
      stopSaving = persistQueryClientSubscribe(options);
      setRestoredFor(userId);
      // Check-ins made without a connection before the app was closed.
      void queryClient.resumePausedMutations();
    });
    return () => {
      left = true;
      stopSaving();
    };
  }, [userId]);

  useEffect(() => {
    if (auth.status === 'loading') return;
    // Signing out empties the query client, so the next person starts afresh.
    if (!userId) loaded = undefined;
    void removeOthers(userId);
    // A last save may still be on its way when someone signs out.
    const later = setTimeout(() => void removeOthers(userId), 2500);
    return () => clearTimeout(later);
  }, [auth.status, userId]);

  return (
    <IsRestoringProvider value={!!userId && restoredFor !== userId}>{children}</IsRestoringProvider>
  );
}
