import { z } from "zod";

// Shapes from the official spec, https://nhentai.net/api/v2/openapi.json (only the fields Sumi uses).
// This is the trust boundary: drift fails loudly here.
export const ListItem = z.object({
  id: z.number(),
  media_id: z.string(),
  english_title: z.string().nullish(),
  japanese_title: z.string().nullish(),
  thumbnail: z.string(),
  thumbnail_width: z.number().nullish(),
  thumbnail_height: z.number().nullish(),
  num_pages: z.number(),
  num_favorites: z.number().default(0),
  tag_ids: z.array(z.number()).default([]),
});
export type ListItem = z.infer<typeof ListItem>;

export const Paged = z.object({
  result: z.array(ListItem),
  num_pages: z.number().default(1),
  per_page: z.number().optional(),
  // The spec allows null: /galleries/tagged sends it.
  total: z.number().nullish(),
});
export type Paged = z.infer<typeof Paged>;

export const Tag = z.object({
  id: z.number(),
  type: z.string(),
  name: z.string(),
  slug: z.string().optional(),
  count: z.number().default(0),
});
export type Tag = z.infer<typeof Tag>;

export const Page = z.object({
  number: z.number(),
  path: z.string(),
  width: z.number(),
  height: z.number(),
  thumbnail: z.string(),
});
export type Page = z.infer<typeof Page>;

export const Gallery = z.object({
  id: z.number(),
  media_id: z.string(),
  title: z.object({
    english: z.string().nullish(),
    japanese: z.string().nullish(),
    pretty: z.string().nullish(),
  }),
  cover: z.object({ path: z.string(), width: z.number(), height: z.number() }),
  thumbnail: z.object({ path: z.string() }),
  upload_date: z.number().default(0),
  tags: z.array(Tag),
  num_pages: z.number(),
  num_favorites: z.number().default(0),
  pages: z.array(Page).default([]),
});
export type Gallery = z.infer<typeof Gallery>;

export const TAG_TYPES = [
  "artist",
  "group",
  "parody",
  "character",
  "language",
  "category",
  "tag",
] as const;
export type TagType = (typeof TAG_TYPES)[number];

export const SORTS = ["date", "popular", "popular-today", "popular-week", "popular-month"] as const;
export type Sort = (typeof SORTS)[number];

/** nhentai's language tag ids (GET /tags/ids), so list items, which carry only ids, can show it. */
export const LANGUAGES: Record<number, { seal: string; name: string }> = {
  12227: { seal: "英", name: "English" },
  6346: { seal: "日", name: "Japanese" },
  29963: { seal: "中", name: "Chinese" },
};
export const itemLanguage = (i: ListItem) => i.tag_ids.map((t) => LANGUAGES[t]).find(Boolean);

export const TITLE_LANGS = ["english", "japanese", "pretty"] as const;
export type TitleLang = (typeof TITLE_LANGS)[number];

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** List items only carry the long titles; detail pages have a short "pretty" one. */
export function itemTitle(i: ListItem, lang: TitleLang = "english") {
  const t = lang === "japanese" ? (i.japanese_title ?? i.english_title) : i.english_title;
  return clean(t ?? i.japanese_title ?? `#${i.id}`);
}

export function galleryTitle(g: Gallery, lang: TitleLang = "pretty") {
  const t = g.title[lang] ?? g.title.pretty ?? g.title.english ?? g.title.japanese;
  return clean(t ?? `#${g.id}`);
}

/** The snapshot stored in Dexie so lists render offline. */
export function toListItem(g: Gallery): ListItem {
  return {
    id: g.id,
    media_id: g.media_id,
    english_title: g.title.english ?? g.title.pretty,
    japanese_title: g.title.japanese,
    thumbnail: g.thumbnail.path,
    num_pages: g.num_pages,
    num_favorites: g.num_favorites,
    tag_ids: g.tags.map((t) => t.id),
  };
}
