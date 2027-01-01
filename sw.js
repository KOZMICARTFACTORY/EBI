/* réseau d'abord, copie locale si la connexion manque */
const C = 'ebi-2', FILES = ['./', 'index.html', 'three.min.js', 'kit.js', 'salon.js', 'scene.js', 'web.js', 'supabase.js', 'cloud.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'fonts/jersey-15-latin-400-normal.woff2', 'fonts/dela-gothic-one-latin-400-normal.woff2', 'fonts/hind-latin-400-normal.woff2', 'fonts/hind-latin-500-normal.woff2', 'fonts/hind-latin-600-normal.woff2', 'fonts/hind-latin-700-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('ebi-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname); if (u.origin !== location.origin && !font) return;
  const put = r => { if (r.ok || r.type === 'opaque') { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; };
  e.respondWith(font ? caches.match(e.request).then(m => m || fetch(e.request).then(put)) : fetch(e.request, {cache: 'no-cache'}).then(put).catch(() => caches.match(e.request, {ignoreSearch: true}).then(m => m || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
