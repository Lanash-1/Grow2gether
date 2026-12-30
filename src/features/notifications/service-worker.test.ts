import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

// The service worker is plain JavaScript served as it is (public/sw.js), so
// it is run here against a stand-in for the browser's worker scope.

type Shown = {
  title: string;
  options: { body: string; tag?: string; data: unknown; icon: string };
};
type Client = { url: string; focused: boolean; messages: unknown[] };

function worker(windows: string[] = [], scope = 'https://grow.example/') {
  const listeners = new Map<string, (event: unknown) => void>();
  const shown: Shown[] = [];
  const opened: string[] = [];
  const clients: Client[] = windows.map((url) => ({ url, focused: false, messages: [] }));

  const self = {
    location: { origin: new URL(scope).origin },
    addEventListener: (name: string, listener: (event: unknown) => void) =>
      listeners.set(name, listener),
    skipWaiting: () => {},
    registration: {
      scope,
      showNotification: async (title: string, options: Shown['options']) => {
        shown.push({ title, options });
      },
    },
    clients: {
      claim: async () => {},
      matchAll: async () =>
        clients.map((client) => ({
          url: client.url,
          focus: async () => {
            client.focused = true;
          },
          postMessage: (message: unknown) => client.messages.push(message),
        })),
      openWindow: async (url: string) => {
        opened.push(url);
      },
    },
  };
  runInNewContext(readFileSync(new URL('../../../public/sw.js', import.meta.url), 'utf8'), {
    self,
    URL,
  });

  /** Fires an event and waits for whatever the worker asked the browser to wait for. */
  async function fire(name: string, event: Record<string, unknown>) {
    const waits: Promise<unknown>[] = [];
    listeners.get(name)?.({ ...event, waitUntil: (work: Promise<unknown>) => waits.push(work) });
    await Promise.all(waits);
  }
  const push = (payload: unknown) =>
    fire('push', {
      data:
        payload === undefined
          ? null
          : {
              json: () => {
                if (typeof payload === 'string') throw new SyntaxError('not JSON');
                return payload;
              },
            },
    });
  const click = (data: unknown) => {
    let closed = false;
    return fire('notificationclick', {
      notification: {
        data,
        close: () => {
          closed = true;
        },
      },
    }).then(() => closed);
  };

  return { shown, opened, clients, push, click };
}

// Values made inside the worker's context have its own Object prototype.
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

test('a push is shown with its text, and remembers what to open', async () => {
  const sw = worker();
  const data = { notificationId: 'n1', type: 'nudge', circleId: 'c1', habitId: 'h1' };
  await sw.push({ title: 'Ben nudged you', body: '🏃 Run: Go go go', data });

  assert.equal(sw.shown.length, 1);
  assert.equal(sw.shown[0].title, 'Ben nudged you');
  assert.equal(sw.shown[0].options.body, '🏃 Run: Go go go');
  // Tagged by notification, so the same one sent twice shows once.
  assert.equal(sw.shown[0].options.tag, 'n1');
  assert.deepEqual(plain(sw.shown[0].options.data), data);
  assert.equal(sw.shown[0].options.icon, 'https://grow.example/icons/icon-192.png');
});

test('a push that cannot be read still shows something', async () => {
  // Browsers may withdraw the permission of a site whose pushes show nothing.
  for (const payload of [undefined, 'garbage', {}, { title: 7, body: null, data: 'x' }, null]) {
    const sw = worker();
    await sw.push(payload);
    assert.equal(sw.shown.length, 1);
    assert.equal(sw.shown[0].title, 'Grow2gether');
    assert.equal(sw.shown[0].options.body, '');
    assert.equal(sw.shown[0].options.tag, undefined);
  }
});

test('clicking a notification brings the open app forward and tells it where to go', async () => {
  const sw = worker(['https://other.example/', 'https://grow.example/circles']);
  const data = { type: 'chat', circleId: 'c1' };

  assert.equal(await sw.click(data), true);
  const [other, app] = sw.clients;
  assert.equal(other.focused, false);
  assert.equal(app.focused, true);
  assert.deepEqual(plain(app.messages), [{ type: 'grow2gether:open-notification', target: data }]);
  assert.deepEqual(sw.opened, []);
});

test('with the app closed, clicking a notification opens the inbox', async () => {
  const sw = worker(['https://other.example/']);
  assert.equal(await sw.click({ type: 'chat', circleId: 'c1' }), true);
  assert.deepEqual(sw.opened, ['https://grow.example/inbox']);
  assert.equal(sw.clients[0].focused, false);
});

test('served under a path of a site, the worker keeps to its own app', async () => {
  const scope = 'https://pages.example/grow/';
  // Another app on the same site is not this one.
  const sw = worker(['https://pages.example/other-app/', 'https://pages.example/grow/circles'], scope);

  await sw.push({ title: 'Hello', body: '', data: {} });
  assert.equal(sw.shown[0].options.icon, 'https://pages.example/grow/icons/icon-192.png');

  await sw.click({ type: 'chat', circleId: 'c1' });
  const [other, app] = sw.clients;
  assert.equal(other.focused, false);
  assert.equal(app.focused, true);

  const closed = worker(['https://pages.example/other-app/'], scope);
  await closed.click({ type: 'chat', circleId: 'c1' });
  assert.deepEqual(closed.opened, ['https://pages.example/grow/inbox']);
  assert.equal(closed.clients[0].focused, false);
});
