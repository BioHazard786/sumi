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
import type { Sort, TagType } from "./nh-schema";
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

export const galleryQuery = (id: number) =>
  queryOptions({
    queryKey: ["gallery", id],
    queryFn: async () => {
      const saved = (await db.later.get(id))?.gallery;
      // A downloaded gallery is complete: skip the network entirely.
      if (saved && (await db.later.get(id))?.offline) return saved;
      try {
        return await galleryFn({ data: { id, key: await getApiKey() } });
      } catch (e) {
        if (saved) return saved;
        throw e;
      }
    },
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

/** Tag ids to tags, in chunks of 100 (the endpoint's limit). Tag names never change, so it caches forever. */
export const tagsByIdsQuery = (ids: number[]) =>
  queryOptions({
    queryKey: ["tagsByIds", ids],
    queryFn: async () => {
      const out = [];
      for (let i = 0; i < ids.length; i += 100)
        out.push(...(await tagsByIdsFn({ data: { ids: ids.slice(i, i + 100) } })));
      return out;
    },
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

export const taggedQuery = (tagId: number) =>
  queryOptions({
    queryKey: ["tagged", tagId],
    queryFn: () =>
      limited(async () => taggedFn({ data: { tagId, page: 1, key: await getApiKey() } })),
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
