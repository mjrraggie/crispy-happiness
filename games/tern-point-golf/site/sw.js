/* Keeps a full copy of the game on the phone so it opens without a connection.
   VERSION and FILES are filled in by tools/build_site.py. A new version is copied in the background, whole or not at all,
   and takes over the next time the game is opened, so files of two versions never mix. */
const VERSION = '__VERSION__', FILES = __FILES__, NAME = 'harbour-town-' + VERSION;
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(async c => {
  const todo = FILES.slice(), one = async () => { for (let f; (f = todo.pop());) { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f + ' ' + r.status); await c.put(f, r); } };
  await Promise.all([one(), one(), one(), one()]);
}).catch(async err => { await caches.delete(NAME); throw err; })));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('harbour-town-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.startsWith(new URL('console/', self.registration.scope).pathname)) return; // the console game is a separate game with its own copy
  e.respondWith(caches.open(NAME).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
