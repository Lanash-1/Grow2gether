// Sends the pushes waiting in the database's outbox.
//
// The database decides what is pushed and to which devices (`claim_pushes`);
// this function only delivers and reports back (`finish_pushes`). It takes no
// input, so calling it more often than needed is harmless.
//
// Android pushes go through Firebase Cloud Messaging and need the secret
// FCM_SERVICE_ACCOUNT: the JSON key of a Firebase service account. Browser
// pushes use Web Push and need VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and
// VAPID_SUBJECT (`node scripts/setup-web-push.mjs` makes and stores them). A
// push for which no credentials are set is recorded as skipped and stays in
// the inbox only.

import { createClient } from 'npm:@supabase/supabase-js@2';

import {
  androidMessage,
  base64Url,
  pemToDer,
  reachable,
  readFcmResponse,
  summarize,
  type ClaimedPush,
  type PushOutcome,
  type PushToken,
  type SendResult,
  type Supported,
} from './fcm.ts';
import {
  browserKeys,
  browserMessage,
  encryptForBrowser,
  isPushService,
  readVapidKeys,
  readWebPushResponse,
  vapidAuthorization,
  type VapidKeys,
} from './webpush.ts';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };

function serviceAccount(): ServiceAccount | null {
  const raw = Deno.env.get('FCM_SERVICE_ACCOUNT');
  if (!raw) return null;
  try {
    const account = JSON.parse(raw);
    return account.project_id && account.client_email && account.private_key ? account : null;
  } catch {
    return null;
  }
}

/** The key this function reaches the database with, as the service role. */
function adminKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    const named = JSON.parse(keys) as Record<string, string>;
    if (named.default) return named.default;
  }
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  throw new Error('No key to reach the database with.');
}

let cachedToken: { value: string; expiresAt: number } | null = null;

/** A short-lived Google access token for the service account, reused until it nears expiry. */
async function accessToken(account: ServiceAccount): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;

  const now = Math.floor(Date.now() / 1000);
  const unsigned = [
    base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })),
    base64Url(
      JSON.stringify({
        iss: account.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      }),
    ),
  ].join('.');
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(account.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsigned),
  );

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${base64Url(new Uint8Array(signature))}`,
    }),
  });
  if (!response.ok) throw new Error(`Google refused the service account (${response.status}).`);
  const granted = await response.json();
  cachedToken = { value: granted.access_token, expiresAt: Date.now() + granted.expires_in * 1000 };
  return cachedToken.value;
}

async function sendToAndroid(
  account: ServiceAccount,
  push: ClaimedPush,
  token: string,
): Promise<SendResult> {
  try {
    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${await accessToken(account)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(androidMessage(push, token)),
      },
    );
    return readFcmResponse(response.status, await response.json().catch(() => null));
  } catch {
    return { ok: false, dead: false, note: 'push_service_unreachable' };
  }
}

async function sendToBrowser(
  vapid: VapidKeys,
  push: ClaimedPush,
  device: PushToken,
): Promise<SendResult> {
  // A subscription that cannot be used will never work; drop it.
  if (!isPushService(device.token)) {
    return { ok: false, dead: true, note: 'webpush_unknown_service' };
  }
  const keys = browserKeys(device.web_keys);
  if (!keys) return { ok: false, dead: true, note: 'webpush_bad_keys' };
  try {
    const response = await fetch(device.token, {
      method: 'POST',
      headers: {
        Authorization: await vapidAuthorization(device.token, vapid),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        // How long the push service keeps trying a browser that is offline.
        TTL: '3600',
        Urgency: 'high',
      },
      body: await encryptForBrowser(browserMessage(push), keys),
      // The address was checked above; do not let it lead anywhere else.
      redirect: 'error',
    });
    return readWebPushResponse(response.status);
  } catch {
    return { ok: false, dead: false, note: 'push_service_unreachable' };
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async () => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, adminKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const account = serviceAccount();
  const vapid = readVapidKeys(
    Deno.env.get('VAPID_SUBJECT'),
    Deno.env.get('VAPID_PUBLIC_KEY'),
    Deno.env.get('VAPID_PRIVATE_KEY'),
  );
  const configured: Supported[] = [];
  if (account) configured.push('android');
  if (vapid) configured.push('web');
  const tally = { sent: 0, failed: 0, skipped: 0 };
  // Leave well before the caller stops waiting; whatever is left is picked up
  // by the next run.
  const stopAt = Date.now() + 15_000;

  while (Date.now() < stopAt) {
    const claim = await db.rpc('claim_pushes', { p_limit: 50 });
    if (claim.error) return json({ error: claim.error.message, ...tally }, 500);
    const pushes = (claim.data ?? []) as ClaimedPush[];
    if (pushes.length === 0) break;

    const outcomes: PushOutcome[] = [];
    const deadTokenIds: string[] = [];
    await Promise.all(
      pushes.map(async (push) => {
        const devices = reachable(push, configured);
        const results = await Promise.all(
          devices.map((device) =>
            device.platform === 'web'
              ? sendToBrowser(vapid!, push, device)
              : sendToAndroid(account!, push, device.token),
          ),
        );
        results.forEach((result, index) => {
          if (!result.ok && result.dead) deadTokenIds.push(devices[index].id);
        });
        const outcome = summarize(push, results, configured);
        outcomes.push(outcome);
        tally[outcome.state] += 1;
      }),
    );

    const finish = await db.rpc('finish_pushes', {
      p_results: outcomes,
      p_dead_token_ids: deadTokenIds,
    });
    if (finish.error) return json({ error: finish.error.message, ...tally }, 500);
  }

  return json(tally);
});
