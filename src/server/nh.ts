import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { Gallery, ListItem, Paged, SORTS, Tag, TAG_TYPES } from "@/lib/nh-schema";
import { cdnServers, nhFetch } from "./nh-core";

// POST everywhere: the optional browser key must not end up in a URL or access log.
// Each fn spells out createServerFn(...) itself: the Start compiler only rewrites a literal chain.

const key = z.string().max(200).optional();
const page = z.number().int().min(1).max(100_000).default(1);
const id = z.number().int().positive();

export const getConfig = createServerFn({ method: "POST" }).handler(async () => ({
  hasServerKey: Boolean(process.env.NHENTAI_API_KEY),
  locked: Boolean(process.env.SUMI_PASSWORD),
}));

export const cdnFn = createServerFn({ method: "POST" }).handler(() => cdnServers());

export const searchFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      query: z.string().max(300).default(""),
      sort: z.enum(SORTS).default("date"),
      page,
      key,
    }).parse,
  )
  .handler(({ data }) => {
    // An empty query is "everything": the plain listing serves it newest first, and for the
    // popular sorts `pages:>0` matches every gallery so search can rank the whole catalog.
    if (!data.query && data.sort === "date")
      return nhFetch(`/galleries?page=${data.page}`, Paged, { key: data.key });
    const query = data.query || "pages:>0";
    const q = new URLSearchParams({ query, sort: data.sort, page: String(data.page) });
    return nhFetch(`/search?${q}`, Paged, { key: data.key });
  });

/** Tag autocomplete: a public endpoint, so no key is sent. */
export const tagSearchFn = createServerFn({ method: "POST" })
  .validator(
    z.object({ query: z.string().min(1).max(100), type: z.enum(TAG_TYPES).optional() }).parse,
  )
  .handler(({ data }) =>
    nhFetch("/tags/search", z.array(Tag), { method: "POST", body: { ...data, limit: 12 } }),
  );

export const galleryFn = createServerFn({ method: "POST" })
  .validator(z.object({ id, key }).parse)
  .handler(({ data }) => nhFetch(`/galleries/${data.id}`, Gallery, { key: data.key }));

export const relatedFn = createServerFn({ method: "POST" })
  .validator(z.object({ id, key }).parse)
  .handler(async ({ data }) => {
    const r = await nhFetch(
      `/galleries/${data.id}/related`,
      z.object({ result: z.array(ListItem) }),
      {
        key: data.key,
      },
    );
    return r.result;
  });

export const randomFn = createServerFn({ method: "POST" })
  .validator(z.object({ key }).parse)
  .handler(({ data }) =>
    nhFetch("/galleries/random", z.object({ id: z.number() }), { key: data.key }),
  );

export const setFavoriteFn = createServerFn({ method: "POST" })
  .validator(z.object({ id, on: z.boolean(), key }).parse)
  .handler(async ({ data }) => {
    await nhFetch(`/galleries/${data.id}/favorite`, z.object({ favorited: z.boolean() }), {
      key: data.key,
      method: data.on ? "POST" : "DELETE",
    });
    return { ok: true as const };
  });

/** nhentai's own CBZ: a signed CDN link, valid for a couple of minutes. Needs an API key. */
export const archiveFn = createServerFn({ method: "POST" })
  .validator(z.object({ id, key }).parse)
  .handler(({ data }) =>
    nhFetch(
      `/galleries/${data.id}/download?format=cbz`,
      z.object({ url: z.string().url(), expires_at: z.number() }),
      { key: data.key, method: "POST" },
    ),
  );

export const accountFavoritesFn = createServerFn({ method: "POST" })
  .validator(z.object({ page, key }).parse)
  .handler(({ data }) => nhFetch(`/favorites?page=${data.page}`, Paged, { key: data.key }));

/** Tag ids (as list items carry them) to names and types. Public, so no key. */
export const tagsByIdsFn = createServerFn({ method: "POST" })
  .validator(z.object({ ids: z.array(id).min(1).max(100) }).parse)
  .handler(({ data }) => nhFetch(`/tags/ids?ids=${data.ids.join(",")}`, z.array(Tag)));

/** One tag's galleries, newest first: the follow feed, and an artist's uploads. */
export const taggedFn = createServerFn({ method: "POST" })
  .validator(
    z.object({ tagId: id, page, perPage: z.number().int().min(1).max(100).default(25), key }).parse,
  )
  .handler(({ data }) =>
    nhFetch(
      `/galleries/tagged?tag_id=${data.tagId}&sort=date&page=${data.page}&per_page=${data.perPage}`,
      Paged,
      { key: data.key },
    ),
  );

/** The account's blacklisted tag ids. Needs an API key. */
export const blacklistIdsFn = createServerFn({ method: "POST" })
  .validator(z.object({ key }).parse)
  .handler(({ data }) => nhFetch("/blacklist/ids", z.array(z.number()), { key: data.key }));
