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

// ---- Leaderboard: save the other person's running total, which rides along in each bother. ----
// Stored in IndexedDB (a service worker can't use localStorage); app.js reads it for the leaderboard.
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('bother', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function savePartnerCount(count) {
  if (!Number.isInteger(count)) return; // older pages don't send a count
  const db = await idb();
  const prev = await new Promise((res, rej) => {
    const q = db.transaction('kv').objectStore('kv').get('partner');
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
  const now = Date.now();
  // Mashing can deliver totals slightly out of order, so ignore a lower one that arrives right after a higher one.
  // After a minute, accept any total, so a reinstall that resets their count to 0 still shows correctly.
  if (prev && count <= prev.count && now - prev.at < 60000) return;
  await new Promise((res, rej) => {
    const t = db.transaction('kv', 'readwrite');
    t.objectStore('kv').put({ count, at: now }, 'partner');
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
  // Tell any open page, so a leaderboard on screen updates right away.
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const p of pages) p.postMessage({ type: 'count' });
}

self.addEventListener('push', (e) => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(Promise.all([
    savePartnerCount(d.count).catch(() => {}),
    self.registration.showNotification(d.title || 'Bother!', {
      body: d.body || 'Someone wants your attention.',
      icon: '/icon.png',
      data: { id: d.id, to: d.to, url: d.url },
    }),
    ping('arrived', d),
  ]));
});

// Tapping opens this phone's own page: the main page on the partner's phone, the setup.html app on the owner's.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil(Promise.all([clients.openWindow(d.url || '/'), ping('tapped', d)]));
});
