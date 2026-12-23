import { expect, test } from "bun:test";
import type { Progress } from "./db";
import type { ListItem } from "./nh-schema";
import { upNext } from "./upnext";
import { workIndex } from "./works";

const g = (id: number, english_title: string): ListItem => ({
  id,
  media_id: "1",
  english_title,
  thumbnail: "t",
  num_pages: 20,
  num_favorites: 0,
  tag_ids: [],
});
const self = g(1, "[C] Mori");
const two = g(2, "[C] Mori 2");
const three = g(3, "[C] Mori 3");
const [old, fresh, pick] = [g(4, "[C] Old"), g(5, "[C] Fresh"), g(6, "[C] Pick")];
const row = (item: ListItem, page: number): Progress => ({
  id: item.id,
  item,
  page,
  numPages: 20,
  updatedAt: 1,
});
const run = (rows: Progress[] = [], only?: Set<number>, linked: ListItem[] = []) =>
  upNext({
    self,
    linked: linked.map((item) => ({ item, name: "Mine" })),
    series: [self, two, three],
    later: [g(9, "[C] Mori [English]"), old, fresh, two],
    picks: [{ item: pick, reason: "taste" }],
    progressOf: workIndex(rows),
    only,
  });

test("next part, then the oldest in read later, then taste; this work never", () => {
  expect(run().map((n) => [n.item.id, n.reason])).toEqual([
    [2, "Next part"],
    [4, "From read later"],
    [6, "taste"],
    [5, "From read later"],
  ]);
});

test("finished ones are passed over and half-read ones resume", () => {
  const out = run([row(two, 20), row(old, 7)]);
  expect(out.map((n) => [n.item.id, n.page])).toEqual([
    [3, 1],
    [4, 7],
    [6, 1],
    [5, 1],
  ]);
});

test("offline only downloaded galleries are offered", () => {
  expect(run([], new Set([5])).map((n) => n.item.id)).toEqual([5]);
});

test("your own collection decides over the detected series", () => {
  const out = run([row(old, 20)], undefined, [old, fresh]);
  expect(out.slice(0, 2).map((n) => [n.item.id, n.reason])).toEqual([
    [5, "Next in Mine"],
    [2, "Next part"],
  ]);
});
