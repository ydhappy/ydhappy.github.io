/* 소설 서재 서비스 워커 — 오프라인 재열람.
   - 앱 셸(HTML·CSS·JS·manifest·아이콘): 설치 시 미리 받아 두고, 이후 네트워크 우선.
   - 화 데이터(권 JSON): 방문한 권을 저장해 두고, 다음부터는 저장본을 먼저 보여 준 뒤 갱신.
   배포로 내용이 바뀌면 VERSION을 올린다(이전 캐시는 활성화 때 지운다). */
const VERSION = '2026-12-21-2';
const SHELL_CACHE = 'ieum-shell-' + VERSION;
const DATA_CACHE = 'ieum-data-' + VERSION;
const SHELL_FILES = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest', './icon.svg', './covers/arcadia.svg', './covers/enhancement.svg', './covers/future-genius.svg', './covers/wanted-goods.svg', './covers/jupiter-call.svg'];
const NET_TIMEOUT = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // 한 파일이 없어도 설치는 끝난다(그 파일만 나중에 채운다).
    await Promise.all(SHELL_FILES.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([SHELL_CACHE, DATA_CACHE]);
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isData(url) {
  return url.pathname.indexOf('/data/') !== -1 && url.pathname.endsWith('.json');
}

// 네트워크를 먼저 시도하되, 응답이 늦으면 저장본으로 넘어간다.
async function networkFirst(request, cacheName, fallbackRequest) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  try {
    const res = await withTimeout(fetch(request), NET_TIMEOUT);
    if (res && res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    if (cached) return cached;
    const fallback = fallbackRequest ? await (await caches.open(SHELL_CACHE)).match(fallbackRequest) : null;
    if (fallback) return fallback;
    throw err;
  }
}

// 저장본을 바로 주고, 뒤에서 최신본을 받아 둔다(저속망에서 기다리지 않게).
async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fresh = fetch(request).then((res) => {
    if (res && res.ok) cache.put(request, res.clone());
    return res;
  }).catch(() => null);
  if (cached) {
    fresh; // 백그라운드 갱신
    return cached;
  }
  const res = await fresh;
  if (res) return res;
  return new Response(JSON.stringify({ error: 'offline' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); },
                 (e) => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (isData(url)) {
    event.respondWith(staleWhileRevalidate(request, DATA_CACHE));
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, './index.html'));
    return;
  }
  if (url.pathname.indexOf('/novel-library/') === 0) {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
  }
});
