const CACHE_NAME = 'rashet-admin-v2';

// نخزّن بس الملفات المحلية — Firebase بيشتغل هو لوحده
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => {
      // في وضع APK (standalone)، مبنعملش claim عشان ميتعملش reload تلقائي
      const isStandalone = self.matchMedia?.('(display-mode: standalone)')?.matches
        || self.navigator?.standalone === true;

      if (!isStandalone) {
        return self.clients.claim();
      }
      // في وضع APK، بس بنفعّل الكاش من غير ما نعيد تحميل الصفحة
      return self.clients.matchAll().then(clients => {
        clients.forEach(client => client.postMessage({ type: 'SW_ACTIVATED' }));
      });
    })
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  if (e.request.method !== 'GET') return;

  // الملفات المحلية: كاش أولاً ثم نت
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(e.request).then(cached => cached || fetch(e.request))
    );
    return;
  }

  // الخطوط من Google Fonts: كاش مع fallback
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.match(e.request).then(cached => {
        if (cached) return cached;
        return fetch(e.request).then(r => {
          if (!r || r.status !== 200) return r;
          const clone = r.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
          return r;
        }).catch(() => new Response('', { status: 408 }));
      })
    );
    return;
  }

  // Firebase وأي طلبات خارجية: نت مباشرة بدون كاش عشان البيانات تكون حديثة
  // وبنسمح للمتصفح يتعامل معاها بشكل طبيعي
});
