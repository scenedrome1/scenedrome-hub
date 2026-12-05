/* SCENEDROME Hub · service worker: installable app, offline shell, push notifications */
const CACHE = 'sd-hub-v19';
const SHELL = ['./', './index.html', './config.js', './assets/vendor/supabase-2.119.2.js', './manifest.webmanifest', './assets/logo.png', './assets/s.png', './assets/bg.jpg', './assets/chat-doodles.svg', './assets/app/icon-192.png', './assets/app/badge-mono.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// network first (always the latest Hub), cached copy when offline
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
  if (e.request.mode === 'navigate') {
    // fresh Hub when the whole page arrives within 1.2 s, the saved copy otherwise (it keeps updating in the background for next time)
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
