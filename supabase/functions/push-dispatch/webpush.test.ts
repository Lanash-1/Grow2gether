import assert from 'node:assert/strict';
import { test } from 'node:test';

import { base64Url, type ClaimedPush } from './fcm.ts';
import {
  browserKeys,
  browserMessage,
  encryptForBrowser,
  fromBase64Url,
  isPushService,
  readVapidKeys,
  readWebPushResponse,
  vapidAuthorization,
  type Bytes,
} from './webpush.ts';

const push: ClaimedPush = {
  notification_id: 'n1',
  type: 'nudge',
  title: 'Ben nudged you',
  body: '🏃 Run: Go go go',
  circle_id: 'c1',
  habit_id: 'h1',
  event_id: null,
  nudge_id: 'g1',
  tokens: [],
};

const ecdh = { name: 'ECDH', namedCurve: 'P-256' };

/** A P-256 key pair from its public point and private scalar, both URL-safe base64. */
async function keyPair(publicKey: string, privateKey: string): Promise<CryptoKeyPair> {
  const point = fromBase64Url(publicKey);
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: base64Url(point.slice(1, 33)),
    y: base64Url(point.slice(33, 65)),
  };
  return {
    publicKey: await crypto.subtle.importKey('jwk', jwk, ecdh, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: privateKey }, ecdh, true, [
      'deriveBits',
    ]),
  };
}

// The worked example of RFC 8291, section 5 and appendix A.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  senderPublic:
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  senderPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  receiverPublic:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  receiverPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  header:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  ciphertext:
    '8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ',
};

/** Opens a message the way a browser does, with the receiver's private key. */
async function decrypt(body: Bytes, receiver: CryptoKeyPair, auth: Bytes): Promise<Bytes> {
  const hkdf = async (salt: Bytes, secret: Bytes, info: Bytes, length: number) => {
    const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt, info },
      key,
      length * 8,
    );
    return new Uint8Array(bits);
  };
  const text = (value: string): Bytes => Uint8Array.from(new TextEncoder().encode(value));
  const salt = body.slice(0, 16);
  const senderPublic = body.slice(21, 21 + body[20]);
  const receiverPublic = new Uint8Array(await crypto.subtle.exportKey('raw', receiver.publicKey));
  const sender = await crypto.subtle.importKey('raw', senderPublic, ecdh, false, []);
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: sender }, receiver.privateKey, 256),
  );
  const info = new Uint8Array([...text('WebPush: info\0'), ...receiverPublic, ...senderPublic]);
  const material = await hkdf(auth, shared, info, 32);
  const contentKey = await hkdf(salt, material, text('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, material, text('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['decrypt']);
  const opened = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(21 + body[20])),
  );
  assert.equal(opened[opened.length - 1], 2, 'the last record ends with its delimiter');
  return opened.slice(0, -1);
}

test('encryption reproduces the worked example of RFC 8291', async () => {
  const body = await encryptForBrowser(
    new Uint8Array(new TextEncoder().encode(RFC.plaintext)),
    { p256dh: fromBase64Url(RFC.receiverPublic), auth: fromBase64Url(RFC.auth) },
    {
      salt: fromBase64Url(RFC.salt),
      sender: await keyPair(RFC.senderPublic, RFC.senderPrivate),
    },
  );
  assert.equal(base64Url(body.slice(0, 86)), RFC.header);
  assert.equal(base64Url(body.slice(86)), RFC.ciphertext);
});

test('a message with fresh keys opens with the browser’s key, and differs each time', async () => {
  const receiver = await crypto.subtle.generateKey(ecdh, true, ['deriveBits']);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const keys = {
    p256dh: new Uint8Array(await crypto.subtle.exportKey('raw', receiver.publicKey)),
    auth,
  };
  const message = browserMessage(push);

  const first = await encryptForBrowser(message, keys);
  const second = await encryptForBrowser(message, keys);
  assert.notDeepEqual(first, second);
  assert.deepEqual(await decrypt(first, receiver, auth), message);
  assert.deepEqual(await decrypt(second, receiver, auth), message);

  // Another browser's secret does not open it.
  await assert.rejects(decrypt(first, receiver, crypto.getRandomValues(new Uint8Array(16))));
});

test('the message carries the text and what to open', () => {
  assert.deepEqual(JSON.parse(new TextDecoder().decode(browserMessage(push))), {
    title: 'Ben nudged you',
    body: '🏃 Run: Go go go',
    data: {
      notificationId: 'n1',
      type: 'nudge',
      circleId: 'c1',
      habitId: 'h1',
      eventId: null,
      nudgeId: 'g1',
    },
  });
});

test('long text is cut so the message always fits in one push', async () => {
  const long = { ...push, title: 'T'.repeat(500), body: '📚'.repeat(2000) };
  const message = browserMessage(long);
  const shown = JSON.parse(new TextDecoder().decode(message));
  assert.equal(shown.title.length, 120);
  assert.ok(shown.title.endsWith('…'));
  assert.ok(message.length < 3000);

  await assert.rejects(
    encryptForBrowser(new Uint8Array(4096), {
      p256dh: fromBase64Url(RFC.receiverPublic),
      auth: fromBase64Url(RFC.auth),
    }),
    /too long/,
  );
});

test('the VAPID header is a token for that push service, signed by the project’s key', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ]);
  const point = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const publicKey = base64Url(point);
  const { d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const keys = { subject: 'https://grow.example', publicKey, privateKey: d! };

  const now = Date.UTC(2026, 11, 30, 12);
  const header = await vapidAuthorization(
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    keys,
    now,
  );
  const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header);
  assert.ok(match, header);
  const [, head, claims, signature, key] = match;
  assert.equal(key, publicKey);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(fromBase64Url(head))), {
    typ: 'JWT',
    alg: 'ES256',
  });
  assert.deepEqual(JSON.parse(new TextDecoder().decode(fromBase64Url(claims))), {
    aud: 'https://updates.push.services.mozilla.com',
    exp: now / 1000 + 12 * 60 * 60,
    sub: 'https://grow.example',
  });
  assert.ok(
    await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      fromBase64Url(signature),
      new TextEncoder().encode(`${head}.${claims}`),
    ),
  );
});

test('only real browser push services are sent to', () => {
  assert.ok(isPushService('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(isPushService('https://updates.push.services.mozilla.com/wpush/v2/abc'));
  assert.ok(isPushService('https://web.push.apple.com/abc'));
  assert.ok(isPushService('https://wns2-by3p.notify.windows.com/w/?token=abc'));

  assert.equal(isPushService('http://fcm.googleapis.com/fcm/send/abc'), false);
  assert.equal(isPushService('https://fcm.googleapis.com.evil.example/x'), false);
  assert.equal(isPushService('https://evil.example/fcm.googleapis.com'), false);
  assert.equal(isPushService('https://notify.windows.com.evil.example/x'), false);
  assert.equal(isPushService('https://user@fcm.googleapis.com/x'), false);
  assert.equal(isPushService('https://fcm.googleapis.com:8443/x'), false);
  assert.equal(isPushService('https://localhost/x'), false);
  assert.equal(isPushService('https://169.254.169.254/latest'), false);
  assert.equal(isPushService('not a url'), false);
});

test('a browser’s stored keys are checked before use', () => {
  const good = { p256dh: RFC.receiverPublic, auth: RFC.auth };
  assert.equal(browserKeys(good)?.p256dh.length, 65);
  assert.equal(browserKeys(good)?.auth.length, 16);
  assert.equal(browserKeys(null), null);
  assert.equal(browserKeys({}), null);
  assert.equal(browserKeys({ p256dh: RFC.receiverPublic }), null);
  assert.equal(browserKeys({ p256dh: 'AAAA', auth: RFC.auth }), null);
  assert.equal(browserKeys({ p256dh: RFC.receiverPublic, auth: 'AAAA' }), null);
  assert.equal(browserKeys({ p256dh: '***', auth: RFC.auth }), null);
});

test('VAPID keys count only when all three are set and well formed', () => {
  const subject = 'mailto:push@grow.example';
  assert.deepEqual(readVapidKeys(subject, RFC.senderPublic, RFC.senderPrivate), {
    subject,
    publicKey: RFC.senderPublic,
    privateKey: RFC.senderPrivate,
  });
  assert.equal(readVapidKeys(undefined, RFC.senderPublic, RFC.senderPrivate), null);
  assert.equal(readVapidKeys(subject, undefined, RFC.senderPrivate), null);
  assert.equal(readVapidKeys(subject, RFC.senderPublic, undefined), null);
  assert.equal(readVapidKeys('someone', RFC.senderPublic, RFC.senderPrivate), null);
  assert.equal(readVapidKeys(subject, RFC.senderPrivate, RFC.senderPrivate), null);
  assert.equal(readVapidKeys(subject, RFC.senderPublic, RFC.senderPublic), null);
});

test('responses are read as delivered, browser gone, or failed', () => {
  assert.deepEqual(readWebPushResponse(201), { ok: true });
  assert.deepEqual(readWebPushResponse(410), { ok: false, dead: true, note: 'webpush_410' });
  assert.deepEqual(readWebPushResponse(404), { ok: false, dead: true, note: 'webpush_404' });
  assert.deepEqual(readWebPushResponse(429), { ok: false, dead: false, note: 'webpush_429' });
  assert.deepEqual(readWebPushResponse(403), { ok: false, dead: false, note: 'webpush_403' });
});
