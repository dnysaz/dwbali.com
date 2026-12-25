const CACHE = 'dwbali-static-v5';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.add(OFFLINE_URL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Saat login OAuth selesai di browser/in-app, coba arahkan window PWA yang sudah ada.
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'AUTH_REDIRECT' || typeof data.target !== 'string') return;
  let target = data.target;
  try {
    const u = new URL(target, self.location.origin);
    if (u.origin !== self.location.origin) return;
    target = u.href;
  } catch (e) {
    return;
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        // Fokuskan window PWA/app yang ada dan arahkan ke target login.
        if ('focus' in client) {
          try { client.postMessage({ type: 'AUTH_REDIRECT', target }); } catch (e) {}
          return client.focus().then(() => {
            try { client.navigate(target); } catch (e) {}
          }).catch(() => {});
        }
      }
    })
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/dashboard')
  ) {
    // Khusus callback OAuth: JANGAN biarkan browser menanganinya di luar konteks SW.
    // Balas 200 + JS redirect ke lokasi callback yang sama agar navigasi tetap
    // di dalam window PWA (menghindari Chrome Custom Tab / browser luar "lepas").
    if (url.pathname === '/api/auth/google/callback') {
      event.respondWith(
        (async () => {
          try {
            const res = await fetch(request);
            // Kalau server sudah balas HTML bridge (200), teruskan apa adanya.
            const ct = res.headers.get('content-type') || '';
            if (res.type !== 'opaqueredirect' && (res.status !== 302 || ct.includes('text/html'))) {
              return res;
            }
            // Fallback bila masih dapat redirect opaque.
            const location = res.headers.get('Location') || url.href;
            return new Response(
              '<!doctype html><meta charset="utf-8"><script>location.replace(' + JSON.stringify(location) + ')</script>',
              { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
            );
          } catch (e) {
            return fetch(request);
          }
        })()
      );
    }
    return;
  }

  const isStatic =
    url.pathname.startsWith('/_astro/') ||
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/icons/') ||
    /\.(?:png|jpe?g|webp|svg|ico|css|js|woff2?)$/i.test(url.pathname);

  if (request.mode === 'navigate') {
    // Halaman HTML selalu network-first agar Info DW tidak basi;
    // jika offline, tampilkan fallback yang sudah di-precache.
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match(OFFLINE_URL)) || Response.error();
      })
    );
    return;
  }

  if (isStatic) {
    // Stale-while-revalidate: pakai cache dulu, lalu perbarui di latar belakang.
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const network = fetch(request)
            .then((response) => {
              if (response.ok) cache.put(request, response.clone());
              return response;
            })
            .catch(() => cached || caches.match(OFFLINE_URL));
          return cached || network;
        })
      )
    );
  }
});
