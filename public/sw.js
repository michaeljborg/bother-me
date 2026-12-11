// Take over right away when a new version is deployed, instead of waiting for the app to fully close.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Tell the server something happened on this phone. Never let a failed ping stop the notification.
function ping(event, id) {
  return fetch('/api/seen', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event, id }),
  }).catch(() => {});
}

self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'Bother!', {
      body: d.body || 'Someone wants your attention.',
      icon: '/icon.png',
      data: { id: d.id },
    }),
    ping('arrived', d.id),
  ]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  e.waitUntil(Promise.all([clients.openWindow('/'), ping('tapped', id)]));
});
