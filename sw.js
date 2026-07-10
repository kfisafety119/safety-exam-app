// 산업안전기사 문제집 · Service Worker
// 캐시 우선(Cache-First) 전략 + 백그라운드 업데이트

const CACHE_VERSION = 'kosha-exam-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable.png',
  './favicon.png'
];

// 외부 폰트/CDN은 별도 처리 (있으면 캐시, 없어도 앱은 작동)
const EXTERNAL_ASSETS = [
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css',
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Noto+Serif+KR:wght@600;700&display=swap'
];

// 설치: 핵심 파일 캐시
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => {
      // 필수 자산은 반드시 캐시
      const corePromise = cache.addAll(CORE_ASSETS);
      // 외부 자산은 실패해도 무시 (오프라인에서도 앱은 작동)
      const externalPromise = Promise.all(
        EXTERNAL_ASSETS.map((url) =>
          cache.add(url).catch((err) => console.warn('External asset skipped:', url))
        )
      );
      return Promise.all([corePromise, externalPromise]);
    }).then(() => self.skipWaiting())
  );
});

// 활성화: 이전 버전 캐시 정리
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

// 요청 처리: 캐시 우선, 네트워크 백업
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // GET만 처리
  if (request.method !== 'GET') return;

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      // 캐시에 있으면 바로 반환
      if (cachedResponse) {
        // 백그라운드 업데이트 (앱 새 버전 감지)
        fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            caches.open(CACHE_VERSION).then((cache) => {
              cache.put(request, networkResponse.clone());
            });
          }
        }).catch(() => {}); // 오프라인이면 무시
        return cachedResponse;
      }

      // 캐시에 없으면 네트워크 시도
      return fetch(request).then((networkResponse) => {
        // 성공하면 캐시에 저장
        if (networkResponse && networkResponse.ok && networkResponse.type !== 'opaque') {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_VERSION).then((cache) => {
            cache.put(request, responseClone);
          });
        }
        return networkResponse;
      }).catch(() => {
        // 오프라인이고 캐시에도 없으면: HTML 요청은 index.html로 폴백
        if (request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('오프라인 상태입니다', { status: 503, statusText: 'Offline' });
      });
    })
  );
});
