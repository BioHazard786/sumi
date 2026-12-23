import { expect, test } from "bun:test";
import type { Follow } from "./db";
import { splitFeed } from "./feed";
import type { ListItem } from "./nh-schema";

const g = (id: number): ListItem => ({
  id,
  media_id: "1",
  english_title: `Work no${id}x`,
  thumbnail: "t",
  num_pages: 20,
  num_favorites: 0,
  tag_ids: [],
});
const follow = (id: number): Follow => ({
  id,
  tag: { id, type: "artist", name: `a${id}`, count: 1 },
  addedAt: 1,
});
const lists = [
  { follow: follow(1), items: [g(30), g(10)], more: false },
  { follow: follow(2), items: [g(40), g(30), g(20)], more: true },
];
const run = (seen: number, opened: number[] = [], hidden: number[] = []) => {
  const f = splitFeed(
    lists,
    seen,
    (i) => opened.includes(i.id),
    (i) => hidden.includes(i.id),
  );
  return [f.fresh.map((i) => i.id), f.earlier.map((i) => i.id)];
};

test("uploads merge once, newest first, and remember who brought them", () => {
  expect(run(15)).toEqual([[40, 30, 20], [10]]);
  expect(
    splitFeed(
      lists,
      15,
      () => false,
      () => false,
    )
      .from.get(30)
      ?.map((f) => f.id),
  ).toEqual([1, 2]);
});

test("opened ones stop being new, hidden ones never show, and a first visit has nothing new", () => {
  expect(run(15, [30])).toEqual([
    [40, 20],
    [30, 10],
  ]);
  expect(run(15, [], [40])).toEqual([[30, 20], [10]]);
  expect(run(0)).toEqual([[], [40, 30, 20, 10]]);
  expect(run(40)).toEqual([[], [40, 30, 20, 10]]);
});

test("the timeline is complete down to where the busiest follow stops", () => {
  const at = (l: typeof lists) => {
    const f = splitFeed(
      l,
      0,
      () => false,
      () => false,
    );
    return [f.line, f.next];
  };
  expect(at(lists)).toEqual([20, [2]]);
  expect(at(lists.map((l) => ({ ...l, more: true })))).toEqual([20, [2, 1]]);
  expect(at(lists.map((l) => ({ ...l, more: false })))).toEqual([0, []]);
  // The next page moves the line down; an item repeated across pages counts once.
  const deeper = [lists[0]!, { ...lists[1]!, items: [g(40), g(30), g(20), g(20), g(5)] }];
  expect(at(deeper)).toEqual([5, [2]]);
  expect(
    splitFeed(
      deeper,
      0,
      () => false,
      () => false,
    ).from.get(20),
  ).toHaveLength(1);
});
