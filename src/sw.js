// The offline copy. scripts/offline.mjs fills in the build id and the files after each build.
// Two caches: Top Shelf itself, replaced by every build, and the data of pages that were opened.
// Readers' own lists are never here: they are in localStorage.
const PREFIX = "top-shelf-shell-";
const CACHE = `${PREFIX}__BUILD_ID__`;
const DATA = "top-shelf-data";
const DATA_MAX = 200;
const FILES = ["__FILES__"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Files with a hash in their name never change, so the last build's copy will do
    await Promise.all(FILES.map(async (f) => {
      const have = f.startsWith("/assets/") && (await caches.match(f, { ignoreVary: true }));
      return have ? cache.put(f, have) : cache.add(new Request(f, { cache: "reload" }));
    }));
    await (await caches.open(DATA)).add(new Request("/data/today.json", { cache: "reload" })).catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);
    // The build before this one stays, for tabs that still run it
    await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const trim = async (cache) => {
  const kept = (await cache.keys()).filter((r) => !r.url.endsWith("/today.json"));
  await Promise.all(kept.slice(0, Math.max(0, kept.length - DATA_MAX)).map((r) => cache.delete(r)));
};

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname === "/sw.js") return;
  if (request.mode === "navigate") {
    // Every address runs the same page, so the kept one works for all of them
    e.respondWith(fetch(request, { signal: AbortSignal.timeout(4000) }).catch(async () => (await caches.match("/", { cacheName: CACHE })) ?? Response.error()));
    return;
  }
  if (url.pathname.startsWith("/data/")) {
    // New every day, so the network goes first and the last copy fills in
    e.respondWith((async () => {
      const cache = await caches.open(DATA);
      try {
        const answer = await fetch(request);
        if (answer.ok) { const copy = answer.clone(); e.waitUntil(cache.delete(request).then(() => cache.put(request, copy)).then(() => trim(cache)).catch(() => {})); }
        return answer;
      } catch { return (await cache.match(request, { ignoreVary: true })) ?? Response.error(); }
    })());
    return;
  }
  if (!url.pathname.startsWith("/assets/")) {
    e.respondWith(fetch(request).catch(async () => (await caches.match(request, { ignoreVary: true })) ?? Response.error()));
    return;
  }
  e.respondWith((async () => {
    const hit = await caches.match(request, { ignoreVary: true });
    if (hit) return hit;
    const answer = await fetch(request);
    if (answer.ok) { const copy = answer.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {})); }
    return answer;
  })());
});
