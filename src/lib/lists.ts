import { toast } from "@/components/ui/toast";
import { db, isFinished, mergeFavs, type Fav } from "./db";
import { accountFavorites } from "./queries";
import { getApiKey, type Layout } from "./settings";
import type { ListItem, Page, Tag } from "./nh-schema";
import { getConfig, setFavoriteFn } from "@/server/nh";

let cfg: ReturnType<typeof getConfig> | undefined;
const hasServerKey = () =>
  (cfg ??= getConfig().catch(() => ({ hasServerKey: false, locked: false })));

/** True when a server key or a browser key is available to talk to the nhentai account. */
export const canSync = async () =>
  (await hasServerKey()).hasServerKey || Boolean(await getApiKey());

/** Local-first: Dexie changes at once; the account write is best-effort and never rolled back. */
export async function toggleFav(item: ListItem, title: string) {
  const had = await db.favorites.get(item.id);
  if (had) await db.favorites.delete(item.id);
  else await db.favorites.put({ id: item.id, item, addedAt: Date.now() });
  toast.add({ title: had ? "Removed from favorites" : "Added to favorites", description: title });
  if (!(await canSync())) return;
  try {
    await setFavoriteFn({ data: { id: item.id, on: !had, key: await getApiKey() } });
  } catch {
    toast.add({ type: "error", title: "Saved locally, nhentai sync failed", description: title });
  }
}

export async function toggleLater(item: ListItem, title: string) {
  const had = await db.later.get(item.id);
  if (had) {
    // The downloaded images would be orphaned, so the offline module removes them first.
    const { removeOffline } = await import("./offline");
    await removeOffline(item.id);
    await db.later.delete(item.id);
  } else await db.later.put({ id: item.id, item, offline: 0, addedAt: Date.now() });
  toast.add({ title: had ? "Removed from read later" : "Saved to read later", description: title });
}

/** Pulls every page of the account's favorites into Dexie; returns how many were new. */
export async function importAccountFavorites(onPage?: (p: number, of: number) => void) {
  const incoming: Fav[] = [];
  let page = 1;
  let pages = 1;
  do {
    const r = await accountFavorites(page);
    pages = r.num_pages;
    onPage?.(page, pages);
    // The API lists newest first, so spread addedAt to keep that order when sorted by date.
    for (const [i, item] of r.result.entries()) {
      incoming.push({ id: item.id, item, addedAt: Date.now() - (page * 100 + i) });
    }
    page++;
  } while (page <= pages);
  const have = await db.favorites.toArray();
  const merged = mergeFavs(have, incoming);
  await db.favorites.bulkPut(merged);
  return merged.length - have.length;
}

/** Incognito skips it, so nothing read then shows in history or resume. Without a layout, the old one stays. */
export async function saveProgress(item: ListItem, page: number, layout?: Partial<Layout>) {
  if ((await db.settings.get("incognito"))?.value) return;
  const now = Date.now();
  await db.transaction("rw", db.progress, async () => {
    const cur = await db.progress.get(item.id);
    const finishedAt = isFinished(cur)
      ? (cur!.finishedAt ?? cur!.updatedAt)
      : page >= item.num_pages
        ? now
        : undefined;
    const look = layout ?? cur?.layout;
    await db.progress.put({
      id: item.id,
      item,
      page,
      numPages: item.num_pages,
      updatedAt: now,
      ...(finishedAt !== undefined && { finishedAt }),
      ...(look && { layout: look }),
    });
  });
}

export async function toggleBookmark(item: ListItem, p: Page) {
  const key: [number, number] = [item.id, p.number];
  const had = await db.bookmarks.get(key);
  if (had) await db.bookmarks.delete(key);
  else
    await db.bookmarks.put({
      id: item.id,
      page: p.number,
      path: p.path,
      width: p.width,
      height: p.height,
      item,
      addedAt: Date.now(),
    });
  toast.add({ title: had ? `Page ${p.number} unsaved` : `Page ${p.number} saved` });
  return !had;
}

export async function toggleFollow(tag: Tag) {
  const had = await db.follows.get(tag.id);
  if (had) await db.follows.delete(tag.id);
  else await db.follows.put({ id: tag.id, tag, addedAt: Date.now() });
  toast.add({ title: had ? "Unfollowed" : "Following", description: tag.name });
  return !had;
}

export async function toggleBlacklist(tag: Tag) {
  const cur = ((await db.settings.get("blacklist"))?.value as Tag[] | undefined) ?? [];
  const had = cur.some((t) => t.id === tag.id);
  await db.settings.put({
    key: "blacklist",
    value: had ? cur.filter((t) => t.id !== tag.id) : [...cur, tag],
  });
  toast.add({ title: had ? "Removed from blacklist" : "Blacklisted", description: tag.name });
  return !had;
}

/** A mark with no rating and no shelves is deleted, so the table only holds real marks. */
async function editMark(item: ListItem, f: (m: { rating: number; shelves: string[] }) => void) {
  const cur = (await db.marks.get(item.id)) ?? { rating: 0, shelves: [] as string[] };
  const next = { rating: cur.rating, shelves: [...cur.shelves] };
  f(next);
  if (!next.rating && !next.shelves.length) await db.marks.delete(item.id);
  else await db.marks.put({ id: item.id, item, ...next, updatedAt: Date.now() });
}

export const setRating = (item: ListItem, rating: number) =>
  editMark(item, (m) => void (m.rating = rating));

export const toggleShelf = (item: ListItem, shelf: string) =>
  editMark(item, (m) => {
    m.shelves = m.shelves.includes(shelf)
      ? m.shelves.filter((s) => s !== shelf)
      : [...m.shelves, shelf];
  });

/** Renames a shelf on every gallery it holds; merging into an existing name is allowed. */
export const renameShelf = (from: string, to: string) =>
  db.marks
    .where("shelves")
    .equals(from)
    .modify((m) => {
      m.shelves = [...new Set(m.shelves.map((s) => (s === from ? to : s)))];
    });

/** Takes the shelf off every gallery; galleries left with no rating and no shelf lose their mark. */
export async function deleteShelf(name: string) {
  await db.marks
    .where("shelves")
    .equals(name)
    .modify((m) => {
      m.shelves = m.shelves.filter((s) => s !== name);
    });
  await db.marks.filter((m) => !m.rating && !m.shelves.length).delete();
}

/** "Not interested": gone from For you, and its tags count against similar picks. */
export async function dismiss(item: ListItem, title: string) {
  await db.dismissed.put({ id: item.id, item, addedAt: Date.now() });
  toast.add({
    title: "Won't suggest it again",
    description: title,
    actionProps: { children: "Undo", onClick: () => void db.dismissed.delete(item.id) },
  });
}
