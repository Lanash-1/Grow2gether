// The parts of the dispatcher that need no network: building messages and
// reading what the push service answered. Kept apart so they can be tested.

export type PushToken = {
  id: string;
  platform: 'android' | 'ios' | 'web';
  token: string;
  web_keys: unknown;
};

/** A push handed out by the database's `claim_pushes`. */
export type ClaimedPush = {
  notification_id: string;
  type: string;
  title: string;
  body: string;
  circle_id: string | null;
  habit_id: string | null;
  event_id: string | null;
  nudge_id: string | null;
  tokens: PushToken[];
};

/**
 * The Firebase Cloud Messaging request that shows `push` on one Android
 * device. It is a data-only message: the app's notification library builds the
 * notification from these keys whether the app is open, in the background or
 * closed. `body` is what the app receives when the notification is tapped.
 */
export function androidMessage(push: ClaimedPush, token: string) {
  return {
    message: {
      token,
      data: {
        title: push.title,
        message: push.body,
        channelId: 'default',
        body: JSON.stringify({
          notificationId: push.notification_id,
          type: push.type,
          circleId: push.circle_id,
          habitId: push.habit_id,
          eventId: push.event_id,
          nudgeId: push.nudge_id,
        }),
      },
      android: { priority: 'HIGH' },
    },
  };
}

/** How sending to one device went. `dead` means the device is gone for good. */
export type SendResult = { ok: true } | { ok: false; dead: boolean; note: string };

/** What a Firebase Cloud Messaging response means. */
export function readFcmResponse(status: number, body: unknown): SendResult {
  if (status >= 200 && status < 300) return { ok: true };
  const error = (body as { error?: { status?: string; details?: { errorCode?: string }[] } } | null)?.error;
  const code = error?.details?.find((detail) => detail.errorCode)?.errorCode ?? error?.status;
  // The app was uninstalled or its token replaced.
  const dead = status === 404 || code === 'UNREGISTERED';
  return { ok: false, dead, note: code ? `fcm_${code.toLowerCase()}` : `fcm_${status}` };
}

export type PushOutcome = {
  notification_id: string;
  state: 'sent' | 'failed' | 'skipped';
  note: string | null;
};

/** The kinds of device the dispatcher knows how to reach. */
export const SUPPORTED = ['android', 'web'] as const;
export type Supported = (typeof SUPPORTED)[number];

/** The devices of a push that can be sent to with the credentials the project has. */
export function reachable(push: ClaimedPush, configured: readonly Supported[]): PushToken[] {
  const kinds: readonly string[] = configured;
  return push.tokens.filter((token) => kinds.includes(token.platform));
}

/**
 * What to record for a push, from how each device went. `results` holds one
 * entry per device that was tried; `configured` names the kinds of device the
 * project has push credentials for.
 */
export function summarize(
  push: ClaimedPush,
  results: readonly SendResult[],
  configured: readonly Supported[],
): PushOutcome {
  const done = (state: PushOutcome['state'], note: string | null): PushOutcome => ({
    notification_id: push.notification_id,
    state,
    note,
  });
  if (push.tokens.length === 0) return done('skipped', 'no_device');
  if (reachable(push, SUPPORTED).length === 0) return done('skipped', 'no_supported_device');
  if (reachable(push, configured).length === 0) return done('skipped', 'push_not_configured');
  if (results.some((result) => result.ok)) return done('sent', null);
  const failure = results.find((result) => !result.ok);
  return done('failed', failure && !failure.ok ? failure.note : 'not_sent');
}

/** Bytes or text as unpadded URL-safe base64, as tokens are written. */
export function base64Url(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The key inside a PEM block, as bytes. */
export function pemToDer(pem: string): Uint8Array {
  const base64 = pem
    .replace(/-----BEGIN [^-]+-----/, '')
    .replace(/-----END [^-]+-----/, '')
    .replace(/\s+/g, '');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
