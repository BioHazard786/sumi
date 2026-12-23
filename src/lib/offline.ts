import { db } from "./db";
import { imgUrl, offlineUrl, thumbUrl } from "./img";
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

/** The cover and the full pages. Page thumbnails are skipped: offline, the pages grid shows the pages. */
const filesFor = (g: Gallery) => [
  { key: offlineUrl("t", g.thumbnail.path), url: thumbUrl(g.thumbnail.path) },
  ...g.pages.map((p) => ({ key: offlineUrl("i", p.path), url: imgUrl(p.path) })),
];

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
          await stores[i % SHARDS].put(key, await fetch(url, { mode: "no-cors" }));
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

export async function removeOffline(id: number) {
  const row = await db.later.get(id);
  if (!row?.gallery) return;
  const g = row.gallery;
  // Page thumbnails too: downloads from earlier versions saved them.
  const keys = [
    ...filesFor(g).map((f) => f.key),
    ...g.pages.map((p) => offlineUrl("t", p.thumbnail)),
  ];
  for (const name of (await caches.keys()).filter(isOfflineCache)) {
    const cache = await caches.open(name);
    await Promise.all(keys.map((k) => cache.delete(k)));
  }
  await db.later.update(id, { gallery: undefined, offline: 0 });
}
