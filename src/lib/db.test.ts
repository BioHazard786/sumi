import { expect, test } from "bun:test";
import Dexie from "dexie";
import { db, exportAll, importAll, isFinished, mergeFavs, type Fav } from "./db";
import {
  deleteShelf,
  renameShelf,
  saveProgress,
  setRating,
  setShelfCover,
  shelfCover,
  toggleShelf,
} from "./lists";

const item = {
  id: 1,
  media_id: "9",
  thumbnail: "galleries/9/thumb.jpg",
  num_pages: 3,
  num_favorites: 0,
  tag_ids: [],
};
const fav = (id: number, addedAt: number): Fav => ({ id, item: { ...item, id }, addedAt });

test("merge unions by id and keeps the earlier addedAt", () => {
  const m = mergeFavs([fav(1, 50), fav(2, 10)], [fav(1, 20), fav(3, 5)]);
  expect(m.find((f) => f.id === 1)?.addedAt).toBe(20);
  expect(m.map((f) => f.id).sort()).toEqual([1, 2, 3]);
});

test("export then import round-trips", async () => {
  await db.favorites.put(fav(7, 1));
  const json = await exportAll();
  await db.favorites.clear();
  await importAll(json);
  expect((await db.favorites.get(7))?.addedAt).toBe(1);
  await expect(importAll('{"app":"other"}')).rejects.toThrow();
});

test("backup covers follows, bookmarks and marks", async () => {
  const tag = { id: 5, type: "artist", name: "x", count: 1 };
  await db.follows.put({ id: 5, tag, addedAt: 1 });
  await db.bookmarks.put({ id: 1, page: 2, path: "p", width: 1, height: 1, item, addedAt: 1 });
  await db.marks.put({ id: 1, item, rating: 4, shelves: ["best"], updatedAt: 1 });
  const json = await exportAll();
  await Promise.all([db.follows.clear(), db.bookmarks.clear(), db.marks.clear()]);
  await importAll(json);
  expect((await db.follows.get(5))?.tag.name).toBe("x");
  expect((await db.bookmarks.get([1, 2]))?.path).toBe("p");
  expect(await db.marks.where("shelves").equals("best").count()).toBe(1);
});

test("renaming a shelf merges names; deleting drops marks left empty", async () => {
  await db.marks.clear();
  await db.marks.bulkPut([
    { id: 1, item, rating: 0, shelves: ["a", "b"], updatedAt: 1 },
    { id: 2, item: { ...item, id: 2 }, rating: 3, shelves: ["a"], updatedAt: 1 },
  ]);
  await renameShelf("a", "b");
  expect((await db.marks.get(1))?.shelves).toEqual(["b"]);
  expect((await db.marks.get(2))?.shelves).toEqual(["b"]);
  await deleteShelf("b");
  expect(await db.marks.get(1)).toBeUndefined(); // no rating, no shelf: gone
  expect((await db.marks.get(2))?.rating).toBe(3); // rated: kept, shelf removed
  expect((await db.marks.get(2))?.shelves).toEqual([]);
});

test("a finished gallery stays finished when it is opened again", async () => {
  await db.progress.clear();
  await saveProgress(item, 2);
  expect(isFinished(await db.progress.get(1))).toBe(false);
  await saveProgress(item, 3);
  await saveProgress(item, 1);
  const p = await db.progress.get(1);
  expect(p?.page).toBe(1);
  expect(isFinished(p)).toBe(true);
  // A row from before `finishedAt` existed.
  await db.progress.put({ id: 2, item, page: 3, numPages: 3, updatedAt: 5 });
  await saveProgress({ ...item, id: 2 }, 1);
  expect((await db.progress.get(2))?.finishedAt).toBe(5);
});

test("a gallery keeps its reader layout, and incognito stores none", async () => {
  await db.progress.clear();
  await saveProgress(item, 1, { mode: "single" });
  await saveProgress(item, 2);
  expect(await db.progress.get(1)).toMatchObject({ page: 2, layout: { mode: "single" } });
  await db.settings.put({ key: "incognito", value: true });
  await saveProgress({ ...item, id: 2 }, 1, { mode: "double" });
  await db.settings.delete("incognito");
  expect(await db.progress.get(2)).toBeUndefined();
});

test("a version 2 database opens with its data and the new tables", async () => {
  db.close();
  await Dexie.delete("sumi");
  const old = new Dexie("sumi");
  old.version(2).stores({
    favorites: "id, addedAt",
    later: "id, addedAt, offline",
    progress: "id, updatedAt",
    settings: "key",
    follows: "id, addedAt",
    bookmarks: "[id+page], id, addedAt",
    marks: "id, rating, *shelves, updatedAt",
  });
  await old.table("favorites").put(fav(7, 1));
  old.close();
  await db.open();
  expect((await db.favorites.get(7))?.addedAt).toBe(1);
  await db.dismissed.put({ id: 3, item, addedAt: 2 });
  expect(JSON.parse(await exportAll()).dismissed).toHaveLength(1);
  expect(await db.tags.count()).toBe(0);
});

test("a version 4 database keeps its data and can record changes", async () => {
  db.close();
  await Dexie.delete("sumi");
  const old = new Dexie("sumi");
  old.version(4).stores({
    favorites: "id, addedAt",
    later: "id, addedAt, offline",
    progress: "id, updatedAt",
    settings: "key",
    follows: "id, addedAt",
    bookmarks: "[id+page], id, addedAt",
    marks: "id, rating, *shelves, updatedAt",
    dismissed: "id, addedAt",
    tags: "id",
    collections: "id, updatedAt",
  });
  await old.table("favorites").put(fav(7, 1));
  old.close();
  await db.open();
  expect((await db.favorites.get(7))?.addedAt).toBe(1);
  await db.favorites.delete(7);
  expect(await db.outbox.count()).toBe(1);
});

test("a shelf's cover: the last pick, through ratings and renames, until it leaves the shelf", async () => {
  await db.marks.clear();
  const at = (id: number) => ({ ...item, id });
  for (const id of [1, 2, 3])
    await db.marks.put({ id, item: at(id), rating: 0, shelves: ["a"], updatedAt: id });
  const cover = async (shelf: string) =>
    shelfCover(shelf, await db.marks.where("shelves").equals(shelf).toArray())?.id;
  expect(await cover("a")).toBe(1);
  await setShelfCover(3, "a");
  await Bun.sleep(2);
  await setShelfCover(2, "a");
  expect(await cover("a")).toBe(2);
  expect((await db.marks.get(2))?.updatedAt).toBe(2);
  await setRating(at(2), 5);
  await renameShelf("a", "b");
  expect(await cover("b")).toBe(2);
  await toggleShelf(at(2), "b");
  expect(await cover("b")).toBe(3);
  await toggleShelf(at(2), "b"); // back on it, but no longer picked
  expect(await cover("b")).toBe(3);
  await deleteShelf("b");
  expect((await db.marks.get(2))?.covers).toEqual({});
});
