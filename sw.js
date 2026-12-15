// BriefOfToday's service worker: lets the installed web app open without a connection and start fast.
//  - The app's own files (the page, /_expo/, /assets/, the icons, the database engine) are kept after the first visit and served
//    from the phone. A new build has new file names, so old ones are simply never asked for again; the page itself is fetched
//    fresh whenever there is a connection.
//  - The published news files (data/, u/, manifest.json, revoked.json) are NOT handled here: the app asks for them itself and
//    keeps its own copy, so it can tell a fresh answer from a kept one.
const BASE = new URL('./', self.location).pathname; // for example /brief-news-pwa/
const CACHE = 'brief-app-v2';
const SHELL = [BASE, BASE + 'manifest.webmanifest', BASE + 'icon-192.png', BASE + 'icon-512.png', BASE + 'sql-wasm.js', BASE + 'sql-wasm.wasm'];
const PUBLISHED = [BASE + 'data/', BASE + 'u/', BASE + 'manifest.json', BASE + 'revoked.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== 'brief-data').map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  // A share link (/u/<user>/) is the same page as the app's own address; the key files under u/ are published files.
  // The app asking for the newest copy of its own page (to see whether a new build was published) always goes to the network.
  if (req.cache === 'no-store' || req.cache === 'reload') return;
  const isPage = req.mode === 'navigate';
  if (!isPage && PUBLISHED.some((p) => url.pathname.startsWith(p))) return;
  if (isPage) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          void caches.open(CACHE).then((c) => c.put(BASE, copy));
          return res;
        })
        .catch(() => caches.match(BASE).then((r) => r || Response.error())),
    );
    return;
  }
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
