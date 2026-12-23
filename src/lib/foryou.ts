import {
  isFinished,
  type Bookmark,
  type Dismissed,
  type Fav,
  type Mark,
  type Progress,
} from "./db";
import { titleInfo, type ListItem, type Tag } from "./nh-schema";
import { groupWorks, workIndex, type Lang } from "./works";

/** Everything you've told Sumi about your taste, straight from Dexie. */
export type Library = {
  favorites: readonly Fav[];
  progress: readonly Progress[];
  marks: readonly Mark[];
  bookmarks: readonly Bookmark[];
  dismissed: readonly Dismissed[];
  /** Ids in read later: an unfinished one is waiting, not dropped. */
  later: ReadonlySet<number>;
};
export type Signal = { item: ListItem; weight: number };

const DAY = 86_400_000;
const RATED = [0, -3, -1.5, 0.5, 2, 3];

/** How much you liked each work, recent opinions weighing more. Versions of one work count once. */
export function signals(lib: Library, now: number): Signal[] {
  const by = new Map<number, { item: ListItem; weight: number; at: number }>();
  const add = (item: ListItem, weight: number, at: number) => {
    const cur = by.get(item.id) ?? { item, weight: 0, at: 0 };
    by.set(item.id, { item, weight: cur.weight + weight, at: Math.max(cur.at, at) });
  };
  for (const f of lib.favorites) add(f.item, 2, f.addedAt);
  for (const m of lib.marks) if (m.rating) add(m.item, RATED[m.rating] ?? 0, m.updatedAt);
  // One vote per gallery, however many of its pages are saved.
  for (const b of new Map(lib.bookmarks.map((x) => [x.id, x])).values())
    add(b.item, 0.5, b.addedAt);
  for (const d of lib.dismissed) add(d.item, -1.5, d.addedAt);
  for (const p of lib.progress) {
    if (isFinished(p)) add(p.item, 1, p.updatedAt);
    else if (p.page / p.numPages >= 0.2) add(p.item, 0.5, p.updatedAt);
    // Closed within the first pages, a day ago, and not kept anywhere: it wasn't for you.
    else if (now - p.updatedAt > DAY && !by.has(p.id) && !lib.later.has(p.id))
      add(p.item, -0.5, p.updatedAt);
  }
  // Half as strong every six months, but never forgotten.
  const all = [...by.values()].map((s) => ({
    item: s.item,
    weight: s.weight * Math.max(0.25, 0.5 ** ((now - s.at) / (180 * DAY))),
  }));
  const of = workIndex(all);
  return groupWorks(
    all.map((s) => s.item),
    "",
  )
    .map((w) => of(w.item).reduce((a, b) => (Math.abs(b.weight) > Math.abs(a.weight) ? b : a)))
    .sort((a, b) => b.weight - a.weight);
}

/** Liking per tag id, before rarity: the sum over everything that carries it. */
export function tagScores(sig: readonly Signal[]) {
  const out = new Map<number, number>();
  for (const s of sig) for (const t of s.item.tag_ids) out.set(t, (out.get(t) ?? 0) + s.weight);
  return out;
}

/** The strongest opinions either way, so only those need resolving to names. */
export const topIds = (scores: ReadonlyMap<number, number>, n = 300) =>
  [...scores]
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, n)
    .map(([id]) => id);

export type Taste = { tag: Tag; score: number }[];

const isMaker = (t: Tag) => t.type === "artist" || t.type === "group";

/**
 * Your taste as weighted tags, strongest first. Rare tags say more than ones on half the site,
 * repeats add up slowly, and language and category say nothing about taste.
 */
export function taste(scores: ReadonlyMap<number, number>, tags: readonly Tag[]): Taste {
  return tags
    .filter((t) => t.type !== "language" && t.type !== "category" && scores.get(t.id))
    .map((tag) => {
      const s = scores.get(tag.id)!;
      return { tag, score: (Math.sign(s) * Math.log1p(Math.abs(s))) / Math.log(10 + tag.count) };
    })
    .sort((a, b) => b.score - a.score);
}

/** What to search for: favorite makers, and favorite tags. One liked gallery is not a taste yet. */
export function picks(t: Taste, scores: ReadonlyMap<number, number>, blocked: ReadonlySet<number>) {
  const ok = t.filter((x) => (scores.get(x.tag.id) ?? 0) >= 2 && !blocked.has(x.tag.id));
  return {
    makers: ok
      .filter((x) => isMaker(x.tag))
      .slice(0, 3)
      .map((x) => x.tag),
    tags: ok
      .filter((x) => x.tag.type === "tag")
      .slice(0, 3)
      .map((x) => x.tag),
  };
}

export type Pick = { item: ListItem; reason: string };

const overlap = (a: ListItem, b: ListItem) => {
  const s = new Set(a.tag_ids);
  const both = b.tag_ids.filter((t) => s.has(t)).length;
  return both / (s.size + b.tag_ids.length - both || 1);
};

/**
 * Ranks candidates from several lists. Fit to your taste decides; several lists agreeing and
 * overall popularity only nudge. Then variety: one card per work, two per maker, no near-twins.
 */
export function rank(
  lists: readonly { items: readonly ListItem[]; reason: string }[],
  t: Taste,
  skip: (i: ListItem) => boolean,
  lang: Lang,
  n: number,
): Pick[] {
  const by = new Map(t.map((x) => [x.tag.id, x]));
  const hits = new Map<number, { item: ListItem; hits: number; reason: string }>();
  for (const l of lists)
    for (const i of new Map(l.items.map((x) => [x.id, x])).values()) {
      const h = hits.get(i.id);
      if (h) h.hits++;
      else hits.set(i.id, { item: i, hits: 1, reason: l.reason });
    }
  const scored = groupWorks(
    [...hits.values()].map((h) => h.item),
    lang,
  )
    .filter((w) => !w.versions.some(skip))
    .map(({ item, versions }) => {
      const mine = item.tag_ids.flatMap((id) => by.get(id) ?? []);
      return {
        item,
        mine: mine.sort((a, b) => b.score - a.score),
        // Divided by the root of the tag count: otherwise the longest tag list always wins.
        fit: mine.reduce((s, x) => s + x.score, 0) / Math.sqrt(item.tag_ids.length || 1),
        hits: versions.reduce((s, v) => s + (hits.get(v.id)?.hits ?? 0), 0),
        reason: hits.get(item.id)!.reason,
      };
    });
  const best = Math.max(1e-9, ...scored.map((s) => Math.abs(s.fit)));
  const score = (s: (typeof scored)[number]) =>
    s.fit / best + 0.1 * Math.min(2, s.hits - 1) + 0.02 * Math.log10(1 + s.item.num_favorites);
  const out: Pick[] = [];
  const perMaker = new Map<string | number, number>();
  for (const s of scored.sort((a, b) => score(b) - score(a))) {
    if (out.length === n) break;
    const info = titleInfo(s.item);
    const makers = [
      ...s.mine.filter((x) => isMaker(x.tag)).map((x) => x.tag.id),
      ...[info.artist ?? info.circle ?? []].flat(),
    ];
    if (makers.some((m) => (perMaker.get(m) ?? 0) >= 2)) continue;
    if (out.some((p) => overlap(p.item, s.item) > 0.85)) continue;
    for (const m of makers) perMaker.set(m, (perMaker.get(m) ?? 0) + 1);
    out.push({ item: s.item, reason: why(s.mine) ?? s.reason });
  }
  return out;
}

/** The liked maker, or else the two liked tags, that weigh most in this pick. */
function why(mine: Taste) {
  const liked = mine.filter((x) => x.score > 0);
  const maker = liked.find((x) => isMaker(x.tag));
  if (maker) return `Because you like ${maker.tag.name}`;
  const tags = liked.filter((x) => x.tag.type !== "group").slice(0, 2);
  return tags.length ? `Because you like ${tags.map((x) => x.tag.name).join(" + ")}` : undefined;
}
