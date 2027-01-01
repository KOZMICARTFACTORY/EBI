/* réseau d'abord, copie locale si la connexion manque */
const C = 'ebi-16', FILES = ['./', 'index.html', 'three.min.js', 'kit.js', 'salon.js', 'scene.js', 'web.js', 'supabase.js', 'cloud.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'fonts/jersey-15-latin-400-normal.woff2', 'fonts/dela-gothic-one-latin-400-normal.woff2', 'fonts/hind-latin-400-normal.woff2', 'fonts/hind-latin-500-normal.woff2', 'fonts/hind-latin-600-normal.woff2', 'fonts/hind-latin-700-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ebi-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(Promise.all([self.registration.showNotification(m.title || 'Ebi', {body: m.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: m.tag || 'ebi', renotify: true, lang: 'fr'}), m.badge == null ? 0 : m.badge > 0 ? self.navigator.setAppBadge?.(m.badge)?.catch?.(() => {}) : self.navigator.clearAppBadge?.()?.catch?.(() => {})]));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(l => l[0] ? l[0].focus() : self.clients.openWindow('./'))); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname); if (u.origin !== location.origin && !font || u.pathname.includes('/thermometre/')) return;
  const put = r => { if (r.ok || r.type === 'opaque') { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; };
  e.respondWith(font ? caches.match(e.request).then(m => m || fetch(e.request).then(put)) : fetch(e.request, {cache: 'no-cache'}).then(put).catch(() => caches.match(e.request, {ignoreSearch: true}).then(m => m || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
