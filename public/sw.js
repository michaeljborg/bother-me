// Take over right away when a new version is deployed, instead of waiting for the app to fully close.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Tell the server something happened on this phone. Never let a failed ping stop the notification.
function ping(event, d) {
  return fetch('/api/seen', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event, id: d.id, to: d.to }),
  }).catch(() => {});
}

self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'Bother!', {
      body: d.body || 'Someone wants your attention.',
      icon: '/icon.png',
      data: { id: d.id, to: d.to, url: d.url },
    }),
    ping('arrived', d),
  ]));
});

// Tapping opens this phone's own page: the button page on hers, the "Alex" app on yours.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil(Promise.all([clients.openWindow(d.url || '/'), ping('tapped', d)]));
});
