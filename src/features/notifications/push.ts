import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { queryClient } from '@/lib/query';
import { getSupabase } from '@/lib/supabase';

import { linkFor } from './links';

/**
 * Whether this device gets pushes. `off`: the person has not allowed them yet
 * and can be asked. `blocked`: they said no and must change it in the system
 * settings. `unavailable`: this device or build cannot receive pushes.
 */
export type PushStatus = 'on' | 'off' | 'blocked' | 'unavailable';

// Pushes that arrive while the app is open are still shown.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** The token this device is registered under, once known. */
let deviceToken: string | null = null;

async function saveToken(token: string): Promise<void> {
  const { error } = await getSupabase().rpc('register_push_token', {
    p_platform: Platform.OS,
    p_token: token,
  });
  if (error) throw error;
  deviceToken = token;
}

async function register(ask: boolean): Promise<PushStatus> {
  try {
    // Android shows its permission prompt only once a channel exists.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Grow2gether',
        importance: AndroidImportance.HIGH,
      });
    }

    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && ask && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (!permission.granted) return permission.canAskAgain ? 'off' : 'blocked';

    const token = await Notifications.getDevicePushTokenAsync();
    await saveToken(String(token.data));
    return 'on';
  } catch {
    // No push service on this device or in this build.
    return 'unavailable';
  }
}

const pushKey = ['push-status'] as const;

/** This device's push status. Registers it if pushes are already allowed; never asks. */
export function usePushStatus() {
  return useQuery({
    queryKey: pushKey,
    queryFn: () => register(false),
    staleTime: Infinity,
  });
}

/** Asks the person to allow notifications and registers the device. */
export function useTurnOnPush() {
  return useMutation({
    mutationFn: () => register(true),
    onSuccess: (status) => queryClient.setQueryData(pushKey, status),
  });
}

/** Stops this person's pushes to this device. Called when signing out. */
export async function forgetPush(): Promise<void> {
  queryClient.removeQueries({ queryKey: pushKey });
  if (!deviceToken) return;
  const token = deviceToken;
  deviceToken = null;
  await getSupabase().rpc('unregister_push_token', { p_token: token });
}

/** What a push carries for the app: set by the dispatcher, read when it is tapped. */
function targetOf(data: Record<string, unknown> | undefined) {
  let fields = data ?? {};
  // Depending on how the message was delivered, the fields arrive as an
  // object or as JSON text under `body`.
  if (typeof fields.body === 'string') {
    try {
      fields = JSON.parse(fields.body);
    } catch {
      return null;
    }
  }
  if (typeof fields.type !== 'string') return null;
  return {
    type: fields.type,
    circle_id: typeof fields.circleId === 'string' ? fields.circleId : null,
    habit_id: typeof fields.habitId === 'string' ? fields.habitId : null,
  };
}

/**
 * Keeps this device registered and opens the right screen when a push is
 * tapped. Mounted once, for the signed-in person.
 */
export function PushSetup() {
  const router = useRouter();
  usePushStatus();

  // The push service may replace the device's token at any time.
  useEffect(() => {
    const subscription = Notifications.addPushTokenListener((token) => {
      saveToken(String(token.data)).catch(() => {});
    });
    return () => subscription.remove();
  }, []);

  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const target = targetOf(response.notification.request.content.data);
    const link = target && linkFor(target);
    if (link) router.push(link);
    // Handled; a later render must not open it again.
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [response, router]);

  return null;
}
