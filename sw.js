/* 離線快取：先給快取、背景更新（stale-while-revalidate）。改了檔案後把 VERSION 加一即可。 */
const VERSION = 'xmas-play-v15';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'data/script.json', 'data/schedule.json', 'data/crew.json',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  // 問卷（/survey/）是獨立頁面，不走這支 service worker 的快取
  if (req.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/survey/')) return;
  // 行程、劇本、劇組名單（data/）先上網拿新的：導演改了行程，大家打開就看到新的，不用開兩次。
  // 網路不通或 4 秒內沒回應才用快取，所以離線和訊號差的地方一樣打得開。
  if (u.pathname.includes('/data/')) {
    e.respondWith(caches.open(VERSION).then(async c => {
      try {
        const r = await Promise.race([fetch(req), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 4000))]);
        if (r.ok) c.put(req, r.clone());
        return r;
      } catch (err) {
        return (await c.match(req, { ignoreSearch: true })) || Response.error();
      }
    }));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    // 離線又沒快取時 hit 是 undefined，respondWith(undefined) 會變成看不懂的錯誤；明確回網路錯誤
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit || Response.error());
    return hit || net;
  }));
});
