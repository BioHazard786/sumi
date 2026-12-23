import type { ListItem, Tag } from "./nh-schema";

/** How often each tag shows up in what you keep: a favorite counts twice, a read once. */
export function tagCounts(favs: readonly ListItem[], read: readonly ListItem[]) {
  const out = new Map<number, number>();
  const add = (items: readonly ListItem[], w: number) => {
    for (const i of items) for (const t of i.tag_ids) out.set(t, (out.get(t) ?? 0) + w);
  };
  add(favs, 2);
  add(read, 1);
  return out;
}

/** The most-used ids, so only those need resolving to names. */
export const topIds = (counts: Map<number, number>, n = 200) =>
  [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id]) => id);

/**
 * Up to 2 artists or groups and 3 plain tags. Dividing by log(global count) lets a niche tag you
 * keep returning to beat one that's on half the site. Seen once is not a taste, so it needs 2+.
 */
export function pickTags(
  counts: Map<number, number>,
  tags: readonly Tag[],
  blocked: ReadonlySet<number>,
) {
  const ranked = tags
    .filter((t) => (counts.get(t.id) ?? 0) >= 2 && !blocked.has(t.id))
    .map((t) => ({ t, s: (counts.get(t.id) ?? 0) / Math.log(10 + t.count) }))
    .sort((a, b) => b.s - a.s)
    .map((r) => r.t);
  return [
    ...ranked.filter((t) => t.type === "artist" || t.type === "group").slice(0, 2),
    ...ranked.filter((t) => t.type === "tag").slice(0, 3),
  ];
}

/**
 * Ranks candidates from several lists (one per seed's related galleries, one per tag search).
 * A gallery that several lists agree on ranks first; ties go to the one whose tags best match
 * yours, each tag weighted like pickTags (your count / log of its global count). Skips `skip`.
 */
export function rank(
  lists: readonly (readonly ListItem[])[],
  counts: Map<number, number>,
  tags: readonly Tag[],
  skip: ReadonlySet<number>,
  n: number,
) {
  const global = new Map(tags.map((t) => [t.id, t.count]));
  const fit = (i: ListItem) =>
    i.tag_ids.reduce(
      // An unresolved tag is outside your top tags: weigh it as a common one.
      (sum, t) => sum + (counts.get(t) ?? 0) / Math.log(10 + (global.get(t) ?? 100_000)),
      0,
    );
  const hits = new Map<number, { item: ListItem; hits: number }>();
  for (const l of lists)
    for (const i of new Map(l.map((x) => [x.id, x])).values()) {
      if (skip.has(i.id)) continue;
      const h = hits.get(i.id);
      if (h) h.hits++;
      else hits.set(i.id, { item: i, hits: 1 });
    }
  const scored = [...hits.values()].map((h) => ({ ...h, fit: fit(h.item) }));
  const best = Math.max(1e-9, ...scored.map((s) => s.fit));
  return scored
    .map((s) => ({ item: s.item, score: s.hits + s.fit / best }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((s) => s.item);
}
