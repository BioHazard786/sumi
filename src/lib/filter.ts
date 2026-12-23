import { useMemo } from "react";
import type { ListItem } from "./nh-schema";
import { usePrefs } from "./settings";

/** True when the gallery carries any blacklisted tag. */
export const blocked = (item: ListItem, ids: ReadonlySet<number>) =>
  item.tag_ids.some((t) => ids.has(t));

export function useBlacklist() {
  const { blacklist, blacklistMode } = usePrefs();
  const ids = useMemo(() => new Set(blacklist.map((t) => t.id)), [blacklist]);
  return { ids, mode: blacklistMode };
}
