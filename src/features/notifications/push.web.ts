import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

import { linkFor } from './links';
import { keyBytes, sameBytes, targetOf } from './target';

// Pushes in a browser: the standard Web Push API with a service worker
// (public/sw.js). Same exports as push.ts, which covers the phones.

/**
 * Whether this browser gets pushes. `off`: the person has not allowed them yet
 * and can be asked. `blocked`: they said no and must change it in the browser's
 * site settings. `unavailable`: this browser cannot receive pushes, or the
 * project has no key for them.
 */
export type PushStatus = 'on' | 'off' | 'blocked' | 'unavailable';

/** The project's public VAPID key; browsers subscribe with it. */
const SERVER_KEY = keyBytes(process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '');
// The app may be served under a path of its site rather than at the root.
const WORKER = `${process.env.EXPO_BASE_URL ?? ''}/sw.js`;
/** What the service worker posts when a notification is clicked while the app is open. */
const OPEN_MESSAGE = 'grow2gether:open-notification';

if (__DEV__ && !SERVER_KEY) {
  console.info(
    'Web push is off: EXPO_PUBLIC_VAPID_PUBLIC_KEY is not set. See "Web push" in the README.',
  );
}

function supported(): boolean {
  return (
    SERVER_KEY !== null &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

async function register(ask: boolean): Promise<PushStatus> {
  if (!supported() || !SERVER_KEY) return 'unavailable';
  try {
    let permission = Notification.permission;
    if (permission === 'default' && ask) permission = await Notification.requestPermission();
    if (permission === 'denied') return 'blocked';
    if (permission !== 'granted') return 'off';

    const worker = await navigator.serviceWorker.register(WORKER);
    await navigator.serviceWorker.ready;

    let subscription = await worker.pushManager.getSubscription();
    // A subscription made with another key cannot be pushed to with this one.
    if (subscription && !sameBytes(subscription.options.applicationServerKey, SERVER_KEY)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: SERVER_KEY,
    });

    const { keys } = subscription.toJSON();
    const { error } = await getSupabase().rpc('register_push_token', {
      p_platform: 'web',
      p_token: subscription.endpoint,
      p_web_keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' },
    });
    if (error) throw error;
    return 'on';
  } catch {
    // Private windows and some browsers refuse a subscription.
    return 'unavailable';
  }
}

const pushKey = ['push-status'] as const;

/** This browser's push status. Subscribes it if pushes are already allowed; never asks. */
export function usePushStatus() {
  return useQuery({
    queryKey: pushKey,
    queryFn: () => register(false),
    staleTime: Infinity,
  });
}

/** Asks the person to allow notifications and subscribes the browser. */
export function useTurnOnPush() {
  return useMutation({
    mutationFn: () => register(true),
    onSuccess: (status) => queryClient.setQueryData(pushKey, status),
  });
}

/** Stops this person's pushes to this browser. Called when signing out. */
export async function forgetPush(): Promise<void> {
  queryClient.removeQueries({ queryKey: pushKey });
  if (!supported()) return;
  const worker = await navigator.serviceWorker.getRegistration(WORKER);
  const subscription = await worker?.pushManager.getSubscription();
  if (!subscription) return;
  await getSupabase().rpc('unregister_push_token', { p_token: subscription.endpoint });
  // The next person to sign in here gets a subscription of their own.
  await subscription.unsubscribe();
}

/**
 * Keeps this browser subscribed and opens the right screen when a
 * notification is clicked while the app is open. Mounted once, for the
 * signed-in person.
 */
export function PushSetup() {
  const router = useRouter();
  usePushStatus();

  useEffect(() => {
    if (!supported()) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== OPEN_MESSAGE) return;
      const target = targetOf(event.data.target);
      const link = target && linkFor(target);
      if (link) router.push(link);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [router]);

  return null;
}
