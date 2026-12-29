// AarogyaMitra Safe Static-Only Service Worker (v1)
// NEVER caches /api/*, WebSockets, patient data, prescriptions, recordings, or Gemini responses.
const CACHE_NAME = 'mitra-static-v2';
const PRECACHE = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/lakshmi.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // NEVER intercept APIs, WebSockets, audio clips, or live prototype endpoints
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/audio/') || url.pathname.startsWith('/samples/')) {
    return;
  }

  // Navigation requests: Network first, fall back to offline emergency page only when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // Cache-first strictly for immutable icons & illustration
  if (url.pathname.startsWith('/icons/') || url.pathname === '/lakshmi.png' || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  // Network-first for JS/CSS/HTML so updates never serve stale application code
  if (/\.(js|css|html)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() => caches.match(req))
    );
  }
});

// Standards-based background Web Push notification handler (audible by default, NO silent: true)
self.addEventListener('push', (event) => {
  let data = { title: 'AarogyaMitra', body: 'You have a healthcare reminder.', url: '/#patient', tag: 'mitra-alert' };
  try {
    if (event.data) data = { ...data, ...event.data.json() };
  } catch {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag,
      renotify: false,
      vibrate: [200, 100, 200],
      data: { url: data.url || '/#patient' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/#patient';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.includes(self.location.origin) && 'focus' in c) {
          c.navigate?.(targetUrl);
          return c.focus();
        }
      }
      return clients.openWindow?.(targetUrl);
    })
  );
});
