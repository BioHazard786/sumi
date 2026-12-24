import { db } from "./db";
import { imgUrl, nextServer, offlineUrl, thumbUrl } from "./img";
import { runJob } from "./jobs";
import type { Gallery } from "./nh-schema";
import { toListItem } from "./nh-schema";
import { getApiKey } from "./settings";
import { galleryFn } from "@/server/nh";

/**
 * Downloaded images, keyed by /img/<i|t>/<path>; the service worker serves them before the
 * network. They are spread over several caches because Chrome writes to one cache at a time:
 * eight downloads into a single cache took twice as long as the network needed.
 */
const SHARDS = 8;
const isOfflineCache = (name: string) => name.startsWith("sumi-offline"); // also the old single cache

/** The cover, the full pages, and the page thumbnails that margins and panels are found on. */
const filesFor = (g: Gallery) => [
  { key: offlineUrl("t", g.thumbnail.path), url: thumbUrl(g.thumbnail.path) },
  ...g.pages.map((p) => ({ key: offlineUrl("i", p.path), url: imgUrl(p.path) })),
  // Through the proxy (no `url`): these have to be readable, not only shown.
  ...g.pages.map((p) => ({ key: offlineUrl("t", p.thumbnail), url: undefined })),
];

/** Fails only when no server answers: one that is down must not stop a whole download. */
async function fromAnyServer(first: string) {
  for (let url = first; ;) {
    try {
      return await fetch(url, { mode: "no-cors" });
    } catch (e) {
      const next = nextServer(url);
      if (!next || next === first) throw e;
      url = next;
    }
  }
}

/** Saves a gallery for offline reading: its detail in Dexie, its images in Cache Storage. */
export const saveOffline = (id: number) =>
  runJob(`offline:${id}`, async (progress) => {
    const gallery = await galleryFn({ data: { id, key: await getApiKey() } });
    const stores = await Promise.all(
      Array.from({ length: SHARDS }, (_, i) => caches.open(`sumi-offline-${i}`)),
    );
    const files = filesFor(gallery);
    let next = 0;
    let done = 0;
    progress(0, files.length);
    const worker = async () => {
      while (next < files.length) {
        const i = next++;
        const { key, url } = files[i];
        // Straight from the CDN, eight at a time, with no server hop; pages already read come from
        // the HTTP cache. The CDN sends no CORS headers, so the copy is opaque: it displays, but
        // can't be inspected, and browsers count it as several MB of storage whatever its size.
        if (!(await caches.match(key))) {
          if (url) await stores[i % SHARDS].put(key, await fromAnyServer(url));
          else {
            // Without its thumbnail a page still reads fine, only untrimmed and whole.
            const res = await fetch(key).catch(() => null);
            if (res?.ok) await stores[i % SHARDS].put(key, res);
          }
        }
        progress(++done, files.length);
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    const prev = await db.later.get(id);
    await db.later.put({
      id,
      item: prev?.item ?? toListItem(gallery),
      gallery,
      offline: 1,
      addedAt: prev?.addedAt ?? Date.now(),
    });
    // Ask once so the browser doesn't evict downloads under storage pressure.
    navigator.storage?.persist?.();
  });

/** Deletes a download's images only; its row in Dexie is the caller's business. */
export async function dropFiles(g: Gallery) {
  const keys = filesFor(g).map((f) => f.key);
  for (const name of (await caches.keys()).filter(isOfflineCache)) {
    const cache = await caches.open(name);
    await Promise.all(keys.map((k) => cache.delete(k)));
  }
}

export async function removeOffline(id: number) {
  const row = await db.later.get(id);
  if (!row?.gallery) return;
  await dropFiles(row.gallery);
  await db.later.update(id, { gallery: undefined, offline: 0 });
}
