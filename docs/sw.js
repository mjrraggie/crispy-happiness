/* Keeps a full copy of the game on the phone so it opens without a connection.
   VERSION and FILES are filled in by tools/build_site.py. A new version is copied in the background, whole or not at all,
   and takes over the next time the game is opened, so files of two versions never mix. */
const VERSION = 'ce2ce6d4687a', FILES = ["./", "audio.js", "course.js", "course/h01.json", "course/h02.json", "course/h03.json", "course/h04.json", "course/h05.json", "course/h06.json", "course/h07.json", "course/h08.json", "course/h09.json", "course/h10.json", "course/h11.json", "course/h12.json", "course/h13.json", "course/h14.json", "course/h15.json", "course/h16.json", "course/h17.json", "course/h18.json", "course/island.json", "fonts.css", "fonts/figtree.woff2", "fonts/shoulders-700.woff2", "fonts/shoulders-900.woff2", "game.js", "golfer.js", "golfer/body.jpg", "golfer/body_m.jpg", "golfer/body_n.jpg", "golfer/face.json", "golfer/golfer.json", "golfer/head.jpg", "golfer/head_m.jpg", "golfer/head_n.jpg", "golfer/legs.jpg", "golfer/legs_n.jpg", "golfer/moves.json", "golfer/people.webp", "golfer/people_n.webp", "golfer/swing.json", "ground/floor.webp", "ground/floor_n.webp", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "manifest.webmanifest", "nature.js", "physics.js", "post.js", "sky/fire.webp", "sky/lake.webp", "style.css", "three.min.js", "town.js", "trees/ash.webp", "trees/oak.webp", "trees/oak_bark.jpg", "trees/oak_bark_n.jpg", "trees/pine.webp", "trees/pine_bark.jpg", "trees/pine_bark_n.jpg", "trees/trees.json", "world.js"], NAME = 'harbour-town-' + VERSION;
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
