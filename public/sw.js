// Võrk ees, vahemälu taga: uus versioon jõuab kohale kohe, internetita avaneb viimane.
const CACHE = 'toopult-v2', FILES = ['/', '/logic.js', '/app.js', '/db.js', '/account.js', '/config.js', '/manifest.webmanifest', '/vendor/supabase.js', '/vendor/manrope-latin-wght-normal.woff2', '/vendor/manrope-latin-ext-wght-normal.woff2', '/icons/192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !(FILES.includes(u.pathname) || e.request.mode === 'navigate')) return;
  const k = e.request.mode === 'navigate' ? '/' : u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), old = await c.match(k);
    const net = fetch(e.request).then(r => { if (r.ok) c.put(k, r.clone()).catch(() => {}); return r });
    if (!old) return net;
    net.catch(() => {});
    return Promise.race([net.then(r => r.ok ? r : old, () => old), new Promise(r => setTimeout(r, 2500, old))]);
  })());
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json() } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'Minu tööpult', {
    body: d.body || '', icon: '/icons/192.png', badge: '/icons/192.png', tag: 'reminder', renotify: true
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window' });
    for (const c of all) if ('focus' in c) return c.focus();
    return self.clients.openWindow('/');
  })());
});
