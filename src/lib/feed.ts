import { useQueries } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db, type Follow } from "./db";
import { blocked, useBlacklist } from "./filter";
import type { ListItem } from "./nh-schema";
import { feedQuery } from "./queries";
import { usePrefs } from "./settings";
import { workIndex } from "./works";

/** Most follows the feed polls; past this the oldest follows are left out (the page says so). */
export const MAX_FOLLOWS = 50;

/** How many follows get their next page at once: more would be faster but trips the rate limit. */
const STEP = 3;

/**
 * Merges each follow's uploads, newest (highest id) first, and splits them in two. New means
 * uploaded after `seen` and not opened yet in any version; before the first visit nothing is.
 *
 * Follows post at different speeds, so their loaded pages reach back to different dates. `line` is
 * the oldest id down to which every follow is loaded: above it the timeline is complete, below it
 * a later page could still slip something in between. `next` are the follows holding it up.
 */
export function splitFeed(
  lists: readonly { follow: Follow; items: readonly ListItem[]; more: boolean }[],
  seen: number,
  opened: (i: ListItem) => boolean,
  hidden: (i: ListItem) => boolean,
) {
  const byId = new Map<number, ListItem>();
  /** The follows that brought each gallery in. */
  const from = new Map<number, Follow[]>();
  for (const l of lists)
    // By id first: an upload between two requests repeats an item on the next page.
    for (const i of new Map(l.items.map((x) => [x.id, x])).values()) {
      if (hidden(i)) continue;
      byId.set(i.id, i);
      from.set(i.id, [...(from.get(i.id) ?? []), l.follow]);
    }
  const items = [...byId.values()].sort((a, b) => b.id - a.id);
  const isFresh = (i: ListItem) => seen > 0 && i.id > seen && !opened(i);
  const open = lists
    .filter((l) => l.more && l.items.length)
    .map((l) => ({ id: l.follow.id, oldest: Math.min(...l.items.map((i) => i.id)) }))
    .sort((a, b) => b.oldest - a.oldest);
  return {
    from,
    fresh: items.filter(isFresh),
    earlier: items.filter((i) => !isFresh(i)),
    maxId: items[0]?.id ?? 0,
    line: open[0]?.oldest ?? 0,
    next: open.slice(0, STEP).map((o) => o.id),
  };
}

/**
 * The follow feed, in the chosen language. Shared by /new and the count in the sidebar, which only
 * looks at first pages; `pages` says how many to load per follow id.
 */
export function useFeed(pages?: ReadonlyMap<number, number>) {
  const follows = useLiveQuery(() => db.follows.orderBy("addedAt").reverse().toArray(), []);
  const progress = useLiveQuery(() => db.progress.toArray(), []);
  const { feedLang, feedSeenId } = usePrefs();
  const bl = useBlacklist();
  const wanted = useMemo(
    () =>
      (follows ?? [])
        .slice(0, MAX_FOLLOWS)
        .flatMap((follow) =>
          Array.from({ length: pages?.get(follow.id) ?? 1 }, (_, n) => ({ follow, page: n + 1 })),
        ),
    [follows, pages],
  );
  const opened = useMemo(() => workIndex(progress ?? []), [progress]);
  return useQueries({
    queries: wanted.map((w) => feedQuery(w.follow.tag, feedLang, w.page)),
    combine: (rs) => {
      const lists = new Map<number, { follow: Follow; items: ListItem[]; more: boolean }>();
      rs.forEach((r, n) => {
        const { follow } = wanted[n]!;
        const l = lists.get(follow.id) ?? { follow, items: [], more: false };
        lists.set(follow.id, l);
        if (!r.data) return; // not here yet: the page before it still says there is more
        l.items.push(...r.data.items);
        l.more = r.data.more;
      });
      return {
        follows,
        ...splitFeed(
          [...lists.values()],
          feedSeenId,
          (i) => opened(i).length > 0,
          (i) => bl.mode === "hide" && blocked(i, bl.ids),
        ),
        // Done means every follow answered, so "nothing new" is really nothing new.
        done:
          follows !== undefined &&
          progress !== undefined &&
          rs.every((r, n) => wanted[n]!.page > 1 || !r.isPending),
        loading: rs.some((r) => r.isFetching),
        errors: new Set(rs.flatMap((r, n) => (r.isError ? wanted[n]!.follow.id : []))).size,
        retry: () => rs.forEach((r) => r.isError && r.refetch()),
      };
    },
  });
}
