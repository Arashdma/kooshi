const VERSION = '3432d65f3216', FILES = ["./","assets/index-CCSLIsw4.js","assets/add-dom-event-BMQ47n-U.js","assets/drag-measure-DYbtMjFA.js","assets/early-press-DFJAOelm.js","assets/layout-fetched-BT-O4RR8.js","assets/main-D4keNxTi.js","assets/measure-D4fFpGp7.js","assets/pdf.min-CzWvCkeF.js","assets/pdf.worker.min-D5TVkcMH.js","assets/preload-helper-FUC3oCLi.js","assets/rolldown-runtime-Dl_DZoUm.js","assets/root-DEvgda8Y.js","assets/storage-Bldygsoz.js","assets/estedad-arabic-wght-normal-D6DQIq1q.woff2","assets/estedad-latin-ext-wght-normal-F3E_gUl2.woff2","assets/estedad-latin-wght-normal-B5vzQVCp.woff2","assets/estedad-vietnamese-wght-normal-D7SXJ-q_.woff2","assets/storage-DFZ5mbJS.css","icon-180.png","icon-192.png","icon-512.png","manifest.webmanifest"];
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
