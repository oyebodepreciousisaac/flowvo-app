// Settlevo Progressive Web App Service Worker
const CACHE_NAME = 'settlevo-cache-v4';
const PRECACHE_ASSETS = [
  '/offline.html',
  '/manifest.json',
  '/favicon.ico',
  '/settlevo-icon.svg',
  '/settlevo-logo.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Use allSettled so one failed asset does not block SW activation
      await Promise.allSettled(
        PRECACHE_ASSETS.map((url) => cache.add(url))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip cross-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never cache API routes, non-GET mutations, or dev/Next runtime bundles on localhost
  const isLocalDev =
    self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1';
  if (url.pathname.startsWith('/api/') || request.method !== 'GET') {
    return;
  }

  // Skip _next/static caching on localhost so HMR/rebuilds never serve stale JS chunks
  if (url.pathname.startsWith('/_next/static/') && isLocalDev) {
    return;
  }

  // Public images/icons & immutable production _next/static chunks
  // Icons & favicons revalidate in background so brand icon updates always reflect immediately
  if (
    url.pathname.startsWith('/icons/') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cachedResponse = await cache.match(request);
        const networkPromise = fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cachedResponse);
        return cachedResponse || networkPromise;
      })
    );
    return;
  }

  if (!isLocalDev && url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // Navigation / Page Requests -> Network-first with offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          return networkResponse;
        })
        .catch(() => {
          return caches.match(request).then((cachedResponse) => {
            return cachedResponse || caches.match('/offline.html');
          });
        })
    );
    return;
  }
});

// Background Web Push notifications (works even when app is closed)
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data = {
    title: 'Settlevo Update',
    body: 'You have a new customer update in Settlevo.',
    url: '/dashboard',
    tag: 'settlevo-alert',
  };

  try {
    const parsed = event.data.json();
    data = {
      title: parsed.title || data.title,
      body: parsed.body || data.body,
      url: parsed.url || data.url,
      tag: parsed.tag || data.tag,
    };
  } catch {
    const txt = event.data.text();
    if (txt) data.body = txt;
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag,
      renotify: true,
      data: { url: data.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/dashboard';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
