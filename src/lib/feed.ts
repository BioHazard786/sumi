import { useQueries } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "./db";
import { blocked, useBlacklist } from "./filter";
import type { ListItem } from "./nh-schema";
import { taggedQuery } from "./queries";

/** Most follows the feed polls; past this the oldest follows are left out (the page says so). */
export const MAX_FOLLOWS = 50;

/** Newest uploads across followed tags: first page of each, merged, newest (highest id) first. */
export function useFeed() {
  const follows = useLiveQuery(() => db.follows.orderBy("addedAt").reverse().toArray(), []);
  const polled = (follows ?? []).slice(0, MAX_FOLLOWS);
  const bl = useBlacklist();
  return useQueries({
    queries: polled.map((f) => taggedQuery(f.id)),
    combine: (rs) => {
      const byId = new Map<number, ListItem>();
      // Which follow (tag id) brought each gallery in, for the per-follow filter on /new.
      const from = new Map<number, number[]>();
      rs.forEach((r, n) => {
        for (const i of r.data?.result ?? []) {
          byId.set(i.id, i);
          from.set(polled[n]!.id, [...(from.get(polled[n]!.id) ?? []), i.id]);
        }
      });
      const items = [...byId.values()].sort((a, b) => b.id - a.id);
      return {
        follows,
        items,
        from,
        // Done means every follow answered, so "nothing new" is really nothing new.
        done: follows !== undefined && rs.every((r) => !r.isPending),
        errors: rs.filter((r) => r.isError).length,
        maxId: items[0]?.id ?? 0,
        unread: (seen: number) => items.filter((i) => i.id > seen && !blocked(i, bl.ids)).length,
      };
    },
  });
}
