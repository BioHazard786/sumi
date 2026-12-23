import { expect, test } from "bun:test";
import type { Progress } from "./db";
import { blocked } from "./filter";
import { picks, rank, signals, tagScores, taste, topIds, type Library } from "./foryou";
import type { ListItem, Tag } from "./nh-schema";

const NOW = 1_000 * 86_400_000;
const item = (id: number, tag_ids: number[], english_title = `Work no${id}x`): ListItem => ({
  id,
  media_id: "1",
  english_title,
  thumbnail: "t",
  num_pages: 20,
  num_favorites: 0,
  tag_ids,
});
const tag = (id: number, type: string, count: number): Tag => ({ id, type, name: `t${id}`, count });
const empty: Library = {
  favorites: [],
  progress: [],
  marks: [],
  bookmarks: [],
  dismissed: [],
  later: new Set(),
};
const fav = (i: ListItem, addedAt = NOW) => ({ id: i.id, item: i, addedAt });
const mark = (i: ListItem, rating: number) => ({
  id: i.id,
  item: i,
  rating,
  shelves: [],
  updatedAt: NOW,
});
const read = (i: ListItem, page: number, updatedAt = NOW): Progress => ({
  id: i.id,
  item: i,
  page,
  numPages: 20,
  updatedAt,
});
const weights = (lib: Partial<Library>) =>
  new Map(signals({ ...empty, ...lib }, NOW).map((s) => [s.item.id, s.weight]));
const all = (...items: ListItem[]) => [{ items, reason: "list" }];
const never = () => false;

test("blocked matches any blacklisted tag", () => {
  expect(blocked(item(1, [3, 4]), new Set([4]))).toBe(true);
  expect(blocked(item(1, [3]), new Set([4]))).toBe(false);
});

test("ratings outweigh favorites, and a low one counts against", () => {
  const w = weights({
    favorites: [fav(item(1, []))],
    marks: [mark(item(2, []), 5), mark(item(3, []), 1)],
  });
  expect(w.get(2)!).toBeGreaterThan(w.get(1)!);
  expect(w.get(3)!).toBeLessThan(0);
});

test("dropped early counts against, unless it's recent or kept for later", () => {
  const old = NOW - 3 * 86_400_000;
  const w = weights({
    progress: [
      read(item(1, []), 2, old),
      read(item(2, []), 2),
      read(item(3, []), 2, old),
      read(item(4, []), 20),
    ],
    later: new Set([3]),
  });
  expect([...w]).toEqual([
    [4, 1],
    [1, expect.any(Number)],
  ]);
  expect(w.get(1)!).toBeLessThan(0);
});

test("old opinions fade, and versions of one work count once", () => {
  const w = weights({
    favorites: [
      fav(item(1, [], "[C] Mori")),
      fav(item(2, [], "[C] Mori [English]")),
      fav(item(3, []), NOW - 180 * 86_400_000),
    ],
  });
  expect(w.size).toBe(2);
  expect(w.get(3)).toBeCloseTo(1);
});

test("taste prefers rare tags and ignores language and category", () => {
  const scores = tagScores([{ item: item(1, [10, 20, 30, 40]), weight: 3 }]);
  const t = taste(scores, [
    tag(10, "tag", 500_000),
    tag(20, "tag", 200),
    tag(30, "language", 90_000),
    tag(40, "artist", 50),
  ]);
  expect(t.map((x) => x.tag.id)).toEqual([40, 20, 10]);
  expect(
    topIds(
      new Map([
        [1, 1],
        [2, -5],
      ]),
      1,
    ),
  ).toEqual([2]);
  const p = picks(t, scores, new Set([20]));
  expect([p.makers.map((x) => x.id), p.tags.map((x) => x.id)]).toEqual([[40], [10]]);
});

const T = [
  { tag: tag(10, "tag", 100), score: 1 },
  { tag: tag(50, "artist", 20), score: 0.5 },
  { tag: tag(11, "tag", 100), score: -1 },
];

test("fit decides over agreement, disliked tags sink, and padding with tags doesn't help", () => {
  const good = item(1, [10]);
  const padded = item(2, [10, ...Array.from({ length: 20 }, (_, i) => 100 + i)]);
  const bad = item(3, [11]);
  const popular = item(4, [99]);
  const out = rank(
    [...all(bad, popular, padded, good), ...all(popular), ...all(popular)],
    T,
    never,
    "",
    9,
  );
  expect(out.map((p) => p.item.id)).toEqual([1, 2, 4, 3]);
  expect(out[0]!.reason).toBe("Because you like t10");
  expect(out[2]!.reason).toBe("list");
});

test("variety: two per maker, no near-twins, one card per work, nothing skipped", () => {
  const by = (id: number) => item(id, [50, 200 + id, 300 + id, 400 + id]);
  expect(rank(all(by(1), by(2), by(3)), T, never, "", 9)).toHaveLength(2);
  const twins = [1, 2, 3, 4, 5, 6, 7].map((t) => t + 500);
  expect(rank(all(item(1, twins), item(2, twins)), T, never, "", 9)).toHaveLength(1);
  const work = [item(1, [1], "[C] Mori"), item(2, [2, 12227], "[C] Mori [English]")];
  expect(rank(all(...work), T, never, "english", 9).map((p) => p.item.id)).toEqual([2]);
  expect(rank(all(...work), T, (i) => i.id === 1, "english", 9)).toEqual([]);
});
