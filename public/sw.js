// ---- The app's files, kept on the phone so it opens without waiting on the network. ----
// The page, styles, code and icon are served from this copy. Each time the app opens, a fresh copy of all
// of them is downloaded in the background and replaces the old one only if every file arrived, so the
// files on the phone always come from the same version. A new deploy shows up on the next open.
// /api/... and the Home Screen manifests are never cached: they always come from the server.
const SHELL_CACHE = 'shell';
const SHELL = ['/', '/app.js', '/app.css', '/icon.png'];
const FONT_CACHE = 'fonts';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const PICTURE_CACHE = 'picture';

async function refreshShell() {
  try {
    const fresh = await Promise.all(SHELL.map(async (url) => {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok || r.redirected) throw new Error(url); // Safari won't open a page served from a redirect
      return [url, r];
    }));
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(fresh.map(([url, r]) => cache.put(url, r)));
  } catch {} // offline or a failed download: keep the copy we have
}

self.addEventListener('install', (e) => {
  e.waitUntil(refreshShell());
  self.skipWaiting(); // take over right away instead of waiting for the app to fully close
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Fonts: once downloaded, keep them.
  if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(FONT_CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) cache.put(req, r.clone());
      return r;
    }));
    return;
  }
  // The picture, from Blob. Its address changes with every upload (?v=...), so a stored copy is never out of
  // date: keep the one in use, and drop the old one when a new picture arrives. The page asks for it with
  // crossorigin, so a failed download can be told apart and is never kept.
  if (url.hostname.endsWith('.blob.vercel-storage.com') && url.pathname === '/portrait') {
    e.respondWith(caches.open(PICTURE_CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) {
        for (const old of await cache.keys()) await cache.delete(old);
        await cache.put(req, r.clone());
      }
      return r;
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  // Opening the app (any /?role=... or /#code=... address is the same page), or one of its files.
  const key = req.mode === 'navigate' && url.pathname === '/' ? '/' : SHELL.includes(url.pathname) && !url.search ? url.pathname : null;
  if (!key) return;
  e.respondWith((async () => {
    const hit = await caches.match(key, { cacheName: SHELL_CACHE });
    return hit || fetch(req);
  })());
  // Each open fetches the next version in the background.
  if (key === '/') e.waitUntil(refreshShell());
});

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

// Tapping opens the app.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil(Promise.all([clients.openWindow(d.url || '/'), ping('tapped', d)]));
});
