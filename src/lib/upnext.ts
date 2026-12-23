import { isFinished, type Progress } from "./db";
import type { Pick } from "./foryou";
import type { ListItem } from "./nh-schema";
import { nextPart, sameWork } from "./works";

/** Something to read next, why, and the page to open it on. */
export type Next = { item: ListItem; reason: string; page: number };

/**
 * After the last page: what a collection of yours puts next, or else the next part you haven't read, then what has waited longest in read later,
 * then picks by taste. At most four, never this work again and nothing already finished.
 */
export function upNext({
  self,
  linked,
  series,
  later,
  picks,
  progressOf,
  only,
}: {
  self: ListItem;
  /** What follows in your own collections, with the collection's name. */
  linked: readonly { item: ListItem; name: string }[];
  series: readonly ListItem[];
  /** Read later, oldest first. */
  later: readonly ListItem[];
  picks: readonly Pick[];
  progressOf: (i: ListItem) => readonly Progress[];
  /** Offline: just the downloaded ids. */
  only?: ReadonlySet<number>;
}): Next[] {
  const ok = (i: ListItem) =>
    !sameWork(i, self) && !progressOf(i).some(isFinished) && (!only || only.has(i.id));
  const link = linked.find((l) => ok(l.item));
  const part = nextPart(self, series.filter(ok));
  const [first, ...rest] = later.filter(ok).map((item) => ({ item, reason: "From read later" }));
  const out: Next[] = [];
  for (const c of [
    ...(link ? [{ item: link.item, reason: `Next in ${link.name}` }] : []),
    ...(part ? [{ item: part, reason: "Next part" }] : []),
    ...(first ? [first] : []),
    ...picks.filter((p) => ok(p.item)),
    ...rest,
  ]) {
    if (out.length === 4) break;
    if (out.some((o) => sameWork(o.item, c.item))) continue;
    const page = progressOf(c.item).find((p) => p.id === c.item.id)?.page ?? 1;
    out.push({ ...c, page });
  }
  return out;
}
