/** CDN servers per kind: i = page images, t = thumbnails. */
export type Servers = { i: string[]; t: string[] };

const KEY = "sumi-cdn";

// The API asks clients to take servers from GET /api/v2/cdn rather than hardcode them. The last
// list is kept so an offline start still renders (downloaded images come from the service worker).
let servers: Servers | null = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null; // no localStorage (server, tests)
  }
})();

export function setServers(s: Servers) {
  servers = s;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

let loading: Promise<void> | undefined;
/** Refreshes the list once per page load; resolves at once when a saved list can render meanwhile. */
export function ensureServers(fetchServers: () => Promise<Servers>) {
  loading ??= fetchServers().then(setServers, () => {});
  return servers ? undefined : loading;
}

// Same path, same server: spreads load across the CDN while keeping browser cache hits stable.
const pick = (list: string[], path: string, attempt = 0) =>
  list[([...path].reduce((h, c) => h + c.charCodeAt(0), 0) + attempt) % list.length];

/** nhentai paths ("galleries/123/1.jpg") to CDN URLs: browsing loads straight from nhentai, no server hop. */
export const imgUrl = (path: string, attempt = 0) =>
  `${pick(servers?.i ?? [""], path, attempt)}/${path}`;
/** Every image server holds every page, so a failed one has this many places to come from. */
export const imgServerCount = () => servers?.i.length ?? 1;
export const thumbUrl = (path: string) => `${pick(servers?.t ?? [""], path)}/${path}`;

/** The same image on the next server, or null when `src` isn't on one of nhentai's. */
export function nextServer(src: string) {
  for (const list of [servers?.i ?? [], servers?.t ?? []]) {
    const at = list.findIndex((s) => src.startsWith(`${s}/`));
    if (at >= 0) return list[(at + 1) % list.length] + src.slice(list[at]!.length);
  }
  return null;
}

/** Servers go down one at a time, so any image that fails is tried on each of the others. */
export function retryImages() {
  // Our last retry for an element, and the address it started from.
  const tried = new WeakMap<HTMLImageElement, { src: string; first: string }>();
  const onError = (e: Event) => {
    const img = e.target;
    // The reader's pages retry by themselves, and show a button when nothing helps.
    if (!(img instanceof HTMLImageElement) || img.dataset.ownRetry !== undefined) return;
    const was = tried.get(img);
    // Any other address than our last retry means the element now shows another image.
    const first = was?.src === img.src ? was.first : img.src;
    const src = nextServer(img.src);
    if (!src || src === first) return;
    tried.set(img, { src, first });
    img.src = src;
  };
  // Capture: image errors don't bubble.
  document.addEventListener("error", onError, true);
  return () => document.removeEventListener("error", onError, true);
}

/** Gets a page into the browser's cache before it is shown. */
export function preload(path: string, attempt = 0) {
  const img = new Image();
  img.fetchPriority = "low"; // never ahead of the page on screen
  img.onerror = () => attempt + 1 < imgServerCount() && preload(path, attempt + 1);
  img.src = imgUrl(path, attempt);
}

/**
 * Same-origin proxy URL, for PDF export and page scans (the CDN sends no CORS headers, so a direct
 * fetch is unreadable). It is also the Cache Storage key, so it holds whichever server served it.
 */
export const offlineUrl = (kind: "i" | "t", path: string) => `/img/${kind}/${path}`;

/** Upstream URL for a proxied path, or null for anything that isn't a plain galleries/ file. */
export function upstreamUrl(s: Servers, kind: string, path: string, attempt = 0) {
  if (kind !== "i" && kind !== "t") return null;
  // Only "galleries/<segment>/<file>" shapes pass: no traversal, no query, no other hosts.
  if (!/^galleries\/[\w-]+\/[\w.-]+$/.test(path) || path.includes("..")) return null;
  return `${pick(s[kind], path, attempt)}/${path}`;
}
