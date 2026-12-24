// Service worker template. The build plugin (vite.config.ts) swaps in the precache list and a version,
// so every deploy produces a byte-different file and browsers pick up the update.
const PRECACHE = /*PRECACHE*/ [];
const VERSION = "/*VERSION*/";
const ASSETS = `sumi-assets-${VERSION}`;
// Any SPA navigation answers with the same app; this key holds the latest copy as the offline fallback.
const SHELL = "/__shell";
// Images load straight from nhentai's CDN servers (i1., t2., ...); the CDN's 10-year max-age lets
// the HTTP cache keep what was seen. Downloads are keyed by /img/<i|t>/<path>, whichever server.
const CDN_HOST = /^([it])\d*\.nhentai\.net$/;

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(ASSETS);
      // The server has no static shell URL (/_shell.html answers 404), so seed the fallback from "/".
      // Not when it's the login page (server/gate.ts): the first page after logging in fills it then.
      const res = await fetch("/");
      if (res.ok) await c.put(SHELL, res);
      await c.addAll(PRECACHE);
    })(),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) {
        // sumi-img: the old browse cache, from when images went through the proxy.
        if ((k.startsWith("sumi-assets-") && k !== ASSETS) || k === "sumi-img")
          await caches.delete(k);
      }
      await self.clients.claim();
    })(),
  );
});

// Exports in flight (lib/save.ts): download URL -> { name, stream }. Like StreamSaver, the page
// hands over a stream and opens the URL; answering it with the stream writes straight to disk.
const saves = new Map();

self.addEventListener("message", (e) => {
  if (e.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (e.data?.type === "SAVE") {
    const url = `${location.origin}/__save/${crypto.randomUUID()}/${encodeURIComponent(e.data.name)}`;
    saves.set(url, e.data);
    e.ports[0].postMessage(url);
  }
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const save = saves.get(req.url);
  if (save) {
    saves.delete(req.url);
    const name = encodeURIComponent(save.name).replace(/['()*]/g, escape);
    return e.respondWith(
      new Response(save.stream, {
        headers: {
          "content-type": "application/octet-stream",
          "content-disposition": `attachment; filename*=UTF-8''${name}`,
        },
      }),
    );
  }
  if (req.method !== "GET") return; // server functions are POST, so they never touch the cache
  const url = new URL(req.url);
  const cdn = url.hostname.match(CDN_HOST);
  if (cdn) return e.respondWith(image(req, `/img/${cdn[1]}${url.pathname}`));
  if (url.origin !== location.origin) return;
  // Thumbnails only: downloaded pages are opaque copies, which PDF export couldn't read.
  if (url.pathname.startsWith("/img/t/")) return e.respondWith(image(req, url.pathname));
  if (req.mode === "navigate") return e.respondWith(shell(req));
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/sakuga-vfx/")) {
    e.respondWith(caches.match(req).then((hit) => hit ?? fetch(req)));
  }
});

// Network first (3s). Offline: this exact URL if seen, else the latest copy of the app.
async function shell(req) {
  const cache = await caches.open(ASSETS);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3000)),
    ]);
    // /g/1/read answers with a redirect to its page number, which is for the browser to follow.
    if (res.type === "opaqueredirect") return res;
    if (res.ok) {
      cache.put(req, res.clone());
      cache.put(SHELL, res.clone());
      return res;
    }
    if (res.status === 401) return res; // the login page
  } catch {}
  return (await cache.match(req)) ?? (await cache.match(SHELL)) ?? Response.error();
}

// Downloaded galleries come from Cache Storage; everything else goes to the network (and HTTP cache).
async function image(req, key) {
  // Downloads (lib/offline.ts) are spread over sumi-offline-* caches; match searches them all.
  return (await caches.match(key)) ?? fetch(req);
}
