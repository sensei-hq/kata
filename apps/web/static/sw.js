/* kata service worker — offline shell.
 * Runtime cache-first for same-origin GETs; navigations fall back to the
 * cached app shell. Bump CACHE on breaking shell changes. */
const CACHE = 'kata-v30';
const ASSET_CACHE = 'kata-assets-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        c.addAll([
          '/',
          '/week',
          '/month',
          '/active',
          '/activity',
          '/configure',
          '/active/les-mills-combat-hybrid',
          '/active/daily-108',
          '/programs',
          '/programs/les-mills-combat-hybrid',
          '/programs/daily-108',
          '/calendar',
          '/daily-108',
          '/library',
          '/progress',
          '/fit-test',
          '/diet',
          '/history',
          '/settings',
          '/manifest.webmanifest',
          '/icons/icon-192.png',
          '/icons/icon-512.png',
          '/chibi/lin.webp',
          '/chibi/shao.webp',
          '/chibi/lin-kick.webp',
          '/chibi/lin-meditate.webp',
          '/chibi/lin-stretch.webp',
          '/chibi/lin-thumbsup.webp',
          '/chibi/duo-logo.webp',
          '/chibi/shao-kick.webp',
          '/chibi/shao-cheer.webp',
          '/chibi/shao-pullup.webp',
          '/chibi/shao-pushup.webp',
          '/chibi/shao-tired.webp',
          // My Chibi stage art (small, ~22-33 KB each): precached so the
          // avatar progression works offline from first load.
          '/chibi/avatar-lin-1.webp',
          '/chibi/avatar-lin-2.webp',
          '/chibi/avatar-lin-3.webp',
          '/chibi/avatar-lin-4.webp',
          '/chibi/avatar-lin-5.webp',
          '/chibi/avatar-shao-1.webp',
          '/chibi/avatar-shao-2.webp',
          '/chibi/avatar-shao-3.webp',
          '/chibi/avatar-shao-4.webp',
          '/chibi/avatar-shao-5.webp'
        ])
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== ASSET_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const reqUrl = new URL(request.url);
  // Remote chibi assets (R2 custom domain, or local Supabase Storage):
  // pull on first use, cache-first after.
  if (reqUrl.hostname === 'assets.kata.sensei-hq.com' || reqUrl.pathname.includes('/storage/v1/object/public/chibi-assets/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(ASSET_CACHE).then((c) => c.put(request, copy));
            }
            return res;
          })
      )
    );
    return;
  }
  if (reqUrl.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
          return res;
        })
        .catch(async () => (await caches.match(request)) || caches.match('/'))
    );
    return;
  }

  // Chibi art is filename-versioned (new anims install under stable
  // names like anim-abs-knee.webp): stale-while-revalidate so an
  // updated file replaces the cached copy for the next load instead
  // of being masked forever by cache-first.
  if (new URL(request.url).pathname.startsWith('/chibi/') && new URL(request.url).pathname !== '/chibi/duo-kick-anim.webp') {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(request, copy));
            }
            return res;
          })
      )
    );
    event.waitUntil(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy));
          }
        })
        .catch(() => {})
    );
    return;
  }

  // Animated logo replays via ?r=n URLs: serve/cache one canonical copy
  // (not precached — ~480 KB — but runtime-cached after first play).
  // Daily 108 exercise loops (anim-*.webp, ~200-300 KB each) likewise
  // runtime-cache on first hover/session, never precached.
  const isLogoAnim = new URL(request.url).pathname === '/chibi/duo-kick-anim.webp';
  event.respondWith(
    caches.match(request, { ignoreSearch: isLogoAnim }).then(
      (hit) =>
        hit ||
        fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches
              .open(CACHE)
              .then((c) => c.put(isLogoAnim ? '/chibi/duo-kick-anim.webp' : request, copy));
          }
          return res;
        })
    )
  );
});
