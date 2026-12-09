// Settlevo Progressive Web App Service Worker
const CACHE_NAME = 'settlevo-cache-v10';
const PAGE_CACHE = 'settlevo-pages-v10';
const DATA_CACHE = 'settlevo-data-v10';
const ACTIVE_CACHES = new Set([CACHE_NAME, PAGE_CACHE, DATA_CACHE]);

const PRECACHE_ASSETS = [
  '/offline.html',
  '/login',
  '/manifest.json',
  '/favicon.ico?v=8',
  '/settlevo-icon.svg?v=8',
  '/settlevo-logo.svg?v=8',
  '/icons/icon-192.png?v=8',
  '/icons/icon-512.png?v=8',
  '/icons/icon-maskable-512.png?v=8',
  '/icons/apple-touch-icon.png?v=8',
  '/icons/splash-portrait.png?v=8',
];

const WORKSPACE_PREFIXES = [
  '/dashboard',
  '/leads',
  '/quotes',
  '/jobs',
  '/invoices',
  '/reports',
  '/settings',
];

const SAFE_READ_API_PREFIXES = [
  '/api/live/status',
  '/api/notifications',
  '/api/leads',
  '/api/quotes',
  '/api/invoices',
  '/api/jobs',
  '/api/banks/nigeria',
];

function isWorkspacePagePath(pathname) {
  return WORKSPACE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );
}

function isSafeReadApiPath(pathname) {
  return SAFE_READ_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.allSettled(
          PRECACHE_ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })))
        );
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames.map((name) => {
            if (!ACTIVE_CACHES.has(name)) {
              return caches.delete(name);
            }
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SETTLEVO_CLEAR_PRIVATE_CACHE') {
    event.waitUntil(
      Promise.all([caches.delete(PAGE_CACHE), caches.delete(DATA_CACHE)])
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  const isLocalDev =
    self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1';

  // Skip caching on non-GET mutations or sensitive auth/webhook/admin APIs
  if (request.method !== 'GET') {
    return;
  }

  // Safe workspace GET APIs -> Network-first with offline cache fallback
  if (url.pathname.startsWith('/api/')) {
    if (isSafeReadApiPath(url.pathname)) {
      event.respondWith(
        fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const clone = networkResponse.clone();
              caches.open(DATA_CACHE).then((cache) => cache.put(request, clone));
            }
            return networkResponse;
          })
          .catch(async () => {
            const cached = await caches.match(request);
            if (cached) return cached;
            return new Response(JSON.stringify({ offline: true, error: 'Offline' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            });
          })
      );
    }
    return;
  }

  if (url.pathname.startsWith('/_next/static/') && isLocalDev) {
    return;
  }

  // Manifest, favicons, and brand icons -> Network-first with cache fallback
  if (
    url.pathname === '/manifest.json' ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Immutable Next.js production bundles -> Cache-first with network fallback
  if (!isLocalDev && url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;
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

  // Next.js RSC client navigation payloads (? _rsc=) for workspace pages
  if (!isLocalDev && url.searchParams.has('_rsc') && isWorkspacePagePath(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Page navigations -> Network-first; cache workspace pages for offline continuity
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (
            !isLocalDev &&
            networkResponse &&
            networkResponse.status === 200 &&
            !networkResponse.redirected &&
            networkResponse.type !== 'opaqueredirect' &&
            isWorkspacePagePath(url.pathname)
          ) {
            const clone = networkResponse.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          if (url.pathname === '/login') {
            const cachedLogin = await caches.match('/login');
            if (cachedLogin) return cachedLogin;
          }
          return caches.match('/offline.html');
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
      icon: '/icons/icon-192.png?v=8',
      badge: '/icons/icon-192.png?v=8',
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
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
