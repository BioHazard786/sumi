import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "./db";
import { blocked, useBlacklist } from "./filter";
import { picks, signals, tagScores, taste, topIds } from "./foryou";
import type { ListItem } from "./nh-schema";
import { tagsByIdsQuery } from "./queries";
import { workIndex } from "./works";

/** Your taste, worked out in this browser from everything you've kept, rated, read or turned down. */
export function useTaste(enabled = true) {
  const bl = useBlacklist();
  const data = useLiveQuery(async () => {
    if (!enabled) return;
    const [favorites, progress, marks, bookmarks, dismissed, later] = await Promise.all([
      db.favorites.toArray(),
      db.progress.toArray(),
      db.marks.toArray(),
      db.bookmarks.toArray(),
      db.dismissed.toArray(),
      db.later.toArray(),
    ]);
    const ids = new Set(later.map((l) => l.id));
    const lib = { favorites, progress, marks, bookmarks, dismissed, later: ids };
    const sig = signals(lib, Date.now());
    const known = workIndex([...favorites, ...progress, ...marks, ...dismissed, ...later]);
    return { sig, scores: tagScores(sig), known };
  }, [enabled]);
  const ids = useMemo(() => (data ? topIds(data.scores) : []), [data]);
  // The old names stay while a changed list resolves, so picks don't blink.
  const tags = useQuery({ ...tagsByIdsQuery(ids), placeholderData: keepPreviousData });
  return useMemo(() => {
    const scores = data?.scores ?? new Map<number, number>();
    const t = taste(scores, tags.data ?? []);
    return {
      /** False until the library is read and its tags have names (or can't be fetched). */
      ready: !!data && (!ids.length || !tags.isPending),
      taste: t,
      picks: picks(t, scores, bl.ids),
      /** What you liked most lately. */
      seeds: (data?.sig ?? [])
        .filter((s) => s.weight > 0)
        .slice(0, 3)
        .map((s) => s.item),
      /** Already yours in any version, turned down, or blacklisted. */
      skip: (i: ListItem) => blocked(i, bl.ids) || !!data?.known(i).length,
    };
  }, [data, ids, tags.data, tags.isPending, bl.ids]);
}
