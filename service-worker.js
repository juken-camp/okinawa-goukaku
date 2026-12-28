// 変更時は npm run cache:update で公開ファイル全体のバージョンを更新する。
const PREFIX = 'okinawa-goukaku-pwa-';
const RELEASE = 'v3-0b80dafe9f218c2a';
const VERSION = PREFIX + RELEASE;
const CORE = [
  '/index.html',
  '/privacy.html',
  '/manifest.webmanifest',
  '/styles/base.css',
  '/styles/home.css',
  '/styles/target.css',
  '/styles/time.css',
  '/styles/print.css',
  '/styles/privacy.css',
  '/scripts/analytics.js',
  '/scripts/app.js',
  '/scripts/calendar.js',
  '/scripts/judgement.js',
  '/scripts/missions.js',
  '/scripts/regions.js',
  '/scripts/results.js',
  '/scripts/sound.js',
  '/scripts/target.js',
  '/scripts/time.js',
  '/scripts/ui.js',
  '/data/courses.js',
  '/data/photos.js',
  '/data/tracking.js',
  '/fonts/heading.woff2',
  '/fonts/text.woff2',
  '/fonts/chakra-petch-latin-700-normal.woff2',
  '/assets/okinawa-dusk.avif',
  '/assets/okinawa-morning.avif',
  '/assets/okinawa-dusk.webp',
  '/assets/okinawa-morning.webp',
  '/assets/okinawa-dusk-small.avif',
  '/assets/okinawa-morning-small.avif',
  '/favicon-16.png',
  '/favicon-32.png',
];
// 学校一覧・インストール用の画像は、実際に要求されたときだけ保持する。
const OPTIONAL = [
  '/assets/campuses.webp',
  '/apple-touch-icon-zettai-goukaku.png',
  '/pwa-zettai-goukaku-192.png',
  '/pwa-zettai-goukaku-512.png',
  '/pwa-zettai-goukaku-maskable-512.png',
  '/favicon.ico',
];

// 全ファイルが揃った版だけを採用。失敗時は使用中の版をそのまま残す。
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await cache.addAll(CORE.map((path) => new Request(path, { cache: 'no-cache' })));
      await self.skipWaiting();
    })()
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(PREFIX) && name !== VERSION)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

async function serve(path, request, optional) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(path);
  if (hit) return hit;
  if (!optional) return fetch(request);
  // 校舎写真は学校の一覧を開いた後で取得。通信がない場合は代替アイコンで判定できる。
  try {
    const response = await fetch(request);
    if (response.ok && response.headers.get('Content-Type')?.startsWith('image/')) {
      try {
        await cache.put(path, response.clone());
      } catch {
        /* 容量不足でも写真は表示する */
      }
    }
    return response;
  } catch {
    return new Response(null, { status: 503 });
  }
}
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('Range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // URLパラメーターを保存しない。別ページをアプリ本体のキャッシュに上書きしない。
  if (req.mode === 'navigate') {
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    if (path === '/index.html' || path === '/privacy.html') event.respondWith(serve(path, req, false));
    return;
  }
  if (url.search) return;
  const optional = OPTIONAL.includes(url.pathname);
  if (optional || CORE.includes(url.pathname)) event.respondWith(serve(url.pathname, req, optional));
});
