/* SCENEDROME Hub · service worker: installable app, offline shell, push notifications */
const CACHE = 'sd-hub-v33';
const SHELL = ['./', './index.html', './config.js', './assets/vendor/supabase-2.119.2.js', './manifest.webmanifest', './assets/logo.png', './assets/s.png', './assets/bg.jpg', './assets/chat-doodles.svg', './assets/app/icon-192.png', './assets/app/badge-mono.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && !k.startsWith('sd-img')).map(k => caches.delete(k))))
  // earlier versions kept a copy of the whole page for every update check ("?v=…"): clear them off the device
  .then(() => caches.open(CACHE)).then(c => c.keys().then(rs => Promise.all(rs.filter(r => /\/(index\.html|sw\.js)\?/.test(r.url)).map(r => c.delete(r)))))
  .catch(() => {}).then(() => self.clients.claim())); });
// one saved copy of the Hub page, whatever address opened it ("/", "/index.html", "/?source=app")
const PAGE = './index.html';
const isHub = u => u.pathname === new URL('./', self.location.href).pathname || u.pathname === new URL(PAGE, self.location.href).pathname;
// download the whole page first, then save it, so a half-arrived copy is never kept
const getPage = () => fetch(new URL(PAGE, self.location.href).href, { cache: 'no-cache', credentials: 'same-origin' }).then(async r => {
  if (!r.ok) return r;
  const body = await r.blob();
  const copy = () => new Response(body, { status: r.status, statusText: r.statusText, headers: r.headers });
  try { await (await caches.open(CACHE)).put(PAGE, copy()); } catch (_) {}
  return copy();
});
// the Hub page opens from the saved copy; everything else is network first, cached copy when offline
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const fresh = e.request.mode === 'navigate' || /\.(html|js|webmanifest)$/.test(u.pathname) || u.pathname.endsWith('/');
  // the Supabase library never changes under its versioned name: serve it from the device, no round trip
  if (u.pathname.includes('/assets/vendor/')) {
    e.respondWith(caches.match(e.request).then(c => c || fetch(e.request).then(r => { if (r.ok) { const x = r.clone(); caches.open(CACHE).then(k => k.put(e.request, x)); } return r; })));
    return;
  }
  // pictures and the connection settings (config.js, which the page waits for): use the saved copy at once, refresh it in the background
  if (u.pathname.endsWith('/config.js') || (u.pathname.includes('/assets/') && /\.(png|jpe?g|svg|webp)$/.test(u.pathname))) {
    const net = fetch(e.request).then(r => { if (r.ok) { const x = r.clone(); return caches.open(CACHE).then(k => k.put(e.request, x)).then(() => r); } return r; });
    e.waitUntil(net.catch(() => {}));
    e.respondWith(caches.match(e.request).then(c => c || net));
    return;
  }
  if (isHub(u)) {
    const net = getPage();
    e.waitUntil(net.catch(() => {}));
    // opening the Hub: the saved copy at once, the new one is saved for next time. Any other request (the update check) gets the new one.
    const saved = () => caches.match(PAGE);
    e.respondWith(e.request.mode === 'navigate' ? saved().then(c => c || net) : net.catch(() => saved().then(c => c || Response.error())));
    return;
  }
  if (e.request.mode === 'navigate') {
    // fresh page when the whole page arrives within 1.2 s, the saved copy otherwise (it keeps updating in the background for next time)
    let net;
    e.respondWith(new Promise(done => {
      let sent = false; const send = r => { if (!sent && r) { sent = true; done(r); } };
      const t = setTimeout(() => caches.match(e.request).then(c => c || caches.match('./index.html')).then(send), 1200);
      net = fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then(async r => {
        if (!r.ok) { clearTimeout(t); send(r); return; }
        // the 1.2 s covers the whole page, not just the start of the answer: a slow download must not hold up opening
        const body = await r.blob();
        const copy = () => new Response(body, { status: r.status, statusText: r.statusText, headers: r.headers });
        clearTimeout(t); send(copy());
        return caches.open(CACHE).then(x => x.put(e.request, copy()));
      }).catch(() => caches.match(e.request).then(c => c || caches.match('./index.html')).then(c => send(c || Response.error())));
    }));
    e.waitUntil(net ? net.catch(() => {}) : undefined);
    return;
  }
  e.respondWith((fresh ? fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request)).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined))));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  const title = d.title || 'SCENEDROME Hub';
  e.waitUntil(Promise.all([
    self.registration.showNotification(title, { body: d.body || '', icon: 'assets/app/icon-192.png', badge: 'assets/app/badge-mono.png', tag: d.tag || undefined, renotify: !!d.tag, data: { link: d.link || null } }),
    self.navigator && self.navigator.setAppBadge && d.badge ? self.navigator.setAppBadge(d.badge).catch(() => {}) : null
  ]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || null;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => new URL(x.url).origin === location.origin);
    if (c) { c.postMessage({ type: 'go', link }); return c.focus(); }
    return self.clients.openWindow('./' + (link ? '?go=' + encodeURIComponent(JSON.stringify(link)) : ''));
  }));
});
