// What the app keeps on the device and what it sends again, as rules that
// can be tested without a device.

/**
 * The kinds of data saved on the device, by the first part of their query
 * key: enough to open every tab without a connection. Feeds, chats and
 * leaderboards are left out, as they are only worth seeing fresh.
 */
const KEPT = new Set([
  'profile',
  'habits',
  'circles',
  'goals',
  'inbox',
  'settings',
  'circle-mutes',
  'nudges',
]);

/** Whether the result of a query is saved on the device. */
export function isKept(queryKey: readonly unknown[]): boolean {
  return typeof queryKey[0] === 'string' && KEPT.has(queryKey[0]);
}

/** The roots of the saved queries, for giving them a longer life in memory too. */
export const KEPT_ROOTS: readonly string[] = [...KEPT];

/** Raised instead of sending a request that cannot succeed yet, such as with no usable session. */
export class NotReadyError extends Error {}

/**
 * Whether a failed request is worth sending again as it is: it never reached
 * the server, or was never sent. Anything the server answered, even with a
 * refusal, is final.
 */
export function isTransient(error: unknown): boolean {
  if (error instanceof NotReadyError) return true;
  if (typeof error !== 'object' || error === null) return false;
  const { code, message, name } = error as { code?: unknown; message?: unknown; name?: unknown };
  // Sign-in's own word for "could not reach the server".
  if (name === 'AuthRetryableFetchError') return true;
  // Answers from the database carry a code; a request that failed on the way has none.
  if (code) return false;
  return (
    typeof message === 'string' && /network|fetch|load failed|abort|timed? ?out/i.test(message)
  );
}

/**
 * Whether a request would reach the database as nobody: it carries the
 * project's public key where a signed-in person's token belongs. Requests to
 * the sign-in service always carry the public key, and are left alone.
 */
export function goesOutAsNobody(
  url: string,
  authorization: string | null,
  publicKey: string,
): boolean {
  return authorization === `Bearer ${publicKey}` && !new URL(url).pathname.startsWith('/auth/');
}

/** How long to wait before try number `attempt` (from 0): 1 s, doubling, up to 30 s. */
export function retryDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 30_000);
}

/** A stored session, as much of it as is needed to know who is signed in. */
export type StoredSession = {
  access_token: string;
  refresh_token: string;
  user: { id: string };
};

/**
 * Reads the session the sign-in library keeps in storage. Null if there is
 * none, or if what is there is not a session.
 */
export function readStoredSession<T extends StoredSession>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as Partial<StoredSession> | null;
    return typeof session?.access_token === 'string' &&
      typeof session.refresh_token === 'string' &&
      typeof session.user?.id === 'string'
      ? (session as T)
      : null;
  } catch {
    return null;
  }
}

/** Where the sign-in library keeps the session of the project at `url`. */
export function sessionStorageKey(url: string): string {
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}

/** The storage key of the data saved for one person. */
export function cacheKeyFor(userId: string): string {
  return `${CACHE_PREFIX}${userId}`;
}

export const CACHE_PREFIX = 'grow2gether-cache-';

/** The saved data of everyone but `userId`, among all storage keys: to be removed. */
export function othersCacheKeys(keys: readonly string[], userId: string): string[] {
  return keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== cacheKeyFor(userId));
}
