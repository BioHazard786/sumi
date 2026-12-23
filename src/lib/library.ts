import { isFinished, type Progress } from "./db";
import { titleInfo, type ListItem, type Tag } from "./nh-schema";
import { parse, type Token } from "./query";
import { parseTitle, plain } from "./title";

export const SOURCES = ["favorites", "later", "history", "shelves"] as const;
export type Source = (typeof SOURCES)[number];
export type Status = "unread" | "reading" | "finished";

/** One gallery you have anywhere, with everything known about it. */
export type Entry = {
  item: ListItem;
  in: Set<Source>;
  /** Last time you did anything with it. */
  at: number;
  rating: number;
  status: Status;
};

/** Favorites, read later, history and shelves (or ratings) as one list, each gallery once. */
export function entries(t: {
  favorites: readonly { item: ListItem; addedAt: number }[];
  later: readonly { item: ListItem; addedAt: number }[];
  progress: readonly Progress[];
  marks: readonly { item: ListItem; updatedAt: number; rating: number }[];
}): Entry[] {
  const by = new Map<number, Entry>();
  const add = (item: ListItem, from: Source, at: number) => {
    let e = by.get(item.id);
    if (!e) by.set(item.id, (e = { item, in: new Set(), at, rating: 0, status: "unread" }));
    e.in.add(from);
    e.at = Math.max(e.at, at);
    return e;
  };
  for (const f of t.favorites) add(f.item, "favorites", f.addedAt);
  for (const l of t.later) add(l.item, "later", l.addedAt);
  for (const p of t.progress)
    add(p.item, "history", p.updatedAt).status = isFinished(p) ? "finished" : "reading";
  for (const m of t.marks) add(m.item, "shelves", m.updatedAt).rating = m.rating;
  return [...by.values()];
}

const compare = (n: number, op: string, value: string) => {
  const v = Number(value);
  if (op === ">") return n > v;
  if (op === ">=") return n >= v;
  if (op === "<") return n < v;
  if (op === "<=") return n <= v;
  return n === v;
};

/** True for filters the library can't answer: upload dates aren't kept with saved galleries. */
export const unsupported = (t: Token) => t.kind === "filter" && t.field === "uploaded";

/**
 * A test for the nhentai search grammar, answered from what's stored here. Plain words look in the
 * titles, makers and tag names; a tag whose name isn't known yet simply doesn't match.
 */
export function matcher(q: string, tags: ReadonlyMap<number, Tag>) {
  const tests = parse(q)
    .filter((t) => !unsupported(t))
    .map((t): ((i: ListItem, text: string, own: Tag[]) => boolean) => {
      if (t.kind === "filter") {
        const { field, op, value } = t;
        return (i) => compare(field === "pages" ? i.num_pages : i.num_favorites, op, value);
      }
      if (t.kind === "tag") {
        const name = plain(t.name);
        return (i, _, own) => {
          const makers = t.type === "artist" || t.type === "group" ? titleInfo(i) : undefined;
          const named = [makers?.artist, makers?.circle].some((n) => n && plain(n).includes(name));
          const hit = own.some((x) => x.type === t.type && plain(x.name).includes(name));
          return (hit || named) !== t.neg;
        };
      }
      const word = plain(t.text);
      return (_, text) => text.includes(word) !== t.neg;
    });
  return (i: ListItem) => {
    const own = i.tag_ids.flatMap((id) => tags.get(id) ?? []);
    // A separator that `plain` never leaves in, so a word can't match across two names.
    const text = [i.english_title ?? "", i.japanese_title ?? "", ...own.map((x) => x.name)]
      .map(plain)
      .join("\n");
    return tests.every((f) => f(i, text, own));
  };
}

export const ORDERS = ["recent", "rating", "shortest", "title"] as const;
export type Order = (typeof ORDERS)[number];

export function sortEntries(list: readonly Entry[], order: Order): Entry[] {
  const name = (e: Entry) => {
    const t = parseTitle(e.item.english_title ?? e.item.japanese_title ?? "");
    return t.translated ?? t.orig;
  };
  const by: Record<Order, (a: Entry, b: Entry) => number> = {
    recent: (a, b) => b.at - a.at,
    rating: (a, b) => b.rating - a.rating || b.at - a.at,
    shortest: (a, b) => a.item.num_pages - b.item.num_pages || b.at - a.at,
    title: (a, b) => name(a).localeCompare(name(b)),
  };
  return [...list].sort(by[order]);
}
