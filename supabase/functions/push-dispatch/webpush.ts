// Web Push for browsers, without a library: the message is encrypted for the
// browser (RFC 8291, aes128gcm) and the request is signed with the project's
// VAPID key (RFC 8292). Nothing here touches the network, so it can be
// tested; the dispatcher does the sending.

import { base64Url, type ClaimedPush, type SendResult } from './fcm.ts';

/** The project's VAPID identity, each key as unpadded URL-safe base64. */
export type VapidKeys = {
  /** A `mailto:` or `https:` address the push service can reach the operator at. */
  subject: string;
  /** The uncompressed P-256 point, 65 bytes. Browsers subscribe with it. */
  publicKey: string;
  /** The private scalar, 32 bytes. */
  privateKey: string;
};

/** What a browser hands over when it subscribes, as stored with its token. */
export type BrowserKeys = { p256dh: Bytes; auth: Bytes };

/** Push services browsers use. A subscription pointing anywhere else is not sent to. */
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
  '.push.apple.com',
  '.notify.windows.com',
  '.push.services.mozilla.com',
];

/** Text limits that keep a message far inside the 4096 bytes a push may carry. */
const TITLE_LIMIT = 120;
const BODY_LIMIT = 400;
/** The one record a message is sent as; the size named in its header. */
const RECORD_SIZE = 4096;

/** Bytes in a buffer of their own, which is what Web Crypto takes. */
export type Bytes = Uint8Array<ArrayBuffer>;

const encode = (text: string): Bytes => new Uint8Array(new TextEncoder().encode(text));

export function fromBase64Url(text: string): Bytes {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * Whether `endpoint` is a browser push service. The endpoint comes from the
 * person's browser, so without this check anyone could have the dispatcher
 * post to an address of their choosing.
 */
export function isPushService(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  if (url.port && url.port !== '443') return false;
  return PUSH_HOSTS.some((host) =>
    host.startsWith('.') ? url.hostname.endsWith(host) : url.hostname === host,
  );
}

/** The keys stored with a browser's token, or null if they are not usable. */
export function browserKeys(stored: unknown): BrowserKeys | null {
  const keys = stored as { p256dh?: unknown; auth?: unknown } | null;
  if (typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') return null;
  try {
    const p256dh = fromBase64Url(keys.p256dh);
    const auth = fromBase64Url(keys.auth);
    // An uncompressed P-256 point and a 16-byte secret.
    return p256dh.length === 65 && p256dh[0] === 4 && auth.length === 16 ? { p256dh, auth } : null;
  } catch {
    return null;
  }
}

const clip = (text: string, limit: number) =>
  text.length > limit ? `${text.slice(0, limit - 1)}…` : text;

/**
 * What the service worker receives: the text to show, and what the app needs
 * to open the right screen when the notification is clicked.
 */
export function browserMessage(push: ClaimedPush): Bytes {
  return encode(
    JSON.stringify({
      title: clip(push.title, TITLE_LIMIT),
      body: clip(push.body, BODY_LIMIT),
      data: {
        notificationId: push.notification_id,
        type: push.type,
        circleId: push.circle_id,
        habitId: push.habit_id,
        eventId: push.event_id,
        nudgeId: push.nudge_id,
      },
    }),
  );
}

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/** The values that are random for each message. Given only by tests. */
export type Fixed = { salt: Bytes; sender: CryptoKeyPair };

/**
 * Encrypts `message` so that only the browser holding `keys` can read it.
 * Returns the request body: a header naming the salt and the sender's
 * one-time public key, then the sealed message.
 */
export async function encryptForBrowser(
  message: Bytes,
  keys: BrowserKeys,
  fixed?: Fixed,
): Promise<Bytes> {
  // One record, with a byte for the padding delimiter and 16 for the seal.
  if (message.length > RECORD_SIZE - 86 - 17) throw new Error('The message is too long to push.');

  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const sender = fixed?.sender ?? (await crypto.subtle.generateKey(curve, true, ['deriveBits']));
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', sender.publicKey));

  const receiver = await crypto.subtle.importKey('raw', keys.p256dh, curve, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: receiver }, sender.privateKey, 256),
  );
  // The browser's secret is mixed in, so the push service cannot read the message.
  const material = await hkdf(
    keys.auth,
    shared,
    concat(encode('WebPush: info\0'), keys.p256dh, senderPublic),
    32,
  );
  const contentKey = await hkdf(salt, material, encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, material, encode('Content-Encoding: nonce\0'), 12);

  const key = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce },
      key,
      // 0x02 marks the last record; nothing is added as padding.
      concat(message, new Uint8Array([2])),
    ),
  );

  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = senderPublic.length;
  return concat(header, senderPublic, sealed);
}

/**
 * The `Authorization` header that tells a push service which project is
 * sending: a token signed with the VAPID key, good for twelve hours and only
 * for that service.
 */
export async function vapidAuthorization(
  endpoint: string,
  keys: VapidKeys,
  now = Date.now(),
): Promise<string> {
  const point = fromBase64Url(keys.publicKey);
  const key = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: base64Url(point.slice(1, 33)),
      y: base64Url(point.slice(33, 65)),
      d: keys.privateKey,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const unsigned = [
    base64Url(JSON.stringify({ typ: 'JWT', alg: 'ES256' })),
    base64Url(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(now / 1000) + 12 * 60 * 60,
        sub: keys.subject,
      }),
    ),
  ].join('.');
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    encode(unsigned),
  );
  return `vapid t=${unsigned}.${base64Url(new Uint8Array(signature))}, k=${keys.publicKey}`;
}

/** The VAPID keys if all three are set and well formed, else null. */
export function readVapidKeys(
  subject: string | undefined,
  publicKey: string | undefined,
  privateKey: string | undefined,
): VapidKeys | null {
  if (!subject || !publicKey || !privateKey) return null;
  if (!/^(mailto:|https:\/\/)/.test(subject)) return null;
  try {
    const point = fromBase64Url(publicKey.trim());
    if (point.length !== 65 || point[0] !== 4) return null;
    if (fromBase64Url(privateKey.trim()).length !== 32) return null;
  } catch {
    return null;
  }
  return { subject, publicKey: publicKey.trim(), privateKey: privateKey.trim() };
}

/** What a push service's answer means. */
export function readWebPushResponse(status: number): SendResult {
  if (status >= 200 && status < 300) return { ok: true };
  // The browser unsubscribed, or the subscription expired.
  const dead = status === 404 || status === 410;
  return { ok: false, dead, note: `webpush_${status}` };
}
