/* =========================================================
   Service Worker：讓間歇計時器可以離線使用
   策略：「網路優先」
     - 有網路：抓最新版本，同時更新快取 → 你更新 GitHub 後，下次開啟就是新版
     - 沒網路或網路太慢：改用快取裡的版本 → 離線也能打開
   ========================================================= */

const CACHE = 'interval-timer-v1';   // 快取名稱；大改版時可以改成 v2 清掉舊快取
const TIMEOUT = 3000;                // 網路超過 3 秒沒回應就改用快取

// 第一次安裝時先存起來的檔案（相對路徑，GitHub Pages 的子資料夾也能用）
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
];

/* 安裝：把檔案存進快取 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();   // 新版 Service Worker 不用等，直接接手
});

/* 啟用：刪除舊版本的快取 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();  // 立即控制已開啟的頁面
});

/* 有時間限制的 fetch：超過 TIMEOUT 毫秒就當作失敗 */
function fetchWithTimeout(request) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT);
    fetch(request).then(
      (res) => { clearTimeout(timer); resolve(res); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

/* 攔截請求：網路優先，失敗才用快取 */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  // 只處理本站的 GET 請求（贊助連結等外部網站不處理）
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    fetchWithTimeout(req)
      .then((res) => {
        // 成功就順便更新快取
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        // 離線：從快取找，找不到就給首頁
        const cached = await caches.match(req, { ignoreSearch: true });
        return cached || caches.match('./index.html');
      })
  );
});
