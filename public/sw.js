// مواسم service worker: offline shell + web push
const CACHE = 'mawasem-shell-v3';
// Only public, user-independent files. Signed-in pages are never cached, so
// nothing private stays on a shared device after sign-out.
const SHELL = ['/offline.html', '/site.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon-180.png', '/logo/svg/mawasem-logo-stacked-paper.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

// Drops older caches, including v2 which held signed-in pages.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Pages: network only, offline page when there is no connection.
// Shell files: cache first. Everything else goes straight to the network.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }
  if (SHELL.includes(url.pathname)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
  }
});

// Push payload: { title, body, url, tag }
// Keep body generic: it shows on the lock screen.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(
    self.registration.showNotification(d.title || 'مواسم', {
      body: d.body || '',
      icon: '/icons/notification-icon-192.png',
      badge: '/icons/notification-badge-96.png',
      tag: d.tag || 'mawasem',
      lang: 'ar',
      dir: 'rtl',
      data: { url: d.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) { c.navigate(target); return c.focus(); }
      }
      return self.clients.openWindow(target);
    })
  );
});

// If the browser rotates the subscription, tell the page so it can re-register.
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil(
    self.clients.matchAll({ includeUncontrolled: true }).then((list) =>
      list.forEach((c) => c.postMessage({ type: 'resubscribe' }))
    )
  );
});
