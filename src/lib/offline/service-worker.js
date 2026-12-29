// Runs as /sw.js. The build puts VERSION and FILES in front (see
// render-service-worker.ts), so every deploy saves its own complete copy.
const PREFIX = "punto-a-punto-";
const CACHE = PREFIX + VERSION;
const FONTS = PREFIX + "fonts";
const FONT_ORIGINS = ["https://fonts.googleapis.com", "https://fonts.gstatic.com"];
const PATIENCE = 4000;
const PAGES = ["/", "/imagen", "/tejidos"];

// There is no skipWaiting: an open tab keeps the files of the version it
// started with, and the new version takes over once every tab is closed.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(PREFIX) && name !== CACHE && name !== FONTS) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (FONT_ORIGINS.includes(url.origin)) event.respondWith(font(request));
  else if (url.origin !== self.location.origin) return;
  else if (request.mode === "navigate") {
    if (PAGES.includes(url.pathname)) event.respondWith(page(request));
  } else if (FILES.includes(url.pathname)) event.respondWith(file(request));
});

/** The published page, or the saved one if the network fails or is too slow. */
async function page(request) {
  const cache = await caches.open(CACHE);
  const saved =
    (await cache.match(request, { ignoreVary: true })) ||
    (await cache.match(new URL(request.url).pathname));
  const published = fetch(request);
  if (!saved) return published;
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve(saved), PATIENCE);
  });
  const answer = published.then(
    (response) => (response.status >= 500 ? saved : response),
    () => saved,
  );
  return Promise.race([answer, slow]).finally(() => clearTimeout(timer));
}

async function file(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request, { ignoreVary: true })) || fetch(request);
}

async function font(request) {
  const cache = await caches.open(FONTS);
  const saved = await cache.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request.url, { mode: "cors", credentials: "omit" });
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
