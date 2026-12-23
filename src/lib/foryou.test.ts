import { expect, test } from "bun:test";
import { blocked } from "./filter";
import { pickTags, rank, tagCounts, topIds } from "./foryou";
import type { ListItem, Tag } from "./nh-schema";

const item = (id: number, tag_ids: number[]): ListItem => ({
  id,
  media_id: "1",
  thumbnail: "t",
  num_pages: 1,
  num_favorites: 0,
  tag_ids,
});
const tag = (id: number, type: string, count: number): Tag => ({ id, type, name: `t${id}`, count });

test("blocked matches any blacklisted tag", () => {
  expect(blocked(item(1, [3, 4]), new Set([4]))).toBe(true);
  expect(blocked(item(1, [3]), new Set([4]))).toBe(false);
});

test("favorites weigh double and niche tags beat huge ones", () => {
  const counts = tagCounts([item(1, [10, 20, 30]), item(2, [10, 20])], [item(3, [30, 40])]);
  expect(counts.get(10)).toBe(4);
  expect(counts.get(40)).toBe(1);
  expect(topIds(counts, 1)).toEqual([10]);
  const tags = [
    tag(10, "tag", 500_000),
    tag(20, "tag", 200),
    tag(30, "artist", 50),
    tag(40, "tag", 5),
  ];
  // 40 is seen once: not a taste. 20 (niche) outranks 10 (everywhere) at equal counts.
  expect(pickTags(counts, tags, new Set()).map((t) => t.id)).toEqual([30, 20, 10]);
  expect(pickTags(counts, tags, new Set([20])).map((t) => t.id)).toEqual([30, 10]);
});

test("rank puts agreement first, then tag fit, and skips seen", () => {
  const counts = new Map([[10, 4]]);
  const tags = [tag(10, "tag", 100)];
  const a = item(1, []);
  const b = item(2, [10]);
  const c = item(3, []);
  // 1 is in two lists, 2 in one but matches your tag, 3 in one with no match.
  const out = rank(
    [
      [a, b],
      [a, c, c],
    ],
    counts,
    tags,
    new Set(),
    10,
  ).map((i) => i.id);
  expect(out).toEqual([1, 2, 3]);
  expect(rank([[a, b]], counts, tags, new Set([1]), 10).map((i) => i.id)).toEqual([2]);
  expect(rank([[a, b, c]], counts, tags, new Set(), 1)).toHaveLength(1);
});
