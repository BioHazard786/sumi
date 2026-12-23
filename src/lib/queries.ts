import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import {
  accountFavoritesFn,
  galleryFn,
  getConfig,
  randomFn,
  relatedFn,
  searchFn,
  taggedFn,
  tagSearchFn,
  tagsByIdsFn,
} from "@/server/nh";
import { db } from "./db";
import type { Sort, Tag, TagType } from "./nh-schema";
import { getApiKey } from "./settings";

export const configQuery = queryOptions({
  queryKey: ["config"],
  queryFn: () => getConfig(),
  staleTime: Infinity,
  // Offline the server is unreachable; assume no server key rather than failing the page.
  retry: false,
});

export const searchQuery = (p: { q: string; sort: Sort }) =>
  infiniteQueryOptions({
    queryKey: ["search", p],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) =>
      searchFn({ data: { query: p.q, sort: p.sort, page: pageParam, key: await getApiKey() } }),
    getNextPageParam: (last, all) => (all.length < last.num_pages ? all.length + 1 : undefined),
    retry: (n, e) => n < 2 && !/rate limit/.test(String(e.message)),
  });

export const tagSuggestQuery = (text: string, type?: TagType) =>
  queryOptions({
    queryKey: ["tags", text, type],
    queryFn: () => tagSearchFn({ data: { query: text, type } }),
    staleTime: 10 * 60_000,
    retry: (n, e) => n < 2 && !/rate limit/.test(String(e.message)),
  });

async function fetchGallery(id: number) {
  const later = await db.later.get(id);
  // A downloaded gallery is complete: skip the network entirely.
  if (later?.gallery && later.offline) return later.gallery;
  try {
    const g = await galleryFn({ data: { id, key: await getApiKey() } });
    db.tags.bulkPut(g.tags).catch(() => {}); // names for library search; losing them is harmless
    return g;
  } catch (e) {
    if (later?.gallery) return later.gallery;
    throw e;
  }
}

export const galleryQuery = (id: number) =>
  queryOptions({
    queryKey: ["gallery", id],
    queryFn: () => fetchGallery(id),
    staleTime: 30 * 60_000,
  });

export const relatedQuery = (id: number) =>
  queryOptions({
    queryKey: ["related", id],
    // Limited: For you asks for several of these at once.
    queryFn: () => limited(async () => relatedFn({ data: { id, key: await getApiKey() } })),
    staleTime: 30 * 60_000,
  });

export const randomId = async () => (await randomFn({ data: { key: await getApiKey() } })).id;

export const accountFavorites = async (page: number) =>
  accountFavoritesFn({ data: { page, key: await getApiKey() } });

/** Tag ids to tags: known ones from Dexie, the rest in chunks of 100 (the endpoint's limit), then kept. */
export async function resolveTags(ids: readonly number[]): Promise<Tag[]> {
  const known = (await db.tags.bulkGet([...ids])).filter((t) => t !== undefined);
  const have = new Set(known.map((t) => t.id));
  const missing = ids.filter((id) => !have.has(id));
  for (let i = 0; i < missing.length; i += 100) {
    const got = await limited(() => tagsByIdsFn({ data: { ids: missing.slice(i, i + 100) } }));
    await db.tags.bulkPut(got);
    known.push(...got);
  }
  return known;
}

/** Tag names never change, so a resolved list caches forever. */
export const tagsByIdsQuery = (ids: number[]) =>
  queryOptions({
    queryKey: ["tagsByIds", ids],
    queryFn: () => resolveTags(ids),
    staleTime: Infinity,
    enabled: ids.length > 0,
  });

// shortcut: a plain counter caps the follow feed at 4 requests in flight, since nhentai rate-limits
// bursts; move the feed server-side (one cron, cached) if people follow hundreds of tags.
let inFlight = 0;
const waiting: (() => void)[] = [];
export async function limited<T>(f: () => Promise<T>) {
  while (inFlight >= 4) await new Promise<void>((r) => waiting.push(r));
  inFlight++;
  try {
    return await f();
  } finally {
    inFlight--;
    waiting.shift()?.();
  }
}

/** A tag as a search query, narrowed to a language when one is given. */
export const tagSearch = (tag: Tag, lang: string) =>
  `${tag.type}:"${tag.name}"${lang && ` language:"${lang}"`}`;

/**
 * A page of 25 of a follow's uploads, newest first. nhentai does the language filtering: under a busy tag only a few
 * of any 25 are in any one language, so filtering them here would hide most of it.
 */
export const feedQuery = (tag: Tag, lang: string, page = 1) =>
  queryOptions({
    queryKey: ["feed", tag.id, lang, page],
    queryFn: () =>
      limited(async () => {
        const key = await getApiKey();
        const r = lang
          ? await searchFn({ data: { query: tagSearch(tag, lang), sort: "date", page, key } })
          : await taggedFn({ data: { tagId: tag.id, page, key } });
        return { items: r.result, more: page < r.num_pages };
      }),
    staleTime: 15 * 60_000,
    retry: (n, e) => n < 2 && !/rate limit/.test(String(e.message)),
  });

/**
 * An artist's (or group's) newest uploads, where a gallery's translations and sequels are found.
 * shortcut: one page of 100, the API's most; page further if prolific artists miss old parts.
 */
export const uploadsQuery = (tagId: number) =>
  queryOptions({
    queryKey: ["uploads", tagId],
    queryFn: () =>
      limited(
        async () =>
          (await taggedFn({ data: { tagId, page: 1, perPage: 100, key: await getApiKey() } }))
            .result,
      ),
    staleTime: 30 * 60_000,
    retry: (n, e) => n < 2 && !/rate limit/.test(String(e.message)),
  });

/**
 * One gallery of a shared collection. Up to a hundred load at once, so these queue, and wait as
 * long as nhentai asks when it says to slow down.
 */
export const sharedGalleryQuery = (id: number) =>
  queryOptions({
    ...galleryQuery(id),
    queryFn: () => limited(() => fetchGallery(id)),
    retry: (n, e) => n < 4 && !/answered 404/.test(e.message),
    retryDelay: (n, e) => {
      const wait = /retry in (\d+)s/.exec(e.message);
      return wait ? Math.min(60, Number(wait[1]) + 1) * 1000 : 1000 * 2 ** n;
    },
  });
