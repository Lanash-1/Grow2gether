// Grow2gether's service worker. It exists for one job: showing the pushes the
// dispatcher sends to this browser, and opening the app when one is clicked.
// It caches nothing, so it can never serve a stale app.

self.addEventListener('install', () => {
  // Take over from an older worker straight away.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let message = {};
  try {
    const sent = event.data ? event.data.json() : null;
    if (sent && typeof sent === 'object') message = sent;
  } catch {
    // Not ours, or damaged; fall through to a plain notification, because a
    // push that shows nothing can cost the page its permission.
  }
  const data = message.data && typeof message.data === 'object' ? message.data : {};
  const title = typeof message.title === 'string' && message.title ? message.title : 'Grow2gether';

  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof message.body === 'string' ? message.body : '',
      icon: '/icons/icon-192.png',
      // One notification per item, so a resend replaces rather than repeats.
      tag: typeof data.notificationId === 'string' ? data.notificationId : undefined,
      data,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        // The app is open: bring it forward and let it go to the right screen.
        await open.focus();
        open.postMessage({
          type: 'grow2gether:open-notification',
          target: event.notification.data,
        });
        return;
      }
      // Otherwise start at the inbox, where the notification is listed.
      await self.clients.openWindow('/inbox');
    })(),
  );
});
