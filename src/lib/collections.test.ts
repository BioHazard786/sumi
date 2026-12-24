import { expect, test } from "bun:test";
import {
  collectionCover,
  createCollection,
  decode,
  editEntries,
  encode,
  following,
  galleryRef,
  MAX_ENTRIES,
  move,
  place,
  setCollectionCover,
} from "./collections";
import { db, exportAll, importAll, type Entry, type Role } from "./db";

const e = (id: number, role: Role = "main"): Entry => ({
  role,
  item: {
    id,
    media_id: "1",
    english_title: `t${id}`,
    thumbnail: "t",
    num_pages: 9,
    num_favorites: 0,
    tag_ids: [],
  },
});
const ids = (l: readonly Entry[]) => l.map((x) => x.item.id);

test("a prequel goes first, the rest last, and adding again moves instead of doubling", () => {
  expect(ids(place([e(1), e(2)], e(3, "prequel")))).toEqual([3, 1, 2]);
  expect(ids(place([e(1), e(2)], e(3, "sequel")))).toEqual([1, 2, 3]);
  expect(place([e(1), e(2)], e(1, "sequel"))).toEqual([e(2), e(1, "sequel")]);
  expect(ids(move([e(1), e(2)], 1, -1))).toEqual([2, 1]);
  expect(ids(move([e(1), e(2)], 1, 1))).toEqual([1, 2]);
});

test("reading on skips alternates", () => {
  const c = {
    id: "a",
    name: "n",
    updatedAt: 1,
    entries: [e(1), e(2, "alternate"), e(3, "sequel")],
  };
  expect(following(c, 1).map((i) => i.id)).toEqual([3]);
  expect(following(c, 3)).toEqual([]);
  expect(following(c, 9)).toEqual([]);
});

test("a share link round-trips, from any host, whole or just the code", () => {
  const name = "夜の森. 100% (best) ~ it's #1!";
  const code = encode({ name, entries: [e(5, "prequel"), e(7), e(6, "alternate")] });
  expect(code).toMatch(/^[\w.%-]+$/);
  const out = {
    name,
    entries: [
      { id: 5, role: "prequel" },
      { id: 7, role: "main" },
      { id: 6, role: "alternate" },
    ],
  };
  expect(decode(code)).toEqual(out as ReturnType<typeof decode>);
  expect(decode(` https://x.test/shared#${code}\n`)).toEqual(out as ReturnType<typeof decode>);
});

test("a code the router already decoded still reads, even with a # in the name", () => {
  expect(decode("1.Mori #1. The end.5m")).toEqual({
    name: "Mori #1. The end",
    entries: [{ id: 5, role: "main" }],
  });
});

test("a bad link gives nothing instead of something odd", () => {
  for (const bad of [
    "",
    "hello",
    "1.x.",
    "1.x.12",
    "1.x.12z",
    "1.x.0m",
    "2.x.12m",
    "1.x.12m-",
    "1.x.-1m",
  ])
    expect(decode(bad)).toBeNull();
  const many = Array.from({ length: MAX_ENTRIES + 1 }, (_, i) => `${i + 1}m`).join("-");
  expect(decode(`1.x.${many}`)).toBeNull();
  expect(decode("1.%E0%A4%A.5m")?.entries).toHaveLength(1); // broken escapes: kept as text
  expect(decode(`1.${"a".repeat(500)}.5m`)?.name).toHaveLength(60);
});

test("gallery numbers come out of text and links", () => {
  expect(
    ["123", " #123 ", "https://nhentai.net/g/123/", "http://localhost:3000/g/123/read?p=2"].map(
      galleryRef,
    ),
  ).toEqual([123, 123, 123, 123]);
  expect(["", "0", "mori 2", "https://x.test/123"].map(galleryRef)).toEqual([
    null,
    null,
    null,
    null,
  ]);
});

test("stored, edited, capped, and part of a backup", async () => {
  const id = await createCollection("  Mori ", [e(1)]);
  await Promise.all([
    editEntries(id, (l) => place(l, e(2))),
    editEntries(id, (l) => place(l, e(3))),
  ]);
  expect(ids((await db.collections.get(id))!.entries)).toEqual([1, 2, 3]);
  const many = Array.from({ length: MAX_ENTRIES + 1 }, (_, i) => e(i + 1));
  expect(await editEntries(id, () => many)).toBe(false);
  const json = await exportAll();
  await db.collections.clear();
  await importAll(json);
  expect(await db.collections.get(id)).toMatchObject({ name: "Mori", entries: [e(1), e(2), e(3)] });
});

test("a picked cover stays through edits, and gives way to the first when it leaves", async () => {
  const id = await createCollection("Mori", [e(1), e(2), e(3)]);
  const get = async () => (await db.collections.get(id))!;
  expect(collectionCover(await get())?.id).toBe(1);
  const { updatedAt } = await get();
  await Bun.sleep(2);
  await setCollectionCover(id, 3);
  expect((await get()).updatedAt).toBe(updatedAt);
  await editEntries(id, (l) => move(l, 0, 1));
  expect(collectionCover(await get())?.id).toBe(3);
  await editEntries(id, (l) => l.filter((x) => x.item.id !== 3));
  expect(collectionCover(await get())?.id).toBe(2);
  await db.collections.clear();
});
