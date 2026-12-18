// 离线缓存：先把壳装好，之后断网也能翻。
const CACHE = 'study408-v031-center';
const FILES = ['./kmp.html','./kmp.js','./', './index.html', './chapter.html', './wrong.html', './quiz.html', './questions.json',
  './style.css','./summary.html', './app.js', './store.js', './data.json', './manifest.webmanifest',
  './subjects.json', './subjects.js', './migration.js', './legacy-map.js',
  './subjects/ds/data.json', './subjects/ds/questions.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('study408-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 网络优先、失败回落缓存：新内容改了立刻能看见，断网也不白屏。
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (!r.ok) return r;
      const copy = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request,{ignoreSearch:true}).then((m) => m || caches.match('./index.html')))
  );
});
