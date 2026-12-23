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

/**
 * Same-origin proxy URL, for offline downloads only (the CDN sends no CORS headers, so a direct
 * fetch is unreadable). It is also the Cache Storage key, so it holds whichever server served it.
 */
export const offlineUrl = (kind: "i" | "t", path: string) => `/img/${kind}/${path}`;

/** Upstream URL for a proxied path, or null for anything that isn't a plain galleries/ file. */
export function upstreamUrl(s: Servers, kind: string, path: string) {
  if (kind !== "i" && kind !== "t") return null;
  // Only "galleries/<segment>/<file>" shapes pass: no traversal, no query, no other hosts.
  if (!/^galleries\/[\w-]+\/[\w.-]+$/.test(path) || path.includes("..")) return null;
  return `${pick(s[kind], path)}/${path}`;
}
