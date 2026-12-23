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

/**
 * Merges each follow's uploads, newest (highest id) first, and splits them in two. New means
 * uploaded after `seen` and not opened yet in any version; before the first visit nothing is.
 */
export function splitFeed(
  lists: readonly { follow: Follow; items: readonly ListItem[] }[],
  seen: number,
  opened: (i: ListItem) => boolean,
  hidden: (i: ListItem) => boolean,
) {
  const byId = new Map<number, ListItem>();
  /** The follows that brought each gallery in. */
  const from = new Map<number, Follow[]>();
  for (const l of lists)
    for (const i of l.items) {
      if (hidden(i)) continue;
      byId.set(i.id, i);
      from.set(i.id, [...(from.get(i.id) ?? []), l.follow]);
    }
  const items = [...byId.values()].sort((a, b) => b.id - a.id);
  const isFresh = (i: ListItem) => seen > 0 && i.id > seen && !opened(i);
  return {
    from,
    fresh: items.filter(isFresh),
    earlier: items.filter((i) => !isFresh(i)),
    maxId: items[0]?.id ?? 0,
  };
}

/** The follow feed, in the chosen language. Shared by /new and the count in the sidebar. */
export function useFeed() {
  const follows = useLiveQuery(() => db.follows.orderBy("addedAt").reverse().toArray(), []);
  const progress = useLiveQuery(() => db.progress.toArray(), []);
  const { feedLang, feedSeenId } = usePrefs();
  const bl = useBlacklist();
  const polled = useMemo(() => (follows ?? []).slice(0, MAX_FOLLOWS), [follows]);
  const opened = useMemo(() => workIndex(progress ?? []), [progress]);
  return useQueries({
    queries: polled.map((f) => feedQuery(f.tag, feedLang)),
    combine: (rs) => ({
      follows,
      ...splitFeed(
        rs.map((r, n) => ({ follow: polled[n]!, items: r.data ?? [] })),
        feedSeenId,
        (i) => opened(i).length > 0,
        (i) => bl.mode === "hide" && blocked(i, bl.ids),
      ),
      // Done means every follow answered, so "nothing new" is really nothing new.
      done: follows !== undefined && progress !== undefined && rs.every((r) => !r.isPending),
      errors: rs.filter((r) => r.isError).length,
      retry: () => rs.forEach((r) => r.isError && r.refetch()),
    }),
  });
}
