/* Keeps Kooshi on the phone. Built into site/app/sw.js, where the first line names its files. */
/* global VERSION, FILES */
const CACHE = `kooshi-${VERSION}`;

addEventListener('install', (event) =>
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        FILES.map(async (file) => {
          const answer = await fetch(file, { cache: 'reload', credentials: 'omit' });
          if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
          await cache.put(file, answer);
        }),
      ),
    ),
  ),
);
// A new version waits until the old one is closed, so the two never mix.
addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((n) => n.startsWith('kooshi-') && n !== CACHE).map((n) => caches.delete(n)),
        ),
      )
      .then(() => clients.claim()),
  ),
);
/** Everything comes from the phone. What is not one of our files is refused, so nothing is ever asked for. */
addEventListener('fetch', (event) => {
  const { request } = event;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true }),
      )
      .then((file) => file ?? Response.error()),
  );
});
