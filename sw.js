const CACHE_PREFIX = 'ladder-game-';
const CACHE_NAME = CACHE_PREFIX + 'v5';
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/music.js',
  './js/effects.js',
  './js/people.js',
  './js/buddy.js',
  './js/rps.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // 브라우저 HTTP 캐시에 남은 옛 파일이 새 버전에 섞이지 않도록 항상 새로 받는다.
      .then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

// 룰렛게임과 같은 주소(origin)를 써서 캐시 목록이 함께 보인다. 사다리의 옛 캐시만 지운다.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((n) => n.startsWith(CACHE_PREFIX) && n !== CACHE_NAME).map((n) => caches.delete(n)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);
    })
  );
});
